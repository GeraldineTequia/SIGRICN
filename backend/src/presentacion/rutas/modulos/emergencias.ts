import { Router } from 'express';
import { crear_rutas_entidad } from '../../controladores/controlador_entidad';
import { asincrono, leer_identificador, responder } from '../../controladores/utilidades_http';
import { obtener_contexto, requerir_permiso } from '../../middlewares/autenticacion';
import type { ContextoRutas } from './contexto_rutas';

/** Emergencias y zonas afectadas. */
export function registrar_rutas_emergencias(api: Router, { contenedor, consulta }: ContextoRutas): void {
  /* ----------------------------- Emergencias ----------------------------- */
  api.use(
    '/emergencias',
    crear_rutas_entidad(contenedor.emergencias, {
      mensajes: { creado: 'Emergencia registrada con éxito.', actualizado: 'Emergencia actualizada.', eliminado: 'Emergencia eliminada.' },
      rutas_adicionales: (enrutador) => {
        enrutador.post(
          '/:identificador/transiciones',
          requerir_permiso('gestionar_emergencias'),
          asincrono(async (solicitud, respuesta) =>
            responder(respuesta, await contenedor.emergencias.cambiar_estado(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud)), 200, 'Estado de la emergencia actualizado.'),
          ),
        );
        enrutador.get(
          '/:identificador/historial',
          consulta,
          asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.emergencias.historial(leer_identificador(solicitud), obtener_contexto(solicitud)))),
        );
      },
    }),
  );

  /* -------------------------------- Zonas -------------------------------- */
  api.use(
    '/zonas',
    crear_rutas_entidad(contenedor.zonas, {
      mensajes: { creado: 'Zona registrada con éxito.', actualizado: 'Zona actualizada.', eliminado: 'Zona eliminada.' },
      rutas_adicionales: (enrutador) => {
        enrutador.patch(
          '/:identificador/atencion',
          requerir_permiso('cambiar_estados'),
          asincrono(async (solicitud, respuesta) =>
            responder(respuesta, await contenedor.zonas.cambiar_estado_atencion(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud)), 200, 'Estado de atención actualizado.'),
          ),
        );
        enrutador.get(
          '/:identificador/historial',
          consulta,
          asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.zonas.historial(leer_identificador(solicitud), obtener_contexto(solicitud)))),
        );
        enrutador.get(
          '/:identificador/prioridad-sugerida',
          consulta,
          asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.zonas.sugerir_prioridad(leer_identificador(solicitud), obtener_contexto(solicitud)))),
        );
      },
    }),
  );
}
