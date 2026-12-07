import type {
  Alerta,
  ArticuloAyuda,
  Asignacion,
  CoincidenciaGeocodificacion,
  ConfiguracionSistema,
  CuentaDirectorio,
  Donacion,
  Listado,
  ElementoMapa,
  Emergencia,
  Fondo,
  HistorialEstado,
  IndicadoresTablero,
  MovimientoFondo,
  MovimientoRecurso,
  Recurso,
  RecursoHumano,
  ResumenFondos,
  RegistroBase,
  SerieMensual,
  Usuario,
  ValoresCatalogos,
  Zona,
} from '../tipos/api';
import { descargar, establecer_token_csrf, solicitar } from './cliente_api';
import { nueva_clave_idempotencia } from '../utilidades/formato';
import { crear_servicio_entidad, type ParametrosListado } from './servicio_entidad';

/* ------------------------------ Autenticación ------------------------------ */
export interface DatosSesion {
  usuario: Usuario;
  token_csrf: string;
  inactividad_minutos: number;
}

export const servicio_autenticacion = {
  async consultar_sesion(): Promise<DatosSesion> {
    const respuesta = await solicitar<DatosSesion>('/auth/sesion', { silenciar_expiracion: true, automatica: true });
    establecer_token_csrf(respuesta.datos.token_csrf);
    return respuesta.datos;
  },
  async iniciar_sesion(correo: string, password: string): Promise<{ datos: DatosSesion; mensaje: string }> {
    const respuesta = await solicitar<DatosSesion>('/auth/inicio-sesion', { metodo: 'POST', cuerpo: { correo, password }, silenciar_expiracion: true });
    establecer_token_csrf(respuesta.datos.token_csrf);
    return { datos: respuesta.datos, mensaje: respuesta.mensaje ?? 'Sesión iniciada.' };
  },
  async cerrar_sesion(): Promise<void> {
    await solicitar('/auth/cierre-sesion', { metodo: 'POST', silenciar_expiracion: true });
    establecer_token_csrf('');
  },
  async registrar(datos: Record<string, unknown>): Promise<string> {
    return (await solicitar('/auth/registro', { metodo: 'POST', cuerpo: datos, silenciar_expiracion: true })).mensaje ?? 'Tu cuenta fue creada con éxito.';
  },
  async solicitar_recuperacion(correo: string): Promise<{ mensaje: string; correo_configurado: boolean }> {
    const respuesta = await solicitar<{ correo_configurado: boolean }>('/auth/recuperar-contrasena', { metodo: 'POST', cuerpo: { correo }, silenciar_expiracion: true });
    return { mensaje: respuesta.mensaje ?? '', correo_configurado: respuesta.datos.correo_configurado };
  },
  async restablecer(datos: Record<string, unknown>): Promise<string> {
    return (await solicitar('/auth/restablecer-contrasena', { metodo: 'POST', cuerpo: datos, silenciar_expiracion: true })).mensaje ?? 'Tu contraseña fue actualizada.';
  },
  /** Registra actividad del usuario cuando trabaja sin generar solicitudes (por ejemplo, llenando un formulario). */
  async registrar_actividad(): Promise<void> {
    await solicitar('/auth/actividad', { metodo: 'POST' });
  },
};

/* ------------------------------ Entidades ------------------------------ */
export const servicio_emergencias = {
  ...crear_servicio_entidad<Emergencia>('/emergencias'),
  async cambiar_estado(id: string, estado: string, observacion?: string) {
    const respuesta = await solicitar<Emergencia>(`/emergencias/${id}/transiciones`, { metodo: 'POST', cuerpo: { estado, ...(observacion ? { observacion } : {}) } });
    return { registro: respuesta.datos, mensaje: respuesta.mensaje ?? 'Estado actualizado.' };
  },
  async historial(id: string): Promise<HistorialEstado[]> {
    return (await solicitar<HistorialEstado[]>(`/emergencias/${id}/historial`)).datos;
  },
};

