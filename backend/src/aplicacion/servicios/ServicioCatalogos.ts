import type { IPublicadorEventos } from '../../dominio/contratos/servicios_externos';
import type { IRepositorioEntidad, Registro } from '../../dominio/contratos/repositorio';
import { ErrorConflicto, ErrorValidacion } from '../../dominio/errores';
import {
  catalogos_vigentes,
  es_tipo_catalogo,
  NOMBRES_CATALOGO,
  TIPOS_CATALOGO,
  type CatalogosVigentes,
  type ElementoCatalogo,
  type TipoCatalogo,
} from '../../dominio/reglas/catalogos_dinamicos';
import { ESQUEMA_ELEMENTO_CATALOGO_CREACION, ESQUEMA_ELEMENTO_CATALOGO_EDICION } from '../../dominio/validacion/esquemas';
import { normalizar_texto_comparacion } from '../../dominio/validacion/validador';
import type { ContextoSolicitud } from '../dto/contexto';
import type { RepositoriosAplicacion } from '../dto/repositorios';
import type { ServicioAuditoria } from './ServicioAuditoria';
import { ServicioEntidad } from './ServicioEntidad';

/** Dónde se usa cada catálogo: impide eliminar valores que algún registro tiene guardados. */
interface UsoCatalogo {
  repositorio: IRepositorioEntidad;
  campo: string;
  descripcion: string;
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
 * Catálogos de negocio administrables (colección "Catalogos").
 * - Lectura pública (todos los roles autenticados) mediante valores_publicos().
 * - CRUD sólo para administradores, con estas reglas:
 *   · el "valor" se fija al crear (es la clave guardada en los registros) y no se edita;
 *   · no se aceptan valores repetidos dentro del mismo catálogo (sin distinguir tildes ni mayúsculas);
 *   · los elementos protegidos no se desactivan ni eliminan;
 *   · un valor en uso no se elimina: se desactiva.
 * Tras cada cambio se recargan los valores vigentes en memoria y se avisa a los navegadores (SSE).
 */
export class ServicioCatalogos extends ServicioEntidad {
  private readonly _repositorio: IRepositorioEntidad;
  private readonly _usos: Record<TipoCatalogo, UsoCatalogo[]>;

  constructor(repositorios: RepositoriosAplicacion, auditoria: ServicioAuditoria, publicador: IPublicadorEventos) {
    super(
      {
        entidad: 'catalogos',
        nombre: 'El elemento del catálogo',
        repositorio: repositorios.catalogos,
        esquema_creacion: ESQUEMA_ELEMENTO_CATALOGO_CREACION,
        esquema_edicion: ESQUEMA_ELEMENTO_CATALOGO_EDICION,
        permiso_lectura: 'administrar_configuracion',
        permiso_escritura: 'administrar_configuracion',
        campos_busqueda: ['valor', 'etiqueta'],
        filtros: { tipo: 'tipo' },
        ordenes: ['orden', 'etiqueta', 'valor'],
        orden_predeterminado: { campo: 'orden', direccion: 'asc' },
      },
      auditoria,
      publicador,
    );
    // Los hooks usan métodos de esta clase: se registran después de construir la base.
    this.definicion.aplicar_reglas = async (datos, existente) => (existente ? this._reglas_edicion(datos, existente) : this._reglas_creacion(datos));
    this.definicion.antes_de_eliminar = async (registro) => this._verificar_eliminacion(registro);
    this.definicion.despues_de_guardar = async () => {
      await this.cargar();
    };
    this._repositorio = repositorios.catalogos;
    this._usos = {
      tipos_emergencia: [
        { repositorio: repositorios.emergencias, campo: 'tipo', descripcion: 'emergencias' },
        { repositorio: repositorios.reportes_ciudadanos, campo: 'tipo', descripcion: 'reportes ciudadanos' },
      ],
      tipos_necesidad: [{ repositorio: repositorios.necesidades, campo: 'tipo', descripcion: 'necesidades' }],
      tipos_donacion: [{ repositorio: repositorios.donaciones, campo: 'tipo', descripcion: 'donaciones' }],
      metodos_donacion: [{ repositorio: repositorios.donaciones, campo: 'metodo_pago', descripcion: 'donaciones' }],
      tipos_donacion_centro: [{ repositorio: repositorios.centros, campo: 'tipos_donacion', descripcion: 'centros de donación' }],
      tipos_recurso_material: [{ repositorio: repositorios.recursos, campo: 'tipo', descripcion: 'recursos' }],
      funciones_recurso_humano: [{ repositorio: repositorios.recursos_humanos, campo: 'funcion', descripcion: 'recursos humanos' }],
      origenes_fondo: [{ repositorio: repositorios.fondos, campo: 'origen', descripcion: 'fondos' }],
      // Las condiciones de vulnerabilidad se guardan cifradas: no es posible saber si un valor está en uso.
      condiciones_vulnerabilidad: [],
    };
  }

