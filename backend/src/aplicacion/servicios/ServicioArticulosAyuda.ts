import type { CondicionCampo, IRepositorioEntidad } from '../../dominio/contratos/repositorio';
import type { IPublicadorEventos } from '../../dominio/contratos/servicios_externos';
import { tiene_permiso } from '../../dominio/reglas/permisos';
import { ESQUEMA_ARTICULO_AYUDA } from '../../dominio/validacion/esquemas';
import type { ContextoSolicitud, ParametrosConsulta, RespuestaListado } from '../dto/contexto';
import type { RepositoriosAplicacion } from '../dto/repositorios';
import type { ServicioAuditoria } from './ServicioAuditoria';
import { ServicioEntidad } from './ServicioEntidad';

/**
 * Artículos del centro de ayuda (colección "Articulos_ayuda").
 * Todos los roles consultan los publicados (con búsqueda en la base); el administrador los mantiene
 * y ve también los no publicados.
 */
export class ServicioArticulosAyuda extends ServicioEntidad {
  private readonly _repositorio: IRepositorioEntidad;

  constructor(repositorios: RepositoriosAplicacion, auditoria: ServicioAuditoria, publicador: IPublicadorEventos) {
    super(
      {
        entidad: 'articulos_ayuda',
        nombre: 'El artículo de ayuda',
        repositorio: repositorios.articulos_ayuda,
        esquema_creacion: ESQUEMA_ARTICULO_AYUDA,
        esquema_edicion: ESQUEMA_ARTICULO_AYUDA,
        permiso_lectura: 'consultar_informacion_operativa',
        permiso_escritura: 'administrar_configuracion',
        campos_busqueda: ['titulo', 'contenido'],
        filtros: {},
        ordenes: ['orden', 'titulo'],
        orden_predeterminado: { campo: 'orden', direccion: 'asc' },
        aplicar_reglas: async (datos, existente) => {
          if (existente) return datos;
          const ultimo = await repositorios.articulos_ayuda.listar({ condiciones: [], pagina: 1, limite: 1, orden: { campo: 'orden', direccion: 'desc' } });
          return { ...datos, activo: datos.activo ?? true, orden: datos.orden ?? Number(ultimo.elementos[0]?.orden ?? 0) + 10 };
        },
      },
      auditoria,
      publicador,
    );
    this._repositorio = repositorios.articulos_ayuda;
  }

  override async listar(parametros: ParametrosConsulta, contexto: ContextoSolicitud, condiciones_extra: CondicionCampo[] = []): Promise<RespuestaListado> {
    const solo_publicados: CondicionCampo[] = tiene_permiso(contexto.usuario.rol, 'administrar_configuracion') ? [] : [{ campo: 'activo', operador: 'igual', valor: true }];
    return super.listar(parametros, contexto, [...condiciones_extra, ...solo_publicados]);
  }

  /** Inserta los artículos iniciales sólo si la colección está vacía. */
  async sembrar(articulos: { titulo: string; contenido: string }[]): Promise<number> {
    if ((await this._repositorio.contar([])) > 0) return 0;
    for (const [indice, articulo] of articulos.entries()) {
      await this._repositorio.crear({ ...articulo, orden: (indice + 1) * 10, activo: true });
    }
    return articulos.length;
  }
}
