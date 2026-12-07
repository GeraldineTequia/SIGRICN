import { Router } from 'express';
import { crear_rutas_entidad } from '../../controladores/controlador_entidad';
import { asincrono, leer_identificador, responder } from '../../controladores/utilidades_http';
import { obtener_contexto, requerir_permiso } from '../../middlewares/autenticacion';
import type { ContextoRutas } from './contexto_rutas';

/** Recursos materiales, asignaciones y recursos humanos. */
export function registrar_rutas_recursos(api: Router, { contenedor, consulta }: ContextoRutas): void {
  /* --------------------- Recursos y asignaciones --------------------- */
  api.use(
    '/recursos',
    crear_rutas_entidad(contenedor.recursos, {
      rutas_adicionales: (enrutador) => {
        enrutador.post(
          '/:identificador/movimientos',
          requerir_permiso('gestionar_recursos_y_fondos'),
          asincrono(async (solicitud, respuesta) => {
            const resultado = await contenedor.recursos.registrar_movimiento(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud));
            responder(respuesta, resultado, resultado.es_repeticion ? 200 : 201, resultado.es_repeticion ? 'El movimiento ya estaba registrado.' : 'Movimiento registrado.');
          }),
        );
        enrutador.get(
          '/:identificador/movimientos',
          consulta,
          asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.recursos.listar_movimientos(leer_identificador(solicitud), obtener_contexto(solicitud)))),
        );
      },
    }),
  );
  api.use(
    '/asignaciones',
    crear_rutas_entidad(contenedor.asignaciones, {
      mensajes: { creado: 'Asignación confirmada.', eliminado: 'Asignación anulada; lo pendiente volvió al inventario.' },
      rutas_adicionales: (enrutador) => {
        enrutador.post(
          '/:identificador/movimientos',
          requerir_permiso('gestionar_recursos_y_fondos'),
          asincrono(async (solicitud, respuesta) => {
            const resultado = await contenedor.asignaciones.registrar_movimiento(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud));
            responder(respuesta, resultado, resultado.es_repeticion ? 200 : 201, resultado.es_repeticion ? 'El movimiento ya estaba registrado.' : 'Movimiento registrado.');
          }),
        );
      },
    }),
  );
  api.use(
    '/recursos-humanos',
    crear_rutas_entidad(contenedor.recursos_humanos, {
      rutas_adicionales: (enrutador) => {
        enrutador.put(
          '/:identificador/asignacion',
          requerir_permiso('gestionar_recursos_y_fondos'),
          asincrono(async (solicitud, respuesta) =>
            responder(respuesta, await contenedor.recursos_humanos.asignar(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud)), 200, 'Equipo asignado.'),
          ),
        );
        enrutador.delete(
          '/:identificador/asignacion',
          requerir_permiso('gestionar_recursos_y_fondos'),
          asincrono(async (solicitud, respuesta) =>
            responder(respuesta, await contenedor.recursos_humanos.liberar(leer_identificador(solicitud), obtener_contexto(solicitud)), 200, 'Equipo liberado.'),
          ),
        );
      },
    }),
  );
}
