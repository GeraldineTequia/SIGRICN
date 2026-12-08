/**
 * MODO DEMOSTRACIÓN (solo desarrollo): simula la API de SGRICN dentro del servidor de Vite para poder
 * ver las pantallas sin backend ni MongoDB. NO forma parte de la aplicación ni se incluye en la compilación.
 *
 * Uso:  npm run dev:demo   →   http://localhost:5173
 *
 * - La sesión entra como administrador y el inicio de sesión acepta cualquier correo y contraseña.
 * - Catálogos, configuración y artículos de ayuda salen de las semillas reales del backend.
 * - Indicadores, gráfico y alertas son datos de ejemplo (los filtros no cambian los resultados).
 * - Las pantallas de listados responden vacías y las acciones que guardan datos avisan que requieren el backend.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { ROLES } from '../../backend/src/dominio/reglas/catalogos';
import { TIPOS_CATALOGO } from '../../backend/src/dominio/reglas/catalogos_dinamicos';
import { ARTICULOS_AYUDA_INICIALES, CONFIGURACION_INICIAL, semilla_catalogo } from '../../backend/src/infraestructura/persistencia/semillas/datos_iniciales';

const USUARIO = { id: 'demo-admin', nombre: 'Administrador', apellido: 'Demo', correo: 'admin@demo.local', rol: 'administrador', estado: 'activo' };
const TOKEN_CSRF = 'token-demostracion';
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

let sesion_activa = true;

const ahora = () => new Date().toISOString();
const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

function responder(res: ServerResponse, estado: number, cuerpo: unknown): void {
  res.statusCode = estado;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(cuerpo));
}

const ok = (datos: unknown, extra: Record<string, unknown> = {}) => ({ exito: true, datos, ...extra });

const INDICADORES = () => ({
  emergencias: {
    total: 12,
    por_estado: [
      { clave: 'activa', cantidad: 3 },
      { clave: 'en_atencion', cantidad: 4 },
      { clave: 'controlada', cantidad: 2 },
      { clave: 'finalizada', cantidad: 3 },
    ],
    por_nivel: [
      { clave: 'critica', cantidad: 3 },
      { clave: 'alta', cantidad: 4 },
      { clave: 'media', cantidad: 3 },
      { clave: 'baja', cantidad: 2 },
    ],
    criticas_abiertas: 3,
  },
  zonas: { total: 18, sin_atender: 5, criticas: 4, por_estado_atencion: [{ clave: 'sin_atender', cantidad: 5 }, { clave: 'en_atencion', cantidad: 9 }, { clave: 'atendida', cantidad: 4 }] },
  poblacion: { personas_afectadas: 18450, familias_afectadas: 4210, registros_considerados: 14, categorias: {} },
  necesidades: {
    pendientes: 27,
    criticas_pendientes: [
      { id: 'n1', tipo: 'Agua potable', prioridad: 'critica', descripcion: 'Suministro de agua para albergues' },
      { id: 'n2', tipo: 'Atención médica', prioridad: 'critica', descripcion: 'Brigada médica en zona rural' },
      { id: 'n3', tipo: 'Albergue', prioridad: 'alta', descripcion: 'Carpas para familias desplazadas' },
      { id: 'n4', tipo: 'Alimentos', prioridad: 'alta', descripcion: 'Mercados para 300 familias' },
    ],
  },
  recursos: { unidades_disponibles: 5200, unidades_asignadas: 1800, unidades_entregadas: 1250, insuficientes: 3, agotados: 1 },
  recursos_humanos: [{ clave: 'disponible', cantidad: 42 }, { clave: 'asignado', cantidad: 28 }],
  centros_activos: 7,
  donaciones: [
    { clave: 'Monetaria|confirmada', cantidad: 18, valor_total: 42_500_000 },
    { clave: 'Monetaria|pendiente', cantidad: 4, valor_total: 6_200_000 },
    { clave: 'Alimentos|confirmada', cantidad: 9, valor_total: 0 },
    { clave: 'Ropa|registrada', cantidad: 5, valor_total: 0 },
  ],
  fondos: { asignado: 120_000_000, comprometido: 35_000_000, gastado: 28_000_000, disponible: 57_000_000 },
  generado_en: ahora(),
});

function serie_mensual(anio: number) {
  const base: Record<string, number[]> = {
    Inundación: [2, 3, 4, 6, 8, 5, 3, 2, 4, 7, 9, 6],
    Deslizamiento: [1, 1, 2, 3, 4, 3, 2, 1, 2, 4, 5, 3],
    Terremoto: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    'Incendio forestal': [3, 4, 3, 1, 0, 0, 1, 2, 1, 0, 0, 1],
  };
  const factor = anio % 2 === 0 ? 1 : 0.7;
  return { anio, meses: MESES, series: Object.entries(base).map(([tipo, valores]) => ({ tipo, valores: valores.map((v) => Math.round(v * factor)) })) };
}

const ALERTAS = () => [
  { id: 'a1', tipo: 'necesidad_critica', severidad: 'critica', titulo: 'Necesidad crítica sin atender', mensaje: 'Agua potable: zona sin atención hace más de 24 horas.', entidad: 'necesidades', entidad_id: 'n1', responsable: 'Coordinación', fecha: hace(2), leida: false, leida_en: null, entregada_en: hace(2), creado_en: hace(2), actualizado_en: hace(2) },
  { id: 'a2', tipo: 'inventario_bajo', severidad: 'alta', titulo: 'Inventario bajo el mínimo', mensaje: 'Carpas: quedan 12 unidades disponibles.', entidad: 'recursos', entidad_id: 'r1', responsable: 'Logística', fecha: hace(6), leida: false, leida_en: null, entregada_en: hace(6), creado_en: hace(6), actualizado_en: hace(6) },
  { id: 'a3', tipo: 'donacion_confirmada', severidad: 'media', titulo: 'Donación confirmada', mensaje: 'Ingreso de $2.000.000 COP al fondo de la emergencia.', entidad: 'donaciones', entidad_id: 'd1', responsable: 'Finanzas', fecha: hace(20), leida: true, leida_en: hace(18), entregada_en: hace(20), creado_en: hace(20), actualizado_en: hace(18) },
];

const UBICACIONES = {
  departamentos: ['Antioquia', 'Chocó', 'Cundinamarca', 'Valle del Cauca'],
  municipios: [
    { departamento: 'Antioquia', municipio: 'Medellín' },
    { departamento: 'Antioquia', municipio: 'Itagüí' },
    { departamento: 'Chocó', municipio: 'Quibdó' },
    { departamento: 'Cundinamarca', municipio: 'Bogotá' },
    { departamento: 'Valle del Cauca', municipio: 'Cali' },
  ],
};

function manejar(req: IncomingMessage, res: ServerResponse, ruta: string, consulta: URLSearchParams): void {
  const metodo = req.method ?? 'GET';

  if (ruta === '/auth/csrf') return responder(res, 200, ok({ token_csrf: TOKEN_CSRF }));
  if (ruta === '/auth/sesion') {
    if (!sesion_activa) return responder(res, 401, { exito: false, codigo: 'NO_AUTENTICADO', mensaje: 'Inicia sesión para continuar.' });
    return responder(res, 200, ok({ usuario: USUARIO, token_csrf: TOKEN_CSRF, inactividad_minutos: 240 }));
  }
  if (ruta === '/auth/inicio-sesion' && metodo === 'POST') {
    sesion_activa = true;
    return responder(res, 200, ok({ usuario: USUARIO, token_csrf: TOKEN_CSRF, inactividad_minutos: 240 }, { mensaje: 'Sesión iniciada (modo demostración).' }));
  }
  if (ruta === '/auth/cierre-sesion' && metodo === 'POST') {
    sesion_activa = false;
    return responder(res, 200, ok(null, { mensaje: 'Sesión cerrada.' }));
  }
  if (ruta === '/auth/actividad') return responder(res, 200, ok(null));

  if (ruta === '/eventos') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('event: conectado\ndata: {}\n\n');
    const latido = setInterval(() => res.write(': latido\n\n'), 25_000);
    req.on('close', () => clearInterval(latido));
    return;
  }

  if (metodo !== 'GET') {
    return responder(res, 503, { exito: false, codigo: 'MODO_DEMOSTRACION', mensaje: 'Modo demostración: esta acción necesita el backend real.' });
  }

  if (ruta === '/catalogos/valores') {
    const catalogos = Object.fromEntries(TIPOS_CATALOGO.map((tipo) => [tipo, semilla_catalogo(tipo)]));
    return responder(res, 200, ok({ catalogos, roles: [...ROLES], moneda: 'COP' }));
  }
  if (ruta === '/catalogos/ubicaciones') return responder(res, 200, ok(UBICACIONES));
  if (ruta === '/configuracion/sistema') return responder(res, 200, ok({ id: 'config-demo', ...CONFIGURACION_INICIAL, moneda: 'COP', actualizado_en: null }));
  if (ruta === '/articulos-ayuda') {
    const elementos = ARTICULOS_AYUDA_INICIALES.map((a, i) => ({ id: `ayuda-${i}`, ...a, orden: (i + 1) * 10, activo: true, creado_en: null, actualizado_en: null }));
    return responder(res, 200, ok(elementos, { paginacion: { total: elementos.length, pagina: 1, limite: elementos.length, total_paginas: 1 } }));
  }

  if (ruta === '/tablero/indicadores') return responder(res, 200, ok(INDICADORES()));
  if (ruta === '/tablero/anios') return responder(res, 200, ok([2026, 2025]));
  if (ruta === '/tablero/serie-mensual') return responder(res, 200, ok(serie_mensual(Number(consulta.get('anio')) || 2026)));

  if (ruta === '/alertas') {
    const todas = ALERTAS();
    const lista = consulta.get('solo_no_leidas') === 'true' ? todas.filter((a) => !a.leida) : todas;
    return responder(res, 200, ok({ elementos: lista, no_leidas: todas.filter((a) => !a.leida).length }));
  }
  if (ruta === '/alertas/resumen-entrega') return responder(res, 200, ok({ total_alertas: 3, lecturas_registradas: 3, leidas: 1 }));
  if (ruta === '/mapa') return responder(res, 200, ok({ elementos: [], pendientes_ubicacion: 0 }));
  if (ruta === '/busqueda') return responder(res, 200, ok([]));

  // Cualquier otro listado: vacío y paginado.
  return responder(res, 200, ok([], { paginacion: { total: 0, pagina: 1, limite: 20, total_paginas: 1 } }));
}

export function apiSimulada(): Plugin {
  return {
    name: 'sgricn-api-simulada',
    apply: 'serve',
    configureServer(servidor) {
      servidor.middlewares.use((req, res, siguiente) => {
        const url = req.url ?? '';
        if (!url.startsWith('/api/') && url !== '/api') return siguiente();
        const analizada = new URL(url, 'http://localhost');
        manejar(req, res, analizada.pathname.replace(/^\/api/, '') || '/', analizada.searchParams);
      });
    },
  };
}
