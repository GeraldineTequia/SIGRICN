import { ClientePrueba, cerrar_entorno, cliente_con_rol, datos_emergencia, datos_zona, preparar_entorno, type EntornoPrueba } from './entorno_pruebas';

/**
 * Integraciones entre módulos: inventario ↔ centros de acopio, asignaciones ↔ necesidades y zonas,
 * equipos ↔ cierre de emergencias y notificaciones (EP-05, EP-08, EP-09, EP-10, EP-13).
 */
let entorno: EntornoPrueba;
let funcionario: ClientePrueba;
let administrador: ClientePrueba;
let emergencia_id: string;
let zona_id: string;
let clave = 0;
const nueva_clave = () => `integracion-${Date.now()}-${(clave += 1)}`;

const recurso_base = (cambios: Record<string, unknown> = {}) => ({
  tipo: 'Agua',
  descripcion: 'Agua potable en bolsa',
  unidad: 'litros',
  cantidad_disponible: 100,
  ubicacion_almacen: 'Bodega central',
  departamento: 'Chocó',
  municipio: 'Quibdó',
  organizacion_responsable: 'Cruz Roja',
  estado: 'activo',
  ...cambios,
});

beforeAll(async () => {
  entorno = await preparar_entorno();
  funcionario = (await cliente_con_rol(entorno.aplicacion, 'funcionario')).cliente;
  administrador = (await cliente_con_rol(entorno.aplicacion, 'administrador')).cliente;
  emergencia_id = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia de integraciones' }))).body.datos.id;
  zona_id = (await administrador.post('/api/zonas', datos_zona(emergencia_id))).body.datos.id;
});
afterAll(cerrar_entorno);

describe('EP-09 · Inventario', () => {
  it('HU-032: registrar otra vez el mismo recurso suma la cantidad (sin duplicar) y queda en sus movimientos', async () => {
    const primero = await funcionario.post('/api/recursos', recurso_base());
    expect(primero.status).toBe(201);
    const repetido = await funcionario.post('/api/recursos', recurso_base({ descripcion: '  agua POTABLE en bolsa ', cantidad_disponible: 50 }));
    expect(repetido.status).toBe(201);
    expect(repetido.body.datos.id).toBe(primero.body.datos.id);
    expect(repetido.body.datos.cantidad_disponible).toBe(150);
    expect(repetido.body.mensaje).toMatch(/ya estaba registrado/);
    const lista = (await funcionario.get('/api/recursos?tipo=Agua')).body.datos;
    expect(lista).toHaveLength(1);
    const movimientos = (await funcionario.get(`/api/recursos/${primero.body.datos.id}/movimientos`)).body.datos;
    expect(movimientos.map((movimiento: { cantidad: number }) => movimiento.cantidad).sort()).toEqual([100, 50].sort());
  });

  it('EP-09 escenario 3: un centro de acopio inactivo no sirve como ubicación; uno activo aporta la ubicación', async () => {
    const centro = (
      await administrador.post('/api/centros-donacion', {
        nombre: 'Centro de acopio Coliseo',
        pais: 'Colombia',
        departamento: 'Chocó',
        municipio: 'Quibdó',
        direccion: 'Carrera 4 #20-10',
        estado: 'activo',
      })
    ).body.datos;
    expect(centro?.id).toBeTruthy();
    const ubicado = await funcionario.post('/api/recursos', {
      ...recurso_base({ tipo: 'Alimentos', descripcion: 'Mercados familiares', unidad: 'kits' }),
      ubicacion_almacen: null,
      departamento: null,
      municipio: null,
      centro_acopio_id: centro.id,
    });
    expect(ubicado.status).toBe(201);
    expect(ubicado.body.datos).toMatchObject({ ubicacion_almacen: 'Centro de acopio Coliseo', municipio: 'Quibdó', centro_acopio_id: centro.id });

    expect((await administrador.patch(`/api/centros-donacion/${centro.id}`, { estado: 'inactivo' })).status).toBe(200);
    const rechazado = await funcionario.post('/api/recursos', {
      ...recurso_base({ tipo: 'Medicamentos', descripcion: 'Botiquines', unidad: 'kits' }),
      centro_acopio_id: centro.id,
    });
    expect(rechazado.status).toBe(400);
    expect(rechazado.body.errores.centro_acopio_id).toMatch(/inactivo/);
  });

  it('sin centro de acopio, la bodega, el departamento y el municipio son obligatorios', async () => {
    const sin_lugar = await funcionario.post('/api/recursos', { ...recurso_base({ descripcion: 'Linternas' }), ubicacion_almacen: null });
    expect(sin_lugar.status).toBe(400);
    expect(sin_lugar.body.errores.ubicacion_almacen).toBeTruthy();
  });
});