export const servicio_zonas = {
  ...crear_servicio_entidad<Zona>('/zonas'),
  async cambiar_atencion(id: string, estado_atencion: string, observacion?: string) {
    const respuesta = await solicitar<Zona>(`/zonas/${id}/atencion`, { metodo: 'PATCH', cuerpo: { estado_atencion, ...(observacion ? { observacion } : {}) } });
    return { registro: respuesta.datos, mensaje: respuesta.mensaje ?? 'Estado de atención actualizado.' };
  },
  async historial(id: string): Promise<HistorialEstado[]> {
    return (await solicitar<HistorialEstado[]>(`/zonas/${id}/historial`)).datos;
  },
  async prioridad_sugerida(id: string): Promise<{ prioridad: string; motivos: string[] }> {
    return (await solicitar<{ prioridad: string; motivos: string[] }>(`/zonas/${id}/prioridad-sugerida`)).datos;
  },
};

export const servicio_poblacion = crear_servicio_entidad<RegistroBase>('/poblacion-afectada');
export const servicio_familias = crear_servicio_entidad<RegistroBase>('/familias');
export const servicio_personas = {
  ...crear_servicio_entidad<RegistroBase>('/personas-afectadas'),
  async resumen(catastrofe_id?: string): Promise<{ total_registradas: number; por_grupo_edad: Record<string, number>; por_condicion_vulnerabilidad: Record<string, number> }> {
    return (await solicitar<{ total_registradas: number; por_grupo_edad: Record<string, number>; por_condicion_vulnerabilidad: Record<string, number> }>('/personas-afectadas/resumen', { parametros: { catastrofe_id } })).datos;
  },
};
export const servicio_necesidades = crear_servicio_entidad<RegistroBase>('/necesidades');
export const servicio_centros = crear_servicio_entidad<RegistroBase>('/centros-donacion');

/** EP-11: donación ciudadana en línea (HU-041, HU-043, HU-044). */
export interface MiDonacion {
  id: string;
  catastrofe_id: string;
  emergencia_titulo?: string;
  valor: number;
  metodo_pago: string;
  fecha: string;
  estado: string;
  referencia_pago: string | null;
}

