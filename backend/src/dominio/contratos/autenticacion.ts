import type { Rol } from '../reglas/catalogos';
import type { IRepositorioEntidad, Registro } from './repositorio';

/** Usuario autenticado tal como lo ven los servicios (sin hash ni datos internos). */
export interface UsuarioAutenticado {
  id: string;
  nombre: string;
  apellido: string;
  correo: string;
  rol: Rol;
  estado: string;
}

export interface CredencialesAlmacenadas {
  usuario: Registro;
  password_hash: string;
}

export interface IRepositorioUsuarios extends IRepositorioEntidad {
  buscar_credenciales(correo: string): Promise<CredencialesAlmacenadas | null>;
  existe_correo(correo: string): Promise<boolean>;
  crear_cuenta(datos: Record<string, unknown>, password_hash: string): Promise<Registro>;
  actualizar_password(id: string, password_hash: string): Promise<void>;
  registrar_ultima_sesion(id: string, fecha: Date): Promise<void>;
}

export type ResultadoVerificacionCodigo = 'valido' | 'incorrecto' | 'vencido' | 'sin_codigo';

export interface IRepositorioTokensRecuperacion {
  guardar(usuario_id: string, token_hash: string, vence_en: Date): Promise<void>;
  /**
   * HU-004. Compara el código con el último código sin usar del usuario. Si coincide y está vigente
   * lo marca como usado de forma atómica. Los intentos fallidos se cuentan y, al llegar al máximo,
   * el código queda invalidado (evita adivinarlo por fuerza bruta).
   */
  verificar(usuario_id: string, token_hash: string, ahora: Date, intentos_maximos: number): Promise<ResultadoVerificacionCodigo>;
  invalidar_de_usuario(usuario_id: string): Promise<void>;
}

export interface IHashContrasenas {
  generar(contrasena: string): Promise<string>;
  comparar(contrasena: string, hash: string): Promise<boolean>;
}

export interface IGestorSesiones {
  /** Elimina las sesiones persistidas de un usuario (cambio de contraseña, desactivación). */
  invalidar_sesiones_usuario(usuario_id: string): Promise<number>;
}
