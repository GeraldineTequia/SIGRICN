import type { IPublicadorEventos } from '../../../dominio/contratos/servicios_externos';
import type { Registro } from '../../../dominio/contratos/repositorio';
import { ErrorConflicto, ErrorValidacion } from '../../../dominio/errores';
import { ESQUEMA_ASIGNACION_RECURSO_HUMANO, ESQUEMA_RECURSO_HUMANO } from '../../../dominio/validacion/esquemas';
import { validar_datos } from '../../../dominio/validacion/validador';
import type { ContextoSolicitud } from '../../dto/contexto';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';
import type { IInicioAtencionEmergencia } from '../../puertos/integraciones';
import type { IInicioAtencionZona } from '../../puertos/integraciones';
import { exigir_emergencia_abierta, exigir_misma_emergencia } from '../comun/reglas_relaciones';

/** Recursos humanos: personas o equipos, su función, entidad, disponibilidad y asignación. */
export class ServicioRecursosHumanos extends ServicioEntidad {
  private readonly _repositorios: RepositoriosAplicacion;
  private readonly _auditoria_humanos: IRegistroAuditoria;

  private readonly _atencion_zonas: IInicioAtencionZona | null;
  private readonly _inicio_emergencia: IInicioAtencionEmergencia | null;

  constructor(
    repositorios: RepositoriosAplicacion,
    auditoria: IRegistroAuditoria,
    publicador: IPublicadorEventos,
    atencion_zonas: IInicioAtencionZona | null = null,
    inicio_emergencia: IInicioAtencionEmergencia | null = null,
  ) {
    super(
      {
        entidad: 'recursos_humanos',
        nombre: 'El recurso humano',
        repositorio: repositorios.recursos_humanos,
        esquema_creacion: ESQUEMA_RECURSO_HUMANO,
        esquema_edicion: ESQUEMA_RECURSO_HUMANO,
        // EP-09 / HU-033: el inventario lo consultan el funcionario y el administrador.
        permiso_lectura: 'gestionar_recursos_y_fondos',
        permiso_escritura: 'gestionar_recursos_y_fondos',
        campos_busqueda: ['nombre', 'entidad', 'funcion'],
        filtros: { funcion: 'funcion', entidad: 'entidad', disponibilidad: 'disponibilidad', catastrofe_id: 'catastrofe_id', zona_id: 'zona_id' },
        ordenes: ['nombre', 'funcion', 'disponibilidad'],
        orden_predeterminado: { campo: 'nombre', direccion: 'asc' },
        campos_restringidos: ['telefono_contacto'],
        aplicar_reglas: async (datos, existente) => {
          // Mientras está asignado, la disponibilidad sólo cambia al liberar la asignación.
          if (existente?.disponibilidad === 'asignado') return { ...datos, disponibilidad: 'asignado' };
          return { ...datos, catastrofe_id: null, zona_id: null };
        },
        antes_de_eliminar: async (registro) => {
          if (registro.disponibilidad === 'asignado') throw new ErrorConflicto('Libera la asignación del equipo antes de eliminarlo.');
        },
      },
      auditoria,
      publicador,
    );
    this._repositorios = repositorios;
    this._auditoria_humanos = auditoria;
    this._atencion_zonas = atencion_zonas;
    this._inicio_emergencia = inicio_emergencia;
  }

  async asignar(id: string, entrada: unknown, contexto: ContextoSolicitud): Promise<Registro> {
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const validacion = validar_datos(entrada, ESQUEMA_ASIGNACION_RECURSO_HUMANO);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    // EP-03: no se envían equipos a una emergencia finalizada.
    const emergencia = await exigir_emergencia_abierta(this._repositorios.emergencias, validacion.datos.catastrofe_id);
    const zona = await exigir_misma_emergencia(this._repositorios.zonas, validacion.datos.zona_id, emergencia.id, 'zona_id', 'La zona');
    const registro = await this.obtener_registro(id);
    // Atómico: un equipo disponible no puede asignarse a dos zonas por solicitudes simultáneas.
    const actualizado = await this.definicion.repositorio.actualizar_si(registro.id, [{ campo: 'disponibilidad', operador: 'igual', valor: 'disponible' }], {
      establecer: { disponibilidad: 'asignado', catastrofe_id: emergencia.id, zona_id: zona?.id ?? null },
    });
    if (!actualizado) throw new ErrorConflicto('El equipo no está disponible para asignarse.');
    // HU-010 / EP-05: enviar un equipo inicia la atención de la emergencia y de la zona.
    await this._inicio_emergencia?.iniciar_atencion_por_asignacion(emergencia.id, contexto);
    if (zona) await this._atencion_zonas?.iniciar_atencion_por_asignacion(zona.id, contexto);
    await this._auditoria_humanos.registrar('asignar', 'recursos_humanos', registro.id, contexto, { zona_id: zona?.id });
    this.notificar_cambio_estado(registro.id);
    return this.presentar(actualizado, contexto);
  }

  /** EP-03: al cerrar una emergencia, sus equipos quedan disponibles para otras emergencias. */
  async liberar_por_cierre(emergencia_id: string, contexto: ContextoSolicitud): Promise<number> {
    const asignados = await this.definicion.repositorio.listar_todos(
      [
        { campo: 'catastrofe_id', operador: 'igual', valor: emergencia_id },
        { campo: 'disponibilidad', operador: 'igual', valor: 'asignado' },
      ],
      1000,
    );
    for (const equipo of asignados) {
      const liberado = await this.definicion.repositorio.actualizar_si(equipo.id, [{ campo: 'disponibilidad', operador: 'igual', valor: 'asignado' }], {
        establecer: { disponibilidad: 'disponible', catastrofe_id: null, zona_id: null },
      });
      if (!liberado) continue;
      await this._auditoria_humanos.registrar('liberar', 'recursos_humanos', equipo.id, contexto, { motivo: 'cierre de la emergencia' });
      this.notificar_cambio_estado(equipo.id);
    }
    return asignados.length;
  }

  async liberar(id: string, contexto: ContextoSolicitud): Promise<Registro> {
    this.exigir_permiso(contexto, 'gestionar_recursos_y_fondos');
    const registro = await this.obtener_registro(id);
    const actualizado = await this.definicion.repositorio.actualizar_si(registro.id, [{ campo: 'disponibilidad', operador: 'igual', valor: 'asignado' }], {
      establecer: { disponibilidad: 'disponible', catastrofe_id: null, zona_id: null },
    });
    if (!actualizado) throw new ErrorConflicto('El equipo no tiene una asignación activa.');
    await this._auditoria_humanos.registrar('liberar', 'recursos_humanos', registro.id, contexto);
    this.notificar_cambio_estado(registro.id);
    return this.presentar(actualizado, contexto);
  }
}
