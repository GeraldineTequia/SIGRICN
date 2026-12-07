/**
 * Datos de demostración para que todas las pantallas muestren información: emergencias en distintas
 * ciudades, zonas, población, familias, personas, necesidades, centros, recursos, asignaciones,
 * equipos humanos, fondos, donaciones de los usuarios existentes y reportes ciudadanos
 * (máximo 10 registros nuevos de cada tipo).
 *
 * - Usa los servicios de la aplicación: se aplican las mismas validaciones, historial, auditoría,
 *   alertas y movimientos de fondos que en la página.
 * - NO crea usuarios: los registros se hacen a nombre del administrador y las donaciones a nombre
 *   de los usuarios ya registrados.
 * - NO envía correos (usa un correo en memoria).
 * - Si ya se ejecutó (encuentra sus emergencias), no hace nada.
 *
 * Uso:  npm run poblar-demostracion
 *       npm run poblar-demostracion -- --ensayo   (prueba en una base temporal que se borra al final)
 */
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import type { ContextoSolicitud } from '../src/aplicacion/dto/contexto';
import { crear_contenedor, preparar_datos_sistema, type Contenedor } from '../src/composicion/contenedor';
import type { Registro } from '../src/dominio/contratos/repositorio';
import { ServicioCorreoMemoria } from '../src/infraestructura/correo/ServicioCorreoSmtp';
import { crear_indices_colecciones_nuevas } from '../src/infraestructura/persistencia/modelos/modelos';
import { conectar_para_script, ejecutar_script, leer_argumentos } from './utilidades_script';

const BASE_ENSAYO = 'SGRICN_ensayo_demostracion';

type Punto = { latitud: number; longitud: number };
const ubicacion = (punto: Punto, direccion: string) => ({
  estado: 'confirmada',
  punto,
  direccion_consultada: direccion,
  direccion_encontrada: direccion,
  origen: 'seleccion_en_mapa',
  precision: 'aproximada',
});
const cerca = (punto: Punto, dlat: number, dlon: number): Punto => ({ latitud: punto.latitud + dlat, longitud: punto.longitud + dlon });
const clave = () => randomUUID();

/* ------------------------------------ Datos ------------------------------------ */

interface DatoEmergencia {
  clave: string;
  titulo: string;
  tipo: string;
  descripcion: string;
  fecha_inicio: string;
  nivel_emergencia: string;
  departamento: string;
  municipio: string;
  barrio: string;
  punto: Punto;
  magnitud?: number;
  /** Estado al que se lleva al final (siguiendo las transiciones válidas). */
  estado_final: 'activa' | 'en_atencion' | 'controlada' | 'finalizada';
}

const EMERGENCIAS: DatoEmergencia[] = [
  { clave: 'manizales', titulo: 'Deslizamiento en la comuna Aranjuez de Manizales', tipo: 'Deslizamiento', descripcion: 'Las lluvias intensas provocaron un deslizamiento que afectó viviendas en ladera y la vía de acceso al barrio.', fecha_inicio: '2026-04-12T06:30:00.000Z', nivel_emergencia: 'alto', departamento: 'Caldas', municipio: 'Manizales', barrio: 'Aranjuez', punto: { latitud: 5.0598, longitud: -75.4908 }, estado_final: 'en_atencion' },
  { clave: 'monteria', titulo: 'Inundación por desbordamiento del río Sinú en Montería', tipo: 'Inundación', descripcion: 'El río Sinú se desbordó y cubrió barrios ribereños; hay familias evacuadas y cultivos perdidos.', fecha_inicio: '2026-05-20T11:00:00.000Z', nivel_emergencia: 'critico', departamento: 'Córdoba', municipio: 'Montería', barrio: 'La Ribera', punto: { latitud: 8.7575, longitud: -75.8891 }, estado_final: 'controlada' },
  { clave: 'popayan', titulo: 'Sismo de magnitud 5.6 con epicentro cerca de Popayán', tipo: 'Terremoto', descripcion: 'Sismo superficial que dejó daños en viviendas antiguas del centro histórico y en edificaciones escolares.', fecha_inicio: '2026-06-08T03:15:00.000Z', nivel_emergencia: 'alto', departamento: 'Cauca', municipio: 'Popayán', barrio: 'Centro histórico', punto: { latitud: 2.4419, longitud: -76.6063 }, magnitud: 5.6, estado_final: 'finalizada' },
  { clave: 'santa_marta', titulo: 'Incendio forestal en la Sierra Nevada cerca de Santa Marta', tipo: 'Incendio forestal', descripcion: 'Incendio de cobertura vegetal en zona rural; el humo afecta a las veredas cercanas.', fecha_inicio: '2026-11-18T15:45:00.000Z', nivel_emergencia: 'medio', departamento: 'Magdalena', municipio: 'Santa Marta', barrio: 'Vereda Minca', punto: { latitud: 11.1428, longitud: -74.1170 }, estado_final: 'activa' },
  { clave: 'mocoa', titulo: 'Avenida torrencial en Mocoa por creciente de quebradas', tipo: 'Avenida torrencial', descripcion: 'La creciente súbita de las quebradas Taruca y Sangoyaco arrastró material y afectó barrios del sur.', fecha_inicio: '2026-09-03T02:10:00.000Z', nivel_emergencia: 'critico', departamento: 'Putumayo', municipio: 'Mocoa', barrio: 'San Miguel', punto: { latitud: 1.1466, longitud: -76.6478 }, estado_final: 'en_atencion' },
  { clave: 'barranquilla', titulo: 'Vendaval con daños en techos en Barranquilla', tipo: 'Vendaval', descripcion: 'Fuertes vientos levantaron techos y derribaron árboles en el suroccidente de la ciudad.', fecha_inicio: '2026-07-22T19:20:00.000Z', nivel_emergencia: 'medio', departamento: 'Atlántico', municipio: 'Barranquilla', barrio: 'Carrizal', punto: { latitud: 10.9639, longitud: -74.8170 }, estado_final: 'controlada' },
  { clave: 'cali', titulo: 'Inundaciones en el oriente de Cali por lluvias', tipo: 'Inundación', descripcion: 'El canal CVC Sur colapsó por las lluvias y el agua ingresó a viviendas de varios barrios del oriente.', fecha_inicio: '2026-10-30T22:00:00.000Z', nivel_emergencia: 'alto', departamento: 'Valle del Cauca', municipio: 'Cali', barrio: 'El Retiro', punto: { latitud: 3.4105, longitud: -76.4920 }, estado_final: 'activa' },
  { clave: 'riohacha', titulo: 'Sequía prolongada en comunidades rurales de Riohacha', tipo: 'Sequía', descripcion: 'La falta de lluvias dejó sin agua a comunidades rurales; se requiere distribución de agua potable.', fecha_inicio: '2026-08-10T12:00:00.000Z', nivel_emergencia: 'medio', departamento: 'La Guajira', municipio: 'Riohacha', barrio: 'Comunidad Camarones', punto: { latitud: 11.3832, longitud: -73.0786 }, estado_final: 'en_atencion' },
];

