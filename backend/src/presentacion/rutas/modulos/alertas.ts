import { Router } from 'express';
import * as catalogo from '../../../dominio/reglas/catalogos';
import { asincrono, leer_identificador, leer_parametros, responder } from '../../controladores/utilidades_http';
import { obtener_contexto, requerir_permiso } from '../../middlewares/autenticacion';
import type { ContextoRutas } from './contexto_rutas';

/** Alertas y notificaciones. */
export function registrar_rutas_alertas(api: Router, { contenedor, consulta }: ContextoRutas): void {
  /* ------------------------ Alertas y notificaciones ------------------------ */
  api.get(
    '/alertas',
    consulta,
    asincrono(async (solicitud, respuesta) => {
      const parametros = leer_parametros(solicitud);
      responder(
        respuesta,
        await contenedor.alertas.listar_para_usuario(obtener_contexto(solicitud), {
          solo_no_leidas: parametros.solo_no_leidas === 'true',
          severidad: catalogo.SEVERIDADES_ALERTA.includes(parametros.severidad as catalogo.SeveridadAlerta) ? parametros.severidad : undefined,
        }),
      );
    }),
  );
  api.post(
    '/alertas/lectura-masiva',
    consulta,
    asincrono(async (solicitud, respuesta) => {
      const cantidad = await contenedor.alertas.marcar_todas_leidas(obtener_contexto(solicitud));
      responder(respuesta, { marcadas: cantidad }, 200, `${cantidad} alertas marcadas como leídas.`);
    }),
  );
  api.patch(
    '/alertas/:identificador/lectura',
    consulta,
    asincrono(async (solicitud, respuesta) => {
      await contenedor.alertas.marcar_leida(leer_identificador(solicitud), obtener_contexto(solicitud));
      responder(respuesta, null, 200, 'Alerta marcada como leída.');
    }),
  );
  api.get(
    '/alertas/resumen-entrega',
    requerir_permiso('administrar_cuentas'),
    asincrono(async (_solicitud, respuesta) => responder(respuesta, await contenedor.alertas.resumen_entrega())),
  );
}
