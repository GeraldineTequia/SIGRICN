import type { IRepositorioEntidad, Registro } from '../../../dominio/contratos/repositorio';
import type { IPublicadorEventos } from '../../../dominio/contratos/servicios_externos';
import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from '../../../dominio/errores';
import { obtener_etiqueta } from '../../../dominio/reglas/catalogos';
import { estado_por_avance } from '../../../dominio/reglas/recursos_y_fondos';
import { ESQUEMA_ASIGNACION, ESQUEMA_EDICION_ASIGNACION, ESQUEMA_MOVIMIENTO_ASIGNACION } from '../../../dominio/validacion/esquemas';
import { validar_datos } from '../../../dominio/validacion/validador';
import type { ContextoSolicitud, ParametrosConsulta, RespuestaListado } from '../../dto/contexto';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import { ROLES_OPERATIVOS, type IGeneradorAlertas } from '../../puertos/alertas';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';
import { exigir_emergencia_abierta, exigir_misma_emergencia } from '../comun/reglas_relaciones';
import type { IInicioAtencionEmergencia } from '../../puertos/integraciones';
import { alertar_si_insuficiente } from './alertas_inventario';
import type { IInicioAtencionZona } from '../../puertos/integraciones';

export interface ResultadoMovimiento {
  movimiento: Registro;
  recurso: Registro;
  asignacion?: Registro;
  /** true cuando la misma clave de operación ya se había procesado (reintento): no se aplica dos veces. */
  es_repeticion: boolean;
}

/**
 * Asignaciones, entregas y devoluciones (RF20). Reglas:
 * - Nunca se asigna más de lo disponible: la resta se hace con una actualización condicionada
 *   (cantidadDisponible >= cantidad) en una sola operación de MongoDB, segura ante solicitudes simultáneas.
 * - Cada operación lleva una clave de idempotencia: un reintento no duplica el movimiento.
 * - Las asignaciones no se borran: DELETE las ANULA y devuelve lo pendiente al inventario.
 */
export class ServicioAsignaciones extends ServicioEntidad {
  private readonly _repositorios: RepositoriosAplicacion;
  private readonly _alertas: IGeneradorAlertas;
  private readonly _auditoria_asignaciones: IRegistroAuditoria;
  private readonly _publicador_asignaciones: IPublicadorEventos;

  private readonly _inicio_atencion: IInicioAtencionEmergencia | null;
  private readonly _atencion_zonas: IInicioAtencionZona | null;

  constructor(
    repositorios: RepositoriosAplicacion,
    auditoria: IRegistroAuditoria,
    publicador: IPublicadorEventos,
    alertas: IGeneradorAlertas,
    inicio_atencion: IInicioAtencionEmergencia | null = null,
    atencion_zonas: IInicioAtencionZona | null = null,
  ) {
    super(
      {
        entidad: 'asignaciones',
        nombre: 'La asignación',
        repositorio: repositorios.asignaciones,
        esquema_creacion: ESQUEMA_ASIGNACION,
        esquema_edicion: ESQUEMA_EDICION_ASIGNACION,
        // EP-09 / HU-033: el inventario lo consultan el funcionario y el administrador.
        permiso_lectura: 'gestionar_recursos_y_fondos',
        permiso_escritura: 'gestionar_recursos_y_fondos',
        campos_busqueda: ['responsable', 'observaciones'],
        filtros: { recurso_id: 'recurso_id', catastrofe_id: 'catastrofe_id', zona_id: 'zona_id', necesidad_id: 'necesidad_id', estado: 'estado' },
        ordenes: ['fecha', 'cantidad', 'estado'],
        orden_predeterminado: { campo: 'fecha', direccion: 'desc' },
        campo_fecha: 'fecha',
        campos_restringidos: ['registrado_por'],
        enriquecer: (registro) => {
          const cantidad = Number(registro.cantidad ?? 0);
          return { ...registro, porcentaje_entregado: cantidad > 0 ? Math.round((Number(registro.cantidad_entregada ?? 0) / cantidad) * 100) : 0 };
        },
      },
      auditoria,
      publicador,
    );
    this._repositorios = repositorios;
    this._alertas = alertas;
    this._auditoria_asignaciones = auditoria;
    this._publicador_asignaciones = publicador;
    this._inicio_atencion = inicio_atencion;
    this._atencion_zonas = atencion_zonas;
  }

