import type { CondicionCampo, IRepositorioEntidad, Registro } from '../../../dominio/contratos/repositorio';
import type { IPublicadorEventos } from '../../../dominio/contratos/servicios_externos';
import { ErrorConflicto, ErrorValidacion } from '../../../dominio/errores';
import { calcular_disponibilidad, clave_recurso } from '../../../dominio/reglas/recursos_y_fondos';
import { ESQUEMA_MOVIMIENTO_RECURSO, ESQUEMA_RECURSO_CREACION, ESQUEMA_RECURSO_EDICION } from '../../../dominio/validacion/esquemas';
import { validar_datos } from '../../../dominio/validacion/validador';
import type { ContextoSolicitud, ParametrosConsulta, RespuestaListado } from '../../dto/contexto';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import { type IGeneradorAlertas } from '../../puertos/alertas';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';
import { alertar_si_insuficiente } from './alertas_inventario';
import type { ResultadoMovimiento } from './ServicioAsignaciones';

/** Recursos materiales (RF17, RF20, RF21). Las existencias sólo cambian mediante movimientos atómicos. */
/**
 * EP-09 / HU-034: el recurso se ubica en un centro de acopio ACTIVO (sus datos de ubicación salen del
 * centro) o, si no hay centro, en una bodega escrita a mano con departamento y municipio.
 */
async function ubicar_en_centro(centros: IRepositorioEntidad, datos: Record<string, unknown>, existente: Registro | null): Promise<Record<string, unknown>> {
  if (datos.centro_acopio_id) {
    const centro = await centros.obtener(String(datos.centro_acopio_id));
    if (!centro) throw new ErrorValidacion({ centro_acopio_id: 'El centro de acopio no existe.' });
    const cambia = !existente || String(existente.centro_acopio_id ?? '') !== centro.id;
    if (cambia && centro.estado !== 'activo') {
      throw new ErrorValidacion({ centro_acopio_id: 'El centro de acopio está inactivo: elige un centro activo.' });
    }
    return { ...datos, centro_acopio_id: centro.id, ubicacion_almacen: centro.nombre, departamento: centro.departamento, municipio: centro.municipio };
  }
  const errores: Record<string, string> = {};
  if (!String(datos.ubicacion_almacen ?? '').trim()) errores.ubicacion_almacen = 'Elige un centro de acopio o escribe la bodega.';
  if (!String(datos.departamento ?? '').trim()) errores.departamento = 'Indica el departamento.';
  if (!String(datos.municipio ?? '').trim()) errores.municipio = 'Indica el municipio.';
  if (Object.keys(errores).length > 0) throw new ErrorValidacion(errores);
  return { ...datos, centro_acopio_id: null };
}

export class ServicioRecursos extends ServicioEntidad {
  private readonly _movimientos: IRepositorioEntidad;
  private readonly _centros: IRepositorioEntidad;
  private readonly _alertas: IGeneradorAlertas;
  private readonly _auditoria_recursos: IRegistroAuditoria;

