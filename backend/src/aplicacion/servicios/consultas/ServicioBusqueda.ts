import type { CondicionCampo, IRepositorioEntidad } from '../../../dominio/contratos/repositorio';
import { tiene_permiso } from '../../../dominio/reglas/permisos';
import type { ContextoSolicitud, ParametrosConsulta } from '../../dto/contexto';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import { exigir_consulta, texto_parametro } from './utilidades_consulta';

/** Búsqueda global de la barra superior y catálogos con valores reales de la base. */
export class ServicioBusqueda {
  private readonly _repositorios: RepositoriosAplicacion;

  constructor(repositorios: RepositoriosAplicacion) {
    this._repositorios = repositorios;
  }

  async buscar(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<{ tipo: string; id: string; titulo: string; subtitulo: string }[]> {
    exigir_consulta(contexto);
    const texto = texto_parametro(parametros, 'q');
    if (!texto || texto.length < 2) return [];
    const buscar_en = async (repositorio: IRepositorioEntidad, campos: string[], condiciones: CondicionCampo[] = []) =>
      (await repositorio.listar({ condiciones, busqueda: { texto, campos }, pagina: 1, limite: 5 })).elementos;
    const [emergencias, zonas, recursos, centros] = await Promise.all([
      buscar_en(this._repositorios.emergencias, ['titulo', 'municipio', 'tipo']),
      buscar_en(this._repositorios.zonas, ['direccion', 'barrio', 'municipio']),
      // El inventario sólo aparece para quien puede consultarlo (EP-09).
      tiene_permiso(contexto.usuario.rol, 'gestionar_recursos_y_fondos') ? buscar_en(this._repositorios.recursos, ['descripcion', 'tipo', 'ubicacion_almacen']) : Promise.resolve([]),
      buscar_en(
        this._repositorios.centros,
        ['nombre', 'municipio'],
        tiene_permiso(contexto.usuario.rol, 'gestionar_centros_acopio') ? [] : [{ campo: 'estado', operador: 'igual', valor: 'activo' }],
      ),
    ]);
    return [
      ...emergencias.map((registro) => ({ tipo: 'emergencias', id: registro.id, titulo: String(registro.titulo), subtitulo: `${registro.tipo} · ${registro.municipio}` })),
      ...zonas.map((registro) => ({ tipo: 'zonas', id: registro.id, titulo: String(registro.barrio || registro.direccion), subtitulo: `Zona · ${registro.municipio}` })),
      ...recursos.map((registro) => ({ tipo: 'recursos', id: registro.id, titulo: String(registro.descripcion), subtitulo: `Recurso · ${registro.ubicacion_almacen}` })),
      ...centros.map((registro) => ({ tipo: 'centros', id: registro.id, titulo: String(registro.nombre), subtitulo: `Centro · ${registro.municipio}` })),
    ];
  }

  /** Departamentos y municipios realmente registrados (no se inventan listas). */
  async ubicaciones(contexto: ContextoSolicitud): Promise<{ departamentos: string[]; municipios: { departamento: string; municipio: string }[] }> {
    exigir_consulta(contexto);
    const repositorios = [this._repositorios.emergencias, this._repositorios.zonas, this._repositorios.centros];
    const pares = new Map<string, { departamento: string; municipio: string }>();
    for (const repositorio of repositorios) {
      const registros = await repositorio.listar_todos([], 5000);
      for (const registro of registros) {
        const departamento = String(registro.departamento ?? '').trim();
        const municipio = String(registro.municipio ?? '').trim();
        if (departamento && municipio) pares.set(`${departamento}|${municipio}`, { departamento, municipio });
      }
    }
    const municipios = [...pares.values()].sort((primero, segundo) => primero.municipio.localeCompare(segundo.municipio, 'es'));
    const departamentos = [...new Set(municipios.map((par) => par.departamento))].sort((primero, segundo) => primero.localeCompare(segundo, 'es'));
    return { departamentos, municipios };
  }
}
