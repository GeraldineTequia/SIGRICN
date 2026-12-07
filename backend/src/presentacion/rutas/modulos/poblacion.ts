import { Router } from 'express';
import { crear_rutas_entidad } from '../../controladores/controlador_entidad';
import { asincrono, leer_parametros, responder } from '../../controladores/utilidades_http';
import { obtener_contexto } from '../../middlewares/autenticacion';
import type { ContextoRutas } from './contexto_rutas';

/** Población afectada, familias, personas y necesidades. */
export function registrar_rutas_poblacion(api: Router, { contenedor, consulta }: ContextoRutas): void {
  /* ---------------------- Población, familias, personas ---------------------- */
  api.use('/poblacion-afectada', crear_rutas_entidad(contenedor.poblacion));
  api.use('/familias', crear_rutas_entidad(contenedor.familias));
  api.use(
    '/personas-afectadas',
    crear_rutas_entidad(contenedor.personas, {
      rutas_previas: (enrutador) => {
        // El resumen es agregado (sin datos personales): disponible para cualquier rol autenticado.
        enrutador.get(
          '/resumen',
          consulta,
          asincrono(async (solicitud, respuesta) => {
            const parametros = leer_parametros(solicitud);
            responder(respuesta, await contenedor.personas.resumen(obtener_contexto(solicitud), parametros.catastrofe_id));
          }),
        );
      },
    }),
  );
  api.use('/necesidades', crear_rutas_entidad(contenedor.necesidades));
}
