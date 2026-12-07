import type { IRepositorioEntidad, Registro } from '../../../dominio/contratos/repositorio';
import { ErrorConflicto } from '../../../dominio/errores';
import {
  catalogos_vigentes,
  es_tipo_catalogo,
  TIPOS_CATALOGO,
  type CatalogosVigentes,
  type ElementoCatalogo,
  type TipoCatalogo,
} from '../../../dominio/reglas/catalogos_dinamicos';
import { normalizar_texto_comparacion } from '../../../dominio/validacion/validador';
import type { RepositoriosAplicacion } from '../../dto/repositorios';

/** Dónde se guarda cada catálogo: al sembrar, los valores ya usados en registros se conservan. */
interface UsoCatalogo {
  repositorio: IRepositorioEntidad;
  campo: string;
}

const LIMITE_ELEMENTOS = 5000;

function a_elemento(registro: Registro): ElementoCatalogo {
  return {
    id: registro.id,
    tipo: registro.tipo as TipoCatalogo,
    valor: String(registro.valor ?? ''),
    etiqueta: String(registro.etiqueta ?? registro.valor ?? ''),
    activo: registro.activo !== false,
    orden: typeof registro.orden === 'number' ? registro.orden : 0,
    icono: typeof registro.icono === 'string' && registro.icono !== '' ? registro.icono : null,
    protegido: registro.protegido === true,
  };
}

/**
 * Catálogos de negocio (colección "Catalogos" de MongoDB). Son la única fuente de las listas de valores:
 * se siembran la primera vez, se cargan en memoria y se entregan a todos los roles. No se editan desde
 * la aplicación.
 */
export class ServicioCatalogos {
  private readonly _repositorio: IRepositorioEntidad;
  private readonly _usos: Record<TipoCatalogo, UsoCatalogo[]>;

  constructor(repositorios: RepositoriosAplicacion) {
    this._repositorio = repositorios.catalogos;
    this._usos = {
      tipos_emergencia: [
        { repositorio: repositorios.emergencias, campo: 'tipo' },
        { repositorio: repositorios.reportes_ciudadanos, campo: 'tipo' },
      ],
      tipos_necesidad: [{ repositorio: repositorios.necesidades, campo: 'tipo' }],
      tipos_donacion: [{ repositorio: repositorios.donaciones, campo: 'tipo' }],
      metodos_donacion: [{ repositorio: repositorios.donaciones, campo: 'metodo_pago' }],
      tipos_donacion_centro: [{ repositorio: repositorios.centros, campo: 'tipos_donacion' }],
      tipos_recurso_material: [{ repositorio: repositorios.recursos, campo: 'tipo' }],
      funciones_recurso_humano: [{ repositorio: repositorios.recursos_humanos, campo: 'funcion' }],
      origenes_fondo: [{ repositorio: repositorios.fondos, campo: 'origen' }],
      // Las condiciones de vulnerabilidad se guardan cifradas: no se pueden leer sus valores distintos.
      condiciones_vulnerabilidad: [],
    };
  }

  /** Lee todos los catálogos de MongoDB y actualiza los valores vigentes en memoria. */
  async cargar(): Promise<void> {
    const registros = await this._repositorio.listar_todos([], LIMITE_ELEMENTOS);
    catalogos_vigentes.reemplazar(registros.filter((registro) => es_tipo_catalogo(registro.tipo)).map(a_elemento));
  }

  /** Catálogos vigentes para cualquier usuario autenticado (formularios, filtros y etiquetas). */
  valores_publicos(): CatalogosVigentes {
    return catalogos_vigentes.todos();
  }

  /**
   * Siembra inicial: si un catálogo no tiene elementos en la base, inserta sus valores iniciales y,
   * además, los valores distintos que ya existan en los registros guardados (quedan inactivos). Nunca modifica ni borra elementos existentes.
   */
  async sembrar(semilla: (tipo: TipoCatalogo) => ElementoCatalogo[]): Promise<number> {
    let insertados = 0;
    for (const tipo of TIPOS_CATALOGO) {
      if ((await this._repositorio.contar([{ campo: 'tipo', operador: 'igual', valor: tipo }])) > 0) continue;
      const iniciales = semilla(tipo);
      const conocidos = new Set(iniciales.map((elemento) => normalizar_texto_comparacion(elemento.valor)));
      const heredados: ElementoCatalogo[] = [];
      for (const uso of this._usos[tipo]) {
        for (const valor of await uso.repositorio.valores_distintos(uso.campo)) {
          const clave = normalizar_texto_comparacion(valor);
          if (conocidos.has(clave)) continue;
          conocidos.add(clave);
          heredados.push({ tipo, valor, etiqueta: valor, activo: false, orden: (iniciales.length + heredados.length + 1) * 10, icono: null, protegido: false });
        }
      }
      for (const elemento of [...iniciales, ...heredados]) {
        try {
          await this._repositorio.crear({
            tipo: elemento.tipo,
            valor: elemento.valor,
            etiqueta: elemento.etiqueta,
            activo: elemento.activo,
            orden: elemento.orden,
            icono: elemento.icono,
            protegido: elemento.protegido,
          });
          insertados += 1;
        } catch (error) {
          // Otra instancia del servidor pudo sembrar el mismo elemento al mismo tiempo (índice único).
          if (!(error instanceof ErrorConflicto)) throw error;
        }
      }
    }
    return insertados;
  }
}
