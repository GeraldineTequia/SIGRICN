import crypto from 'node:crypto';
import type { IPasarelaPagos, SolicitudPago } from '../../dominio/contratos/servicios_externos';

/**
 * Pasarela de pagos SIMULADA (modo prueba, EP-11). No realiza cobros: genera una referencia y la
 * respuesta (aprobado o rechazado) la envía después la pantalla de pago de prueba, como haría el
 * webhook de una pasarela real. Sustitúyela por una integración real (Wompi, PayU…) en producción.
 */
export class PasarelaPagosSimulada implements IPasarelaPagos {
  readonly es_simulada = true;

  async iniciar_pago(_solicitud: SolicitudPago): Promise<{ referencia: string }> {
    return { referencia: `SIM-${crypto.randomBytes(9).toString('hex').toUpperCase()}` };
  }
}