interface DatoZona {
  clave: string;
  emergencia: string;
  barrio: string;
  direccion: string;
  nivel: string;
  porcentaje: number;
  prioridad: string;
  descripcion: string;
  danos: string;
  desplazamiento: [number, number];
}

const ZONAS: DatoZona[] = [
  { clave: 'manizales_aranjuez', emergencia: 'manizales', barrio: 'Aranjuez', direccion: 'Calle 48 con carrera 12', nivel: 'alto', porcentaje: 65, prioridad: 'alta', descripcion: 'Ladera con viviendas evacuadas.', danos: '14 viviendas destruidas y 30 con daños parciales.', desplazamiento: [0.002, 0.001] },
  { clave: 'manizales_solferino', emergencia: 'manizales', barrio: 'Solferino', direccion: 'Vía Solferino - Aranjuez', nivel: 'medio', porcentaje: 30, prioridad: 'media', descripcion: 'Vía de acceso obstruida.', danos: 'Vía bloqueada y redes de acueducto afectadas.', desplazamiento: [-0.004, 0.003] },
  { clave: 'monteria_ribera', emergencia: 'monteria', barrio: 'La Ribera', direccion: 'Margen izquierda del río Sinú', nivel: 'critico', porcentaje: 85, prioridad: 'critica', descripcion: 'Barrio ribereño bajo el agua.', danos: 'Más de 200 viviendas inundadas.', desplazamiento: [0.003, -0.002] },
  { clave: 'monteria_cantaclaro', emergencia: 'monteria', barrio: 'Cantaclaro', direccion: 'Sector Cantaclaro', nivel: 'alto', porcentaje: 55, prioridad: 'alta', descripcion: 'Calles anegadas y familias en albergues.', danos: 'Pérdida de enseres y cultivos de pancoger.', desplazamiento: [-0.012, 0.006] },
  { clave: 'popayan_centro', emergencia: 'popayan', barrio: 'Centro histórico', direccion: 'Carrera 6 entre calles 3 y 5', nivel: 'alto', porcentaje: 40, prioridad: 'alta', descripcion: 'Casonas con fisuras estructurales.', danos: 'Daños en 45 inmuebles patrimoniales.', desplazamiento: [0.001, 0.002] },
  { clave: 'mocoa_san_miguel', emergencia: 'mocoa', barrio: 'San Miguel', direccion: 'Ribera de la quebrada Taruca', nivel: 'critico', porcentaje: 80, prioridad: 'critica', descripcion: 'Arrastre de lodo y rocas.', danos: 'Viviendas arrasadas y puente peatonal destruido.', desplazamiento: [0.002, -0.001] },
  { clave: 'mocoa_progreso', emergencia: 'mocoa', barrio: 'El Progreso', direccion: 'Sector quebrada Sangoyaco', nivel: 'alto', porcentaje: 50, prioridad: 'alta', descripcion: 'Familias evacuadas preventivamente.', danos: 'Daños en redes eléctricas y de acueducto.', desplazamiento: [-0.003, 0.004] },
  { clave: 'barranquilla_carrizal', emergencia: 'barranquilla', barrio: 'Carrizal', direccion: 'Calle 45 con carrera 2', nivel: 'medio', porcentaje: 25, prioridad: 'media', descripcion: 'Techos levantados por el viento.', danos: '60 viviendas con techos destruidos.', desplazamiento: [0.002, 0.002] },
  { clave: 'cali_retiro', emergencia: 'cali', barrio: 'El Retiro', direccion: 'Carrera 46 con calle 56', nivel: 'alto', porcentaje: 60, prioridad: 'alta', descripcion: 'Agua dentro de las viviendas.', danos: 'Viviendas inundadas y pérdida de enseres.', desplazamiento: [0.001, -0.002] },
  { clave: 'cali_potrero_grande', emergencia: 'cali', barrio: 'Potrero Grande', direccion: 'Calle 121 con carrera 28', nivel: 'medio', porcentaje: 35, prioridad: 'media', descripcion: 'Calles anegadas.', danos: 'Daños en vías y alcantarillado.', desplazamiento: [-0.006, 0.004] },
];

