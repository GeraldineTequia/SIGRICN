import { catalogos_vigentes } from '../src/dominio/reglas/catalogos_dinamicos';
import { ModeloCatalogo, ModeloEmergencia } from '../src/infraestructura/persistencia/modelos/modelos';
import { semilla_catalogo } from '../src/infraestructura/persistencia/semillas/datos_iniciales';
import { ClientePrueba, cerrar_entorno, cliente_con_rol, datos_emergencia, preparar_entorno, type EntornoPrueba } from './entorno_pruebas';

let entorno: EntornoPrueba;
let usuario: ClientePrueba;
let funcionario: ClientePrueba;
let administrador: ClientePrueba;

beforeAll(async () => {
  entorno = await preparar_entorno();
  usuario = (await cliente_con_rol(entorno.aplicacion, 'usuario')).cliente;
  funcionario = (await cliente_con_rol(entorno.aplicacion, 'funcionario')).cliente;
  administrador = (await cliente_con_rol(entorno.aplicacion, 'administrador')).cliente;
});
afterAll(cerrar_entorno);

async function elemento(tipo: string, valor: string): Promise<Record<string, unknown> & { id: string }> {
  const respuesta = await administrador.get(`/api/catalogos/elementos?tipo=${tipo}&limite=100`);
  return respuesta.body.datos.find((registro: { valor: string }) => registro.valor === valor);
}

