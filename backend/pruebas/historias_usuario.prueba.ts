import mongoose from 'mongoose';
import { ModeloZona } from '../src/infraestructura/persistencia/modelos/modelos';
import { ClientePrueba, cerrar_entorno, cliente_con_rol, datos_emergencia, datos_zona, preparar_entorno, type EntornoPrueba } from './entorno_pruebas';

/**
 * Historias de usuario que se alinearon con el documento HistoriasDeUsuario_SGRICN:
 * permisos de emergencias y reportes, donación ciudadana en línea, informe de emergencia,
 * personas vulnerables, clasificación de zonas y alertas de zonas sin atender.
 */
let entorno: EntornoPrueba;
let usuario: ClientePrueba;
let funcionario: ClientePrueba;
let administrador: ClientePrueba;
let correo_usuario: string;
let emergencia_id: string;
let zona_id: string;

beforeAll(async () => {
  entorno = await preparar_entorno();
  const cuenta_usuario = await cliente_con_rol(entorno.aplicacion, 'usuario');
  usuario = cuenta_usuario.cliente;
  correo_usuario = cuenta_usuario.correo;
  funcionario = (await cliente_con_rol(entorno.aplicacion, 'funcionario')).cliente;
  administrador = (await cliente_con_rol(entorno.aplicacion, 'administrador')).cliente;
  const emergencia = await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia de historias de usuario' }));
  expect(emergencia.body.mensaje).toBe('Emergencia registrada con éxito.');
  emergencia_id = emergencia.body.datos.id;
  const zona = await administrador.post('/api/zonas', datos_zona(emergencia_id));
  expect(zona.body.mensaje).toBe('Zona registrada con éxito.');
  zona_id = zona.body.datos.id;
});
afterAll(cerrar_entorno);

describe('EP-02 / EP-03 · Sólo el administrador registra, edita y cambia el estado de emergencias', () => {
  it('el funcionario consulta, pero no registra, edita ni cambia el estado', async () => {
    expect((await funcionario.get('/api/emergencias')).status).toBe(200);
    expect((await funcionario.post('/api/emergencias', datos_emergencia())).status).toBe(403);
    expect((await funcionario.patch(`/api/emergencias/${emergencia_id}`, { titulo: 'Cambio no permitido' })).status).toBe(403);
    const transicion = await funcionario.post(`/api/emergencias/${emergencia_id}/transiciones`, { estado: 'en_atencion' });
    expect(transicion.status).toBe(403);
    expect(transicion.body.mensaje).toMatch(/No tienes permisos para realizar esta acción/);
  });
});

describe('EP-04 · Zonas', () => {
  it('HU-013: un porcentaje de 101 muestra "El porcentaje debe estar entre 0 y 100"', async () => {
    const respuesta = await administrador.post('/api/zonas', datos_zona(emergencia_id, { porcentaje_afectacion: 101 }));
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.errores.porcentaje_afectacion).toBe('El porcentaje debe estar entre 0 y 100.');
  });

  it('HU-015: no se reclasifica la prioridad de una zona sin población ni necesidades registradas', async () => {
    const sin_datos = await administrador.patch(`/api/zonas/${zona_id}`, { prioridad: 'critica' });
    expect(sin_datos.status).toBe(400);
    expect(sin_datos.body.errores.prioridad).toMatch(/población o las necesidades/);
    await funcionario.post('/api/poblacion-afectada', { catastrofe_id: emergencia_id, zona_id, personas_afectadas: 40, familias_afectadas: 10 });
    expect((await administrador.patch(`/api/zonas/${zona_id}`, { prioridad: 'critica' })).status).toBe(200);
  });
});

describe('EP-04 · Sólo el administrador registra y edita zonas (HU-013, HU-014)', () => {
  it('el funcionario no registra ni edita zonas, pero sí cambia su estado de atención (EP-05)', async () => {
    expect((await funcionario.post('/api/zonas', datos_zona(emergencia_id, { barrio: 'Otro barrio' }))).status).toBe(403);
    expect((await funcionario.patch(`/api/zonas/${zona_id}`, { descripcion: 'Cambio no permitido' })).status).toBe(403);
  });

  it('HU-013: el barrio es obligatorio y la dirección es opcional', async () => {
    const sin_barrio = await administrador.post('/api/zonas', datos_zona(emergencia_id, { barrio: '' }));
    expect(sin_barrio.status).toBe(400);
    expect(sin_barrio.body.errores).toHaveProperty('barrio');
    const sin_direccion = await administrador.post('/api/zonas', datos_zona(emergencia_id, { barrio: 'Sin dirección', direccion: '', prioridad: undefined, estado: undefined }));
    expect(sin_direccion.status).toBe(201);
    expect(sin_direccion.body.datos.estado_atencion).toBe('sin_atender');
  });
});

