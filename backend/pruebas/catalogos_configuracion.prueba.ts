import { catalogos_vigentes } from '../src/dominio/reglas/catalogos_dinamicos';
import { ModeloCatalogo, ModeloEmergencia } from '../src/infraestructura/persistencia/modelos/modelos';
import { semilla_catalogo } from '../src/infraestructura/persistencia/semillas/datos_iniciales';
import { recargar_datos_sistema } from '../src/composicion/contenedor';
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

/** Las rutas de escritura de catálogos, configuración y ayuda ya no existen (la sección se eliminó). */
const NO_EXISTE = [404, 405];

describe('Catálogos leídos de MongoDB (no se editan desde la aplicación)', () => {
  it('la base vacía se siembra y la API entrega los catálogos leídos de la colección Catalogos', async () => {
    expect(await ModeloCatalogo.countDocuments({ tipo: 'tipos_emergencia' })).toBeGreaterThan(0);
    const respuesta = await usuario.get('/api/catalogos/valores');
    expect(respuesta.status).toBe(200);
    const tipos = respuesta.body.datos.catalogos.tipos_emergencia.map((registro: { valor: string }) => registro.valor);
    expect(tipos).toContain('Inundación');
    expect(respuesta.body.datos.roles).toEqual(['usuario', 'funcionario', 'administrador']);
  });

  it('ya no hay rutas para administrar catálogos', async () => {
    expect(NO_EXISTE).toContain((await administrador.get('/api/catalogos/elementos')).status);
    expect(NO_EXISTE).toContain((await administrador.post('/api/catalogos/elementos', { tipo: 'tipos_emergencia', valor: 'Helada', etiqueta: 'Helada' })).status);
  });

  it('un tipo agregado directamente en la base se acepta al registrar emergencias tras recargar', async () => {
    expect((await administrador.post('/api/emergencias', datos_emergencia({ tipo: 'Granizada' }))).status).toBe(400);
    await ModeloCatalogo.create({ tipo: 'tipos_emergencia', valor: 'Granizada', etiqueta: 'Granizada', activo: true, orden: 999, icono: null, protegido: false });
    await recargar_datos_sistema(entorno.contenedor);
    expect(catalogos_vigentes.valores('tipos_emergencia')).toContain('Granizada');
    expect((await administrador.post('/api/emergencias', datos_emergencia({ tipo: 'Granizada', titulo: 'Granizada en la zona alta' }))).status).toBe(201);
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

describe('Configuración del sistema y centro de ayuda (sólo lectura)', () => {
  const cambiar_configuracion = async (cambios: Record<string, unknown>) => {
    const repositorio = entorno.contenedor.repositorios.configuracion_sistema;
    const actual = await repositorio.buscar_uno([{ campo: 'clave', operador: 'igual', valor: 'general' }]);
    await repositorio.actualizar(String(actual?.id), cambios);
    await recargar_datos_sistema(entorno.contenedor);
  };

  it('todos los roles leen la configuración de la base y nadie la cambia por API', async () => {
    const lectura = await usuario.get('/api/configuracion/sistema');
    expect(lectura.status).toBe(200);
    expect(lectura.body.datos).toMatchObject({ idioma: 'es-CO', zona_horaria: 'America/Bogota', moneda: 'COP' });
    expect(lectura.body.datos.integrantes_equipo.length).toBeGreaterThan(0);
    expect(NO_EXISTE).toContain((await administrador.patch('/api/configuracion/sistema', { institucion: 'Otra institución' })).status);
    await cambiar_configuracion({ integrantes_equipo: ['Persona Uno', 'Persona Dos'] });
    expect((await usuario.get('/api/configuracion/sistema')).body.datos.integrantes_equipo).toEqual(['Persona Uno', 'Persona Dos']);
  });

  it('los umbrales de prioridad sugerida se leen de la configuración', async () => {
    const emergencia = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia para prioridad', nivel_emergencia: 'medio' }))).body.datos.id;
    const zona = await administrador.post('/api/zonas', {
      catastrofe_id: emergencia,
      pais: 'Colombia',
      departamento: 'Chocó',
      municipio: 'Quibdó',
      barrio: 'Centro',
      direccion: 'Calle 1 #2-3',
      nivel_afectacion: 'bajo',
      porcentaje_afectacion: 75,
      prioridad: 'baja',
      estado: 'activa',
    });
    expect(zona.status).toBe(201);
    const ruta = `/api/zonas/${zona.body.datos.id}/prioridad-sugerida`;
    await cambiar_configuracion({ porcentaje_afectacion_agravante: 90 });
    const estricta = (await usuario.get(ruta)).body.datos.motivos as string[];
    await cambiar_configuracion({ porcentaje_afectacion_agravante: 70 });
    const flexible = (await usuario.get(ruta)).body.datos.motivos as string[];
    expect(estricta.some((motivo) => motivo.includes('75%'))).toBe(false);
    expect(flexible.some((motivo) => motivo.includes('75%'))).toBe(true);
  });

  it('los artículos de ayuda vienen de la base: sólo se muestran los publicados y la búsqueda es del servidor', async () => {
    const publicados = await usuario.get('/api/articulos-ayuda?limite=100');
    expect(publicados.status).toBe(200);
    expect(publicados.body.datos.length).toBeGreaterThan(0);
    await entorno.contenedor.repositorios.articulos_ayuda.crear({ titulo: 'Borrador interno', contenido: 'Texto aún no publicado.', activo: false, orden: 999 });
    expect(NO_EXISTE).toContain((await administrador.post('/api/articulos-ayuda', { titulo: 'Intento', contenido: 'Ya no se publica por API.' })).status);
    expect((await administrador.get('/api/articulos-ayuda?limite=100&busqueda=Borrador')).body.datos).toHaveLength(0);
    const busqueda = await usuario.get('/api/articulos-ayuda?busqueda=magnitud');
    expect(busqueda.body.datos.every((articulo: { titulo: string; contenido: string }) => `${articulo.titulo} ${articulo.contenido}`.toLowerCase().includes('magnitud'))).toBe(true);
  });
});

describe('Datos que antes se calculaban en el navegador', () => {
  it('cada donación trae sus transiciones permitidas y si es editable', async () => {
    const emergencia = (await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia de transiciones' }))).body.datos.id;
    const creada = await funcionario.post('/api/donaciones', { catastrofe_id: emergencia, tipo: 'Monetaria', metodo_pago: 'PSE', valor: 1000, fecha: '2026-09-25T10:00:00.000Z' });
    expect(creada.body.datos).toMatchObject({ transiciones_permitidas: ['en_verificacion', 'anulada'], es_editable: true });
    const id = creada.body.datos.id;
    await funcionario.patch(`/api/donaciones/${id}/estado`, { estado: 'en_verificacion' });
    await funcionario.patch(`/api/donaciones/${id}/estado`, { estado: 'confirmada' });
    expect((await funcionario.get(`/api/donaciones/${id}`)).body.datos).toMatchObject({ transiciones_permitidas: ['anulada'], es_editable: false });
  });

  it('el dashboard recibe los años que realmente tienen emergencias', async () => {
    await administrador.post('/api/emergencias', datos_emergencia({ titulo: 'Emergencia histórica de 2019', fecha_inicio: '2019-05-10T08:00:00.000Z' }));
    const anios = await usuario.get('/api/tablero/anios');
    expect(anios.status).toBe(200);
    expect(anios.body.datos).toContain(2019);
    expect(anios.body.datos).toContain(2026);
    expect([...anios.body.datos].sort((a: number, b: number) => b - a)).toEqual(anios.body.datos);
  });
});
