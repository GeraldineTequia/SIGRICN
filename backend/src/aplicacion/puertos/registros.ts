import type { Registro } from '../../dominio/contratos/repositorio';
import type { ContextoSolicitud } from '../dto/contexto';

/** Registro de auditoría de operaciones relevantes (lo implementa ServicioAuditoria). */
export interface IRegistroAuditoria {
  registrar(
    accion: string,
    entidad: string,
    entidad_id: string | null,
    contexto: ContextoSolicitud | null,
    detalle?: Record<string, unknown>,
  ): Promise<void>;
}

/** Historial de cambios de estado (lo implementa ServicioHistorial). */
export interface IRegistroHistorial {
  registrar(
    entidad: string,
    entidad_id: string,
    estado_anterior: string | null,
    estado_nuevo: string,
    contexto: ContextoSolicitud,
    observacion?: string | null,
  ): Promise<Registro>;
  listar(entidad: string, entidad_id: string): Promise<Registro[]>;
}