export const servicio_donaciones = {
  ...crear_servicio_entidad<Donacion>('/donaciones'),
  async mias(parametros: ParametrosListado = {}, automatica = false): Promise<Listado<MiDonacion>> {
    const respuesta = await solicitar<MiDonacion[]>('/donaciones/mias', { parametros, automatica });
    return { elementos: respuesta.datos, paginacion: respuesta.paginacion ?? { total: respuesta.datos.length, pagina: 1, limite: respuesta.datos.length, total_paginas: 1 } };
  },
  async donar_en_linea(datos: { catastrofe_id: string; valor: number; metodo_pago: string }) {
    const respuesta = await solicitar<{ donacion: Donacion; referencia: string; pasarela_simulada: boolean }>('/donaciones/en-linea', { metodo: 'POST', cuerpo: datos });
    return { ...respuesta.datos, mensaje: respuesta.mensaje ?? 'Donación iniciada.' };
  },
  async responder_pago_prueba(referencia: string, resultado: 'aprobado' | 'rechazado') {
    const respuesta = await solicitar<Donacion>('/donaciones/pasarela-prueba/respuesta', { metodo: 'POST', cuerpo: { referencia, resultado } });
    return { registro: respuesta.datos, mensaje: respuesta.mensaje ?? '' };
  },
  async cambiar_estado(id: string, estado: string) {
    const respuesta = await solicitar<Donacion>(`/donaciones/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado } });
    return { registro: respuesta.datos, mensaje: respuesta.mensaje ?? 'Estado actualizado.' };
  },
};

/* ---------------------- Recursos, asignaciones y fondos ---------------------- */

// Cada movimiento lleva una clave única: si la red reintenta, el backend no lo registra dos veces.

export const servicio_recursos = {
  ...crear_servicio_entidad<Recurso>('/recursos'),
  async movimientos(id: string): Promise<MovimientoRecurso[]> {
    return (await solicitar<MovimientoRecurso[]>(`/recursos/${encodeURIComponent(id)}/movimientos`)).datos;
  },
  async registrar_movimiento(id: string, datos: { tipo: string; cantidad: number; motivo: string }) {
    const respuesta = await solicitar<unknown>(`/recursos/${encodeURIComponent(id)}/movimientos`, {
      metodo: 'POST',
      cuerpo: { ...datos, clave_idempotencia: nueva_clave_idempotencia() },
    });
    return respuesta.mensaje ?? 'Movimiento registrado.';
  },
};

const base_asignaciones = crear_servicio_entidad<Asignacion>('/asignaciones');
export const servicio_asignaciones = {
  ...base_asignaciones,
  crear: (datos: Record<string, unknown>) => base_asignaciones.crear({ ...datos, clave_idempotencia: nueva_clave_idempotencia() }),
  async registrar_movimiento(id: string, datos: { tipo: 'entrega' | 'devolucion'; cantidad: number; observaciones?: string | null }) {
    const respuesta = await solicitar<unknown>(`/asignaciones/${encodeURIComponent(id)}/movimientos`, {
      metodo: 'POST',
      cuerpo: { ...datos, clave_idempotencia: nueva_clave_idempotencia() },
    });
    return respuesta.mensaje ?? 'Movimiento registrado.';
  },
};

export const servicio_recursos_humanos = {
  ...crear_servicio_entidad<RecursoHumano>('/recursos-humanos'),
  async asignar(id: string, datos: { catastrofe_id: string; zona_id: string }) {
    return (await solicitar<RecursoHumano>(`/recursos-humanos/${encodeURIComponent(id)}/asignacion`, { metodo: 'PUT', cuerpo: datos })).mensaje ?? 'Equipo asignado.';
  },
  async liberar(id: string) {
    return (await solicitar<RecursoHumano>(`/recursos-humanos/${encodeURIComponent(id)}/asignacion`, { metodo: 'DELETE' })).mensaje ?? 'Equipo liberado.';
  },
};

export const servicio_fondos = {
  ...crear_servicio_entidad<Fondo>('/fondos'),
  async resumen(catastrofe_id?: string, automatica = false): Promise<ResumenFondos> {
    return (await solicitar<ResumenFondos>('/fondos/resumen', { parametros: catastrofe_id ? { catastrofe_id } : {}, automatica })).datos;
  },
  async movimientos(id: string): Promise<MovimientoFondo[]> {
    return (await solicitar<MovimientoFondo[]>(`/fondos/${encodeURIComponent(id)}/movimientos`)).datos;
  },
  async registrar_movimiento(id: string, datos: Record<string, unknown>) {
    const respuesta = await solicitar<unknown>(`/fondos/${encodeURIComponent(id)}/movimientos`, {
      metodo: 'POST',
      cuerpo: { ...datos, clave_idempotencia: nueva_clave_idempotencia() },
    });
    return respuesta.mensaje ?? 'Movimiento registrado.';
  },
};

/* ------------------------------ Cuentas ------------------------------ */
export const servicio_cuentas = {
  ...crear_servicio_entidad<CuentaDirectorio>('/usuarios'),
  async cambiar_rol(id: string, rol: string) {
    return (await solicitar<CuentaDirectorio>(`/usuarios/${id}/rol`, { metodo: 'PATCH', cuerpo: { rol } })).mensaje ?? 'Rol actualizado.';
  },
  async cambiar_estado(id: string, estado: string) {
    return (await solicitar<CuentaDirectorio>(`/usuarios/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado } })).mensaje ?? 'Estado actualizado.';
  },
};

