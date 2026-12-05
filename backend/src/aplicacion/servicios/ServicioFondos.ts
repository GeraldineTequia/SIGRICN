import type { CambiosAtomicos, CondicionCampo, IRepositorioEntidad, Registro } from '../../dominio/contratos/repositorio';
import type { IPublicadorEventos } from '../../dominio/contratos/servicios_externos';
import { ErrorConflicto, ErrorValidacion } from '../../dominio/errores';
import { MONEDA, ORIGEN_FONDO_DONACION, type TipoMovimientoFondo } from '../../dominio/reglas/catalogos';
import { calcular_saldo_fondo } from '../../dominio/reglas/recursos_y_fondos';
import { ESQUEMA_FONDO_CREACION, ESQUEMA_FONDO_EDICION, ESQUEMA_MOVIMIENTO_FONDO } from '../../dominio/validacion/esquemas';
import { validar_datos } from '../../dominio/validacion/validador';
import type { ContextoSolicitud } from '../dto/contexto';
import type { RepositoriosAplicacion } from '../dto/repositorios';
import type { ServicioAuditoria } from './ServicioAuditoria';
import { ServicioEntidad } from './ServicioEntidad';
import { exigir_emergencia_abierta } from './reglas_relaciones';

const formato_moneda = (monto: number) => `$${monto.toLocaleString('es-CO')} ${MONEDA}`;

interface PlanMovimiento {
  condiciones_fondo: CondicionCampo[];
  cambios_fondo: CambiosAtomicos;
  /** Movimiento relacionado que se marca (p. ej. compromiso → ejecutado) de forma atómica. */
  relacionado?: { id: string; estado_esperado: string; estado_nuevo: string };
  monto: number;
  mensaje_rechazo: string;
}

/**
 * Fondos financieros (RF19) con historial inmutable de movimientos.
 *
 * Montos: pesos colombianos ENTEROS (COP). Se mantiene el invariante
 *   disponible = asignado − comprometido − gastado
 * con incrementos atómicos y condiciones (disponible >= monto), por lo que dos solicitudes
 * simultáneas no pueden comprometer el mismo saldo. Un gasto que ejecuta un compromiso mueve el
 * monto de "comprometido" a "gastado" (el disponible no cambia): no se descuenta dos veces.
 * Los movimientos confirmados nunca se editan ni se borran: se corrigen con anulaciones o ajustes.
 */
export interface ResumenFondos {
  cantidad_fondos: number;
  monto_asignado: number;
  monto_comprometido: number;
  monto_gastado: number;
  saldo: number;
  moneda: string;
  /** Lo que entró por donaciones confirmadas (ya incluido en monto_asignado). */
  monto_donaciones: number;
  /** HU-048 escenario 2: donaciones monetarias aún sin confirmar; NO suman al saldo. */
  donaciones_pendientes: { cantidad: number; valor: number };
}

/** Estados de una donación que todavía puede confirmarse. */
const ESTADOS_DONACION_PENDIENTE = ['registrada', 'en_verificacion'];

/** Lo que el servicio de donaciones necesita de los fondos (HU-048). */
export interface IFondosDonaciones {
  ingresar_donacion(donacion: Registro, contexto: ContextoSolicitud | null): Promise<void>;
  revertir_donacion(donacion: Registro, contexto: ContextoSolicitud | null): Promise<void>;
}

const es_monetaria = (donacion: Registro) => donacion.tipo === 'Monetaria' && Number(donacion.valor ?? 0) >= 1;
const clave_ingreso = (donacion_id: string) => `donacion:${donacion_id}:ingreso`;
const clave_reverso = (donacion_id: string) => `donacion:${donacion_id}:reverso`;

export class ServicioFondos extends ServicioEntidad implements IFondosDonaciones {
  private readonly _movimientos: IRepositorioEntidad;
  private readonly _donaciones: IRepositorioEntidad;
  private readonly _auditoria_fondos: ServicioAuditoria;

