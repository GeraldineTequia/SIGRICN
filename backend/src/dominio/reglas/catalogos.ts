import { catalogos_vigentes } from './catalogos_dinamicos';

/**
 * Valores FIJOS del dominio SGRICN: estados, roles, transiciones y demás listas de las que depende
 * la lógica del sistema (patrón State, permisos, alertas). Cambiarlos exige cambiar código.
 *
 * Las listas de negocio que un administrador puede mantener (tipos de emergencia, de necesidad,
 * de donación, métodos, recursos, funciones, orígenes de fondos y condiciones de vulnerabilidad)
 * NO están aquí: viven en la colección "Catalogos" de MongoDB (ver catalogos_dinamicos.ts).
 *
 * Este archivo no depende de Express, Mongoose ni React: lo reutilizan el backend y el frontend
 * (mediante el alias @dominio).
 */

export const ROLES = ['usuario', 'funcionario', 'administrador'] as const;
export type Rol = (typeof ROLES)[number];

export const ESTADOS_CUENTA = ['activo', 'inactivo'] as const;
export type EstadoCuenta = (typeof ESTADOS_CUENTA)[number];

export const NIVELES_EMERGENCIA = ['bajo', 'medio', 'alto', 'critico'] as const;
export type NivelEmergencia = (typeof NIVELES_EMERGENCIA)[number];

/** Ciclo de atención controlado por el patrón State (RF9). */
export const ESTADOS_EMERGENCIA = ['activa', 'en_atencion', 'controlada', 'finalizada'] as const;
export type EstadoEmergencia = (typeof ESTADOS_EMERGENCIA)[number];

/**
 * Equivalencias documentadas para estados heredados que puedan existir en la base.
 * NO se migran automáticamente: sólo se usan para mostrar el registro y decidir sus transiciones.
 */
export const EQUIVALENCIAS_ESTADO_HEREDADO: Record<string, EstadoEmergencia> = {
  en_proceso: 'en_atencion',
  'en proceso': 'en_atencion',
  atendida: 'controlada',
  contenida: 'controlada',
  cerrada: 'finalizada',
  finalizado: 'finalizada',
  inactiva: 'finalizada',
};