/* --------------------------- Consultas generales --------------------------- */
export const servicio_tablero = {
  async indicadores(parametros: ParametrosListado = {}, automatica = false): Promise<IndicadoresTablero> {
    return (await solicitar<IndicadoresTablero>('/tablero/indicadores', { parametros, automatica })).datos;
  },
  async serie_mensual(parametros: ParametrosListado = {}, automatica = false): Promise<SerieMensual> {
    return (await solicitar<SerieMensual>('/tablero/serie-mensual', { parametros, automatica })).datos;
  },
  /** Años con emergencias registradas (calculados en MongoDB). */
  async anios(parametros: ParametrosListado = {}, automatica = false): Promise<number[]> {
    return (await solicitar<number[]>('/tablero/anios', { parametros, automatica })).datos;
  },
};

export const servicio_mapa = {
  async consultar(parametros: ParametrosListado = {}, automatica = false): Promise<{ elementos: ElementoMapa[]; pendientes_ubicacion: number }> {
    return (await solicitar<{ elementos: ElementoMapa[]; pendientes_ubicacion: number }>('/mapa', { parametros, automatica })).datos;
  },
};

export const servicio_geocodificacion = {
  async buscar(parametros: Record<string, string>): Promise<{ coincidencias: CoincidenciaGeocodificacion[]; atribucion: string }> {
    return (await solicitar<{ coincidencias: CoincidenciaGeocodificacion[]; atribucion: string }>('/geocodificacion', { parametros })).datos;
  },
  async inversa(latitud: number, longitud: number): Promise<string | null> {
    return (await solicitar<{ direccion_aproximada: string | null }>('/geocodificacion/inversa', { parametros: { latitud, longitud } })).datos.direccion_aproximada;
  },
};

export const servicio_alertas = {
  async listar(parametros: ParametrosListado = {}, automatica = false): Promise<{ elementos: Alerta[]; no_leidas: number }> {
    return (await solicitar<{ elementos: Alerta[]; no_leidas: number }>('/alertas', { parametros, automatica })).datos;
  },
  async marcar_leida(id: string): Promise<void> {
    await solicitar(`/alertas/${id}/lectura`, { metodo: 'PATCH' });
  },
  async marcar_todas(): Promise<string> {
    return (await solicitar('/alertas/lectura-masiva', { metodo: 'POST' })).mensaje ?? 'Alertas marcadas como leídas.';
  },
  async resumen_entrega(): Promise<{ total_alertas: number; lecturas_registradas: number; leidas: number }> {
    return (await solicitar<{ total_alertas: number; lecturas_registradas: number; leidas: number }>('/alertas/resumen-entrega', { automatica: true })).datos;
  },
};

export const servicio_catalogos = {
  /** Catálogos de MongoDB (colección Catalogos) y valores fijos del dominio. */
  async valores(automatica = false): Promise<ValoresCatalogos> {
    return (await solicitar<ValoresCatalogos>('/catalogos/valores', { automatica })).datos;
  },
  async ubicaciones(): Promise<{ departamentos: string[]; municipios: { departamento: string; municipio: string }[] }> {
    return (await solicitar<{ departamentos: string[]; municipios: { departamento: string; municipio: string }[] }>('/catalogos/ubicaciones', { automatica: true })).datos;
  },
  async buscar(texto: string): Promise<{ tipo: string; id: string; titulo: string; subtitulo: string }[]> {
    return (await solicitar<{ tipo: string; id: string; titulo: string; subtitulo: string }[]>('/busqueda', { parametros: { q: texto } })).datos;
  },
};

/* ---------------- Configuración del sistema y ayuda (sólo lectura en la interfaz) ---------------- */
export const servicio_configuracion = {
  async obtener(automatica = false): Promise<ConfiguracionSistema> {
    return (await solicitar<ConfiguracionSistema>('/configuracion/sistema', { automatica })).datos;
  },
};

export const servicio_articulos_ayuda = crear_servicio_entidad<ArticuloAyuda>('/articulos-ayuda');

export const servicio_reportes_pdf = {
  generar: (parametros: Record<string, string>) => descargar('/reportes-pdf', parametros),
  /** HU-056: informe completo de una emergencia. */
  informe_emergencia: (emergencia_id: string) => descargar(`/reportes-pdf/emergencias/${encodeURIComponent(emergencia_id)}`),
};