  constructor(repositorios: RepositoriosAplicacion, auditoria: ServicioAuditoria, publicador: IPublicadorEventos) {
    super(
      {
        entidad: 'fondos',
        nombre: 'El fondo',
        repositorio: repositorios.fondos,
        esquema_creacion: ESQUEMA_FONDO_CREACION,
        esquema_edicion: ESQUEMA_FONDO_EDICION,
        // EP-12: sólo el personal con permiso financiero consulta los fondos.
        permiso_lectura: 'gestionar_recursos_y_fondos',
        permiso_escritura: 'gestionar_recursos_y_fondos',
        campos_busqueda: ['entidad', 'concepto', 'origen'],
        filtros: { catastrofe_id: 'catastrofe_id', origen: 'origen', estado: 'estado' },
        ordenes: ['monto_asignado', 'monto_disponible', 'entidad', 'creado_en'],
        orden_predeterminado: { campo: 'creado_en', direccion: 'desc' },
        campos_restringidos: ['registrado_por'],
        relaciones: [{ campo: 'catastrofe_id', repositorio: repositorios.emergencias, nombre: 'La emergencia' }],
        dependencias_eliminacion: [
          { repositorio: repositorios.movimientos_fondos, campo: 'fondo_id', descripcion: 'movimientos (se conservan por trazabilidad; puedes cerrar el fondo)' },
        ],
        aplicar_reglas: async (datos, existente, contexto) => {
          if (existente) return datos;
          // EP-03 / HU-011: una emergencia finalizada deja de recibir fondos.
          await exigir_emergencia_abierta(repositorios.emergencias, datos.catastrofe_id);
          const monto = Number(datos.monto_asignado);
          return {
            ...datos,
            moneda: MONEDA,
            monto_comprometido: 0,
            monto_gastado: 0,
            monto_disponible: monto,
            estado: 'activo',
            registrado_por: contexto.usuario.id,
          };
        },
        enriquecer: (registro) => ({
          ...registro,
          saldo_calculado: calcular_saldo_fondo(Number(registro.monto_asignado ?? 0), Number(registro.monto_comprometido ?? 0), Number(registro.monto_gastado ?? 0)),
          porcentaje_ejecutado:
            Number(registro.monto_asignado ?? 0) > 0 ? Math.round((Number(registro.monto_gastado ?? 0) / Number(registro.monto_asignado)) * 100) : 0,
        }),
      },
      auditoria,
      publicador,
    );
    this._movimientos = repositorios.movimientos_fondos;
    this._donaciones = repositorios.donaciones;
    this._auditoria_fondos = auditoria;
  }

