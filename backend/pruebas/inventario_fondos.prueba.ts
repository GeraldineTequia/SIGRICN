import { ClientePrueba, cerrar_entorno, cliente_con_rol, datos_emergencia, datos_zona, preparar_entorno, type EntornoPrueba } from './entorno_pruebas';

/**
 * EP-04 (orden por prioridad), EP-10 (asignaciones legibles) y EP-12 (fondos por emergencia).
 */
let entorno: EntornoPrueba;
let usuario: ClientePrueba;
let funcionario: ClientePrueba;
let administrador: ClientePrueba;
let emergencia_id: string;
let clave = 0;
const nueva_clave = () => `inventario-${Date.now()}-${(clave += 1)}`;

beforeAll(async () => {
  entorno = await preparar_entorno();
  usuario = (await cliente_con_rol(entorno.aplicacion, 'usuario')).cliente;
  funcionario = (await cliente_con_rol(entorno.aplicacion, 'funcionario')).cliente;
  administrador = (await cliente_con_rol(entorno.aplicacion, 'administrador')).cliente;
  emergencia_id = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia de inventario y fondos' }))).body.datos.id;
});
afterAll(cerrar_entorno);

describe('EP-04 / HU-016 · Zonas ordenadas por prioridad', () => {
  it('sin otro orden, las zonas aparecen de mayor a menor prioridad (no alfabéticamente)', async () => {
    for (const [prioridad, barrio] of [
      ['baja', 'Barrio Bajo'],
      ['critica', 'Barrio Crítico'],
      ['media', 'Barrio Medio'],
      ['alta', 'Barrio Alto'],
    ]) {
      expect((await administrador.post('/api/zonas', datos_zona(emergencia_id, { prioridad, barrio }))).status).toBe(201);
    }
    const zonas = (await usuario.get(`/api/zonas?catastrofe_id=${emergencia_id}`)).body.datos.map((zona: { prioridad: string }) => zona.prioridad);
    expect(zonas).toEqual(['critica', 'alta', 'media', 'baja']);
    const ascendente = (await usuario.get(`/api/zonas?catastrofe_id=${emergencia_id}&orden=prioridad`)).body.datos.map((zona: { prioridad: string }) => zona.prioridad);
    expect(ascendente).toEqual(['baja', 'media', 'alta', 'critica']);
  });

  it('el filtro por nivel sigue funcionando junto con el orden por prioridad', async () => {
    const respuesta = await usuario.get(`/api/zonas?catastrofe_id=${emergencia_id}&prioridad=critica`);
    expect(respuesta.body.datos).toHaveLength(1);
    expect(respuesta.body.paginacion.total).toBe(1);
  });
});

describe('EP-10 · Asignaciones con nombres legibles', () => {
  it('la lista de asignaciones incluye recurso, zona y emergencia', async () => {
    const recurso = await funcionario.post('/api/recursos', {
      tipo: 'Agua',
      descripcion: 'Agua embotellada',
      unidad: 'litros',
      cantidad_disponible: 1000,
      ubicacion_almacen: 'Bodega norte',
      departamento: 'Chocó',
      municipio: 'Quibdó',
      organizacion_responsable: 'Cruz Roja',
      estado: 'activo',
    });
    const zona_id = (await usuario.get(`/api/zonas?catastrofe_id=${emergencia_id}`)).body.datos[0].id;
    const asignada = await funcionario.post('/api/asignaciones', {
      recurso_id: recurso.body.datos.id,
      cantidad: 500,
      catastrofe_id: emergencia_id,
      zona_id,
      responsable: 'Equipo de distribución',
      fecha: '2026-09-23T11:30:00.000Z',
      clave_idempotencia: nueva_clave(),
    });
    expect(asignada.status).toBe(201);
    expect((await funcionario.get(`/api/recursos/${recurso.body.datos.id}`)).body.datos.cantidad_disponible).toBe(500);
    const excedida = await funcionario.post('/api/asignaciones', {
      recurso_id: recurso.body.datos.id,
      cantidad: 501,
      catastrofe_id: emergencia_id,
      zona_id,
      responsable: 'Equipo de distribución',
      fecha: '2026-09-23T11:30:00.000Z',
      clave_idempotencia: nueva_clave(),
    });
    expect(excedida.status).toBe(409);
    expect(excedida.body.mensaje).toMatch(/La cantidad excede la disponibilidad/);
    const [fila] = (await funcionario.get('/api/asignaciones')).body.datos;
    expect(fila).toMatchObject({ recurso_descripcion: 'Agua embotellada', recurso_unidad: 'litros', emergencia_titulo: 'Emergencia de inventario y fondos' });
    expect(fila.zona_nombre).toMatch(/Barrio Crítico/);
  });
});

