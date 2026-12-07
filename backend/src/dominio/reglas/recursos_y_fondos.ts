import type { DisponibilidadRecurso } from './catalogos';

/**
 * HU-029: el estado de una necesidad cambia solo según lo recibido:
 * "pendiente" sin recibir nada, "en proceso" con una parte y "cubierta" (valor `atendida`) al completarse.
 */
export function estado_por_avance(cantidad_requerida: number, cantidad_recibida: number): 'pendiente' | 'en_proceso' | 'atendida' {
  if (cantidad_recibida <= 0) return 'pendiente';
  return cantidad_recibida >= cantidad_requerida ? 'atendida' : 'en_proceso';
}

/** HU-032: dos registros describen el mismo recurso si coinciden tipo, descripción, unidad y lugar (sin distinguir mayúsculas ni espacios). */
export function clave_recurso(datos: Record<string, unknown>): string {
  const normalizar = (valor: unknown) =>
    String(valor ?? '')
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  return ['tipo', 'descripcion', 'unidad', 'ubicacion_almacen', 'municipio'].map((campo) => normalizar(datos[campo])).join('|');
}

/**
 * Disponibilidad de un recurso material (RF20, RF21):
 * agotado si no quedan existencias; insuficiente si está por debajo del mínimo operativo.
 */
export function calcular_disponibilidad(cantidad_disponible: number, cantidad_minima: number | null | undefined): DisponibilidadRecurso {
  if (cantidad_disponible <= 0) return 'agotado';
  if (typeof cantidad_minima === 'number' && cantidad_disponible < cantidad_minima) return 'insuficiente';
  return 'disponible';
}

/**
 * Saldo de un fondo (RF19). Montos en pesos colombianos ENTEROS (COP no usa centavos en la práctica;
 * los valores con decimales se rechazan, por lo que no hay redondeo).
 *   saldo disponible = monto asignado − compromisos vigentes − gastos ejecutados
 * Cuando un compromiso se convierte en gasto, el monto sale de "comprometido" y entra en "gastado"
 * en la misma operación: nunca se descuenta dos veces.
 */
export function calcular_saldo_fondo(monto_asignado: number, monto_comprometido: number, monto_gastado: number): number {
  return monto_asignado - monto_comprometido - monto_gastado;
}

/** Transiciones de estado de donaciones: registro administrativo, nunca confirmación automática. */
export const TRANSICIONES_DONACION: Record<string, readonly string[]> = {
  // Sólo la respuesta de la pasarela de pagos saca una donación de "pendiente" (no hay cambio manual).
  pendiente: [],
  registrada: ['en_verificacion', 'anulada'],
  en_verificacion: ['confirmada', 'rechazada', 'anulada'],
  confirmada: ['anulada'],
  rechazada: [],
  anulada: [],
};

export const TRANSICIONES_REPORTE_CIUDADANO: Record<string, readonly string[]> = {
  pendiente: ['en_revision', 'descartado'],
  en_revision: ['verificado', 'descartado'],
  verificado: [],
  descartado: ['en_revision'],
};