  private async _planificar(fondo: Registro, datos: Record<string, unknown>): Promise<PlanMovimiento> {
    const tipo = datos.tipo as TipoMovimientoFondo;
    const monto_solicitado = Number(datos.monto ?? 0);
    const disponible = Number(fondo.monto_disponible ?? 0);
    const exigir_monto = () => {
      if (!(monto_solicitado >= 1)) throw new ErrorValidacion({ monto: 'Indica un monto mayor que cero.' });
    };
    const sin_saldo = `El monto solicitado supera el saldo disponible. Saldo actual: ${formato_moneda(disponible)}.`;
    const activo: CondicionCampo = { campo: 'estado', operador: 'igual', valor: 'activo' };

    const obtener_relacionado = async (tipo_esperado: string, estado_esperado: string) => {
      if (!datos.movimiento_relacionado_id) throw new ErrorValidacion({ movimiento_relacionado_id: 'Selecciona el movimiento relacionado.' });
      const relacionado = await this._movimientos.obtener(String(datos.movimiento_relacionado_id));
      if (!relacionado || String(relacionado.fondo_id) !== fondo.id || relacionado.tipo !== tipo_esperado) {
        throw new ErrorValidacion({ movimiento_relacionado_id: 'El movimiento relacionado no corresponde a este fondo.' });
      }
      if (relacionado.estado !== estado_esperado) {
        throw new ErrorConflicto(`El movimiento relacionado ya no está "${estado_esperado}".`);
      }
      return relacionado;
    };

    switch (tipo) {
      case 'compromiso':
        exigir_monto();
        return {
          monto: monto_solicitado,
          condiciones_fondo: [activo, { campo: 'monto_disponible', operador: 'mayor_igual', valor: monto_solicitado }],
          cambios_fondo: { incrementar: { monto_comprometido: monto_solicitado, monto_disponible: -monto_solicitado } },
          mensaje_rechazo: sin_saldo,
        };
      case 'gasto': {
        if (datos.movimiento_relacionado_id) {
          // Ejecución de un compromiso: el monto pasa de comprometido a gastado.
          const compromiso = await obtener_relacionado('compromiso', 'vigente');
          const monto = Number(compromiso.monto);
          return {
            monto,
            condiciones_fondo: [{ campo: 'monto_comprometido', operador: 'mayor_igual', valor: monto }],
            cambios_fondo: { incrementar: { monto_comprometido: -monto, monto_gastado: monto } },
            relacionado: { id: compromiso.id, estado_esperado: 'vigente', estado_nuevo: 'ejecutado' },
            mensaje_rechazo: 'El compromiso no tiene saldo comprometido suficiente.',
          };
        }
        exigir_monto();
        return {
          monto: monto_solicitado,
          condiciones_fondo: [activo, { campo: 'monto_disponible', operador: 'mayor_igual', valor: monto_solicitado }],
          cambios_fondo: { incrementar: { monto_gastado: monto_solicitado, monto_disponible: -monto_solicitado } },
          mensaje_rechazo: sin_saldo,
        };
      }
      case 'anulacion_compromiso': {
        const compromiso = await obtener_relacionado('compromiso', 'vigente');
        const monto = Number(compromiso.monto);
        return {
          monto,
          condiciones_fondo: [{ campo: 'monto_comprometido', operador: 'mayor_igual', valor: monto }],
          cambios_fondo: { incrementar: { monto_comprometido: -monto, monto_disponible: monto } },
          relacionado: { id: compromiso.id, estado_esperado: 'vigente', estado_nuevo: 'anulado' },
          mensaje_rechazo: 'No fue posible anular el compromiso.',
        };
      }
      case 'anulacion_gasto': {
        const gasto = await obtener_relacionado('gasto', 'confirmado');
        const monto = Number(gasto.monto);
        return {
          monto,
          condiciones_fondo: [{ campo: 'monto_gastado', operador: 'mayor_igual', valor: monto }],
          cambios_fondo: { incrementar: { monto_gastado: -monto, monto_disponible: monto } },
          relacionado: { id: gasto.id, estado_esperado: 'confirmado', estado_nuevo: 'anulado' },
          mensaje_rechazo: 'No fue posible anular el gasto.',
        };
      }
      case 'ajuste_asignacion': {
        exigir_monto();
        if (datos.sentido !== 'aumento' && datos.sentido !== 'reduccion') {
          throw new ErrorValidacion({ sentido: 'Indica si el ajuste aumenta o reduce el monto asignado.' });
        }
        const signo = datos.sentido === 'aumento' ? 1 : -1;
        const condiciones: CondicionCampo[] = [activo];
        if (signo < 0) condiciones.push({ campo: 'monto_disponible', operador: 'mayor_igual', valor: monto_solicitado });
        return {
          monto: monto_solicitado,
          condiciones_fondo: condiciones,
          cambios_fondo: { incrementar: { monto_asignado: signo * monto_solicitado, monto_disponible: signo * monto_solicitado } },
          mensaje_rechazo: signo < 0 ? 'La reducción supera el saldo disponible.' : 'El fondo no está activo.',
        };
      }
    }
  }