describe('EP-12 · Fondos por emergencia', () => {
  it('HU-047: sin fondos el saldo es $0', async () => {
    const resumen = await funcionario.get(`/api/fondos/resumen?catastrofe_id=${emergencia_id}`);
    expect(resumen.status).toBe(200);
    expect(resumen.body.datos).toMatchObject({ cantidad_fondos: 0, monto_asignado: 0, saldo: 0 });
  });

  it('HU-047: el saldo es ingresos − comprometido − utilizado', async () => {
    const fondo = await funcionario.post('/api/fondos', { catastrofe_id: emergencia_id, origen: 'Nacional (UNGRD)', entidad: 'UNGRD', concepto: 'Logística', monto_asignado: 1000 });
    expect(fondo.status).toBe(201);
    const id = fondo.body.datos.id;
    expect((await funcionario.post(`/api/fondos/${id}/movimientos`, { tipo: 'compromiso', monto: 300, concepto: 'Transporte', clave_idempotencia: nueva_clave() })).status).toBe(201);
    expect((await funcionario.post(`/api/fondos/${id}/movimientos`, { tipo: 'gasto', monto: 200, concepto: 'Combustible', clave_idempotencia: nueva_clave() })).status).toBe(201);
    const rechazado = await funcionario.post(`/api/fondos/${id}/movimientos`, { tipo: 'gasto', monto: 600, concepto: 'Excede', clave_idempotencia: nueva_clave() });
    expect(rechazado.status).toBe(409);
    const resumen = (await funcionario.get(`/api/fondos/resumen?catastrofe_id=${emergencia_id}`)).body.datos;
    expect(resumen).toMatchObject({ cantidad_fondos: 1, monto_asignado: 1000, monto_comprometido: 300, monto_gastado: 200, saldo: 500 });
  });

  it('EP-12 escenario 3: sin permiso financiero no se consultan los fondos', async () => {
    expect((await usuario.get('/api/fondos')).status).toBe(403);
    expect((await usuario.get('/api/fondos/resumen')).status).toBe(403);
  });
});

