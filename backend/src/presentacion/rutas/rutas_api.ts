import { Router } from 'express';
import type { Contenedor } from '../../composicion/contenedor';
import { verificar_mongodb } from '../../infraestructura/persistencia/conexion';
import { crear_rutas_autenticacion } from '../controladores/controlador_autenticacion';
import { crear_controlador_eventos } from '../controladores/controlador_eventos';
import { asincrono } from '../controladores/utilidades_http';
import { CABECERA_AUTOMATICA, requerir_autenticacion, requerir_permiso } from '../middlewares/autenticacion';
import { crear_limites } from '../middlewares/limites';
import type { ContextoRutas } from './modulos/contexto_rutas';
import { registrar_rutas_alertas } from './modulos/alertas';
import { registrar_rutas_consultas } from './modulos/consultas';
import { registrar_rutas_cuentas } from './modulos/cuentas';
import { registrar_rutas_donaciones } from './modulos/donaciones';
import { registrar_rutas_emergencias } from './modulos/emergencias';
import { registrar_rutas_poblacion } from './modulos/poblacion';
import { registrar_rutas_recursos } from './modulos/recursos';
import { registrar_rutas_sistema } from './modulos/sistema';

/** Ensambla todas las rutas de la API REST bajo /api. */
export function crear_rutas_api(contenedor: Contenedor): Router {
  const api = Router();
  const { configuracion } = contenedor;
  const limites = crear_limites(configuracion.es_prueba);
  const autenticado = requerir_autenticacion(contenedor.autenticacion, configuracion.sesion_inactividad_ms);
  const consulta = requerir_permiso('consultar_informacion_operativa');

  /* ------------------------------ Públicas ------------------------------ */
  api.get(
    '/salud',
    asincrono(async (_solicitud, respuesta) => {
      const mongodb = await verificar_mongodb();
      respuesta.status(mongodb.conectado ? 200 : 503).json({
        exito: mongodb.conectado,
        datos: { servidor: 'activo', mongodb, correo_configurado: contenedor.correo.esta_configurado(), fecha: new Date().toISOString() },
      });
    }),
  );
  api.use('/auth', crear_rutas_autenticacion(contenedor, limites));

  /* --------------------------- Desde aquí: 401 --------------------------- */
  api.use(autenticado);

  api.get('/eventos', (solicitud, _respuesta, siguiente) => {
    // El canal SSE es automático: no debe contar como actividad del usuario.
    solicitud.headers[CABECERA_AUTOMATICA] = '1';
    siguiente();
  }, crear_controlador_eventos(contenedor.publicador, contenedor.autenticacion, configuracion.sesion_inactividad_ms));

  const contexto: ContextoRutas = { contenedor, limites, consulta };
  for (const registrar of [
    registrar_rutas_sistema,
    registrar_rutas_consultas,
    registrar_rutas_cuentas,
    registrar_rutas_emergencias,
    registrar_rutas_poblacion,
    registrar_rutas_donaciones,
    registrar_rutas_recursos,
    registrar_rutas_alertas,
  ]) {
    registrar(api, contexto);
  }

  return api;
}