const CENTROS = [
  { clave: 'manizales', nombre: 'Centro de Acopio Manizales - Cruz Roja Caldas', departamento: 'Caldas', municipio: 'Manizales', barrio: 'Chipre', direccion: 'Avenida 12 de Octubre # 15-40', telefono: '6068851234', horario: 'Lunes a sábado, 8:00 a. m. - 5:00 p. m.', tipos: ['Alimentos', 'Ropa', 'Higiene'], punto: { latitud: 5.0731, longitud: -75.5225 } },
  { clave: 'monteria', nombre: 'Centro de Acopio Montería - Coliseo Municipal', departamento: 'Córdoba', municipio: 'Montería', barrio: 'Centro', direccion: 'Calle 29 # 3-50', telefono: '6047891122', horario: 'Todos los días, 7:00 a. m. - 7:00 p. m.', tipos: ['Alimentos', 'Agua', 'Medicamentos', 'Monetaria'], punto: { latitud: 8.7500, longitud: -75.8800 } },
  { clave: 'popayan', nombre: 'Centro de Ayuda Popayán - Defensa Civil', departamento: 'Cauca', municipio: 'Popayán', barrio: 'La Esmeralda', direccion: 'Carrera 9 # 24N-15', telefono: '6028234567', horario: 'Lunes a viernes, 8:00 a. m. - 6:00 p. m.', tipos: ['Ropa', 'Higiene', 'Otro'], punto: { latitud: 2.4530, longitud: -76.5960 } },
  { clave: 'barranquilla', nombre: 'Centro de Acopio Barranquilla - Gestión del Riesgo', departamento: 'Atlántico', municipio: 'Barranquilla', barrio: 'El Prado', direccion: 'Carrera 54 # 68-120', telefono: '6053456789', horario: 'Lunes a sábado, 8:00 a. m. - 4:00 p. m.', tipos: ['Alimentos', 'Ropa', 'Monetaria'], punto: { latitud: 10.9940, longitud: -74.8010 } },
  { clave: 'cali', nombre: 'Centro de Acopio Cali - Coliseo El Pueblo', departamento: 'Valle del Cauca', municipio: 'Cali', barrio: 'San Fernando', direccion: 'Calle 5 # 40-00', telefono: '6025551234', horario: 'Todos los días, 8:00 a. m. - 8:00 p. m.', tipos: ['Alimentos', 'Agua', 'Higiene', 'Medicamentos'], punto: { latitud: 3.4280, longitud: -76.5430 } },
];

/* --------------------------------- Utilidades --------------------------------- */

async function paso<T>(descripcion: string, accion: () => Promise<T>): Promise<T> {
  try {
    return await accion();
  } catch (error) {
    const detalle = (error as { detalles?: unknown }).detalles;
    throw new Error(`${descripcion}: ${(error as Error).message}${detalle ? ` ${JSON.stringify(detalle)}` : ''}`, { cause: error });
  }
}

const SIGUIENTE_ESTADO: Record<string, string> = { activa: 'en_atencion', en_atencion: 'controlada', controlada: 'finalizada' };
const ORDEN_ESTADO = ['activa', 'en_atencion', 'controlada', 'finalizada'];

async function llevar_a_estado(contenedor: Contenedor, emergencia_id: string, destino: string, contexto: ContextoSolicitud): Promise<void> {
  for (;;) {
    const actual = String((await contenedor.emergencias.obtener_registro(emergencia_id)).estado);
    if (ORDEN_ESTADO.indexOf(actual) >= ORDEN_ESTADO.indexOf(destino)) return;
    await contenedor.emergencias.cambiar_estado(emergencia_id, { estado: SIGUIENTE_ESTADO[actual], observacion: 'Seguimiento de la emergencia.' }, contexto);
  }
}

function contexto_de(usuario: Registro): ContextoSolicitud {
  return {
    usuario: {
      id: usuario.id,
      nombre: String(usuario.nombre ?? ''),
      apellido: String(usuario.apellido ?? ''),
      correo: String(usuario.correo ?? ''),
      rol: usuario.rol as ContextoSolicitud['usuario']['rol'],
      estado: String(usuario.estado ?? 'activo'),
    },
  };
}

/** En modo ensayo (base temporal vacía) se crean usuarios de prueba; en la base real se usan los existentes. */
async function preparar_usuarios_ensayo(): Promise<void> {
  const ahora = new Date();
  await mongoose.connection.db!.collection('Usuarios').insertMany([
    { nombre: 'Ana', apellido: 'Administradora', correo: 'admin@ensayo.local', rol: 'administrador', estado: 'activo', fechaRegistro: ahora },
    ...['Luis Gómez', 'Marta Ruiz', 'Pedro Díaz'].map((nombre, indice) => ({
      nombre: nombre.split(' ')[0],
      apellido: nombre.split(' ')[1],
      correo: `usuario${indice}@ensayo.local`,
      rol: 'usuario',
      estado: 'activo',
      fechaRegistro: ahora,
    })),
  ]);
}

