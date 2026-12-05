import type { IPublicadorEventos } from '../../dominio/contratos/servicios_externos';
import type { IRepositorioEntidad, Registro } from '../../dominio/contratos/repositorio';
import { ErrorAplicacion, ErrorSinPermiso, ErrorValidacion } from '../../dominio/errores';
import { MONEDA, ROLES } from '../../dominio/reglas/catalogos';
import { tiene_permiso } from '../../dominio/reglas/permisos';
import type { CriteriosPrioridadZona } from '../../dominio/reglas/prioridad_zona';
import { ESQUEMA_CONFIGURACION_SISTEMA } from '../../dominio/validacion/esquemas';
import { validar_datos } from '../../dominio/validacion/validador';
import type { ContextoSolicitud } from '../dto/contexto';
import type { ServicioAuditoria } from './ServicioAuditoria';

const CLAVE_GENERAL = 'general';

export interface ConfiguracionSistema {
  id: string;
  institucion: string;
  descripcion_equipo: string;
  integrantes_equipo: string[];
  tecnologias: string;
  arquitectura: string;
  idioma: string;
  zona_horaria: string;
  porcentaje_afectacion_agravante: number;
  personas_afectadas_agravante: number;
  horas_limite_sin_atencion: number;
  /** Los montos se guardan como pesos colombianos enteros: la moneda es una regla del dominio, no un ajuste. */
  moneda: string;
  actualizado_en: string | null;
}

/** Parámetros operativos que otros servicios consultan (prioridad de zonas, alertas de zonas desatendidas). */
export interface IParametrosOperativos {
  criterios_prioridad(): Promise<CriteriosPrioridadZona>;
  horas_limite_sin_atencion(): Promise<number>;
}

function es_zona_horaria_valida(zona: string): boolean {
  try {
    new Intl.DateTimeFormat('es', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

function es_idioma_valido(idioma: string): boolean {
  try {
    return Intl.getCanonicalLocales(idioma).length === 1;
  } catch {
    return false;
  }
}

function a_configuracion(registro: Registro): ConfiguracionSistema {
  return {
    id: registro.id,
    institucion: String(registro.institucion ?? ''),
    descripcion_equipo: String(registro.descripcion_equipo ?? ''),
    integrantes_equipo: Array.isArray(registro.integrantes_equipo) ? registro.integrantes_equipo.map(String) : [],
    tecnologias: String(registro.tecnologias ?? ''),
    arquitectura: String(registro.arquitectura ?? ''),
    idioma: String(registro.idioma ?? ''),
    zona_horaria: String(registro.zona_horaria ?? ''),
    porcentaje_afectacion_agravante: Number(registro.porcentaje_afectacion_agravante),
    personas_afectadas_agravante: Number(registro.personas_afectadas_agravante),
    horas_limite_sin_atencion: Number(registro.horas_limite_sin_atencion),
    moneda: MONEDA,
    actualizado_en: (registro.actualizado_en as string | null) ?? null,
  };
}

/**
 * Configuración del sistema (colección "Configuracion_sistema", documento "general"):
 * equipo e institución, idioma y zona horaria de la interfaz y parámetros operativos.
 * La leen todos los roles; sólo el administrador la modifica.
 */
export class ServicioConfiguracionSistema implements IParametrosOperativos {
  private readonly _repositorio: IRepositorioEntidad;
  private readonly _auditoria: ServicioAuditoria;
  private readonly _publicador: IPublicadorEventos;
  private _vigente: ConfiguracionSistema | null = null;

  constructor(repositorio: IRepositorioEntidad, auditoria: ServicioAuditoria, publicador: IPublicadorEventos) {
    this._repositorio = repositorio;
    this._auditoria = auditoria;
    this._publicador = publicador;
  }

  /** Crea el documento con los valores iniciales sólo si todavía no existe. */
  async sembrar(inicial: Record<string, unknown>): Promise<boolean> {
    if (await this._repositorio.buscar_uno([{ campo: 'clave', operador: 'igual', valor: CLAVE_GENERAL }])) return false;
    try {
      await this._repositorio.crear({ ...inicial, clave: CLAVE_GENERAL });
      return true;
    } catch (error) {
      // Otra instancia pudo crearlo al mismo tiempo (índice único por clave).
      if (error instanceof ErrorAplicacion && error.codigo === 'CONFLICTO') return false;
      throw error;
    }
  }

  /** Configuración vigente (se guarda en memoria y se renueva al modificarla o con recargar()). */
  async vigente(): Promise<ConfiguracionSistema> {
    if (this._vigente) return this._vigente;
    const registro = await this._repositorio.buscar_uno([{ campo: 'clave', operador: 'igual', valor: CLAVE_GENERAL }]);
    if (!registro) {
      throw new ErrorAplicacion('INTERNO', 'La configuración del sistema no existe en la base de datos. Reinicia el servidor para sembrarla.');
    }
    this._vigente = a_configuracion(registro);
    return this._vigente;
  }

  /** Descarta la copia en memoria (p. ej. si otra instancia del servidor la modificó). */
  recargar(): void {
    this._vigente = null;
  }

  async obtener(contexto: ContextoSolicitud): Promise<ConfiguracionSistema> {
    if (!tiene_permiso(contexto.usuario.rol, 'consultar_informacion_operativa')) throw new ErrorSinPermiso();
    return this.vigente();
  }

  async actualizar(entrada: unknown, contexto: ContextoSolicitud): Promise<ConfiguracionSistema> {
    if (!tiene_permiso(contexto.usuario.rol, 'administrar_configuracion')) throw new ErrorSinPermiso();
    const validacion = validar_datos(entrada, ESQUEMA_CONFIGURACION_SISTEMA, { parcial: true });
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const cambios = validacion.datos;
    if (Object.keys(cambios).length === 0) throw new ErrorValidacion({ general: 'No se enviaron cambios.' });
    const errores: Record<string, string> = {};
    if (typeof cambios.zona_horaria === 'string' && !es_zona_horaria_valida(cambios.zona_horaria)) {
      errores.zona_horaria = 'Usa un nombre de zona horaria IANA, por ejemplo «America/Bogota».';
    }
    if (typeof cambios.idioma === 'string' && !es_idioma_valido(cambios.idioma)) {
      errores.idioma = 'Usa un código regional válido, por ejemplo «es-CO».';
    }
    if (Array.isArray(cambios.integrantes_equipo) && cambios.integrantes_equipo.length === 0) {
      errores.integrantes_equipo = 'Indica al menos un integrante.';
    }
    if (Object.keys(errores).length > 0) throw new ErrorValidacion(errores);
    const actual = await this.vigente();
    const actualizado = await this._repositorio.actualizar(actual.id, cambios);
    if (!actualizado) throw new ErrorAplicacion('INTERNO', 'La configuración del sistema no existe en la base de datos.');
    this._vigente = a_configuracion(actualizado);
    await this._auditoria.registrar('actualizar', 'configuracion', actual.id, contexto, { campos: Object.keys(cambios) });
    this._publicador.publicar({ tipo: 'datos_actualizados', entidad: 'configuracion', accion: 'actualizado', identificador: actual.id, roles: ROLES });
    return this._vigente;
  }

  async criterios_prioridad(): Promise<CriteriosPrioridadZona> {
    const configuracion = await this.vigente();
    return {
      porcentaje_afectacion_agravante: configuracion.porcentaje_afectacion_agravante,
      personas_afectadas_agravante: configuracion.personas_afectadas_agravante,
    };
  }

  async horas_limite_sin_atencion(): Promise<number> {
    return (await this.vigente()).horas_limite_sin_atencion;
  }
}
