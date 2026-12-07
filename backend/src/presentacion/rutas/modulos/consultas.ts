import { Router } from 'express';
import { asincrono, leer_identificador, leer_parametros, responder } from '../../controladores/utilidades_http';
import { obtener_contexto, requerir_permiso } from '../../middlewares/autenticacion';
import type { ContextoRutas } from './contexto_rutas';

/** Búsqueda global, dashboard, mapa, geocodificación y reportes PDF. */
export function registrar_rutas_consultas(api: Router, { contenedor, limites }: ContextoRutas): void {
  api.get(
    '/busqueda',
    asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.busqueda.buscar(leer_parametros(solicitud), obtener_contexto(solicitud)))),
  );

  /* ------------------------- Dashboard y mapa ------------------------- */
  api.get(
    '/tablero/indicadores',
    requerir_permiso('consultar_mapa_y_dashboard'),
    asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.tablero.indicadores(leer_parametros(solicitud), obtener_contexto(solicitud)))),
  );
  api.get(
    '/tablero/serie-mensual',
    requerir_permiso('consultar_mapa_y_dashboard'),
    asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.tablero.serie_mensual(leer_parametros(solicitud), obtener_contexto(solicitud)))),
  );
  api.get(
    '/tablero/anios',
    requerir_permiso('consultar_mapa_y_dashboard'),
    asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.tablero.anios_disponibles(leer_parametros(solicitud), obtener_contexto(solicitud)))),
  );
  api.get(
    '/mapa',
    requerir_permiso('consultar_mapa_y_dashboard'),
    asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.mapa.consultar(leer_parametros(solicitud), obtener_contexto(solicitud)))),
  );

  /* --------------------------- Geocodificación --------------------------- */
  api.get(
    '/geocodificacion',
    requerir_permiso('editar_registros_operativos'),
    limites.geocodificacion,
    asincrono(async (solicitud, respuesta) => {
      const coincidencias = await contenedor.geocodificacion.buscar(leer_parametros(solicitud), obtener_contexto(solicitud));
      responder(respuesta, { coincidencias, atribucion: '© OpenStreetMap contributors · Nominatim' });
    }),
  );
  api.get(
    '/geocodificacion/inversa',
    requerir_permiso('editar_registros_operativos'),
    limites.geocodificacion,
    asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.geocodificacion.inversa(leer_parametros(solicitud), obtener_contexto(solicitud)))),
  );

  /* ------------------------------ Reportes PDF ------------------------------ */
  /** HU-056: informe completo de una emergencia (sólo administrador). */
  api.get(
    '/reportes-pdf/emergencias/:identificador',
    requerir_permiso('gestionar_emergencias'),
    limites.reportes_pdf,
    asincrono(async (solicitud, respuesta) => {
      const reporte = await contenedor.reportes_pdf.generar_informe_emergencia(leer_identificador(solicitud), obtener_contexto(solicitud));
      respuesta.setHeader('Content-Type', 'application/pdf');
      respuesta.setHeader('Content-Disposition', `attachment; filename="${reporte.nombre_archivo}"`);
      respuesta.setHeader('X-Total-Filas', String(reporte.filas));
      respuesta.send(Buffer.from(reporte.contenido));
    }),
  );
  api.get(
    '/reportes-pdf',
    requerir_permiso('exportar_informacion'),
    limites.reportes_pdf,
    asincrono(async (solicitud, respuesta) => {
      const reporte = await contenedor.reportes_pdf.generar(leer_parametros(solicitud), obtener_contexto(solicitud));
      respuesta.setHeader('Content-Type', 'application/pdf');
      respuesta.setHeader('Content-Disposition', `attachment; filename="${reporte.nombre_archivo}"`);
      respuesta.setHeader('X-Total-Filas', String(reporte.filas));
      respuesta.send(Buffer.from(reporte.contenido));
    }),
  );
}