describe('HU-048 · Las donaciones confirmadas suman a los fondos', () => {
  let otra_emergencia: string;
  const donar = async (valor: number) =>
    (
      await funcionario.post('/api/donaciones', {
        catastrofe_id: otra_emergencia,
        tipo: 'Monetaria',
        metodo_pago: 'PSE',
        valor,
        fecha: '2026-09-25T10:00:00.000Z',
      })
    ).body.datos.id as string;
  const pasar = (id: string, estado: string) => funcionario.patch(`/api/donaciones/${id}/estado`, { estado });
  const resumen = async () => (await funcionario.get(`/api/fondos/resumen?catastrofe_id=${otra_emergencia}`)).body.datos;

  beforeAll(async () => {
    otra_emergencia = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia con donaciones' }))).body.datos.id;
  });

  it('escenario 2: una donación pendiente o rechazada no suma al saldo, pero se informa como pendiente', async () => {
    const pendiente = await donar(80000);
    const rechazada = await donar(20000);
    expect((await pasar(rechazada, 'en_verificacion')).status).toBe(200);
    expect((await pasar(rechazada, 'rechazada')).status).toBe(200);
    const datos = await resumen();
    expect(datos).toMatchObject({ saldo: 0, cantidad_fondos: 0, donaciones_pendientes: { cantidad: 1, valor: 80000 } });
    expect(pendiente).toBeTruthy();
  });

  it('escenario 1: al confirmar una donación de $150.000 el saldo aumenta en $150.000 con origen "Donación"', async () => {
    const id = await donar(150000);
    expect((await pasar(id, 'en_verificacion')).status).toBe(200);
    expect((await pasar(id, 'confirmada')).status).toBe(200);
    expect(await resumen()).toMatchObject({ saldo: 150000, monto_asignado: 150000, monto_donaciones: 150000, cantidad_fondos: 1 });
    const [fondo] = (await funcionario.get(`/api/fondos?catastrofe_id=${otra_emergencia}`)).body.datos;
    expect(fondo).toMatchObject({ origen: 'Donación', fondo_donaciones: true, monto_disponible: 150000 });
    const movimientos = (await funcionario.get(`/api/fondos/${fondo.id}/movimientos`)).body.datos;
    expect(movimientos).toHaveLength(1);
    expect(movimientos[0]).toMatchObject({ tipo: 'ingreso_donacion', monto: 150000, estado: 'confirmado' });

    // Una segunda donación confirmada entra al MISMO fondo de la emergencia.
    const segunda = await donar(50000);
    await pasar(segunda, 'en_verificacion');
    await pasar(segunda, 'confirmada');
    expect(await resumen()).toMatchObject({ saldo: 200000, cantidad_fondos: 1 });
  });

  it('anular una donación confirmada la retira; si su dinero ya se gastó, la anulación se rechaza', async () => {
    const [fondo] = (await funcionario.get(`/api/fondos?catastrofe_id=${otra_emergencia}`)).body.datos;
    const [ingreso_50] = (await funcionario.get(`/api/fondos/${fondo.id}/movimientos`)).body.datos.filter((m: { monto: number }) => m.monto === 50000);
    expect((await pasar(String(ingreso_50.donacion_id), 'anulada')).status).toBe(200);
    expect(await resumen()).toMatchObject({ saldo: 150000 });

    // Se gasta todo el saldo: la donación de $150.000 ya no puede anularse.
    expect((await funcionario.post(`/api/fondos/${fondo.id}/movimientos`, { tipo: 'gasto', monto: 150000, concepto: 'Mercados', clave_idempotencia: nueva_clave() })).status).toBe(201);
    const [ingreso_150] = (await funcionario.get(`/api/fondos/${fondo.id}/movimientos`)).body.datos.filter(
      (m: { tipo: string; monto: number }) => m.tipo === 'ingreso_donacion' && m.monto === 150000,
    );
    const rechazo = await pasar(String(ingreso_150.donacion_id), 'anulada');
    expect(rechazo.status).toBe(409);
    expect(rechazo.body.mensaje).toMatch(/ya se comprometió o gastó/);
    expect((await funcionario.get(`/api/donaciones/${String(ingreso_150.donacion_id)}`)).body.datos.estado).toBe('confirmada');
  });

  it('al iniciar, las donaciones confirmadas antes de la integración se suman una sola vez', async () => {
    const id = await donar(30000);
    await pasar(id, 'en_verificacion');
    // Simula una donación confirmada directamente en la base (como las que ya existían).
    await entorno.contenedor.donaciones.definicion.repositorio.actualizar(id, { estado: 'confirmada' });
    const antes = (await resumen()).monto_asignado;
    expect((await entorno.contenedor.fondos.sincronizar_donaciones()).ingresadas).toBe(1);
    expect((await entorno.contenedor.fondos.sincronizar_donaciones()).ingresadas).toBe(0);
    expect((await resumen()).monto_asignado).toBe(antes + 30000);
  });
});
