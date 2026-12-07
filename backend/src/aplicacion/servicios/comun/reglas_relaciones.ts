import type { IRepositorioEntidad, Registro } from '../../../dominio/contratos/repositorio';
import { interpretar_estado_almacenado } from '../../../dominio/estados/EstadosEmergencia';
import { ErrorValidacion } from '../../../dominio/errores';

/**
 * Comprueba que un registro referenciado pertenezca a la misma emergencia.
 * Evita referencias inconsistentes (por ejemplo, una necesidad de la emergencia A
 * apuntando a una zona de la emergencia B).
 */
export async function exigir_misma_emergencia(
  repositorio: IRepositorioEntidad,
  identificador: unknown,
  catastrofe_id: unknown,
  campo: string,
  nombre: string,
): Promise<Registro | null> {
  if (identificador === null || identificador === undefined || identificador === '') return null;
  const registro = await repositorio.obtener(String(identificador));
  if (!registro) throw new ErrorValidacion({ [campo]: `${nombre} seleccionada no existe.` });
  if (String(registro.catastrofe_id ?? '') !== String(catastrofe_id ?? '')) {
    throw new ErrorValidacion({ [campo]: `${nombre} pertenece a otra emergencia.` });
  }
  return registro;
}

/** Mensaje único para cualquier operación sobre una emergencia ya cerrada (EP-03, HU-011, HU-041). */
export const MENSAJE_EMERGENCIA_FINALIZADA = 'La emergencia está finalizada: ya no recibe donaciones, fondos ni asignaciones de recursos.';

/** Una emergencia finalizada (o con un estado heredado equivalente) no admite nuevas donaciones, fondos ni asignaciones. */
export function es_emergencia_finalizada(emergencia: Registro): boolean {
  return interpretar_estado_almacenado(emergencia.estado) === 'finalizada';
}

/** Obtiene la emergencia y exige que siga abierta. */
export async function exigir_emergencia_abierta(repositorio: IRepositorioEntidad, identificador: unknown, campo = 'catastrofe_id'): Promise<Registro> {
  const emergencia = identificador ? await repositorio.obtener(String(identificador)) : null;
  if (!emergencia) throw new ErrorValidacion({ [campo]: 'La emergencia seleccionada no existe.' });
  if (es_emergencia_finalizada(emergencia)) throw new ErrorValidacion({ [campo]: MENSAJE_EMERGENCIA_FINALIZADA });
  return emergencia;
}
