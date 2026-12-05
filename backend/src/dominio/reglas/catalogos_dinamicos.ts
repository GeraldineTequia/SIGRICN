/**
 * Catálogos de negocio administrables (colección "Catalogos" de MongoDB).
 *
 * A diferencia de los valores de catalogos.ts (estados, roles, transiciones), que gobiernan la lógica
 * del sistema y por eso viven en el código, estas listas las mantiene un administrador desde la
 * aplicación. Este módulo NO contiene valores: sólo describe qué catálogos existen y guarda en memoria
 * los valores vigentes que la aplicación carga desde la base (backend al iniciar; frontend al abrir sesión).
 *
 * Reglas:
 * - El "valor" de un elemento es su clave de negocio (se guarda tal cual en los registros) y no cambia
 *   después de creado; sólo cambian su etiqueta, orden, icono y si está activo.
 * - Los elementos inactivos dejan de ofrecerse en formularios nuevos, pero los registros existentes que
 *   los usan siguen siendo válidos (la validación del backend acepta cualquier valor del catálogo).
 * - Los elementos protegidos sostienen reglas del código (p. ej. "Terremoto" para la regla de magnitud):
 *   no se pueden desactivar ni eliminar.
 */

export const TIPOS_CATALOGO = [
  'tipos_emergencia',
  'tipos_necesidad',
  'tipos_donacion',
  'metodos_donacion',
  'tipos_donacion_centro',
  'tipos_recurso_material',
  'funciones_recurso_humano',
  'origenes_fondo',
  'condiciones_vulnerabilidad',
] as const;
export type TipoCatalogo = (typeof TIPOS_CATALOGO)[number];

/** Nombre legible de cada catálogo (para la pantalla de administración). */
export const NOMBRES_CATALOGO: Record<TipoCatalogo, string> = {
  tipos_emergencia: 'Tipos de emergencia',
  tipos_necesidad: 'Tipos de necesidad',
  tipos_donacion: 'Tipos de donación',
  metodos_donacion: 'Métodos de donación',
  tipos_donacion_centro: 'Tipos de donación que recibe un centro',
  tipos_recurso_material: 'Tipos de recurso material',
  funciones_recurso_humano: 'Funciones de recurso humano',
  origenes_fondo: 'Orígenes de fondos',
  condiciones_vulnerabilidad: 'Condiciones de vulnerabilidad',
};

export function es_tipo_catalogo(valor: unknown): valor is TipoCatalogo {
  return typeof valor === 'string' && (TIPOS_CATALOGO as readonly string[]).includes(valor);
}

/** Iconos disponibles para los elementos de catálogo (el frontend los traduce a su librería de iconos). */
export const ICONOS_CATALOGO = ['agua', 'alimentos', 'albergue', 'salud', 'ropa', 'higiene', 'transporte', 'apoyo', 'general'] as const;

export interface ElementoCatalogo {
  id?: string;
  tipo: TipoCatalogo;
  valor: string;
  etiqueta: string;
  activo: boolean;
  orden: number;
  icono: string | null;
  protegido: boolean;
}

export type CatalogosVigentes = Record<TipoCatalogo, ElementoCatalogo[]>;

function catalogos_vacios(): CatalogosVigentes {
  return Object.fromEntries(TIPOS_CATALOGO.map((tipo) => [tipo, []])) as unknown as CatalogosVigentes;
}

function ordenar(elementos: ElementoCatalogo[]): ElementoCatalogo[] {
  return [...elementos].sort((a, b) => a.orden - b.orden || a.etiqueta.localeCompare(b.etiqueta, 'es'));
}

/**
 * Valores vigentes en memoria. Se llena SIEMPRE desde la base de datos (nunca con valores fijos):
 * mientras no se haya cargado, los catálogos están vacíos y cualquier validación que dependa de ellos falla.
 */
export class RegistroCatalogos {
  private _catalogos: CatalogosVigentes = catalogos_vacios();
  private _etiquetas = new Map<string, string>();
  private _cargado = false;

  get cargado(): boolean {
    return this._cargado;
  }

  /** Reemplaza todos los catálogos con los elementos leídos de la base. */
  reemplazar(elementos: readonly ElementoCatalogo[]): void {
    const catalogos = catalogos_vacios();
    for (const elemento of elementos) {
      if (es_tipo_catalogo(elemento.tipo)) catalogos[elemento.tipo].push({ ...elemento });
    }
    for (const tipo of TIPOS_CATALOGO) catalogos[tipo] = ordenar(catalogos[tipo]);
    this._catalogos = catalogos;
    this._etiquetas = new Map(TIPOS_CATALOGO.flatMap((tipo) => catalogos[tipo].map((elemento) => [elemento.valor, elemento.etiqueta] as const)));
    this._cargado = true;
  }

  /** Todos los elementos del catálogo (activos e inactivos), ordenados. */
  elementos(tipo: TipoCatalogo): readonly ElementoCatalogo[] {
    return this._catalogos[tipo];
  }

  /** Elementos que se ofrecen en formularios y filtros nuevos. */
  activos(tipo: TipoCatalogo): readonly ElementoCatalogo[] {
    return this._catalogos[tipo].filter((elemento) => elemento.activo);
  }

  /** Valores aceptados por la validación: cualquiera del catálogo (los inactivos siguen siendo válidos en registros existentes). */
  valores(tipo: TipoCatalogo): readonly string[] {
    return this._catalogos[tipo].map((elemento) => elemento.valor);
  }

  buscar(tipo: TipoCatalogo, valor: string): ElementoCatalogo | undefined {
    return this._catalogos[tipo].find((elemento) => elemento.valor === valor);
  }

  /** Etiqueta de un valor de cualquier catálogo administrable, si existe. */
  etiqueta(valor: string): string | undefined {
    return this._etiquetas.get(valor);
  }

  /** Copia de todos los catálogos (para responder a la API). */
  todos(): CatalogosVigentes {
    return Object.fromEntries(TIPOS_CATALOGO.map((tipo) => [tipo, this._catalogos[tipo].map((elemento) => ({ ...elemento }))])) as unknown as CatalogosVigentes;
  }
}

/** Instancia única compartida por el validador, las etiquetas y los formularios. */
export const catalogos_vigentes = new RegistroCatalogos();

/** Función de valores para los esquemas de validación (se evalúa en cada validación, no al cargar el módulo). */
export function valores_de(tipo: TipoCatalogo): () => readonly string[] {
  return () => catalogos_vigentes.valores(tipo);
}
