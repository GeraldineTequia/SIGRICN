import { Router } from 'express';
import * as catalogo from '../../../dominio/reglas/catalogos';
import { PERMISOS } from '../../../dominio/reglas/permisos';
import { MAGNITUD_MINIMA_TERREMOTO, MENSAJE_MAGNITUD_TERREMOTO } from '../../../dominio/reglas/regla_magnitud';
import { RANGOS_EDAD } from '../../../dominio/reglas/poblacion';
import { TRANSICIONES_ATENCION_ZONA } from '../../../dominio/estados/estados_atencion_zona';
import { TIPOS_EVIDENCIA_PERMITIDOS } from '../../../infraestructura/almacenamiento/AlmacenEvidenciasDisco';
import { asincrono, leer_parametros, responder, responder_listado } from '../../controladores/utilidades_http';
import { obtener_contexto } from '../../middlewares/autenticacion';
import type { ContextoRutas } from './contexto_rutas';

/** Catálogos (valores de dominio y listas de la base), configuración y centro de ayuda: sólo lectura. */
export function registrar_rutas_sistema(api: Router, { contenedor, consulta }: ContextoRutas): void {
  /*
   * Catálogos: las listas de negocio se leen de la colección Catalogos de MongoDB;
   * el resto son valores fijos del dominio de los que depende la lógica (estados, roles, permisos).
   */
  api.get('/catalogos/valores', consulta, (_solicitud, respuesta) => {
    responder(respuesta, {
      catalogos: contenedor.catalogos.valores_publicos(),
      roles: catalogo.ROLES,
      niveles: catalogo.NIVELES_EMERGENCIA,
      estados_emergencia: catalogo.ESTADOS_EMERGENCIA,
      equivalencias_estado_heredado: catalogo.EQUIVALENCIAS_ESTADO_HEREDADO,
      transiciones_atencion_zona: TRANSICIONES_ATENCION_ZONA,
      rangos_edad: RANGOS_EDAD,
      magnitud_minima_terremoto: MAGNITUD_MINIMA_TERREMOTO,
      mensaje_magnitud: MENSAJE_MAGNITUD_TERREMOTO,
      permisos: PERMISOS,
      tipos_evidencia: TIPOS_EVIDENCIA_PERMITIDOS,
      moneda: catalogo.MONEDA,
    });
  });
  api.get(
    '/catalogos/ubicaciones',
    asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.busqueda.ubicaciones(obtener_contexto(solicitud)))),
  );

  /* ------------- Configuración del sistema y centro de ayuda (sólo lectura) ------------- */
  api.get(
    '/configuracion/sistema',
    consulta,
    asincrono(async (solicitud, respuesta) => responder(respuesta, await contenedor.configuracion_sistema.obtener(obtener_contexto(solicitud)))),
  );
  api.get(
    '/articulos-ayuda',
    consulta,
    asincrono(async (solicitud, respuesta) => responder_listado(respuesta, await contenedor.articulos_ayuda.listar(leer_parametros(solicitud), obtener_contexto(solicitud)))),
  );
}