describe('EP-10 ↔ EP-08 · Las entregas avanzan las necesidades', () => {
  it('HU-036 / HU-029: entregar contra una necesidad la pasa a "en proceso" y luego a "cubierta"', async () => {
    const recurso = (await funcionario.post('/api/recursos', recurso_base({ tipo: 'Kits de emergencia', descripcion: 'Kits de aseo', unidad: 'kits', cantidad_disponible: 500 })))
      .body.datos;
    const necesidad = await funcionario.post('/api/necesidades', {
      catastrofe_id: emergencia_id,
      ambito: 'zona',
      zona_id,
      tipo: 'Higiene',
      descripcion: 'Kits de aseo para familias albergadas',
      cantidad_requerida: 100,
      prioridad: 'alta',
      estado: 'atendida', // se ignora: el estado lo decide el avance
    });
    expect(necesidad.status).toBe(201);
    expect(necesidad.body.datos.estado).toBe('pendiente');

    const asignacion = await funcionario.post('/api/asignaciones', {
      recurso_id: recurso.id,
      cantidad: 100,
      catastrofe_id: emergencia_id,
      zona_id,
      necesidad_id: necesidad.body.datos.id,
      responsable: 'Brigada de distribución',
      fecha: '2026-09-23T11:30:00.000Z',
      clave_idempotencia: nueva_clave(),
    });
    expect(asignacion.status).toBe(201);
    const id = asignacion.body.datos.id;
    expect((await funcionario.post(`/api/asignaciones/${id}/movimientos`, { tipo: 'entrega', cantidad: 40, clave_idempotencia: nueva_clave() })).status).toBe(201);
    let actual = (await funcionario.get(`/api/necesidades/${necesidad.body.datos.id}`)).body.datos;
    expect(actual).toMatchObject({ cantidad_recibida: 40, estado: 'en_proceso', porcentaje_cubierto: 40 });
    expect((await funcionario.post(`/api/asignaciones/${id}/movimientos`, { tipo: 'entrega', cantidad: 60, clave_idempotencia: nueva_clave() })).status).toBe(201);
    actual = (await funcionario.get(`/api/necesidades/${necesidad.body.datos.id}`)).body.datos;
    expect(actual).toMatchObject({ cantidad_recibida: 100, estado: 'atendida' });

    const fila = (await funcionario.get(`/api/asignaciones?necesidad_id=${necesidad.body.datos.id}`)).body.datos[0];
    expect(fila.necesidad_descripcion).toMatch(/Kits de aseo/);

    // Una necesidad cubierta ya no recibe nuevas asignaciones.
    const otra = await funcionario.post('/api/asignaciones', {
      recurso_id: recurso.id,
      cantidad: 1,
      catastrofe_id: emergencia_id,
      zona_id,
      necesidad_id: necesidad.body.datos.id,
      responsable: 'Brigada de distribución',
      fecha: '2026-09-23T11:30:00.000Z',
      clave_idempotencia: nueva_clave(),
    });
    expect(otra.status).toBe(400);
    expect(otra.body.errores.necesidad_id).toMatch(/cubierta/);
  });

  it('EP-05 / HU-050: la primera asignación pasa la zona a "en atención" y queda en su historial', async () => {
    const zona = (await funcionario.get(`/api/zonas/${zona_id}`)).body.datos;
    expect(zona.estado_atencion).toBe('en_atencion');
    const historial = (await funcionario.get(`/api/zonas/${zona_id}/historial`)).body.datos;
    expect(historial.some((cambio: { observacion?: string }) => /primera asignación/.test(String(cambio.observacion)))).toBe(true);
  });

  it('HU-052: devolver y anular una asignación notifica a los involucrados', async () => {
    const recurso = (await funcionario.post('/api/recursos', recurso_base({ tipo: 'Carpas', descripcion: 'Carpas familiares', unidad: 'unidades', cantidad_disponible: 20 })))
      .body.datos;
    const asignar = (cantidad: number) =>
      funcionario.post('/api/asignaciones', {
        recurso_id: recurso.id,
        cantidad,
        catastrofe_id: emergencia_id,
        zona_id,
        responsable: 'Brigada de alojamiento',
        fecha: '2026-09-23T11:30:00.000Z',
        clave_idempotencia: nueva_clave(),
      });
    const devolver = (await asignar(5)).body.datos.id;
    expect((await funcionario.post(`/api/asignaciones/${devolver}/movimientos`, { tipo: 'devolucion', cantidad: 5, clave_idempotencia: nueva_clave() })).status).toBe(201);
    const anular = (await asignar(3)).body.datos.id;
    expect((await funcionario.delete(`/api/asignaciones/${anular}`)).status).toBe(200);
    const alertas = (await funcionario.get('/api/alertas')).body.datos.elementos.map((alerta: { tipo: string }) => alerta.tipo);
    expect(alertas).toEqual(expect.arrayContaining(['devolucion_recurso', 'asignacion_anulada']));
    expect((await funcionario.get(`/api/recursos/${recurso.id}`)).body.datos.cantidad_disponible).toBe(20);
  });
});

describe('EP-03 · Cerrar una emergencia libera sus equipos', () => {
  it('los equipos asignados a una emergencia finalizada vuelven a estar disponibles', async () => {
    const emergencia = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia que se cierra' }))).body.datos.id;
    const zona = (await administrador.post('/api/zonas', datos_zona(emergencia))).body.datos.id;
    const equipo = (
      await funcionario.post('/api/recursos-humanos', { nombre: 'Brigada de rescate 9', funcion: 'Rescate', entidad: 'Defensa Civil', integrantes: 6, disponibilidad: 'disponible' })
    ).body.datos;
    expect((await funcionario.put(`/api/recursos-humanos/${equipo.id}/asignacion`, { catastrofe_id: emergencia, zona_id: zona })).status).toBe(200);
    // Enviar el equipo también inicia la atención de la zona.
    expect((await funcionario.get(`/api/zonas/${zona}`)).body.datos.estado_atencion).toBe('en_atencion');
    for (const estado of ['atendida_parcialmente', 'atendida_completamente']) {
      expect((await funcionario.patch(`/api/zonas/${zona}/atencion`, { estado_atencion: estado })).status).toBe(200);
    }
    expect((await administrador.post(`/api/emergencias/${emergencia}/transiciones`, { estado: 'controlada' })).status).toBe(200);
    expect((await administrador.post(`/api/emergencias/${emergencia}/transiciones`, { estado: 'finalizada' })).status).toBe(200);
    expect((await funcionario.get(`/api/recursos-humanos/${equipo.id}`)).body.datos).toMatchObject({ disponibilidad: 'disponible', catastrofe_id: null });
  });
});