export const PRIORIDADES = ['baja', 'media', 'alta', 'critica'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

export const ESTADOS_ZONA = ['activa', 'en_recuperacion', 'cerrada'] as const;

/** Estados de atención de zonas (RF13). */
export const ESTADOS_ATENCION_ZONA = [
  'sin_atender',
  'en_atencion',
  'atendida_parcialmente',
  'atendida_completamente',
] as const;
export type EstadoAtencionZona = (typeof ESTADOS_ATENCION_ZONA)[number];

export const ESTADOS_NECESIDAD = ['pendiente', 'en_proceso', 'atendida'] as const;
export const AMBITOS_NECESIDAD = ['zona', 'familia', 'persona'] as const;
export type AmbitoNecesidad = (typeof AMBITOS_NECESIDAD)[number];

export const ESTADOS_DONACION = ['registrada', 'en_verificacion', 'confirmada', 'rechazada', 'anulada'] as const;

export const ESTADOS_CENTRO = ['activo', 'inactivo'] as const;

export const ESTADOS_REPORTE_CIUDADANO = ['pendiente', 'en_revision', 'verificado', 'descartado'] as const;

export const ESTADOS_RECURSO = ['activo', 'inactivo'] as const;
export const DISPONIBILIDADES_RECURSO = ['disponible', 'insuficiente', 'agotado'] as const;
export type DisponibilidadRecurso = (typeof DISPONIBILIDADES_RECURSO)[number];

export const TIPOS_MOVIMIENTO_RECURSO = ['ingreso', 'asignacion', 'entrega', 'devolucion', 'agotamiento', 'anulacion'] as const;
export type TipoMovimientoRecurso = (typeof TIPOS_MOVIMIENTO_RECURSO)[number];

export const ESTADOS_ASIGNACION = ['asignada', 'entregada_parcialmente', 'entregada', 'cerrada', 'anulada'] as const;

export const DISPONIBILIDADES_RECURSO_HUMANO = ['disponible', 'asignado', 'no_disponible'] as const;

export const ESTADOS_FONDO = ['activo', 'cerrado'] as const;
export const TIPOS_MOVIMIENTO_FONDO = ['compromiso', 'gasto', 'anulacion_compromiso', 'anulacion_gasto', 'ajuste_asignacion'] as const;
export type TipoMovimientoFondo = (typeof TIPOS_MOVIMIENTO_FONDO)[number];

/** HU-048: movimientos que sólo registra el sistema al confirmar o anular una donación (no se piden a mano). */
export const TIPOS_MOVIMIENTO_FONDO_DONACION = ['ingreso_donacion', 'reverso_donacion'] as const;

/** HU-048: origen del fondo al que entran las donaciones confirmadas (valor del catálogo «Orígenes de fondos»). */
export const ORIGEN_FONDO_DONACION = 'Donación';

/** Moneda de los montos financieros: pesos colombianos enteros (sin decimales). */
export const MONEDA = 'COP';

export const GRUPOS_EDAD = ['nino', 'adolescente', 'adulto', 'adulto_mayor', 'pendiente'] as const;
export type GrupoEdad = (typeof GRUPOS_EDAD)[number];

export const TIPOS_ALERTA = [
  'nueva_emergencia',
  'caso_critico',
  'zona_sin_atencion',
  'recurso_insuficiente',
  'cambio_estado_emergencia',
  'asignacion_recurso',
  'entrega_recurso',
  'devolucion_recurso',
  'asignacion_anulada',
  'reporte_ciudadano',
] as const;
export type TipoAlerta = (typeof TIPOS_ALERTA)[number];
export const SEVERIDADES_ALERTA = ['informativa', 'media', 'alta', 'critica'] as const;
export type SeveridadAlerta = (typeof SEVERIDADES_ALERTA)[number];

export const ESTADOS_UBICACION = ['sin_ubicacion', 'pendiente', 'confirmada'] as const;
export type EstadoUbicacion = (typeof ESTADOS_UBICACION)[number];

export const ETIQUETAS: Record<string, string> = {
  bajo: 'Bajo',
  medio: 'Medio',
  alto: 'Alto',
  critico: 'Crítico',
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  critica: 'Crítica',
  activa: 'Activa',
  en_atencion: 'En atención',
  controlada: 'Controlada',
  finalizada: 'Finalizada',
  sin_atender: 'Sin atender',
  atendida_parcialmente: 'Atendida parcialmente',
  atendida_completamente: 'Atendida completamente',
  en_recuperacion: 'En recuperación',
  cerrada: 'Cerrada',
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  // Valor almacenado `atendida`; la HU-029 lo llama "cubierta".
  atendida: 'Cubierta',
  registrada: 'Registrada',
  en_verificacion: 'En verificación',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
  anulada: 'Anulada',
  activo: 'Activo',
  inactivo: 'Inactivo',
  en_revision: 'En revisión',
  verificado: 'Verificado',
  descartado: 'Descartado',
  disponible: 'Disponible',
  insuficiente: 'Insuficiente',
  agotado: 'Agotado',
  asignado: 'Asignado',
  no_disponible: 'No disponible',
  asignada: 'Asignada',
  entregada_parcialmente: 'Entregada parcialmente',
  entregada: 'Entregada',
  usuario: 'Usuario',
  funcionario: 'Funcionario',
  administrador: 'Administrador',
  nino: 'Niño o niña (0–11)',
  adolescente: 'Adolescente (12–17)',
  adulto: 'Adulto (18–59)',
  adulto_mayor: 'Adulto mayor (60+)',
  sin_ubicacion: 'Sin ubicación',
  zona: 'Zona',
  familia: 'Familia',
  persona: 'Persona',
  compromiso: 'Compromiso',
  gasto: 'Gasto',
  anulacion_compromiso: 'Anulación de compromiso',
  anulacion_gasto: 'Anulación de gasto',
  ajuste_asignacion: 'Ajuste de asignación',
  ingreso_donacion: 'Ingreso por donación',
  reverso_donacion: 'Reverso de donación anulada',
  ingreso: 'Ingreso',
  asignacion: 'Asignación',
  entrega: 'Entrega',
  devolucion: 'Devolución',
  agotamiento: 'Agotamiento',
  anulacion: 'Anulación',
  informativa: 'Informativa',
};

/**
 * Devuelve la etiqueta legible de un valor: primero la de los catálogos administrables (base de datos),
 * luego la de los valores fijos; si no está catalogado, el mismo valor.
 */
export function obtener_etiqueta(valor: string | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  return catalogos_vigentes.etiqueta(valor) ?? ETIQUETAS[valor] ?? valor;
}
