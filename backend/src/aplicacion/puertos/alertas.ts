import type { Registro } from '../../dominio/contratos/repositorio';
import { ROLES, type Rol, type SeveridadAlerta, type TipoAlerta } from '../../dominio/reglas/catalogos';

export interface NuevaAlerta {
  tipo: TipoAlerta;
  severidad: SeveridadAlerta;
  titulo: string;
  mensaje: string;
  entidad: string;
  entidad_id: string | null;
  roles_destinatarios: readonly Rol[];
  responsable: string;
  /** Evita alertas repetidas por la misma causa (índice único en la colección Alertas). */
  clave_deduplicacion: string;
}

export const ROLES_OPERATIVOS: readonly Rol[] = ['funcionario', 'administrador'];
export const TODOS_LOS_ROLES: readonly Rol[] = ROLES;

/** Lo único que los módulos de negocio necesitan de las alertas: generarlas (lo implementa ServicioAlertas). */
export interface IGeneradorAlertas {
  generar(alerta: NuevaAlerta): Promise<Registro | null>;
}
