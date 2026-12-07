import { Router } from 'express';
import multer from 'multer';
import { TIPOS_EVIDENCIA_PERMITIDOS } from '../../../infraestructura/almacenamiento/AlmacenEvidenciasDisco';
import { crear_rutas_entidad } from '../../controladores/controlador_entidad';
import { asincrono, leer_identificador, leer_parametros, responder, responder_listado } from '../../controladores/utilidades_http';
import { obtener_contexto, requerir_permiso } from '../../middlewares/autenticacion';
import { ErrorValidacion } from '../../../dominio/errores';
import type { ContextoRutas } from './contexto_rutas';

/** Centros de acopio, donaciones, reportes ciudadanos y fondos. */
export function registrar_rutas_donaciones(api: Router, { contenedor, consulta }: ContextoRutas): void {
  /* ------------------------ Centros y donaciones ------------------------ */
  api.use('/centros-donacion', crear_rutas_entidad(contenedor.centros));
  api.use(
    '/donaciones',
    crear_rutas_entidad(contenedor.donaciones, {
      mensajes: { creado: 'Donación registrada (pendiente de verificación).' },
      // EP-11: donación ciudadana en línea. Van antes de "/:identificador" para no confundirse con un id.
      rutas_previas: (enrutador) => {
        enrutador.get(
          '/mias',
          requerir_permiso('donar'),
          asincrono(async (solicitud, respuesta) => responder_listado(respuesta, await contenedor.donaciones.mis_donaciones(leer_parametros(solicitud), obtener_contexto(solicitud)))),
        );
        enrutador.post(
          '/en-linea',
          requerir_permiso('donar'),
          asincrono(async (solicitud, respuesta) => {
            const resultado = await contenedor.donaciones.donar_en_linea(solicitud.body, obtener_contexto(solicitud));
            responder(respuesta, resultado, 201, 'Donación iniciada. Completa el pago para confirmarla.');
          }),
        );
        enrutador.post(
          '/pasarela-prueba/respuesta',
          requerir_permiso('donar'),
          asincrono(async (solicitud, respuesta) => {
            const donacion = await contenedor.donaciones.responder_pago_simulado(solicitud.body, obtener_contexto(solicitud));
            const confirmada = donacion.estado === 'confirmada';
            responder(respuesta, donacion, 200, confirmada ? 'Tu donación fue confirmada. Te enviamos un correo de confirmación.' : 'El pago fue rechazado. La donación no se sumó a los fondos.');
          }),
        );
      },
      rutas_adicionales: (enrutador) => {
        enrutador.patch(
          '/:identificador/estado',
          requerir_permiso('registrar_donaciones'),
          asincrono(async (solicitud, respuesta) =>
            responder(respuesta, await contenedor.donaciones.cambiar_estado(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud)), 200, 'Estado de la donación actualizado.'),
          ),
        );
      },
    }),
  );

  /* ------------------------- Reportes ciudadanos ------------------------- */
  const carga_evidencia = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: contenedor.configuracion.evidencia_tamano_maximo_bytes, files: 1 },
    fileFilter: (_solicitud, archivo, aceptar) => aceptar(null, TIPOS_EVIDENCIA_PERMITIDOS.includes(archivo.mimetype)),
  });
  api.use(
    '/reportes-ciudadanos',
    crear_rutas_entidad(contenedor.reportes_ciudadanos, {
      mensajes: { creado: 'Reporte ciudadano registrado como pendiente.' },
      rutas_adicionales: (enrutador) => {
        enrutador.patch(
          '/:identificador/estado',
          requerir_permiso('gestionar_reportes_ciudadanos'),
          asincrono(async (solicitud, respuesta) =>
            responder(respuesta, await contenedor.reportes_ciudadanos.cambiar_estado(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud)), 200, 'Estado del reporte actualizado.'),
          ),
        );
        enrutador.post(
          '/:identificador/evidencia',
          requerir_permiso('gestionar_reportes_ciudadanos'),
          carga_evidencia.single('evidencia'),
          asincrono(async (solicitud, respuesta) => {
            if (!solicitud.file) throw new ErrorValidacion({ evidencia: 'Adjunta una imagen JPG, PNG o un PDF de máximo 5 MB.' });
            const actualizado = await contenedor.reportes_ciudadanos.guardar_evidencia(
              leer_identificador(solicitud),
              { nombre_original: solicitud.file.originalname, tipo_mime: solicitud.file.mimetype, contenido: solicitud.file.buffer },
              obtener_contexto(solicitud),
            );
            responder(respuesta, actualizado, 200, 'Evidencia adjuntada.');
          }),
        );
        enrutador.get(
          '/:identificador/evidencia',
          requerir_permiso('consultar_datos_restringidos'),
          asincrono(async (solicitud, respuesta) => {
            const evidencia = await contenedor.reportes_ciudadanos.leer_evidencia(leer_identificador(solicitud), obtener_contexto(solicitud));
            respuesta.setHeader('Content-Type', evidencia.tipo_mime);
            respuesta.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(evidencia.nombre)}"`);
            respuesta.setHeader('X-Content-Type-Options', 'nosniff');
            respuesta.send(Buffer.from(evidencia.contenido));
          }),
        );
      },
    }),
  );

  /* -------------------------------- Fondos -------------------------------- */
  api.use(
    '/fondos',
    crear_rutas_entidad(contenedor.fondos, {
      rutas_previas: (enrutador) => {
        enrutador.get(
          '/resumen',
          consulta,
          requerir_permiso('gestionar_recursos_y_fondos'),
          asincrono(async (solicitud, respuesta) => {
            const parametros = leer_parametros(solicitud);
            responder(respuesta, await contenedor.fondos.resumen(obtener_contexto(solicitud), parametros.catastrofe_id));
          }),
        );
      },
      rutas_adicionales: (enrutador) => {
        enrutador.post(
          '/:identificador/movimientos',
          requerir_permiso('gestionar_recursos_y_fondos'),
          asincrono(async (solicitud, respuesta) => {
            const resultado = await contenedor.fondos.registrar_movimiento(leer_identificador(solicitud), solicitud.body, obtener_contexto(solicitud));
            responder(respuesta, resultado, resultado.es_repeticion ? 200 : 201, resultado.es_repeticion ? 'El movimiento ya estaba registrado.' : 'Movimiento registrado.');
          }),
        );
        enrutador.get(
          '/:identificador/movimientos',
          consulta,
          asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.fondos.listar_movimientos(leer_identificador(solicitud), obtener_contexto(solicitud)))),
        );
      },
    }),
  );
}