  constructor(repositorios: RepositoriosAplicacion, auditoria: IRegistroAuditoria, publicador: IPublicadorEventos, alertas: IGeneradorAlertas) {
    super(
      {
        entidad: 'recursos',
        nombre: 'El recurso',
        repositorio: repositorios.recursos,
        esquema_creacion: ESQUEMA_RECURSO_CREACION,
        esquema_edicion: ESQUEMA_RECURSO_EDICION,
        // EP-09 / HU-033: el inventario lo consultan el funcionario y el administrador.
        permiso_lectura: 'gestionar_recursos_y_fondos',
        permiso_escritura: 'gestionar_recursos_y_fondos',
        campos_busqueda: ['descripcion', 'tipo', 'organizacion_responsable', 'ubicacion_almacen', 'municipio'],
        filtros: {
          tipo: 'tipo',
          estado: 'estado',
          organizacion_responsable: 'organizacion_responsable',
          departamento: 'departamento',
          municipio: 'municipio',
          ubicacion_almacen: 'ubicacion_almacen',
          catastrofe_id: 'catastrofe_id',
        },
        ordenes: ['descripcion', 'cantidad_disponible', 'cantidad_asignada', 'tipo', 'creado_en'],
        orden_predeterminado: { campo: 'descripcion', direccion: 'asc' },
        relaciones: [
          { campo: 'catastrofe_id', repositorio: repositorios.emergencias, nombre: 'La emergencia' },
          { campo: 'centro_acopio_id', repositorio: repositorios.centros, nombre: 'El centro de acopio' },
        ],
        dependencias_eliminacion: [
          { repositorio: repositorios.asignaciones, campo: 'recurso_id', descripcion: 'asignaciones' },
          { repositorio: repositorios.movimientos_recursos, campo: 'recurso_id', descripcion: 'movimientos registrados (se conservan por trazabilidad; puedes inactivarlo)' },
        ],
        aplicar_reglas: async (datos, existente) => {
          const resultado = await ubicar_en_centro(repositorios.centros, datos, existente);
          return existente ? resultado : { ...resultado, cantidad_asignada: 0, cantidad_entregada: 0 };
        },
        enriquecer: (registro) => ({
          ...registro,
          disponibilidad: calcular_disponibilidad(Number(registro.cantidad_disponible ?? 0), registro.cantidad_minima as number | null),
          cantidad_total: Number(registro.cantidad_disponible ?? 0) + Number(registro.cantidad_asignada ?? 0),
        }),
      },
      auditoria,
      publicador,
    );
    this._movimientos = repositorios.movimientos_recursos;
    this._centros = repositorios.centros;
    this._alertas = alertas;
    this._auditoria_recursos = auditoria;
    this.definicion.despues_de_guardar = async (registro, _accion, contexto) =>
      alertar_si_insuficiente(alertas, registro, `${contexto.usuario.nombre} ${contexto.usuario.apellido}`);
  }

  /**
   * HU-032: si el recurso ya existe (mismo tipo, descripción, unidad y lugar), se suma la cantidad al
   * existente en lugar de crear un duplicado. La cantidad inicial queda como primer movimiento de ingreso.
   */
  override async crear(entrada: unknown, contexto: ContextoSolicitud): Promise<Registro> {
    this.exigir_permiso(contexto, 'crear_registros_operativos');
    this.exigir_permiso(contexto, this.definicion.permiso_escritura);
    const validacion = validar_datos(entrada, this.definicion.esquema_creacion);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const datos = await ubicar_en_centro(this._centros, { ...validacion.datos }, null);
    const cantidad = Number(datos.cantidad_disponible ?? 0);
    const clave = clave_recurso(datos);
    const candidatos = await this.definicion.repositorio.listar_todos(
      [
        { campo: 'tipo', operador: 'igual', valor: datos.tipo },
        { campo: 'estado', operador: 'igual', valor: 'activo' },
      ],
      5000,
    );
    const existente = candidatos.find((registro) => clave_recurso(registro) === clave);
    if (existente) {
      const sumado = cantidad > 0 ? await this._ingresar(existente, cantidad, 'Registro repetido: la cantidad se sumó al recurso existente.', contexto, true) : existente;
      if (sumado !== existente) await alertar_si_insuficiente(this._alertas, sumado, `${contexto.usuario.nombre} ${contexto.usuario.apellido}`);
      return {
        ...this.presentar(sumado, contexto),
        mensaje_resultado: `El recurso ya estaba registrado: se sumaron ${cantidad} ${String(existente.unidad)} al existente (ahora hay ${Number(sumado.cantidad_disponible ?? 0)} disponibles).`,
      };
    }
    const creado = await super.crear(validacion.datos, contexto);
    if (cantidad > 0) await this._ingresar(creado, cantidad, 'Existencias iniciales.', contexto, false);
    return creado;
  }

  /** Suma existencias con su movimiento de ingreso (queda en el historial del recurso). */
  private async _ingresar(recurso: Registro, cantidad: number, motivo: string, contexto: ContextoSolicitud, sumar: boolean): Promise<Registro> {
    const actualizado = sumar ? await this.definicion.repositorio.actualizar_si(recurso.id, [], { incrementar: { cantidad_disponible: cantidad } }) : recurso;
    if (!actualizado) throw new ErrorConflicto('No fue posible actualizar la cantidad del recurso.');
    await this._movimientos.crear({
      recurso_id: recurso.id,
      tipo: 'ingreso',
      cantidad,
      motivo,
      estado: 'confirmado',
      responsable_id: contexto.usuario.id,
      fecha: new Date().toISOString(),
    });
    await this._auditoria_recursos.registrar('movimiento_ingreso', 'recursos', recurso.id, contexto, { cantidad });
    this.notificar_cambio_estado(recurso.id);
    return actualizado;
  }

