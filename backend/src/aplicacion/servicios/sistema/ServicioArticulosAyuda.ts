import type { CondicionCampo, IRepositorioEntidad } from '../../../dominio/contratos/repositorio';
import { ErrorSinPermiso } from '../../../dominio/errores';
import { tiene_permiso } from '../../../dominio/reglas/permisos';
import type { ContextoSolicitud, ParametrosConsulta, RespuestaListado } from '../../dto/contexto';

const LIMITE_MAXIMO = 100;

/**
 * Artículos del centro de ayuda (colección "Articulos_ayuda"). Todos los roles consultan los
 * publicados, con búsqueda en la base. No se editan desde la aplicación.
 */
export class ServicioArticulosAyuda {
  private readonly _repositorio: IRepositorioEntidad;

  constructor(repositorio: IRepositorioEntidad) {
    this._repositorio = repositorio;
  }

  async listar(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<RespuestaListado> {
    if (!tiene_permiso(contexto.usuario.rol, 'consultar_informacion_operativa')) throw new ErrorSinPermiso();
    const texto = typeof parametros.busqueda === 'string' ? parametros.busqueda.trim().slice(0, 120) : '';
    const limite = Math.min(LIMITE_MAXIMO, Math.max(1, Math.floor(Number(parametros.limite ?? 10)) || 10));
    const pagina = Math.max(1, Math.floor(Number(parametros.pagina ?? 1)) || 1);
    const condiciones: CondicionCampo[] = [{ campo: 'activo', operador: 'igual', valor: true }];
    return this._repositorio.listar({
      condiciones,
      pagina,
      limite,
      orden: { campo: 'orden', direccion: 'asc' },
      ...(texto ? { busqueda: { texto, campos: ['titulo', 'contenido'] } } : {}),
    });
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
