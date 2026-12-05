import * as catalogo from '@dominio/reglas/catalogos';
import { catalogos_vigentes, type TipoCatalogo } from '@dominio/reglas/catalogos_dinamicos';
import { opciones_desde, type DefinicionCampo, type OpcionCampo } from '../componentes/formularios/tipos_formulario';
import { servicio_centros, servicio_emergencias, servicio_familias, servicio_personas, servicio_zonas } from '../servicios/servicios';
import type { RegistroBase } from '../tipos/api';
import { obtener_etiqueta } from '../utilidades/formato';

export const opciones_catalogo = (valores: readonly string[]) => opciones_desde(valores, obtener_etiqueta);

/**
 * Opciones de un catálogo administrable (colección Catalogos de MongoDB): sólo los elementos activos,
 * en el orden definido por el administrador. Es una función para leer siempre los valores vigentes.
 */
export const opciones_de_catalogo =
  (tipo: TipoCatalogo) =>
  (): OpcionCampo[] =>
    catalogos_vigentes.activos(tipo).map((elemento) => ({ valor: elemento.valor, etiqueta: elemento.etiqueta }));

/** Selección de emergencia (lista las más recientes). */
export const CAMPO_EMERGENCIA: DefinicionCampo = {
  nombre: 'catastrofe_id',
  etiqueta: 'Emergencia asociada',
  tipo: 'referencia',
  requerido: true,
  referencia: {
    listar: (parametros) => servicio_emergencias.listar({ ...parametros, orden: '-fecha_inicio' }),
    etiqueta: (registro: RegistroBase) => `${String(registro.titulo)} · ${String(registro.municipio)}`,
  },
};

/**
 * Emergencia que todavía recibe ayuda: excluye las finalizadas (EP-03, HU-041).
 * Se usa al donar, crear fondos y asignar recursos.
 */
export const CAMPO_EMERGENCIA_ABIERTA: DefinicionCampo = {
  ...CAMPO_EMERGENCIA,
  ayuda: 'Sólo aparecen emergencias que no están finalizadas.',
  referencia: {
    ...CAMPO_EMERGENCIA.referencia!,
    listar: (parametros) => servicio_emergencias.listar({ ...parametros, abiertas: '1', orden: '-fecha_inicio' }),
  },
};

/** Zona de la emergencia elegida: evita relacionar registros de emergencias distintas. */
export function campo_zona(requerido = true, etiqueta = 'Zona afectada'): DefinicionCampo {
  return {
    nombre: 'zona_id',
    etiqueta,
    tipo: 'referencia',
    requerido,
    referencia: {
      listar: (parametros) => servicio_zonas.listar(parametros),
      etiqueta: (registro: RegistroBase) => `${String(registro.barrio || registro.direccion)} · ${String(registro.municipio)}`,
      filtros: (datos) => (datos.catastrofe_id ? { catastrofe_id: String(datos.catastrofe_id) } : null),
    },
  };
}

export const CAMPO_FAMILIA: DefinicionCampo = {
  nombre: 'familia_id',
  etiqueta: 'Familia',
  tipo: 'referencia',
  referencia: {
    listar: (parametros) => servicio_familias.listar(parametros),
    etiqueta: (registro: RegistroBase) => String(registro.nombre_referencia),
    filtros: (datos) => (datos.catastrofe_id ? { catastrofe_id: String(datos.catastrofe_id) } : null),
  },
};

export const CAMPO_PERSONA: DefinicionCampo = {
  nombre: 'persona_id',
  etiqueta: 'Persona',
  tipo: 'referencia',
  referencia: {
    listar: (parametros) => servicio_personas.listar(parametros),
    etiqueta: (registro: RegistroBase) => `${String(registro.nombres)} ${String(registro.apellidos ?? '')}`.trim(),
    filtros: (datos) => (datos.catastrofe_id ? { catastrofe_id: String(datos.catastrofe_id) } : null),
  },
};

export const CAMPO_CENTRO: DefinicionCampo = {
  nombre: 'centro_donacion_id',
  etiqueta: 'Centro de donación',
  tipo: 'referencia',
  referencia: { listar: (parametros) => servicio_centros.listar({ ...parametros, estado: 'activo' }), etiqueta: (registro: RegistroBase) => String(registro.nombre) },
};

/** País, departamento, municipio y barrio (sección 14). Nunca se piden coordenadas. */
export const CAMPOS_DIRECCION: DefinicionCampo[] = [
  { nombre: 'pais', etiqueta: 'País', tipo: 'texto', requerido: true },
  { nombre: 'departamento', etiqueta: 'Departamento', tipo: 'texto', requerido: true },
  { nombre: 'municipio', etiqueta: 'Municipio', tipo: 'texto', requerido: true },
  { nombre: 'barrio', etiqueta: 'Barrio', tipo: 'texto' },
];

export function campo_ubicacion(campo_direccion: string): DefinicionCampo {
  return { nombre: 'ubicacion', etiqueta: 'Ubicación', tipo: 'ubicacion', ancho: 'completo', campo_direccion };
}

/**
 * Opciones de formularios y filtros. Las listas de negocio son funciones que leen los catálogos
 * cargados desde la base; los estados, niveles y roles son valores fijos del dominio.
 */
export const OPCIONES = {
  // Catálogos administrables (MongoDB)
  tipos_emergencia: opciones_de_catalogo('tipos_emergencia'),
  tipos_necesidad: opciones_de_catalogo('tipos_necesidad'),
  tipos_donacion: opciones_de_catalogo('tipos_donacion'),
  metodos: opciones_de_catalogo('metodos_donacion'),
  tipos_centro: opciones_de_catalogo('tipos_donacion_centro'),
  vulnerabilidades: opciones_de_catalogo('condiciones_vulnerabilidad'),
  tipos_recurso: opciones_de_catalogo('tipos_recurso_material'),
  funciones_humanas: opciones_de_catalogo('funciones_recurso_humano'),
  origenes_fondo: opciones_de_catalogo('origenes_fondo'),
  // Valores fijos del dominio
  niveles: opciones_catalogo(catalogo.NIVELES_EMERGENCIA),
  estados_emergencia: opciones_catalogo(catalogo.ESTADOS_EMERGENCIA),
  prioridades: opciones_catalogo(catalogo.PRIORIDADES),
  estados_zona: opciones_catalogo(catalogo.ESTADOS_ZONA),
  estados_atencion: opciones_catalogo(catalogo.ESTADOS_ATENCION_ZONA),
  estados_necesidad: opciones_catalogo(catalogo.ESTADOS_NECESIDAD),
  ambitos: opciones_catalogo(catalogo.AMBITOS_NECESIDAD),
  estados_donacion: opciones_catalogo(catalogo.ESTADOS_DONACION),
  estados_centro: opciones_catalogo(catalogo.ESTADOS_CENTRO),
  grupos_edad: opciones_catalogo(catalogo.GRUPOS_EDAD),
  roles: opciones_catalogo(catalogo.ROLES),
  estados_cuenta: opciones_catalogo(catalogo.ESTADOS_CUENTA),
  estados_recurso: opciones_catalogo(catalogo.ESTADOS_RECURSO),
  disponibilidades_recurso: opciones_catalogo(catalogo.DISPONIBILIDADES_RECURSO),
  estados_asignacion: opciones_catalogo(catalogo.ESTADOS_ASIGNACION),
  disponibilidades_humano: opciones_catalogo(catalogo.DISPONIBILIDADES_RECURSO_HUMANO),
  estados_fondo: opciones_catalogo(catalogo.ESTADOS_FONDO),
};