  /** La disponibilidad es un valor calculado: se filtra después de consultar (RF21). */
  override async listar(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<RespuestaListado> {
    const disponibilidad = typeof parametros.disponibilidad === 'string' ? parametros.disponibilidad : '';
    if (!['disponible', 'insuficiente', 'agotado'].includes(disponibilidad)) return super.listar(parametros, contexto);
    this.exigir_permiso(contexto, this.definicion.permiso_lectura);
    const consulta = this.construir_consulta(parametros);
    const todos = (await this.definicion.repositorio.listar({ ...consulta, pagina: 1, limite: 5000 }))
      .elementos.map((registro) => this.presentar(registro, contexto))
      .filter((registro) => registro.disponibilidad === disponibilidad);
    const inicio = (consulta.pagina - 1) * consulta.limite;
    return {
      elementos: todos.slice(inicio, inicio + consulta.limite),
      total: todos.length,
      pagina: consulta.pagina,
      limite: consulta.limite,
      total_paginas: Math.max(1, Math.ceil(todos.length / consulta.limite)),
    };
  }

  /** Ingreso de existencias o agotamiento (baja). Idempotente por clave_idempotencia. */
  async registrar_movimiento(id: string, entrada: unknown, contexto: ContextoSolicitud): Promise<ResultadoMovimiento> {
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const validacion = validar_datos(entrada, ESQUEMA_MOVIMIENTO_RECURSO);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const { tipo, cantidad, motivo, clave_idempotencia } = validacion.datos as { tipo: 'ingreso' | 'agotamiento'; cantidad: number; motivo: string; clave_idempotencia: string };
    const recurso = await this.obtener_registro(id);

    const previo = await this._movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave_idempotencia }]);
    if (previo) return { movimiento: previo, recurso: this.presentar(recurso, contexto), es_repeticion: true };

    let movimiento: Registro;
    try {
      movimiento = await this._movimientos.crear({
        recurso_id: recurso.id,
        tipo,
        cantidad,
        motivo,
        estado: 'procesando',
        clave_idempotencia,
        responsable_id: contexto.usuario.id,
        fecha: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof ErrorConflicto) {
        const repetido = await this._movimientos.buscar_uno([{ campo: 'clave_idempotencia', operador: 'igual', valor: clave_idempotencia }]);
        if (repetido) return { movimiento: repetido, recurso: this.presentar(recurso, contexto), es_repeticion: true };
      }
      throw error;
    }

    const condiciones: CondicionCampo[] = [{ campo: 'estado', operador: 'igual', valor: 'activo' }];
    if (tipo === 'agotamiento') condiciones.push({ campo: 'cantidad_disponible', operador: 'mayor_igual', valor: cantidad });
    const actualizado = await this.definicion.repositorio.actualizar_si(recurso.id, condiciones, {
      incrementar: { cantidad_disponible: tipo === 'ingreso' ? cantidad : -cantidad },
    });
    if (!actualizado) {
      await this._movimientos.eliminar(movimiento.id);
      const actual = await this.obtener_registro(recurso.id);
      if (actual.estado !== 'activo') throw new ErrorConflicto('El recurso está inactivo: actívalo antes de registrar movimientos.');
      throw new ErrorConflicto(`Existencias insuficientes: solicitado ${cantidad}, disponible ${actual.cantidad_disponible}.`);
    }
    const confirmado = (await this._movimientos.actualizar(movimiento.id, { estado: 'confirmado' })) ?? movimiento;
    await this._auditoria_recursos.registrar(`movimiento_${tipo}`, 'recursos', recurso.id, contexto, { cantidad });
    this.notificar_cambio_estado(recurso.id);
    await alertar_si_insuficiente(this._alertas, actualizado, `${contexto.usuario.nombre} ${contexto.usuario.apellido}`);
    return { movimiento: confirmado, recurso: this.presentar(actualizado, contexto), es_repeticion: false };
  }

  async listar_movimientos(id: string, contexto: ContextoSolicitud): Promise<Registro[]> {
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const recurso = await this.obtener_registro(id);
    return this._movimientos.listar_todos(
      [
        { campo: 'recurso_id', operador: 'igual', valor: recurso.id },
        { campo: 'estado', operador: 'igual', valor: 'confirmado' },
      ],
      500,
    );
  }
}
