import type { RequestHandler } from 'express';
import type { Contenedor } from '../../../composicion/contenedor';
import type { crear_limites } from '../../middlewares/limites';

/** Dependencias comunes que reciben los registradores de rutas de cada módulo. */
export interface ContextoRutas {
  contenedor: Contenedor;
  limites: ReturnType<typeof crear_limites>;
  /** Middleware de permiso de consulta operativa (usuario, funcionario y administrador). */
  consulta: RequestHandler;
}