  /** Lee todos los catálogos de MongoDB y actualiza los valores vigentes en memoria. */
  async cargar(): Promise<void> {
    const registros = await this._repositorio.listar_todos([], LIMITE_ELEMENTOS);
    catalogos_vigentes.reemplazar(registros.filter((registro) => es_tipo_catalogo(registro.tipo)).map(a_elemento));
  }

  /** Catálogos vigentes para cualquier usuario autenticado (formularios, filtros y etiquetas). */
  valores_publicos(): { catalogos: CatalogosVigentes; nombres: Record<TipoCatalogo, string> } {
    return { catalogos: catalogos_vigentes.todos(), nombres: NOMBRES_CATALOGO };
  }

  /**
   * Siembra inicial: si un catálogo no tiene elementos en la base, inserta sus valores iniciales y,
   * además, los valores distintos que ya existan en los registros guardados (quedan inactivos para que
   * el administrador decida si se ofrecen). Nunca modifica ni borra elementos existentes.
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

  override async eliminar(id: string, contexto: ContextoSolicitud): Promise<void> {
    await super.eliminar(id, contexto);
    await this.cargar();
  }

  private async _reglas_creacion(datos: Record<string, unknown>): Promise<Record<string, unknown>> {
    const tipo = datos.tipo as TipoCatalogo;
    const valor = String(datos.valor);
    const existentes = await this._repositorio.listar_todos([{ campo: 'tipo', operador: 'igual', valor: tipo }], LIMITE_ELEMENTOS);
    const repetido = existentes.find((registro) => normalizar_texto_comparacion(String(registro.valor)) === normalizar_texto_comparacion(valor));
    if (repetido) {
      throw new ErrorValidacion({ valor: `Ya existe «${String(repetido.valor)}» en ${NOMBRES_CATALOGO[tipo].toLowerCase()}. Edita o reactiva ese elemento.` });
    }
    const orden_maximo = existentes.reduce((maximo, registro) => Math.max(maximo, Number(registro.orden ?? 0)), 0);
    return {
      ...datos,
      activo: datos.activo ?? true,
      orden: datos.orden ?? orden_maximo + 10,
      icono: datos.icono ?? null,
      protegido: false,
    };
  }

  private _reglas_edicion(datos: Record<string, unknown>, existente: Registro): Record<string, unknown> {
    if (existente.protegido === true && datos.activo === false) {
      throw new ErrorValidacion({ activo: 'Este elemento sostiene una regla del sistema y no se puede desactivar.' });
    }
    return datos;
  }

  private async _verificar_eliminacion(registro: Registro): Promise<void> {
    if (registro.protegido === true) {
      throw new ErrorConflicto('Este elemento sostiene una regla del sistema y no se puede eliminar.');
    }
    const tipo = registro.tipo as TipoCatalogo;
    if (tipo === 'condiciones_vulnerabilidad') {
      throw new ErrorConflicto('Las condiciones de vulnerabilidad se guardan cifradas y no es posible verificar si están en uso. Desactiva el elemento en lugar de eliminarlo.');
    }
    const bloqueos: string[] = [];
    for (const uso of this._usos[tipo] ?? []) {
      const cantidad = await uso.repositorio.contar([{ campo: uso.campo, operador: 'igual', valor: registro.valor }]);
      if (cantidad > 0) bloqueos.push(`${cantidad} ${uso.descripcion}`);
    }
    if (bloqueos.length > 0) {
      throw new ErrorConflicto(`«${String(registro.etiqueta)}» está en uso (${bloqueos.join(', ')}). Desactívalo para que no se ofrezca en registros nuevos.`);
    }
  }
}
