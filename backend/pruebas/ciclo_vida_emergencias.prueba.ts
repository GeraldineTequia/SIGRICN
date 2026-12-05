import { ClientePrueba, cerrar_entorno, cliente_con_rol, datos_emergencia, datos_zona, preparar_entorno, type EntornoPrueba } from './entorno_pruebas';

/**
 * EP-03 · Ciclo de vida y cierre de emergencias (HU-008, HU-010, HU-011, HU-041).
 */
let entorno: EntornoPrueba;
let funcionario: ClientePrueba;
let administrador: ClientePrueba;
let emergencia_id: string;
let zona_id: string;
let recurso_id: string;
let clave = 0;
const nueva_clave = () => `ciclo-${Date.now()}-${(clave += 1)}`;

beforeAll(async () => {
  entorno = await preparar_entorno();
  funcionario = (await cliente_con_rol(entorno.aplicacion, 'funcionario')).cliente;
  administrador = (await cliente_con_rol(entorno.aplicacion, 'administrador')).cliente;
  emergencia_id = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Inundación ciclo de vida' }))).body.datos.id;
  zona_id = (await administrador.post('/api/zonas', datos_zona(emergencia_id))).body.datos.id;
  const recurso = await funcionario.post('/api/recursos', {
    tipo: 'Agua',
    descripcion: 'Agua potable ciclo',
    unidad: 'litros',
    cantidad_disponible: 100,
    cantidad_minima: 1,
    ubicacion_almacen: 'Bodega central',
    departamento: 'Chocó',
    municipio: 'Quibdó',
    organizacion_responsable: 'Cruz Roja',
    estado: 'activo',
  });
  recurso_id = recurso.body.datos.id;
});
afterAll(cerrar_entorno);

const asignacion = (catastrofe_id = emergencia_id, zona = zona_id) => ({
  recurso_id,
  cantidad: 5,
  catastrofe_id,
  zona_id: zona,
  responsable: 'Cruz Roja · Equipo 01',
  fecha: '2026-09-23T11:30:00.000Z',
  clave_idempotencia: nueva_clave(),
});

describe('EP-03 · Ciclo de vida y cierre de emergencias', () => {
  it('HU-010: la primera asignación de recursos pasa la emergencia de "activa" a "en atención"', async () => {
    expect((await administrador.get(`/api/emergencias/${emergencia_id}`)).body.datos.estado).toBe('activa');
    expect((await funcionario.post('/api/asignaciones', asignacion())).status).toBe(201);
    const emergencia = (await administrador.get(`/api/emergencias/${emergencia_id}`)).body.datos;
    expect(emergencia.estado).toBe('en_atencion');
    const historial = (await administrador.get(`/api/emergencias/${emergencia_id}/historial`)).body.datos;
    expect(historial.some((cambio: { observacion?: string }) => /primera asignación/.test(String(cambio.observacion)))).toBe(true);
    // Una segunda asignación no vuelve a cambiar el estado ni falla.
    expect((await funcionario.post('/api/asignaciones', asignacion())).status).toBe(201);
    expect((await administrador.get(`/api/emergencias/${emergencia_id}`)).body.datos.estado).toBe('en_atencion');
  });

  it('HU-011: no se cierra una emergencia con zonas sin atender', async () => {
    expect((await administrador.post(`/api/emergencias/${emergencia_id}/transiciones`, { estado: 'controlada' })).status).toBe(200);
    const intento = await administrador.post(`/api/emergencias/${emergencia_id}/transiciones`, { estado: 'finalizada' });
    expect(intento.status).toBe(409);
    expect(intento.body.mensaje).toMatch(/No se puede cerrar una emergencia con zonas sin atender/);
    expect((await administrador.get(`/api/emergencias/${emergencia_id}`)).body.datos.estado).toBe('controlada');
  });

  it('HU-011: con todas las zonas atendidas se cierra y guarda la fecha de fin', async () => {
    // EP-05: la primera asignación ya pasó la zona de "sin atender" a "en atención".
    expect((await funcionario.get(`/api/zonas/${zona_id}`)).body.datos.estado_atencion).toBe('en_atencion');
    for (const estado of ['atendida_parcialmente', 'atendida_completamente']) {
      expect((await funcionario.patch(`/api/zonas/${zona_id}/atencion`, { estado_atencion: estado })).status).toBe(200);
    }
    const cierre = await administrador.post(`/api/emergencias/${emergencia_id}/transiciones`, { estado: 'finalizada' });
    expect(cierre.status).toBe(200);
    expect(cierre.body.datos.fecha_fin).toBeTruthy();
    expect(cierre.body.datos.es_editable).toBe(false);
  });

  it('HU-008: una emergencia finalizada no se puede editar', async () => {
    const edicion = await administrador.patch(`/api/emergencias/${emergencia_id}`, { descripcion: 'Intento de edición después del cierre.' });
    expect(edicion.status).toBe(409);
    expect(edicion.body.mensaje).toMatch(/finalizada y no se puede editar/);
  });

  it('EP-03 / HU-041: una emergencia finalizada no recibe donaciones, fondos ni asignaciones', async () => {
    const donacion = await funcionario.post('/api/donaciones', {
      catastrofe_id: emergencia_id,
      tipo: 'Monetaria',
      metodo_pago: 'PSE',
      valor: 50000,
      fecha: '2026-09-25T10:00:00.000Z',
    });
    expect(donacion.status).toBe(400);
    expect(donacion.body.errores.catastrofe_id).toMatch(/finalizada/);
    const fondo = await funcionario.post('/api/fondos', { catastrofe_id: emergencia_id, origen: 'Nacional (UNGRD)', entidad: 'UNGRD', concepto: 'Logística', monto_asignado: 1000 });
    expect(fondo.status).toBe(400);
    const nueva_asignacion = await funcionario.post('/api/asignaciones', asignacion());
    expect(nueva_asignacion.status).toBe(400);
    expect(nueva_asignacion.body.errores.catastrofe_id).toMatch(/finalizada/);
  });

  it('la lista de emergencias abiertas (para donar o asignar) excluye las finalizadas', async () => {
    const abierta = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia todavía abierta' }))).body.datos.id;
    const todas = (await funcionario.get('/api/emergencias?limite=100')).body.datos.map((registro: { id: string }) => registro.id);
    const abiertas = (await funcionario.get('/api/emergencias?abiertas=1&limite=100')).body.datos.map((registro: { id: string }) => registro.id);
    expect(todas).toEqual(expect.arrayContaining([emergencia_id, abierta]));
    expect(abiertas).toContain(abierta);
    expect(abiertas).not.toContain(emergencia_id);
  });
});
