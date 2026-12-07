import type { ParametrosListado } from '../../servicios/servicio_entidad';
import type { RegistroBase } from '../../tipos/api';

export type TipoControl =
  | 'texto'
  | 'area'
  | 'numero'
  | 'entero'
  | 'fecha'
  | 'fecha_hora'
  | 'seleccion'
  | 'opciones'
  | 'casillas'
  | 'referencia'
  | 'correo'
  | 'telefono'
  | 'ubicacion';

export interface OpcionCampo {
  valor: string;
  etiqueta: string;
}

/**
 * Opciones fijas (valores del dominio) o una función que las calcula al renderizar
 * (catálogos de la base de datos cargados desde la base de datos).
 */
export type FuenteOpciones = readonly OpcionCampo[] | (() => readonly OpcionCampo[]);

export function resolver_opciones(fuente: FuenteOpciones | undefined): readonly OpcionCampo[] {
  if (!fuente) return [];
  return typeof fuente === 'function' ? fuente() : fuente;
}

export interface ReferenciaCampo {
  /** Servicio que lista los registros relacionados. */
  listar: (parametros: ParametrosListado) => Promise<{ elementos: RegistroBase[] }>;
  etiqueta: (registro: RegistroBase) => string;
  /** Filtros dependientes de otros campos (p. ej. zonas de la emergencia elegida). */
  filtros?: (datos: Record<string, unknown>) => ParametrosListado | null;
}

/** Definición declarativa de un campo de formulario (evita repetir JSX en cada módulo). */
export interface DefinicionCampo {
  nombre: string;
  etiqueta: string;
  tipo: TipoControl;
  /** Valor del atributo autocomplete; por defecto se deduce del tipo. */
  autocompletar?: string;
  requerido?: boolean;
  opciones?: FuenteOpciones;
  referencia?: ReferenciaCampo;
  ayuda?: string;
  ancho?: 'completo' | 'medio';
  visible_si?: (datos: Record<string, unknown>) => boolean;
  /** Campo que sólo se envía al crear (p. ej. cantidad inicial de un recurso). */
  solo_creacion?: boolean;
  /** Campo que sólo se muestra y envía al editar (p. ej. el estado de un fondo). */
  solo_edicion?: boolean;
  minimo?: number;
  maximo?: number;
  paso?: number;
  /** Para "ubicacion": nombre del campo que contiene la dirección o referencia. */
  campo_direccion?: string;
}

export function opciones_desde(valores: readonly string[], etiqueta: (valor: string) => string = (valor) => valor): OpcionCampo[] {
  return valores.map((valor) => ({ valor, etiqueta: etiqueta(valor) }));
}