  async registrar_movimiento(fondo_id: string, entrada: unknown, contexto: ContextoSolicitud): Promise<{ movimiento: Registro; fondo: Registro; es_repeticion: boolean }> {
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const validacion = validar_datos(entrada, ESQUEMA_MOVIMIENTO_FONDO);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const datos = validacion.datos;
    const fondo = await this.obtener_registro(fondo_id);
    const clave = String(datos.clave_idempotencia);

    const previo = await this._movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave }]);
    if (previo) return { movimiento: previo, fondo: this.presentar(fondo, contexto), es_repeticion: true };

    const plan = await this._planificar(fondo, datos);
    let movimiento: Registro;
    try {
      movimiento = await this._movimientos.crear({
        fondo_id: fondo.id,
        tipo: datos.tipo,
        monto: plan.monto,
        concepto: datos.concepto,
        movimiento_relacionado_id: plan.relacionado?.id ?? null,
        sentido: datos.tipo === 'ajuste_asignacion' ? datos.sentido : null,
        estado: 'procesando',
        clave_idempotencia: clave,
        responsable_id: contexto.usuario.id,
        fecha: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof ErrorConflicto) {
        const repetido = await this._movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave }]);
        if (repetido) return { movimiento: repetido, fondo: this.presentar(fondo, contexto), es_repeticion: true };
      }
      throw error;
    }

    // 1) Marcar el movimiento relacionado (impide ejecutar o anular dos veces el mismo compromiso).
    if (plan.relacionado) {
      const marcado = await this._movimientos.actualizar_si(plan.relacionado.id, [{ campo: 'estado', operador: 'igual', valor: plan.relacionado.estado_esperado }], {
        establecer: { estado: plan.relacionado.estado_nuevo },
      });
      if (!marcado) {
        await this._movimientos.eliminar(movimiento.id);
        throw new ErrorConflicto('El movimiento relacionado ya fue procesado por otra solicitud.');
      }
    }
    // 2) Actualizar los saldos del fondo de forma condicionada.
    const fondo_actualizado = await this.definicion.repositorio.actualizar_si(fondo.id, plan.condiciones_fondo, plan.cambios_fondo);
    if (!fondo_actualizado) {
      if (plan.relacionado) {
        await this._movimientos.actualizar(plan.relacionado.id, { estado: plan.relacionado.estado_esperado });
      }
      await this._movimientos.eliminar(movimiento.id);
      const actual = await this.obtener_registro(fondo.id);
      throw new ErrorConflicto(
        actual.estado !== 'activo' && plan.condiciones_fondo.some((condicion) => condicion.campo === 'estado')
          ? 'El fondo está cerrado y no admite nuevos movimientos.'
          : plan.mensaje_rechazo.replace(/Saldo actual: .*$/, `Saldo actual: ${formato_moneda(Number(actual.monto_disponible ?? 0))}.`),
        { monto: `Saldo disponible: ${formato_moneda(Number(actual.monto_disponible ?? 0))}` },
      );
    }
    const estado_final = datos.tipo === 'compromiso' ? 'vigente' : 'confirmado';
    const confirmado = (await this._movimientos.actualizar(movimiento.id, { estado: estado_final })) ?? movimiento;
    await this._auditoria_fondos.registrar(`movimiento_${String(datos.tipo)}`, 'fondos', fondo.id, contexto, { monto: plan.monto });
    this.notificar_cambio_estado(fondo.id);
    return { movimiento: confirmado, fondo: this.presentar(fondo_actualizado, contexto), es_repeticion: false };
  }

  /**
   * HU-047: totales de los fondos (de una emergencia o de todas). Saldo = asignado − comprometido − gastado.
   * Sin fondos registrados, todos los valores son 0.
   */
  async resumen(contexto: ContextoSolicitud, catastrofe_id?: unknown): Promise<ResumenFondos> {
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const condiciones: CondicionCampo[] = catastrofe_id ? [{ campo: 'catastrofe_id', operador: 'igual', valor: String(catastrofe_id) }] : [];
    const fondos = await this.definicion.repositorio.listar_todos(condiciones, 10000);
    const suma = (campo: string) => fondos.reduce((total, fondo) => total + Number(fondo[campo] ?? 0), 0);
    const asignado = suma('monto_asignado');
    const comprometido = suma('monto_comprometido');
    const gastado = suma('monto_gastado');
    const pendientes = await this._donaciones.listar_todos(
      [...condiciones, { campo: 'tipo', operador: 'igual', valor: 'Monetaria' }, { campo: 'estado', operador: 'en', valor: ESTADOS_DONACION_PENDIENTE }],
      10000,
    );
    return {
      cantidad_fondos: fondos.length,
      monto_asignado: asignado,
      monto_comprometido: comprometido,
      monto_gastado: gastado,
      saldo: calcular_saldo_fondo(asignado, comprometido, gastado),
      moneda: MONEDA,
      monto_donaciones: fondos.filter((fondo) => fondo.fondo_donaciones === true).reduce((total, fondo) => total + Number(fondo.monto_asignado ?? 0), 0),
      donaciones_pendientes: { cantidad: pendientes.length, valor: pendientes.reduce((total, donacion) => total + Number(donacion.valor ?? 0), 0) },
    };
  }

  /* ------------------------------ HU-048: donaciones → fondos ------------------------------ */

  /** Fondo de donaciones de la emergencia; se crea la primera vez (índice único: nunca hay dos). */
  private async _fondo_donaciones(catastrofe_id: string, contexto: ContextoSolicitud | null): Promise<Registro> {
    const condiciones: CondicionCampo[] = [
      { campo: 'catastrofe_id', operador: 'igual', valor: catastrofe_id },
      { campo: 'fondo_donaciones', operador: 'igual', valor: true },
    ];
    const existente = await this.definicion.repositorio.buscar_uno(condiciones);
    if (existente) return existente;
    try {
      const fondo = await this.definicion.repositorio.crear({
        catastrofe_id,
        origen: ORIGEN_FONDO_DONACION,
        entidad: 'Donaciones ciudadanas',
        concepto: 'Donaciones monetarias confirmadas',
        moneda: MONEDA,
        monto_asignado: 0,
        monto_comprometido: 0,
        monto_gastado: 0,
        monto_disponible: 0,
        estado: 'activo',
        fondo_donaciones: true,
        registrado_por: contexto?.usuario.id ?? null,
      });
      await this._auditoria_fondos.registrar('crear_fondo_donaciones', 'fondos', fondo.id, contexto, { catastrofe_id });
      return fondo;
    } catch (error) {
      // Otra confirmación simultánea lo creó primero.
      if (error instanceof ErrorConflicto) {
        const creado = await this.definicion.repositorio.buscar_uno(condiciones);
        if (creado) return creado;
      }
      throw error;
    }
  }

  /**
   * HU-048 escenario 1: una donación monetaria confirmada crea un ingreso con origen "Donación"
   * y el saldo de su emergencia aumenta en su valor. Idempotente: nunca se suma dos veces.
   */
  async ingresar_donacion(donacion: Registro, contexto: ContextoSolicitud | null): Promise<void> {
    if (!es_monetaria(donacion) || !donacion.catastrofe_id) return;
    const clave = clave_ingreso(donacion.id);
    const previo = await this._movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave }]);
    // Ya ingresada. Si quedó a medias ("procesando") por una caída, se retira y se vuelve a registrar.
    if (previo && previo.estado !== 'procesando') return;
    if (previo) await this._movimientos.eliminar(previo.id);
    const fondo = await this._fondo_donaciones(String(donacion.catastrofe_id), contexto);
    const monto = Number(donacion.valor);
    let movimiento: Registro;
    try {
      movimiento = await this._movimientos.crear({
        fondo_id: fondo.id,
        tipo: 'ingreso_donacion',
        monto,
        concepto: `Donación confirmada${donacion.metodo_pago ? ` (${String(donacion.metodo_pago)})` : ''}`,
        donacion_id: donacion.id,
        estado: 'procesando',
        clave_idempotencia: clave,
        responsable_id: contexto?.usuario.id ?? null,
        fecha: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof ErrorConflicto) return; // otra solicitud la está ingresando
      throw error;
    }
    const actualizado = await this.definicion.repositorio.actualizar_si(fondo.id, [], { incrementar: { monto_asignado: monto, monto_disponible: monto } });
    if (!actualizado) {
      await this._movimientos.eliminar(movimiento.id);
      throw new ErrorConflicto('No fue posible sumar la donación al fondo de la emergencia.');
    }
    await this._movimientos.actualizar(movimiento.id, { estado: 'confirmado' });
    await this._auditoria_fondos.registrar('movimiento_ingreso_donacion', 'fondos', fondo.id, contexto, { monto, donacion_id: donacion.id });
    this.notificar_cambio_estado(fondo.id);
  }

  /**
   * Anular una donación confirmada retira su ingreso. Si ese dinero ya se comprometió o gastó,
   * se rechaza: primero hay que liberar el saldo (el historial nunca queda con saldo negativo).
   */
  async revertir_donacion(donacion: Registro, contexto: ContextoSolicitud | null): Promise<void> {
    const ingreso = await this._movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave_ingreso(donacion.id) }]);
    if (!ingreso || ingreso.estado !== 'confirmado') return; // nunca sumó: no hay nada que retirar
    const clave = clave_reverso(donacion.id);
    if (await this._movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave }])) return;
    const monto = Number(ingreso.monto);
    const fondo_id = String(ingreso.fondo_id);
    let movimiento: Registro;
    try {
      movimiento = await this._movimientos.crear({
        fondo_id,
        tipo: 'reverso_donacion',
        monto,
        concepto: 'Donación anulada',
        donacion_id: donacion.id,
        movimiento_relacionado_id: ingreso.id,
        estado: 'procesando',
        clave_idempotencia: clave,
        responsable_id: contexto?.usuario.id ?? null,
        fecha: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof ErrorConflicto) return;
      throw error;
    }
    const actualizado = await this.definicion.repositorio.actualizar_si(fondo_id, [{ campo: 'monto_disponible', operador: 'mayor_igual', valor: monto }], {
      incrementar: { monto_asignado: -monto, monto_disponible: -monto },
    });
    if (!actualizado) {
      await this._movimientos.eliminar(movimiento.id);
      const fondo = await this.definicion.repositorio.obtener(fondo_id);
      throw new ErrorConflicto(
        `No se puede anular la donación: su dinero ya se comprometió o gastó en el fondo de donaciones (saldo disponible: ${formato_moneda(Number(fondo?.monto_disponible ?? 0))}). Anula primero los compromisos o gastos correspondientes.`,
      );
    }
    await this._movimientos.actualizar(movimiento.id, { estado: 'confirmado' });
    await this._movimientos.actualizar(ingreso.id, { estado: 'anulado' });
    await this._auditoria_fondos.registrar('movimiento_reverso_donacion', 'fondos', fondo_id, contexto, { monto, donacion_id: donacion.id });
    this.notificar_cambio_estado(fondo_id);
  }

  /**
   * Al iniciar el servidor: las donaciones monetarias que ya estaban confirmadas (antes de existir
   * esta integración) entran a los fondos, y las anuladas que habían sumado se retiran. Idempotente.
   */
  async sincronizar_donaciones(): Promise<{ ingresadas: number; revertidas: number; con_error: number }> {
    const resultado = { ingresadas: 0, revertidas: 0, con_error: 0 };
    const confirmadas = await this._donaciones.listar_todos(
      [
        { campo: 'tipo', operador: 'igual', valor: 'Monetaria' },
        { campo: 'estado', operador: 'igual', valor: 'confirmada' },
      ],
      100000,
    );
    for (const donacion of confirmadas) {
      const previo = await this._movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave_ingreso(donacion.id) }]);
      if (previo && previo.estado !== 'procesando') continue;
      try {
        await this.ingresar_donacion(donacion, null);
        resultado.ingresadas += 1;
      } catch (error) {
        resultado.con_error += 1;
        console.error(`[fondos] No se pudo ingresar la donación ${donacion.id}:`, (error as Error).message);
      }
    }
    const ingresos_vigentes = await this._movimientos.listar_todos(
      [
        { campo: 'tipo', operador: 'igual', valor: 'ingreso_donacion' },
        { campo: 'estado', operador: 'igual', valor: 'confirmado' },
      ],
      100000,
    );
    for (const ingreso of ingresos_vigentes) {
      const donacion = ingreso.donacion_id ? await this._donaciones.obtener(String(ingreso.donacion_id)) : null;
      if (donacion && donacion.estado === 'confirmada') continue;
      try {
        await this.revertir_donacion(donacion ?? { id: String(ingreso.donacion_id) }, null);
        resultado.revertidas += 1;
      } catch (error) {
        resultado.con_error += 1;
        console.error(`[fondos] No se pudo retirar la donación ${String(ingreso.donacion_id)}:`, (error as Error).message);
      }
    }
    return resultado;
  }

  async listar_movimientos(fondo_id: string, contexto: ContextoSolicitud): Promise<Registro[]> {
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const fondo = await this.obtener_registro(fondo_id);
    return this._movimientos.listar_todos(
      [
        { campo: 'fondo_id', operador: 'igual', valor: fondo.id },
        { campo: 'estado', operador: 'distinto', valor: 'procesando' },
      ],
      1000,
    );
  }
}
