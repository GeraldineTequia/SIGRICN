import { ErrorSinPermiso } from '../../../dominio/errores';
import { tiene_permiso } from '../../../dominio/reglas/permisos';
import type { ContextoSolicitud, ParametrosConsulta } from '../../dto/contexto';

export function texto_parametro(parametros: ParametrosConsulta, nombre: string): string | undefined {
  const valor = parametros[nombre];
  return typeof valor === 'string' && valor.trim() !== '' ? valor.trim().slice(0, 120) : undefined;
}

export function exigir_consulta(contexto: ContextoSolicitud): void {
  if (!tiene_permiso(contexto.usuario.rol, 'consultar_mapa_y_dashboard')) throw new ErrorSinPermiso();
}
