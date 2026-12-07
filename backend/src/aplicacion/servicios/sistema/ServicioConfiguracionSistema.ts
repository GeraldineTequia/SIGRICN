import type { IRepositorioEntidad, Registro } from '../../../dominio/contratos/repositorio';
import { ErrorAplicacion, ErrorSinPermiso } from '../../../dominio/errores';
import { MONEDA } from '../../../dominio/reglas/catalogos';
import { tiene_permiso } from '../../../dominio/reglas/permisos';
import type { CriteriosPrioridadZona } from '../../../dominio/reglas/prioridad_zona';
import type { ContextoSolicitud } from '../../dto/contexto';
import type { IParametrosOperativos } from '../../puertos/integraciones';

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
 * La leen todos los roles; su única fuente es MongoDB (no se edita desde la aplicación).
 */
export class ServicioConfiguracionSistema implements IParametrosOperativos {
  private readonly _repositorio: IRepositorioEntidad;
  private _vigente: ConfiguracionSistema | null = null;

  constructor(repositorio: IRepositorioEntidad) {
    this._repositorio = repositorio;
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

  /** Configuración vigente (se guarda en memoria y se renueva con recargar()). */
  async vigente(): Promise<ConfiguracionSistema> {
    if (this._vigente) return this._vigente;
    const registro = await this._repositorio.buscar_uno([{ campo: 'clave', operador: 'igual', valor: CLAVE_GENERAL }]);
    if (!registro) {
      throw new ErrorAplicacion('INTERNO', 'La configuración del sistema no existe en la base de datos. Reinicia el servidor para sembrarla.');
    }
    this._vigente = a_configuracion(registro);
    return this._vigente;
  }

  /** Descarta la copia en memoria (p. ej. si se modificó directamente en la base de datos). */
  recargar(): void {
    this._vigente = null;
  }

  async obtener(contexto: ContextoSolicitud): Promise<ConfiguracionSistema> {
    if (!tiene_permiso(contexto.usuario.rol, 'consultar_informacion_operativa')) throw new ErrorSinPermiso();
    return this.vigente();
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
