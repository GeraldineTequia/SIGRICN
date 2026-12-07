import { Router } from 'express';
import { asincrono, leer_identificador, leer_parametros, responder, responder_listado } from '../../controladores/utilidades_http';
import { obtener_contexto, requerir_permiso } from '../../middlewares/autenticacion';
import type { ContextoRutas } from './contexto_rutas';

/** Gestión de cuentas de usuario (EP-01). */
export function registrar_rutas_cuentas(api: Router, { contenedor }: ContextoRutas): void {
  /* ------------------------------ Usuarios ------------------------------ */
  const usuarios = Router();
  usuarios.use(requerir_permiso('administrar_cuentas'));
  usuarios.get('/', asincrono(async (solicitud, respuesta) => responder_listado(respuesta, await contenedor.cuentas.listar(leer_parametros(solicitud), obtener_contexto(solicitud)))));
  usuarios.get('/:identificador', asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.cuentas.obtener(leer_identificador(solicitud), obtener_contexto(solicitud)))));
  usuarios.patch(
    '/:identificador',
    asincrono(async (solicitud, respuesta) =>
      responder(respuesta, await contenedor.cuentas.editar_datos(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud)), 200, 'Datos de la cuenta actualizados.'),
    ),
  );
  usuarios.patch(
    '/:identificador/rol',
    asincrono(async (solicitud, respuesta) =>
      responder(respuesta, await contenedor.cuentas.cambiar_rol(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud)), 200, 'Rol actualizado.'),
    ),
  );
  usuarios.patch(
    '/:identificador/estado',
    asincrono(async (solicitud, respuesta) =>
      responder(respuesta, await contenedor.cuentas.cambiar_estado(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud)), 200, 'Estado de la cuenta actualizado.'),
    ),
  );
  api.use('/usuarios', usuarios);
}
