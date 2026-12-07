import type { CondicionCampo, Registro } from '../../../dominio/contratos/repositorio';
import { interpretar_estado_atencion } from '../../../dominio/estados/estados_atencion_zona';
import { interpretar_estado_almacenado } from '../../../dominio/estados/EstadosEmergencia';
import { tiene_permiso } from '../../../dominio/reglas/permisos';
import type { ContextoSolicitud, ParametrosConsulta } from '../../dto/contexto';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { CacheConsultas } from '../comun/CacheConsultas';
import { exigir_consulta, texto_parametro } from './utilidades_consulta';

export interface ElementoMapa {
  capa: 'emergencias' | 'zonas' | 'centros';
  id: string;
  titulo: string;
  direccion: string;
  departamento: string;
  municipio: string;
  estado: string;
  nivel: string | null;
  estado_ubicacion: string;
  precision: string | null;
  /** Coordenadas internas, sólo para dibujar; nunca se muestran ni se piden al usuario. */
  punto: { latitud: number; longitud: number } | null;
  detalle: Record<string, unknown>;
  geometria: unknown;
}

const LIMITE_POR_CAPA = 2000;

/** Mapa general (RF11): emergencias, zonas y centros reales, con filtros sincronizados. */
export class ServicioMapa {
  private readonly _repositorios: RepositoriosAplicacion;
  private readonly _cache: CacheConsultas;

  constructor(repositorios: RepositoriosAplicacion, cache: CacheConsultas) {
    this._repositorios = repositorios;
    this._cache = cache;
  }

