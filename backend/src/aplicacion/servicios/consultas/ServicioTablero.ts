import type { FiltroTablero, IndicadoresTablero, SerieMensual } from '../../../dominio/contratos/estadisticas';
import { ErrorValidacion } from '../../../dominio/errores';
import type { ContextoSolicitud, ParametrosConsulta } from '../../dto/contexto';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { CacheConsultas } from '../comun/CacheConsultas';
import { exigir_consulta, texto_parametro } from './utilidades_consulta';

/** Dashboard (sección 16): indicadores calculados en MongoDB, con filtros permitidos. */
export class ServicioTablero {
  private readonly _repositorios: RepositoriosAplicacion;
  private readonly _cache: CacheConsultas;

  constructor(repositorios: RepositoriosAplicacion, cache: CacheConsultas) {
    this._repositorios = repositorios;
    this._cache = cache;
  }

  leer_filtro(parametros: ParametrosConsulta): FiltroTablero {
    const filtro: FiltroTablero = {
      departamento: texto_parametro(parametros, 'departamento'),
      municipio: texto_parametro(parametros, 'municipio'),
      tipo: texto_parametro(parametros, 'tipo'),
      nivel_emergencia: texto_parametro(parametros, 'nivel_emergencia'),
      estado: texto_parametro(parametros, 'estado'),
      desde: texto_parametro(parametros, 'desde'),
      hasta: texto_parametro(parametros, 'hasta'),
    };
    for (const campo of ['desde', 'hasta'] as const) {
      if (filtro[campo] && Number.isNaN(new Date(String(filtro[campo])).getTime())) {
        throw new ErrorValidacion({ [campo]: 'La fecha del filtro no es válida.' });
      }
    }
    if (filtro.hasta && /^\d{4}-\d{2}-\d{2}$/.test(filtro.hasta)) filtro.hasta = `${filtro.hasta}T23:59:59.999Z`;
    return filtro;
  }

  async indicadores(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<IndicadoresTablero & { generado_en: string }> {
    exigir_consulta(contexto);
    const filtro = this.leer_filtro(parametros);
    // Los indicadores son agregados (sin datos personales) e iguales para todos los roles: se comparten en caché.
    return this._cache.obtener(`tablero:${JSON.stringify(filtro)}`, async () => ({
      ...(await this._repositorios.estadisticas.obtener_indicadores(filtro)),
      generado_en: new Date().toISOString(),
    }));
  }

  async serie_mensual(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<SerieMensual> {
    exigir_consulta(contexto);
    const anio = Number(texto_parametro(parametros, 'anio') ?? new Date().getUTCFullYear());
    if (!Number.isInteger(anio) || anio < 1990 || anio > 2200) throw new ErrorValidacion({ anio: 'El año no es válido.' });
    const filtro = this.leer_filtro(parametros);
    return this._cache.obtener(`serie:${anio}:${JSON.stringify(filtro)}`, () => this._repositorios.estadisticas.obtener_serie_mensual(anio, filtro));
  }

  /** Años con emergencias registradas (selector de año del dashboard). */
  async anios_disponibles(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<number[]> {
    exigir_consulta(contexto);
    const filtro = this.leer_filtro(parametros);
    return this._cache.obtener(`anios:${JSON.stringify(filtro)}`, () => this._repositorios.estadisticas.obtener_anios_con_emergencias(filtro));
  }
}