/* ----------------------------------- Script ----------------------------------- */

ejecutar_script(async () => {
  const argumentos = leer_argumentos();
  const ensayo = argumentos.ensayo === true;
  const configuracion = await conectar_para_script(ensayo ? BASE_ENSAYO : undefined);
  try {
    if (ensayo) {
      await mongoose.connection.db!.dropDatabase();
      await preparar_usuarios_ensayo();
    }
    await crear_indices_colecciones_nuevas();
    const contenedor = crear_contenedor(configuracion, { correo: new ServicioCorreoMemoria() });
    await preparar_datos_sistema(contenedor);
    const repos = contenedor.repositorios;

    const ya_existe = await repos.emergencias.buscar_uno([{ campo: 'titulo', operador: 'igual', valor: EMERGENCIAS[0].titulo }]);
    if (ya_existe) {
      console.log('Los datos de demostración ya están cargados; no se hizo ningún cambio.');
      return;
    }

    const usuarios = await repos.usuarios.listar_todos([{ campo: 'estado', operador: 'igual', valor: 'activo' }]);
    const administrador = usuarios.find((usuario) => usuario.rol === 'administrador');
    const donantes = usuarios.filter((usuario) => usuario.rol === 'usuario');
    if (!administrador) throw new Error('No hay un usuario activo con rol administrador.');
    if (donantes.length === 0) throw new Error('No hay usuarios activos con rol usuario para registrar donaciones.');
    const admin = contexto_de(administrador);
    const responsable = `${admin.usuario.nombre} ${admin.usuario.apellido}`;
    const conteo: Record<string, number> = {};
    const contar = (nombre: string) => (conteo[nombre] = (conteo[nombre] ?? 0) + 1);

    // 1. Emergencias
    const emergencias: Record<string, Registro> = {};
    for (const dato of EMERGENCIAS) {
      emergencias[dato.clave] = await paso(`Emergencia "${dato.titulo}"`, () =>
        contenedor.emergencias.crear(
          {
            titulo: dato.titulo,
            tipo: dato.tipo,
            descripcion: dato.descripcion,
            fecha_inicio: dato.fecha_inicio,
            nivel_emergencia: dato.nivel_emergencia,
            pais: 'Colombia',
            departamento: dato.departamento,
            municipio: dato.municipio,
            barrio: dato.barrio,
            direccion_referencia: `Sector ${dato.barrio}`,
            fuente_informacion: 'Consejo Municipal de Gestión del Riesgo',
            ...(dato.magnitud ? { magnitud: dato.magnitud } : {}),
            ubicacion: ubicacion(dato.punto, `${dato.barrio}, ${dato.municipio}, ${dato.departamento}, Colombia`),
          },
          admin,
        ),
      );
      contar('emergencias');
    }
    const dato_emergencia = (clave_emergencia: string) => EMERGENCIAS.find((dato) => dato.clave === clave_emergencia)!;

    // 2. Zonas
    const zonas: Record<string, Registro> = {};
    for (const dato of ZONAS) {
      const emergencia = dato_emergencia(dato.emergencia);
      zonas[dato.clave] = await paso(`Zona ${dato.barrio}`, () =>
        contenedor.zonas.crear(
          {
            catastrofe_id: emergencias[dato.emergencia].id,
            pais: 'Colombia',
            departamento: emergencia.departamento,
            municipio: emergencia.municipio,
            barrio: dato.barrio,
            direccion: dato.direccion,
            nivel_afectacion: dato.nivel,
            porcentaje_afectacion: dato.porcentaje,
            prioridad: dato.prioridad,
            descripcion: dato.descripcion,
            danos: dato.danos,
            ubicacion: ubicacion(cerca(emergencia.punto, ...dato.desplazamiento), `${dato.direccion}, ${dato.barrio}, ${emergencia.municipio}`),
          },
          admin,
        ),
      );
      contar('zonas');
    }
    const ids_zona = (clave_zona: string) => ({ catastrofe_id: zonas[clave_zona].catastrofe_id, zona_id: zonas[clave_zona].id });

    // 3. Población afectada (agregada por zona)
    const POBLACION: [string, number, number][] = [
      ['manizales_aranjuez', 180, 52], ['manizales_solferino', 60, 18], ['monteria_ribera', 820, 210], ['monteria_cantaclaro', 430, 115],
      ['popayan_centro', 150, 40], ['mocoa_san_miguel', 640, 170], ['mocoa_progreso', 260, 70], ['cali_retiro', 380, 95],
    ];
    for (const [zona, personas, familias] of POBLACION) {
      const ninos = Math.round(personas * 0.28);
      const adolescentes = Math.round(personas * 0.14);
      const adultos_mayores = Math.round(personas * 0.12);
      await paso(`Población ${zona}`, () =>
        contenedor.poblacion.crear(
          {
            ...ids_zona(zona),
            personas_afectadas: personas,
            familias_afectadas: familias,
            ninos,
            adolescentes,
            adultos: personas - ninos - adolescentes - adultos_mayores,
            adultos_mayores,
            personas_discapacidad: Math.round(personas * 0.04),
            personas_heridas: Math.round(personas * 0.05),
            personas_fallecidas: 0,
            personas_desaparecidas: zona === 'mocoa_san_miguel' ? 3 : 0,
            personas_evacuadas: Math.round(personas * 0.6),
            personas_albergadas: Math.round(personas * 0.35),
            personas_pendientes_atencion: Math.round(personas * 0.2),
          },
          admin,
        ),
      );
      contar('poblacion');
    }

    // 4. Familias y personas
    const FAMILIAS: [string, string, number][] = [
      ['manizales_aranjuez', 'Familia Ospina Cardona', 5], ['monteria_ribera', 'Familia Petro Hoyos', 6], ['monteria_cantaclaro', 'Familia Álvarez Doria', 4],
      ['mocoa_san_miguel', 'Familia Jamioy Chindoy', 7], ['cali_retiro', 'Familia Mosquera Valencia', 4], ['popayan_centro', 'Familia Muñoz Velasco', 3],
    ];
    const familias: Registro[] = [];
    for (const [zona, nombre, integrantes] of FAMILIAS) {
      familias.push(
        await paso(`Familia ${nombre}`, () =>
          contenedor.familias.crear({ ...ids_zona(zona), nombre_referencia: nombre, integrantes_reportados: integrantes, observaciones: 'Registrada en el censo de la emergencia.' }, admin),
        ),
      );
      contar('familias');
    }
    const PERSONAS: [number, string, string, number, string[]][] = [
      [0, 'Carlos', 'Ospina Cardona', 42, []], [0, 'Rosa', 'Cardona Ríos', 70, ['adulto_mayor_sin_red_de_apoyo', 'enfermedad_cronica']],
      [1, 'Luz Marina', 'Petro Hoyos', 29, ['embarazo_o_lactancia']], [1, 'Andrés', 'Petro Hoyos', 8, []],
      [2, 'José', 'Álvarez Doria', 55, ['movilidad_reducida']], [3, 'Taita Juan', 'Jamioy', 81, ['adulto_mayor_sin_red_de_apoyo', 'requiere_medicamentos']],
      [3, 'Sofía', 'Jamioy Chindoy', 15, []], [4, 'Yesenia', 'Mosquera Valencia', 34, []],
      [4, 'Brayan', 'Mosquera Valencia', 12, ['discapacidad']], [5, 'Hernán', 'Muñoz Velasco', 63, ['enfermedad_cronica']],
    ];
    for (const [indice, nombres, apellidos, edad, condiciones] of PERSONAS) {
      const familia = familias[indice];
      await paso(`Persona ${nombres}`, () =>
        contenedor.personas.crear(
          {
            catastrofe_id: familia.catastrofe_id,
            zona_id: familia.zona_id,
            familia_id: familia.id,
            nombres,
            apellidos,
            documento: String(1_000_000_000 + Math.floor(Math.random() * 99_999_999)),
            edad,
            condiciones_vulnerabilidad: condiciones,
          },
          admin,
        ),
      );
      contar('personas');
    }

    // 5. Necesidades por zona
    const NECESIDADES: [string, string, string, number, string, string][] = [
      ['monteria_ribera', 'Alimentos', 'Mercados para familias evacuadas', 400, 'kits', 'critica'],
      ['monteria_ribera', 'Agua potable', 'Agua para albergues temporales', 6000, 'litros', 'alta'],
      ['monteria_cantaclaro', 'Albergue', 'Carpas para familias sin vivienda', 60, 'carpas', 'alta'],
      ['mocoa_san_miguel', 'Medicamentos', 'Botiquines y medicamentos básicos', 150, 'kits', 'critica'],
      ['mocoa_progreso', 'Ropa', 'Frazadas y ropa de abrigo', 300, 'unidades', 'media'],
      ['manizales_aranjuez', 'Higiene', 'Kits de aseo personal', 200, 'kits', 'media'],
      ['manizales_solferino', 'Transporte', 'Transporte para evacuar enseres', 6, 'viajes', 'baja'],
      ['popayan_centro', 'Apoyo psicosocial', 'Acompañamiento a familias afectadas', 40, 'sesiones', 'media'],
      ['barranquilla_carrizal', 'Albergue', 'Tejas y lonas para cubrir techos', 120, 'unidades', 'alta'],
      ['cali_retiro', 'Alimentos', 'Raciones calientes para familias afectadas', 500, 'raciones', 'alta'],
    ];
    const necesidades: Registro[] = [];
    for (const [zona, tipo, descripcion, cantidad, unidad, prioridad] of NECESIDADES) {
      necesidades.push(
        await paso(`Necesidad ${tipo} en ${zona}`, () =>
          contenedor.necesidades.crear(
            { ...ids_zona(zona), ambito: 'zona', tipo, descripcion, cantidad_requerida: cantidad, unidad, prioridad, responsable },
            admin,
          ),
        ),
      );
      contar('necesidades');
    }

    // 6. Centros de acopio
    const centros: Record<string, Registro> = {};
    for (const dato of CENTROS) {
      centros[dato.clave] = await paso(`Centro ${dato.nombre}`, () =>
        contenedor.centros.crear(
          {
            nombre: dato.nombre,
            pais: 'Colombia',
            departamento: dato.departamento,
            municipio: dato.municipio,
            barrio: dato.barrio,
            direccion: dato.direccion,
            telefono: dato.telefono,
            horario: dato.horario,
            tipos_donacion: dato.tipos,
            estado: 'activo',
            ubicacion: ubicacion(dato.punto, `${dato.direccion}, ${dato.municipio}`),
          },
          admin,
        ),
      );
      contar('centros');
    }

    // 7. Recursos materiales
    const RECURSOS: [string, string, string, number, number, string | null, string][] = [
      ['Alimentos', 'Mercado familiar (arroz, granos, aceite, enlatados)', 'kits', 900, 150, 'monteria', 'Cruz Roja Colombiana'],
      ['Agua', 'Agua potable en bolsa de 6 litros', 'litros', 12000, 2000, 'monteria', 'UNGRD'],
      ['Carpas', 'Carpa familiar para 5 personas', 'carpas', 80, 20, null, 'Defensa Civil Colombiana'],
      ['Frazadas', 'Frazada térmica', 'unidades', 600, 100, 'manizales', 'Cruz Roja Colombiana'],
      ['Medicamentos', 'Botiquín de primeros auxilios', 'kits', 120, 40, 'popayan', 'Secretaría de Salud'],
      ['Kits de emergencia', 'Kit de aseo personal', 'kits', 350, 80, 'manizales', 'UNGRD'],
      ['Herramientas', 'Palas y picos para remoción de escombros', 'unidades', 150, 30, null, 'Bomberos Voluntarios'],
      ['Vehículos', 'Camión de carga 5 toneladas', 'vehículos', 4, 1, null, 'Ejército Nacional'],
      ['Combustible', 'ACPM para plantas eléctricas', 'galones', 90, 100, null, 'UNGRD'],
      ['Alimentos', 'Raciones calientes preparadas', 'raciones', 700, 100, 'cali', 'Banco de Alimentos de Cali'],
    ];
    const recursos: Registro[] = [];
    for (const [tipo, descripcion, unidad, cantidad, minimo, centro, organizacion] of RECURSOS) {
      recursos.push(
        await paso(`Recurso ${descripcion}`, () =>
          contenedor.recursos.crear(
            {
              tipo,
              descripcion,
              unidad,
              cantidad_disponible: cantidad,
              cantidad_minima: minimo,
              ...(centro
                ? { centro_acopio_id: centros[centro].id }
                : { ubicacion_almacen: 'Bodega regional de la UNGRD', departamento: 'Cundinamarca', municipio: 'Bogotá' }),
              organizacion_responsable: organizacion,
              estado: 'activo',
            },
            admin,
          ),
        ),
      );
      contar('recursos');
    }

    // 8. Asignaciones con entregas (inician la atención de la emergencia y de la zona)
    const ASIGNACIONES: [number, string, number, number | null, number][] = [
      [0, 'monteria_ribera', 300, 0, 300], [1, 'monteria_ribera', 4000, 1, 2500], [2, 'monteria_cantaclaro', 40, 2, 40],
      [4, 'mocoa_san_miguel', 80, 3, 50], [3, 'mocoa_progreso', 200, 4, 200], [5, 'manizales_aranjuez', 150, 5, 100],
      [6, 'manizales_solferino', 60, null, 60], [2, 'barranquilla_carrizal', 25, 8, 0],
    ];
    for (const [recurso, zona, cantidad, necesidad, entregado] of ASIGNACIONES) {
      const asignacion = await paso(`Asignación de ${recursos[recurso].descripcion}`, () =>
        contenedor.asignaciones.crear(
          {
            recurso_id: recursos[recurso].id,
            cantidad,
            ...ids_zona(zona),
            ...(necesidad !== null ? { necesidad_id: necesidades[necesidad].id } : {}),
            responsable,
            fecha: new Date().toISOString(),
            observaciones: 'Despacho coordinado con el puesto de mando unificado.',
            clave_idempotencia: clave(),
          },
          admin,
        ),
      );
      if (entregado > 0) {
        await paso('Entrega de asignación', () =>
          contenedor.asignaciones.registrar_movimiento(asignacion.id, { tipo: 'entrega', cantidad: entregado, observaciones: 'Entregado en la zona.', clave_idempotencia: clave() }, admin),
        );
      }
      contar('asignaciones');
    }

    // 9. Equipos humanos
    const EQUIPOS: [string, string, string, number, string | null][] = [
      ['Equipo USAR Caldas', 'Rescate', 'Defensa Civil Colombiana', 12, 'manizales_aranjuez'],
      ['Brigada médica Cruz Roja Córdoba', 'Atención médica', 'Cruz Roja Colombiana', 8, 'monteria_ribera'],
      ['Psicólogos Universidad del Cauca', 'Apoyo psicosocial', 'Universidad del Cauca', 6, null],
      ['Logística UNGRD Putumayo', 'Logística', 'UNGRD', 10, 'mocoa_san_miguel'],
      ['Ingenieros estructurales Popayán', 'Ingeniería estructural', 'Sociedad Colombiana de Ingenieros', 5, null],
      ['Bomberos Santa Marta', 'Bomberos', 'Cuerpo de Bomberos de Santa Marta', 20, null],
      ['Censo Alcaldía de Cali', 'Censo y registro', 'Alcaldía de Cali', 7, null],
      ['Voluntarios Scouts Barranquilla', 'Voluntariado general', 'Scouts de Colombia', 15, 'barranquilla_carrizal'],
    ];
    for (const [nombre, funcion, entidad, integrantes, zona] of EQUIPOS) {
      const equipo = await paso(`Equipo ${nombre}`, () =>
        contenedor.recursos_humanos.crear({ nombre, funcion, entidad, integrantes, telefono_contacto: '3001234567', disponibilidad: 'disponible' }, admin),
      );
      if (zona) await paso(`Asignar ${nombre}`, () => contenedor.recursos_humanos.asignar(equipo.id, ids_zona(zona), admin));
      contar('recursos_humanos');
    }

    // 10. Fondos por emergencia, con compromisos y gastos
    const FONDOS: [string, string, number, number][] = [
      ['monteria', 'Atención humanitaria por la inundación del río Sinú', 450_000_000, 120_000_000],
      ['mocoa', 'Respuesta a la avenida torrencial de Mocoa', 380_000_000, 95_000_000],
      ['manizales', 'Atención del deslizamiento en Aranjuez', 160_000_000, 40_000_000],
      ['popayan', 'Evaluación y reforzamiento tras el sismo de Popayán', 220_000_000, 75_000_000],
      ['barranquilla', 'Reparación de techos tras el vendaval', 90_000_000, 30_000_000],
      ['cali', 'Atención de las inundaciones en el oriente de Cali', 200_000_000, 0],
      ['riohacha', 'Distribución de agua por la sequía en Riohacha', 120_000_000, 25_000_000],
      ['santa_marta', 'Control del incendio forestal en la Sierra Nevada', 70_000_000, 0],
    ];
    for (const [emergencia, concepto, monto, comprometido] of FONDOS) {
      const fondo = await paso(`Fondo ${concepto}`, () =>
        contenedor.fondos.crear({ catastrofe_id: emergencias[emergencia].id, origen: 'Nacional (UNGRD)', entidad: 'UNGRD', concepto, monto_asignado: monto }, admin),
      );
      if (comprometido > 0) {
        const { movimiento } = await paso('Compromiso de fondo', () =>
          contenedor.fondos.registrar_movimiento(fondo.id, { tipo: 'compromiso', monto: comprometido, concepto: 'Contrato de suministros de ayuda humanitaria', clave_idempotencia: clave() }, admin),
        );
        if (comprometido >= 40_000_000) {
          await paso('Gasto de fondo', () =>
            contenedor.fondos.registrar_movimiento(
              fondo.id,
              { tipo: 'gasto', monto: comprometido, concepto: 'Pago del contrato de suministros', movimiento_relacionado_id: movimiento.id, clave_idempotencia: clave() },
              admin,
            ),
          );
        }
      }
      contar('fondos');
    }

    // 11. Donaciones de los usuarios registrados (monetarias confirmadas suman a los fondos)
    const DONACIONES: [string, string, string, number, string | null, string, string][] = [
      ['monteria', 'Monetaria', 'PSE', 250_000, null, '2026-05-23T14:00:00.000Z', 'confirmada'],
      ['monteria', 'Alimentos', 'Especie', 180_000, 'monteria', '2026-05-25T10:30:00.000Z', 'confirmada'],
      ['mocoa', 'Monetaria', 'Transferencia', 500_000, null, '2026-09-05T09:15:00.000Z', 'confirmada'],
      ['mocoa', 'Medicamentos', 'Especie', 320_000, null, '2026-09-06T16:40:00.000Z', 'en_verificacion'],
      ['manizales', 'Monetaria', 'Tarjeta', 100_000, null, '2026-04-15T20:10:00.000Z', 'confirmada'],
      ['manizales', 'Ropa', 'Especie', 90_000, 'manizales', '2026-04-18T11:00:00.000Z', 'registrada'],
      ['popayan', 'Monetaria', 'PSE', 150_000, null, '2026-06-10T08:45:00.000Z', 'confirmada'],
      ['barranquilla', 'Monetaria', 'Efectivo', 80_000, 'barranquilla', '2026-07-25T15:30:00.000Z', 'confirmada'],
      ['cali', 'Monetaria', 'Transferencia', 300_000, null, '2026-11-02T13:20:00.000Z', 'confirmada'],
      ['riohacha', 'Higiene', 'Especie', 120_000, null, '2026-08-14T10:00:00.000Z', 'en_verificacion'],
    ];
    for (const [indice, [emergencia, tipo, metodo, valor, centro, fecha, estado]] of DONACIONES.entries()) {
      const donante = donantes[indice % donantes.length];
      const donacion = await paso(`Donación ${tipo} a ${emergencia}`, () =>
        contenedor.donaciones.crear(
          {
            catastrofe_id: emergencias[emergencia].id,
            ...(centro ? { centro_donacion_id: centros[centro].id } : {}),
            usuario_id: donante.id,
            donante_nombre: `${String(donante.nombre)} ${String(donante.apellido)}`,
            tipo,
            metodo_pago: metodo,
            valor,
            descripcion: tipo === 'Monetaria' ? 'Aporte solidario' : `Donación de ${tipo.toLowerCase()}`,
            fecha,
          },
          admin,
        ),
      );
      for (const siguiente of ['en_verificacion', 'confirmada']) {
        if (estado === 'registrada' || (estado === 'en_verificacion' && siguiente === 'confirmada')) break;
        await paso(`Donación → ${siguiente}`, () => contenedor.donaciones.cambiar_estado(donacion.id, { estado: siguiente, observacion: 'Soporte verificado.' }, admin));
      }
      contar('donaciones');
    }

    // 12. Reportes ciudadanos
    const REPORTES: [string, string, string, string, string, string, Punto, string, string | null][] = [
      ['Grieta en ladera sobre viviendas en Villamaría', 'Deslizamiento', 'Vecinos reportan una grieta que crece en la ladera detrás de sus casas.', 'Caldas', 'Villamaría', 'Barrio La Floresta, calle 8', { latitud: 5.0446, longitud: -75.5143 }, 'pendiente', null],
      ['Quebrada crecida en Sincelejo', 'Inundación', 'La quebrada La Caimanera aumentó su nivel y amenaza con desbordarse.', 'Sucre', 'Sincelejo', 'Barrio La Selva', { latitud: 9.2995, longitud: -75.3956 }, 'en_revision', null],
      ['Humo y llamas en cerro de Ibagué', 'Incendio forestal', 'Se observa humo y llamas en el cerro de La Martinica.', 'Tolima', 'Ibagué', 'Vereda La Martinica', { latitud: 4.4389, longitud: -75.2322 }, 'pendiente', null],
      ['Agua dentro de las casas en el oriente de Cali', 'Inundación', 'El agua del canal entró a las viviendas de la cuadra.', 'Valle del Cauca', 'Cali', 'El Retiro, carrera 46', { latitud: 3.4107, longitud: -76.4918 }, 'verificado', 'cali'],
      ['Árboles caídos por fuertes vientos en Soledad', 'Vendaval', 'Varios árboles cayeron sobre cables eléctricos.', 'Atlántico', 'Soledad', 'Barrio Hipódromo', { latitud: 10.9184, longitud: -74.7646 }, 'descartado', null],
      ['Temblor fuerte sentido en Pasto', 'Terremoto', 'Se sintió un temblor fuerte; algunas paredes presentan fisuras.', 'Nariño', 'Pasto', 'Centro', { latitud: 1.2136, longitud: -77.2811 }, 'en_revision', null],
    ];
    const RUTA_REPORTE: Record<string, string[]> = { pendiente: [], en_revision: ['en_revision'], verificado: ['en_revision', 'verificado'], descartado: ['descartado'] };
    for (const [titulo, tipo, descripcion, departamento, municipio, direccion, punto, estado, emergencia] of REPORTES) {
      const reporte = await paso(`Reporte ${titulo}`, () =>
        contenedor.reportes_ciudadanos.crear(
          {
            titulo,
            tipo,
            descripcion,
            pais: 'Colombia',
            departamento,
            municipio,
            direccion,
            fecha_reporte: new Date(Date.now() - 86_400_000 * (1 + Math.floor(Math.random() * 20))).toISOString(),
            fuente: 'Línea de emergencias 123',
            ubicacion: ubicacion(punto, `${direccion}, ${municipio}, ${departamento}`),
          },
          admin,
        ),
      );
      for (const destino of RUTA_REPORTE[estado]) {
        await paso(`Reporte → ${destino}`, () =>
          contenedor.reportes_ciudadanos.cambiar_estado(
            reporte.id,
            { estado: destino, observacion: 'Revisado por el equipo de gestión del riesgo.', ...(destino === 'verificado' && emergencia ? { catastrofe_id: emergencias[emergencia].id } : {}) },
            admin,
          ),
        );
      }
      contar('reportes_ciudadanos');
    }

    // 13. Estado de atención de algunas zonas (una emergencia sólo se cierra con sus zonas atendidas)
    const ATENCION_ZONAS: [string, string][] = [
      ['popayan_centro', 'atendida_completamente'],
      ['monteria_cantaclaro', 'atendida_completamente'],
      ['barranquilla_carrizal', 'atendida_parcialmente'],
      ['mocoa_progreso', 'atendida_parcialmente'],
    ];
    for (const [zona, destino] of ATENCION_ZONAS) {
      const ruta = ['sin_atender', 'en_atencion', destino];
      const actual = String((await contenedor.zonas.obtener_registro(zonas[zona].id)).estado_atencion ?? 'sin_atender');
      for (const siguiente of ruta.slice(Math.max(ruta.indexOf(actual), 0) + 1)) {
        await paso(`Zona ${zona} → ${siguiente}`, () =>
          contenedor.zonas.cambiar_estado_atencion(zonas[zona].id, { estado_atencion: siguiente, observacion: 'Seguimiento de la atención en terreno.' }, admin),
        );
      }
    }

    // 14. Estados finales de las emergencias (al final: una emergencia finalizada ya no admite registros)
    for (const dato of EMERGENCIAS) {
      await paso(`Estado de ${dato.titulo}`, () => llevar_a_estado(contenedor, emergencias[dato.clave].id, dato.estado_final, admin));
    }

    console.log('Registros creados:');
    for (const [nombre, cantidad] of Object.entries(conteo)) console.log(`  ${nombre}: ${cantidad}`);
    console.log(`Donantes usados (usuarios existentes): ${Math.min(donantes.length, DONACIONES.length)}. No se crearon usuarios.`);
  } finally {
    if (ensayo) {
      await mongoose.connection.db!.dropDatabase();
      console.log(`Base de ensayo "${BASE_ENSAYO}" eliminada.`);
    }
  }
});