  async consultar(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<{ elementos: ElementoMapa[]; pendientes_ubicacion: number }> {
    exigir_consulta(contexto);
    const claves = ['capas', 'departamento', 'municipio', 'nivel', 'estado', 'catastrofe_id'].map((nombre) => texto_parametro(parametros, nombre) ?? '');
    // HU-035: la caché se separa según si quien consulta puede ver centros inactivos.
    const ve_inactivos = tiene_permiso(contexto.usuario.rol, 'gestionar_centros_acopio');
    return this._cache.obtener(`mapa:${ve_inactivos ? 'gestion' : 'publico'}:${claves.join('|')}`, () => this._calcular(parametros, ve_inactivos));
  }

  private async _calcular(parametros: ParametrosConsulta, ve_inactivos: boolean): Promise<{ elementos: ElementoMapa[]; pendientes_ubicacion: number }> {
    const capas_solicitadas = (texto_parametro(parametros, 'capas') ?? 'emergencias,zonas,centros').split(',');
    const capas = ['emergencias', 'zonas', 'centros'].filter((capa) => capas_solicitadas.includes(capa));
    const departamento = texto_parametro(parametros, 'departamento');
    const municipio = texto_parametro(parametros, 'municipio');
    const nivel = texto_parametro(parametros, 'nivel');
    const estado = texto_parametro(parametros, 'estado');
    const catastrofe_id = texto_parametro(parametros, 'catastrofe_id');
    const comunes: CondicionCampo[] = [];
    if (departamento) comunes.push({ campo: 'departamento', operador: 'igual', valor: departamento });
    if (municipio) comunes.push({ campo: 'municipio', operador: 'igual', valor: municipio });

    const elementos: ElementoMapa[] = [];
    if (capas.includes('emergencias')) {
      const condiciones = [...comunes];
      if (nivel) condiciones.push({ campo: 'nivel_emergencia', operador: 'igual', valor: nivel });
      if (estado) condiciones.push({ campo: 'estado', operador: 'igual', valor: estado });
      const emergencias = await this._repositorios.emergencias.listar_todos(condiciones, LIMITE_POR_CAPA);
      elementos.push(
        ...emergencias
          .filter((emergencia) => !catastrofe_id || emergencia.id === catastrofe_id)
          .map((emergencia) => this._elemento('emergencias', emergencia, {
            titulo: String(emergencia.titulo ?? ''),
            direccion: String(emergencia.direccion_referencia ?? ''),
            estado: interpretar_estado_almacenado(emergencia.estado) ?? String(emergencia.estado ?? ''),
            nivel: String(emergencia.nivel_emergencia ?? ''),
            detalle: { tipo: emergencia.tipo, magnitud: emergencia.magnitud, fecha_inicio: emergencia.fecha_inicio },
          })),
      );
    }
    if (capas.includes('zonas')) {
      const condiciones = [...comunes];
      if (nivel) condiciones.push({ campo: 'nivel_afectacion', operador: 'igual', valor: nivel });
      if (catastrofe_id) condiciones.push({ campo: 'catastrofe_id', operador: 'igual', valor: catastrofe_id });
      const zonas = (await this._repositorios.zonas.listar_todos(condiciones, LIMITE_POR_CAPA)).filter(
        (zona) => !estado || zona.estado === estado || interpretar_estado_atencion(zona.estado_atencion) === estado,
      );
      const necesidades = zonas.length
        ? await this._repositorios.necesidades.listar_todos(
            // Todas las necesidades: la ficha distingue "sin necesidades registradas" de "ninguna pendiente" (HU-021).
            [{ campo: 'zona_id', operador: 'en', valor: zonas.map((zona) => zona.id) }],
            5000,
          )
        : [];
      elementos.push(
        ...zonas.map((zona) =>
          this._elemento('zonas', zona, {
            titulo: `${zona.barrio || zona.direccion} · ${zona.municipio}`,
            direccion: String(zona.direccion ?? ''),
            estado: interpretar_estado_atencion(zona.estado_atencion),
            nivel: String(zona.nivel_afectacion ?? ''),
            detalle: {
              porcentaje_afectacion: zona.porcentaje_afectacion,
              prioridad: zona.prioridad,
              catastrofe_id: zona.catastrofe_id,
              total_necesidades: necesidades.filter((necesidad) => necesidad.zona_id === zona.id).length,
              necesidades_pendientes: necesidades
                .filter((necesidad) => necesidad.zona_id === zona.id && ['pendiente', 'en_proceso'].includes(String(necesidad.estado)))
                .map((necesidad) => `${necesidad.tipo} (${necesidad.prioridad})`)
                .slice(0, 5),
            },
            geometria: zona.geometria_validada === true ? zona.geometria : null,
          }),
        ),
      );
    }
    if (capas.includes('centros') && !nivel && !catastrofe_id) {
      const condiciones = [...comunes];
      // HU-035: los centros inactivos sólo los ve quien administra los centros de acopio.
      if (!ve_inactivos) condiciones.push({ campo: 'estado', operador: 'igual', valor: 'activo' });
      else if (estado) condiciones.push({ campo: 'estado', operador: 'igual', valor: estado });
      const centros = await this._repositorios.centros.listar_todos(condiciones, LIMITE_POR_CAPA);
      elementos.push(
        ...centros.map((centro) =>
          this._elemento('centros', centro, {
            titulo: String(centro.nombre ?? ''),
            direccion: String(centro.direccion ?? ''),
            estado: String(centro.estado ?? ''),
            nivel: null,
            detalle: { horario: centro.horario, tipos_donacion: centro.tipos_donacion, telefono: centro.telefono },
          }),
        ),
      );
    }
    return { elementos, pendientes_ubicacion: elementos.filter((elemento) => elemento.estado_ubicacion !== 'confirmada').length };
  }

  private _elemento(
    capa: ElementoMapa['capa'],
    registro: Registro,
    datos: { titulo: string; direccion: string; estado: string; nivel: string | null; detalle: Record<string, unknown>; geometria?: unknown },
  ): ElementoMapa {
    const ubicacion = (registro.ubicacion ?? {}) as { estado?: string; punto?: ElementoMapa['punto']; precision?: string | null };
    const estado_ubicacion = ubicacion.estado ?? 'sin_ubicacion';
    return {
      capa,
      id: registro.id,
      titulo: datos.titulo,
      direccion: datos.direccion,
      departamento: String(registro.departamento ?? ''),
      municipio: String(registro.municipio ?? ''),
      estado: datos.estado,
      nivel: datos.nivel,
      estado_ubicacion,
      precision: ubicacion.precision ?? null,
      // Sólo las ubicaciones confirmadas se dibujan; las pendientes se listan sin marcador.
      punto: estado_ubicacion === 'confirmada' ? (ubicacion.punto ?? null) : null,
      detalle: datos.detalle,
      geometria: datos.geometria ?? null,
    };
  }
}