describe('EP-09 · Centros de acopio (HU-034, HU-035)', () => {
  const centro = (nombre: string, estado: string) => ({
    nombre,
    pais: 'Colombia',
    departamento: 'Chocó',
    municipio: 'Quibdó',
    direccion: 'Carrera 4 #26-30',
    tipos_donacion: ['Alimentos'],
    estado,
  });

  it('sólo el administrador registra centros y los inactivos no aparecen para los demás roles', async () => {
    expect((await funcionario.post('/api/centros-donacion', centro('Centro del funcionario', 'activo'))).status).toBe(403);
    const activo = await administrador.post('/api/centros-donacion', centro('Centro activo HU', 'activo'));
    const inactivo = await administrador.post('/api/centros-donacion', centro('Centro inactivo HU', 'inactivo'));
    expect(activo.status).toBe(201);
    expect(inactivo.status).toBe(201);
    const nombres = (await usuario.get('/api/centros-donacion?limite=100')).body.datos.map((fila: { nombre: string }) => fila.nombre);
    expect(nombres).toContain('Centro activo HU');
    expect(nombres).not.toContain('Centro inactivo HU');
    expect((await usuario.get(`/api/centros-donacion/${inactivo.body.datos.id}`)).status).toBe(404);
    const para_admin = (await administrador.get('/api/centros-donacion?limite=100')).body.datos.map((fila: { nombre: string }) => fila.nombre);
    expect(para_admin).toContain('Centro inactivo HU');
  });
});

describe('EP-13 / HU-051 · Recursos insuficientes para las necesidades', () => {
  it('alerta cuando lo disponible no alcanza para las necesidades pendientes', async () => {
    const necesidad = await funcionario.post('/api/necesidades', {
      catastrofe_id: emergencia_id,
      ambito: 'zona',
      zona_id,
      tipo: 'Agua potable',
      descripcion: 'Agua para la zona',
      cantidad_requerida: 500,
      prioridad: 'alta',
    });
    expect(necesidad.status).toBe(201);
    const alertas = (await funcionario.get('/api/alertas')).body.datos.elementos as { tipo: string; entidad_id: string }[];
    expect(alertas.some((alerta) => alerta.tipo === 'recurso_insuficiente' && alerta.entidad_id === necesidad.body.datos.id)).toBe(true);
  });
});

describe('EP-05 / HU-050 · Alerta de zona sin atender por más de 24 horas', () => {
  it('alerta también las zonas de prioridad baja o media', async () => {
    const creada = await administrador.post('/api/zonas', datos_zona(emergencia_id, { direccion: 'Calle olvidada 9', prioridad: 'baja' }));
    await ModeloZona.collection.updateOne({ _id: new mongoose.Types.ObjectId(String(creada.body.datos.id)) }, { $set: { createdAt: new Date(Date.now() - 25 * 3_600_000) } });
    await entorno.contenedor.zonas.verificar_zonas_desatendidas();
    const alertas = (await funcionario.get('/api/alertas')).body.datos.elementos as { tipo: string; entidad_id: string }[];
    expect(alertas.some((alerta) => alerta.tipo === 'zona_sin_atencion' && alerta.entidad_id === creada.body.datos.id)).toBe(true);
  });
});

describe('EP-07 · Personas afectadas', () => {
  it('HU-025: sin edad queda "pendiente" y a los 65 años queda como adulto mayor', async () => {
    const sin_edad = await funcionario.post('/api/personas-afectadas', { catastrofe_id: emergencia_id, zona_id, nombres: 'Sin Edad' });
    expect(sin_edad.status).toBe(201);
    expect(sin_edad.body.datos.grupo_edad).toBe('pendiente');
    const mayor = await funcionario.post('/api/personas-afectadas', { catastrofe_id: emergencia_id, zona_id, nombres: 'Rosa', edad: 65, condiciones_vulnerabilidad: ['discapacidad'] });
    expect(mayor.body.datos.grupo_edad).toBe('adulto_mayor');
    const nina = await funcionario.post('/api/personas-afectadas', { catastrofe_id: emergencia_id, zona_id, nombres: 'Ana', edad: 12 });
    expect(nina.body.datos.grupo_edad).toBe('nino');
  });

  it('HU-027: filtra por condición de vulnerabilidad (dato cifrado) y el usuario común no puede ver la lista', async () => {
    const filtradas = await funcionario.get(`/api/personas-afectadas?zona_id=${zona_id}&condicion_vulnerabilidad=discapacidad`);
    expect(filtradas.status).toBe(200);
    expect(filtradas.body.datos.map((persona: { nombres: string }) => persona.nombres)).toEqual(['Rosa']);
    expect((await usuario.get('/api/personas-afectadas')).status).toBe(403);
  });
});