describe('Catálogos administrables conectados a MongoDB', () => {
  it('la base vacía se siembra y la API entrega los catálogos leídos de la colección Catalogos', async () => {
    expect(await ModeloCatalogo.countDocuments({ tipo: 'tipos_emergencia' })).toBeGreaterThan(0);
    const respuesta = await usuario.get('/api/catalogos/valores');
    expect(respuesta.status).toBe(200);
    const tipos = respuesta.body.datos.catalogos.tipos_emergencia.map((registro: { valor: string }) => registro.valor);
    expect(tipos).toContain('Inundación');
    expect(respuesta.body.datos.nombres_catalogos.tipos_necesidad).toBe('Tipos de necesidad');
    expect(respuesta.body.datos.roles).toEqual(['usuario', 'funcionario', 'administrador']);
  });

  it('sólo el administrador gestiona catálogos', async () => {
    const nuevo = { tipo: 'tipos_emergencia', valor: 'Helada', etiqueta: 'Helada' };
    expect((await usuario.get('/api/catalogos/elementos')).status).toBe(403);
    expect((await funcionario.post('/api/catalogos/elementos', nuevo)).status).toBe(403);
  });

  it('un tipo nuevo agregado en la base se acepta al registrar emergencias (antes se rechazaba)', async () => {
    expect((await funcionario.post('/api/emergencias', datos_emergencia({ tipo: 'Granizada' }))).status).toBe(400);
    const creado = await administrador.post('/api/catalogos/elementos', { tipo: 'tipos_emergencia', valor: 'Granizada', etiqueta: 'Granizada' });
    expect(creado.status).toBe(201);
    expect(creado.body.datos).toMatchObject({ activo: true, protegido: false });
    expect(catalogos_vigentes.valores('tipos_emergencia')).toContain('Granizada');
    expect((await funcionario.post('/api/emergencias', datos_emergencia({ tipo: 'Granizada', titulo: 'Granizada en la zona alta' }))).status).toBe(201);
  });

  it('rechaza valores repetidos sin distinguir tildes ni mayúsculas, y el valor no se puede editar', async () => {
    const repetido = await administrador.post('/api/catalogos/elementos', { tipo: 'tipos_emergencia', valor: 'inundacion', etiqueta: 'Inundación' });
    expect(repetido.status).toBe(400);
    expect(repetido.body.errores.valor).toMatch(/Ya existe/);
    const granizada = await elemento('tipos_emergencia', 'Granizada');
    expect((await administrador.patch(`/api/catalogos/elementos/${granizada.id}`, { valor: 'Otro valor' })).status).toBe(400);
    const editado = await administrador.patch(`/api/catalogos/elementos/${granizada.id}`, { etiqueta: 'Granizada fuerte' });
    expect(editado.status).toBe(200);
    expect((await usuario.get('/api/catalogos/valores')).body.datos.catalogos.tipos_emergencia.find((registro: { valor: string }) => registro.valor === 'Granizada').etiqueta).toBe(
      'Granizada fuerte',
    );
  });

  it('un valor en uso no se elimina; desactivado deja de ofrecerse pero los registros existentes siguen siendo válidos', async () => {
    const granizada = await elemento('tipos_emergencia', 'Granizada');
    expect((await administrador.delete(`/api/catalogos/elementos/${granizada.id}`)).status).toBe(409);
    expect((await administrador.patch(`/api/catalogos/elementos/${granizada.id}`, { activo: false })).status).toBe(200);
    const valores = (await usuario.get('/api/catalogos/valores')).body.datos.catalogos.tipos_emergencia;
    expect(valores.find((registro: { valor: string }) => registro.valor === 'Granizada').activo).toBe(false);
    const emergencia = await funcionario.get('/api/emergencias?tipo=Granizada');
    const id = emergencia.body.datos[0].id;
    const edicion = await funcionario.patch(`/api/emergencias/${id}`, { tipo: 'Granizada', descripcion: 'Descripción actualizada de la granizada.' });
    expect(edicion.status).toBe(200);
  });

  it('un valor sin uso se elimina de la base', async () => {
    const creado = await administrador.post('/api/catalogos/elementos', { tipo: 'tipos_necesidad', valor: 'Energía eléctrica', etiqueta: 'Energía eléctrica', icono: 'general' });
    expect(creado.status).toBe(201);
    expect((await administrador.delete(`/api/catalogos/elementos/${creado.body.datos.id}`)).status).toBe(200);
    expect(await ModeloCatalogo.countDocuments({ tipo: 'tipos_necesidad', valor: 'Energía eléctrica' })).toBe(0);
    expect(catalogos_vigentes.valores('tipos_necesidad')).not.toContain('Energía eléctrica');
  });

  it('los elementos protegidos (reglas del sistema) no se desactivan ni eliminan', async () => {
    const terremoto = await elemento('tipos_emergencia', 'Terremoto');
    expect(terremoto.protegido).toBe(true);
    expect((await administrador.patch(`/api/catalogos/elementos/${terremoto.id}`, { activo: false })).status).toBe(400);
    expect((await administrador.delete(`/api/catalogos/elementos/${terremoto.id}`)).status).toBe(409);
    expect((await administrador.patch(`/api/catalogos/elementos/${terremoto.id}`, { etiqueta: 'Terremoto o sismo' })).status).toBe(200);
  });

  it('la siembra incorpora (inactivos) los valores que ya existían en los registros y nunca duplica', async () => {
    await ModeloEmergencia.create({ titulo: 'Registro heredado', tipo: 'Sismo', estado: 'activa', fechaInicio: new Date() });
    await ModeloCatalogo.deleteMany({ tipo: 'tipos_emergencia' });
    await entorno.contenedor.catalogos.sembrar(semilla_catalogo);
    await entorno.contenedor.catalogos.cargar();
    const sismo = catalogos_vigentes.buscar('tipos_emergencia', 'Sismo');
    expect(sismo).toMatchObject({ activo: false, protegido: false });
    const antes = await ModeloCatalogo.countDocuments();
    expect(await entorno.contenedor.catalogos.sembrar(semilla_catalogo)).toBe(0);
    expect(await ModeloCatalogo.countDocuments()).toBe(antes);
  });
});