  private _notificar_entidad(entidad: string, identificador: string): void {
    this._publicador_asignaciones.publicar({
      tipo: 'datos_actualizados',
      entidad,
      accion: 'actualizado',
      identificador,
      roles: ['usuario', 'funcionario', 'administrador'],
    });
  }

  /** HU-036: la necesidad debe ser de la misma emergencia y zona, y no estar cubierta. */
  private async _validar_necesidad(necesidad_id: unknown, catastrofe_id: string, zona_id: string | null): Promise<Registro | null> {
    if (!necesidad_id) return null;
    const necesidad = await this._repositorios.necesidades.obtener(String(necesidad_id));
    if (!necesidad || String(necesidad.catastrofe_id) !== catastrofe_id) {
      throw new ErrorValidacion({ necesidad_id: 'La necesidad no pertenece a la emergencia seleccionada.' });
    }
    if (zona_id && necesidad.zona_id && String(necesidad.zona_id) !== zona_id) {
      throw new ErrorValidacion({ necesidad_id: 'La necesidad es de otra zona: elige la zona de la necesidad.' });
    }
    if (necesidad.estado === 'atendida') throw new ErrorValidacion({ necesidad_id: 'Esa necesidad ya está cubierta.' });
    return necesidad;
  }

  /** HU-029 / EP-08: lo entregado suma a lo recibido por la necesidad y su estado se recalcula. */
  private async _sumar_a_necesidad(necesidad_id: unknown, cantidad: number): Promise<void> {
    if (!necesidad_id) return;
    const sumada = await this._repositorios.necesidades.actualizar_si(String(necesidad_id), [], { incrementar: { cantidad_recibida: cantidad } });
    if (!sumada) return;
    const estado = estado_por_avance(Number(sumada.cantidad_requerida ?? 0), Number(sumada.cantidad_recibida ?? 0));
    if (estado !== sumada.estado) await this._repositorios.necesidades.actualizar(sumada.id, { estado });
    this._notificar_entidad('necesidades', sumada.id);
  }