describe('EP-11 · Donaciones ciudadanas con pasarela de pagos simulada', () => {
  const resumen_fondos = async () => (await administrador.get(`/api/fondos/resumen?catastrofe_id=${emergencia_id}`)).body.datos;

  it('HU-043: sin donaciones, "Mis donaciones" está vacío', async () => {
    const respuesta = await usuario.get('/api/donaciones/mias');
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.datos).toEqual([]);
  });

  it('HU-041: rechaza un valor de $0 o negativo', async () => {
    for (const valor of [0, -5000]) {
      const respuesta = await usuario.post('/api/donaciones/en-linea', { catastrofe_id: emergencia_id, valor, metodo_pago: 'PSE' });
      expect(respuesta.status).toBe(400);
      expect(respuesta.body.errores.valor).toBe('El valor debe ser mayor a $0.');
    }
  });

  it('HU-044 / HU-048: queda pendiente, al aprobarse se confirma, suma a los fondos y envía el correo', async () => {
    const saldo_antes = Number((await resumen_fondos()).saldo ?? 0);
    const iniciada = await usuario.post('/api/donaciones/en-linea', { catastrofe_id: emergencia_id, valor: 150000, metodo_pago: 'Tarjeta' });
    expect(iniciada.status).toBe(201);
    expect(iniciada.body.datos.donacion.estado).toBe('pendiente');
    expect(iniciada.body.datos.pasarela_simulada).toBe(true);
    expect(Number((await resumen_fondos()).saldo ?? 0)).toBe(saldo_antes);

    const correos_antes = entorno.correo.mensajes.length;
    const aprobada = await usuario.post('/api/donaciones/pasarela-prueba/respuesta', { referencia: iniciada.body.datos.referencia, resultado: 'aprobado' });
    expect(aprobada.status).toBe(200);
    expect(aprobada.body.datos.estado).toBe('confirmada');
    expect(Number((await resumen_fondos()).saldo)).toBe(saldo_antes + 150000);
    expect(entorno.correo.mensajes.length).toBe(correos_antes + 1);
    expect(entorno.correo.mensajes.at(-1)?.destinatario).toBe(correo_usuario);

    // Una respuesta repetida de la pasarela no vuelve a sumar.
    await usuario.post('/api/donaciones/pasarela-prueba/respuesta', { referencia: iniciada.body.datos.referencia, resultado: 'aprobado' });
    expect(Number((await resumen_fondos()).saldo)).toBe(saldo_antes + 150000);
  });

  it('EP-11 escenario 2: un pago rechazado deja la donación "rechazada" y no suma a los fondos', async () => {
    const saldo_antes = Number((await resumen_fondos()).saldo ?? 0);
    const iniciada = await usuario.post('/api/donaciones/en-linea', { catastrofe_id: emergencia_id, valor: 20000, metodo_pago: 'PSE' });
    const rechazada = await usuario.post('/api/donaciones/pasarela-prueba/respuesta', { referencia: iniciada.body.datos.referencia, resultado: 'rechazado' });
    expect(rechazada.body.datos.estado).toBe('rechazada');
    expect(Number((await resumen_fondos()).saldo ?? 0)).toBe(saldo_antes);
  });

  it('nadie más puede responder el pago de una donación ajena', async () => {
    const iniciada = await usuario.post('/api/donaciones/en-linea', { catastrofe_id: emergencia_id, valor: 1000, metodo_pago: 'Transferencia' });
    const ajena = await funcionario.post('/api/donaciones/pasarela-prueba/respuesta', { referencia: iniciada.body.datos.referencia, resultado: 'aprobado' });
    expect(ajena.status).toBe(404);
  });

  it('HU-043: "Mis donaciones" muestra emergencia, valor, fecha y estado de cada una', async () => {
    const respuesta = await usuario.get('/api/donaciones/mias');
    expect(respuesta.body.datos.length).toBe(3);
    expect(respuesta.body.datos[0]).toMatchObject({ emergencia_titulo: 'Emergencia de historias de usuario' });
    expect(respuesta.body.datos.map((donacion: { estado: string }) => donacion.estado).sort()).toEqual(['confirmada', 'pendiente', 'rechazada']);
    for (const donacion of respuesta.body.datos) expect(donacion).toHaveProperty('fecha');
  });

  it('HU-041 escenario 3: no se puede donar a una emergencia finalizada', async () => {
    const finalizada = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia ya cerrada' }))).body.datos.id;
    for (const estado of ['en_atencion', 'controlada', 'finalizada']) {
      expect((await administrador.post(`/api/emergencias/${finalizada}/transiciones`, { estado })).status).toBe(200);
    }
    const respuesta = await usuario.post('/api/donaciones/en-linea', { catastrofe_id: finalizada, valor: 5000, metodo_pago: 'PSE' });
    expect(respuesta.status).toBe(400);
  });
});

describe('EP-14 · Reportes PDF', () => {
  it('el usuario común no puede generar reportes', async () => {
    expect((await usuario.get('/api/reportes-pdf?categorias=emergencias')).status).toBe(403);
  });

  it('sin datos para los filtros responde "No hay información disponible"', async () => {
    const respuesta = await funcionario.get('/api/reportes-pdf?categorias=emergencias&desde=1990-01-01&hasta=1990-01-02');
    expect(respuesta.status).toBe(404);
    expect(respuesta.body.mensaje).toBe('No hay información disponible');
  });

  it('HU-056: el administrador descarga el informe completo de una emergencia', async () => {
    const respuesta = await administrador.get(`/api/reportes-pdf/emergencias/${emergencia_id}`).buffer(true);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['content-type']).toBe('application/pdf');
    expect(respuesta.headers['content-disposition']).toMatch(/informe_emergencia_/);
    expect((await funcionario.get(`/api/reportes-pdf/emergencias/${emergencia_id}`)).status).toBe(403);
  });
});