describe('Configuración del sistema y centro de ayuda', () => {
  it('todos los roles leen la configuración; sólo el administrador la cambia', async () => {
    const lectura = await usuario.get('/api/configuracion/sistema');
    expect(lectura.status).toBe(200);
    expect(lectura.body.datos).toMatchObject({ idioma: 'es-CO', zona_horaria: 'America/Bogota', moneda: 'COP' });
    expect(lectura.body.datos.integrantes_equipo.length).toBeGreaterThan(0);
    expect((await funcionario.patch('/api/configuracion/sistema', { institucion: 'Otra institución' })).status).toBe(403);
    const cambio = await administrador.patch('/api/configuracion/sistema', { integrantes_equipo: ['Persona Uno', 'Persona Dos'], horas_limite_sin_atencion: 12 });
    expect(cambio.status).toBe(200);
    expect((await usuario.get('/api/configuracion/sistema')).body.datos).toMatchObject({ integrantes_equipo: ['Persona Uno', 'Persona Dos'], horas_limite_sin_atencion: 12 });
  });

  it('valida zona horaria, idioma y campos permitidos', async () => {
    const invalida = await administrador.patch('/api/configuracion/sistema', { zona_horaria: 'Marte/Olympus', idioma: '??' });
    expect(invalida.status).toBe(400);
    expect(invalida.body.errores).toHaveProperty('zona_horaria');
    expect(invalida.body.errores).toHaveProperty('idioma');
    expect((await administrador.patch('/api/configuracion/sistema', { moneda: 'USD' })).status).toBe(400);
  });

  it('los umbrales de prioridad sugerida se leen de la configuración', async () => {
    const emergencia = (await funcionario.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia para prioridad', nivel_emergencia: 'medio' }))).body.datos.id;
    const zona = await funcionario.post('/api/zonas', {
      catastrofe_id: emergencia,
      pais: 'Colombia',
      departamento: 'Chocó',
      municipio: 'Quibdó',
      direccion: 'Calle 1 #2-3',
      nivel_afectacion: 'bajo',
      porcentaje_afectacion: 75,
      prioridad: 'baja',
      estado: 'activa',
    });
    expect(zona.status).toBe(201);
    const ruta = `/api/zonas/${zona.body.datos.id}/prioridad-sugerida`;
    await administrador.patch('/api/configuracion/sistema', { porcentaje_afectacion_agravante: 90 });
    const estricta = (await usuario.get(ruta)).body.datos.motivos as string[];
    await administrador.patch('/api/configuracion/sistema', { porcentaje_afectacion_agravante: 70 });
    const flexible = (await usuario.get(ruta)).body.datos.motivos as string[];
    expect(estricta.some((motivo) => motivo.includes('75%'))).toBe(false);
    expect(flexible.some((motivo) => motivo.includes('75%'))).toBe(true);
  });

  it('los artículos de ayuda vienen de la base; el usuario sólo ve los publicados y la búsqueda es del servidor', async () => {
    const publicados = await usuario.get('/api/articulos-ayuda?limite=100');
    expect(publicados.status).toBe(200);
    expect(publicados.body.datos.length).toBeGreaterThan(0);
    const borrador = await administrador.post('/api/articulos-ayuda', { titulo: 'Borrador interno', contenido: 'Texto aún no publicado para usuarios.', activo: false });
    expect(borrador.status).toBe(201);
    expect((await funcionario.post('/api/articulos-ayuda', { titulo: 'Intento', contenido: 'No autorizado para funcionarios.' })).status).toBe(403);
    const vista_usuario = await usuario.get('/api/articulos-ayuda?limite=100&busqueda=Borrador');
    expect(vista_usuario.body.datos).toHaveLength(0);
    const vista_admin = await administrador.get('/api/articulos-ayuda?limite=100&busqueda=Borrador');
    expect(vista_admin.body.datos).toHaveLength(1);
    const busqueda = await usuario.get('/api/articulos-ayuda?busqueda=magnitud');
    expect(busqueda.body.datos.every((articulo: { titulo: string; contenido: string }) => `${articulo.titulo} ${articulo.contenido}`.toLowerCase().includes('magnitud'))).toBe(true);
  });
});

describe('Datos que antes se calculaban en el navegador', () => {
  it('cada donación trae sus transiciones permitidas y si es editable', async () => {
    const emergencia = (await funcionario.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia de transiciones' }))).body.datos.id;
    const creada = await funcionario.post('/api/donaciones', { catastrofe_id: emergencia, tipo: 'Monetaria', metodo_pago: 'PSE', valor: 1000, fecha: '2026-09-25T10:00:00.000Z' });
    expect(creada.body.datos).toMatchObject({ transiciones_permitidas: ['en_verificacion', 'anulada'], es_editable: true });
    const id = creada.body.datos.id;
    await funcionario.patch(`/api/donaciones/${id}/estado`, { estado: 'en_verificacion' });
    await funcionario.patch(`/api/donaciones/${id}/estado`, { estado: 'confirmada' });
    expect((await funcionario.get(`/api/donaciones/${id}`)).body.datos).toMatchObject({ transiciones_permitidas: ['anulada'], es_editable: false });
  });

  it('el dashboard recibe los años que realmente tienen emergencias', async () => {
    await funcionario.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia histórica de 2019', fecha_inicio: '2019-05-10T08:00:00.000Z' }));
    const anios = await usuario.get('/api/tablero/anios');
    expect(anios.status).toBe(200);
    expect(anios.body.datos).toContain(2019);
    expect(anios.body.datos).toContain(2026);
    expect([...anios.body.datos].sort((a: number, b: number) => b - a)).toEqual(anios.body.datos);
  });
});