  override async listar(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<RespuestaListado> {
    const pagina = await super.listar(parametros, contexto, [{ campo: 'estado', operador: 'distinto', valor: 'procesando' }]);
    return { ...pagina, elementos: await this._con_nombres(pagina.elementos) };
  }

  /** Agrega el nombre del recurso, la zona y la emergencia (una consulta por colección, no por fila). */
  private async _con_nombres(asignaciones: Registro[]): Promise<Registro[]> {
    if (asignaciones.length === 0) return asignaciones;
    const ids = (campo: string) => [...new Set(asignaciones.map((registro) => String(registro[campo] ?? '')).filter(Boolean))];
    const indice = async (repositorio: IRepositorioEntidad, campo: string) =>
      new Map((await repositorio.listar_todos([{ campo: 'id', operador: 'en', valor: ids(campo) }], 500)).map((registro) => [registro.id, registro]));
    const [recursos, zonas, emergencias, necesidades] = await Promise.all([
      indice(this._repositorios.recursos, 'recurso_id'),
      indice(this._repositorios.zonas, 'zona_id'),
      indice(this._repositorios.emergencias, 'catastrofe_id'),
      indice(this._repositorios.necesidades, 'necesidad_id'),
    ]);
    return asignaciones.map((registro) => {
      const recurso = recursos.get(String(registro.recurso_id));
      const zona = zonas.get(String(registro.zona_id));
      return {
        ...registro,
        recurso_descripcion: recurso?.descripcion ?? null,
        recurso_unidad: recurso?.unidad ?? null,
        zona_nombre: zona ? `${String(zona.barrio || zona.direccion || '')} · ${String(zona.municipio ?? '')}` : null,
        emergencia_titulo: emergencias.get(String(registro.catastrofe_id))?.titulo ?? null,
        necesidad_descripcion: (() => {
          const necesidad = necesidades.get(String(registro.necesidad_id));
          return necesidad ? `${obtener_etiqueta(String(necesidad.tipo))} · ${String(necesidad.descripcion ?? '')}` : null;
        })(),
      };
    });
  }

  private _responsable(contexto: ContextoSolicitud): string {
    return `${contexto.usuario.nombre} ${contexto.usuario.apellido}`;
  }

  private _notificar_recurso(recurso_id: string): void {
    this._publicador_asignaciones.publicar({
      tipo: 'datos_actualizados',
      entidad: 'recursos',
      accion: 'actualizado',
      identificador: recurso_id,
      roles: ['usuario', 'funcionario', 'administrador'],
    });
  }

  override async crear(entrada: unknown, contexto: ContextoSolicitud): Promise<Registro> {
    this.exigir_permiso(contexto, 'crear_registros_operativos');
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const validacion = validar_datos(entrada, ESQUEMA_ASIGNACION);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const datos = validacion.datos as Record<string, unknown> & { cantidad: number; clave_idempotencia: string };

    const previa = await this.definicion.repositorio.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: datos.clave_idempotencia }]);
    if (previa) {
      if (previa.estado === 'procesando') throw new ErrorConflicto('La asignación con esta clave todavía se está procesando.');
      return this.presentar(previa, contexto);
    }
    const recurso = await this._repositorios.recursos.obtener(String(datos.recurso_id));
    if (!recurso) throw new ErrorValidacion({ recurso_id: 'El recurso seleccionado no existe.' });
    // EP-03: una emergencia finalizada ya no recibe recursos.
    const emergencia = await exigir_emergencia_abierta(this._repositorios.emergencias, datos.catastrofe_id);
    const zona = await exigir_misma_emergencia(this._repositorios.zonas, datos.zona_id, emergencia.id, 'zona_id', 'La zona');
    const necesidad = await this._validar_necesidad(datos.necesidad_id, emergencia.id, zona?.id ?? null);

    let asignacion: Registro;
    try {
      asignacion = await this.definicion.repositorio.crear({
        ...datos,
        recurso_id: recurso.id,
        catastrofe_id: emergencia.id,
        zona_id: zona?.id ?? null,
        necesidad_id: necesidad?.id ?? null,
        cantidad_entregada: 0,
        cantidad_devuelta: 0,
        cantidad_pendiente: datos.cantidad,
        estado: 'procesando',
        registrado_por: contexto.usuario.id,
      });
    } catch (error) {
      if (error instanceof ErrorConflicto) throw new ErrorConflicto('Esta asignación ya fue enviada; actualiza la lista para verla.');
      throw error;
    }

    // Paso crítico y atómico: sólo descuenta si hay existencias suficientes en ese mismo instante.
    const recurso_actualizado = await this._repositorios.recursos.actualizar_si(
      recurso.id,
      [
        { campo: 'estado', operador: 'igual', valor: 'activo' },
        { campo: 'cantidad_disponible', operador: 'mayor_igual', valor: datos.cantidad },
      ],
      { incrementar: { cantidad_disponible: -datos.cantidad, cantidad_asignada: datos.cantidad } },
    );
    if (!recurso_actualizado) {
      await this.definicion.repositorio.eliminar(asignacion.id);
      const actual = await this._repositorios.recursos.obtener(recurso.id);
      if (actual?.estado !== 'activo') throw new ErrorConflicto('El recurso está inactivo y no puede asignarse.');
      throw new ErrorConflicto(
        `La cantidad excede la disponibilidad: solicitado ${datos.cantidad}, disponible ${actual?.cantidad_disponible ?? 0} ${recurso.unidad}.`,
        { cantidad: `Máximo disponible: ${actual?.cantidad_disponible ?? 0}` },
      );
    }
    const confirmada = (await this.definicion.repositorio.actualizar(asignacion.id, { estado: 'asignada' })) ?? asignacion;
    await this._repositorios.movimientos_recursos.crear({
      recurso_id: recurso.id,
      asignacion_id: confirmada.id,
      tipo: 'asignacion',
      cantidad: datos.cantidad,
      motivo: `Asignación a ${zona ? `${zona.barrio || zona.direccion}` : 'zona'} · ${emergencia.titulo}`,
      estado: 'confirmado',
      clave_idempotencia: `asignacion:${datos.clave_idempotencia}`,
      responsable_id: contexto.usuario.id,
      fecha: new Date().toISOString(),
    });
    await this._auditoria_asignaciones.registrar('crear', 'asignaciones', confirmada.id, contexto, { recurso_id: recurso.id, cantidad: datos.cantidad });
    this.notificar_cambio_estado(confirmada.id);
    this._notificar_recurso(recurso.id);
    await this._alertas.generar({
      tipo: 'asignacion_recurso',
      severidad: 'informativa',
      titulo: `Asignación: ${datos.cantidad} ${recurso.unidad} de ${recurso.descripcion}`,
      mensaje: `Destino: ${zona ? zona.barrio || zona.direccion : ''} (${emergencia.titulo}). Responsable: ${datos.responsable}.`,
      entidad: 'asignaciones',
      entidad_id: confirmada.id,
      roles_destinatarios: ROLES_OPERATIVOS,
      responsable: this._responsable(contexto),
      clave_deduplicacion: `asignacion:${confirmada.id}`,
    });
    await alertar_si_insuficiente(this._alertas, recurso_actualizado, this._responsable(contexto));
    // HU-010: la primera asignación inicia la atención de la emergencia; EP-05: y la de la zona.
    await this._inicio_atencion?.iniciar_atencion_por_asignacion(emergencia.id, contexto);
    if (zona) await this._atencion_zonas?.iniciar_atencion_por_asignacion(zona.id, contexto);
    return this.presentar(confirmada, contexto);
  }

  /** Entrega o devolución parcial/total de una asignación. */
  async registrar_movimiento(id: string, entrada: unknown, contexto: ContextoSolicitud): Promise<ResultadoMovimiento> {
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const validacion = validar_datos(entrada, ESQUEMA_MOVIMIENTO_ASIGNACION);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const { tipo, cantidad, observaciones, clave_idempotencia } = validacion.datos as {
      tipo: 'entrega' | 'devolucion';
      cantidad: number;
      observaciones: string | null;
      clave_idempotencia: string;
    };
    const asignacion = await this.obtener_registro(id);
    const recurso = await this._repositorios.recursos.obtener(String(asignacion.recurso_id));
    if (!recurso) throw new ErrorNoEncontrado('El recurso de la asignación');
    const movimientos = this._repositorios.movimientos_recursos;

    const previo = await movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave_idempotencia }]);
    if (previo) return { movimiento: previo, recurso, asignacion: this.presentar(asignacion, contexto), es_repeticion: true };
    if (!['asignada', 'entregada_parcialmente'].includes(String(asignacion.estado))) {
      throw new ErrorConflicto(`La asignación está "${obtener_etiqueta(String(asignacion.estado))}" y no admite más movimientos.`);
    }

    const movimiento = await movimientos.crear({
      recurso_id: recurso.id,
      asignacion_id: asignacion.id,
      tipo,
      cantidad,
      motivo: observaciones ?? (tipo === 'entrega' ? 'Entrega en zona' : 'Devolución a inventario'),
      estado: 'procesando',
      clave_idempotencia,
      responsable_id: contexto.usuario.id,
      fecha: new Date().toISOString(),
    });
    const incremento: Record<string, number> =
      tipo === 'entrega' ? { cantidad_pendiente: -cantidad, cantidad_entregada: cantidad } : { cantidad_pendiente: -cantidad, cantidad_devuelta: cantidad };
    const actualizada = await this.definicion.repositorio.actualizar_si(
      asignacion.id,
      [
        { campo: 'cantidad_pendiente', operador: 'mayor_igual', valor: cantidad },
        { campo: 'estado', operador: 'en', valor: ['asignada', 'entregada_parcialmente'] },
      ],
      { incrementar: incremento },
    );
    if (!actualizada) {
      await movimientos.eliminar(movimiento.id);
      const actual = await this.obtener_registro(asignacion.id);
      throw new ErrorConflicto(`La cantidad supera lo pendiente de la asignación (${actual.cantidad_pendiente}).`);
    }
    const recurso_actualizado =
      (await this._repositorios.recursos.actualizar_si(recurso.id, [], {
        incrementar: tipo === 'entrega' ? { cantidad_asignada: -cantidad, cantidad_entregada: cantidad } : { cantidad_asignada: -cantidad, cantidad_disponible: cantidad },
      })) ?? recurso;
    const pendiente = Number(actualizada.cantidad_pendiente);
    const entregada = Number(actualizada.cantidad_entregada);
    const estado = pendiente > 0 ? (entregada > 0 ? 'entregada_parcialmente' : 'asignada') : entregada > 0 ? 'entregada' : 'cerrada';
    const final = (await this.definicion.repositorio.actualizar(asignacion.id, { estado })) ?? actualizada;
    const confirmado = (await movimientos.actualizar(movimiento.id, { estado: 'confirmado' })) ?? movimiento;
    await this._auditoria_asignaciones.registrar(`movimiento_${tipo}`, 'asignaciones', asignacion.id, contexto, { cantidad });
    this.notificar_cambio_estado(asignacion.id);
    this._notificar_recurso(recurso.id);
    if (tipo === 'entrega') await this._sumar_a_necesidad(asignacion.necesidad_id, cantidad);
    // HU-052: los involucrados se enteran de cada entrega y devolución.
    await this._alertas.generar({
      tipo: tipo === 'entrega' ? 'entrega_recurso' : 'devolucion_recurso',
      severidad: 'informativa',
      titulo:
        tipo === 'entrega'
          ? `Entrega registrada: ${cantidad} ${recurso.unidad} de ${recurso.descripcion}`
          : `Devolución al inventario: ${cantidad} ${recurso.unidad} de ${recurso.descripcion}`,
      mensaje: `Asignación ${obtener_etiqueta(estado).toLowerCase()}: ${entregada} de ${actualizada.cantidad} entregadas.`,
      entidad: 'asignaciones',
      entidad_id: asignacion.id,
      roles_destinatarios: ROLES_OPERATIVOS,
      responsable: this._responsable(contexto),
      clave_deduplicacion: `${tipo}:${confirmado.id}`,
    });
    return { movimiento: confirmado, recurso: recurso_actualizado, asignacion: this.presentar(final, contexto), es_repeticion: false };
  }

  /** DELETE: anula la asignación (si no tiene entregas) y devuelve lo pendiente al inventario. */
  override async eliminar(id: string, contexto: ContextoSolicitud): Promise<void> {
    this.exigir_permiso(contexto, 'eliminar_registros_operativos');
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const asignacion = await this.obtener_registro(id);
    const pendiente = Number(asignacion.cantidad_pendiente ?? 0);
    if (Number(asignacion.cantidad_entregada ?? 0) > 0) {
      throw new ErrorConflicto('La asignación ya tiene entregas: registra una devolución de lo pendiente en lugar de anularla.');
    }
    const anulada = await this.definicion.repositorio.actualizar_si(
      asignacion.id,
      [
        { campo: 'estado', operador: 'igual', valor: 'asignada' },
        { campo: 'cantidad_pendiente', operador: 'igual', valor: pendiente },
      ],
      { establecer: { estado: 'anulada', cantidad_pendiente: 0 }, incrementar: { cantidad_devuelta: pendiente } },
    );
    if (!anulada) throw new ErrorConflicto('La asignación cambió o ya no puede anularse. Recarga la información.');
    await this._repositorios.recursos.actualizar_si(String(asignacion.recurso_id), [], {
      incrementar: { cantidad_asignada: -pendiente, cantidad_disponible: pendiente },
    });
    await this._repositorios.movimientos_recursos.crear({
      recurso_id: asignacion.recurso_id,
      asignacion_id: asignacion.id,
      tipo: 'anulacion',
      cantidad: pendiente,
      motivo: 'Anulación de asignación',
      estado: 'confirmado',
      clave_idempotencia: `anulacion:${asignacion.id}`,
      responsable_id: contexto.usuario.id,
      fecha: new Date().toISOString(),
    });
    await this._auditoria_asignaciones.registrar('anular', 'asignaciones', asignacion.id, contexto, { cantidad_devuelta: pendiente });
    this.notificar_cambio_estado(asignacion.id);
    this._notificar_recurso(String(asignacion.recurso_id));
    // HU-052: cambio de estado de la asignación.
    await this._alertas.generar({
      tipo: 'asignacion_anulada',
      severidad: 'informativa',
      titulo: `Asignación anulada: ${pendiente} unidades vuelven al inventario`,
      mensaje: `Responsable: ${String(asignacion.responsable ?? '')}.`,
      entidad: 'asignaciones',
      entidad_id: asignacion.id,
      roles_destinatarios: ROLES_OPERATIVOS,
      responsable: this._responsable(contexto),
      clave_deduplicacion: `anulacion:${asignacion.id}`,
    });
  }
}
