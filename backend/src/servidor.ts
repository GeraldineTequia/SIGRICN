import { cargar_configuracion, describir_configuracion_segura, ocultar_secretos, validar_configuracion } from './configuracion/entorno';
import { crear_contenedor, preparar_datos_administrables, recargar_datos_administrables } from './composicion/contenedor';
import { crear_aplicacion } from './aplicacion_express';
import { conectar_mongodb, desconectar_mongodb } from './infraestructura/persistencia/conexion';
import { crear_indices_colecciones_nuevas } from './infraestructura/persistencia/modelos/modelos';

const INTERVALO_VERIFICACION_ZONAS_MS = 15 * 60_000;
/** Si hay varias instancias del servidor, cada una relee periódicamente los catálogos y la configuración. */
const INTERVALO_RECARGA_DATOS_ADMINISTRABLES_MS = 5 * 60_000;

/**
 * Punto de entrada. Si la configuración o la conexión con MongoDB fallan, el proceso termina
 * con un mensaje claro: nunca arranca con datos simulados.
 */
async function iniciar(): Promise<void> {
  const configuracion = cargar_configuracion();
  const problemas = validar_configuracion(configuracion);
  if (problemas.length > 0) {
    console.error('No se puede iniciar SGRICN. Revisa backend/.env:');
    for (const problema of problemas) console.error(`  - ${problema}`);
    process.exit(1);
  }
  console.log('Configuración:', describir_configuracion_segura(configuracion));
  await conectar_mongodb(configuracion.mongodb_uri, configuracion.mongodb_db);
  console.log(`MongoDB conectado (base "${configuracion.mongodb_db}").`);
  if (configuracion.crear_indices_colecciones_nuevas) {
    await crear_indices_colecciones_nuevas();
    console.log('Índices de colecciones nuevas verificados (las colecciones heredadas no se modifican).');
  }
  if (!configuracion.smtp.host) {
    console.warn('Correo SMTP no configurado: los enlaces de recuperación NO se enviarán (envío no verificado).');
  }

  const contenedor = crear_contenedor(configuracion);
  const preparados = await preparar_datos_administrables(contenedor);
  console.log(
    `Catálogos y configuración cargados desde MongoDB (sembrados ahora: ${preparados.catalogos} elementos de catálogo, ` +
      `${preparados.configuracion ? 'configuración del sistema' : 'sin cambios en configuración'}, ${preparados.articulos} artículos de ayuda).`,
  );
  // HU-048: las donaciones confirmadas antes de esta integración también entran a los fondos.
  const sincronizadas = await contenedor.fondos.sincronizar_donaciones();
  if (sincronizadas.ingresadas + sincronizadas.revertidas + sincronizadas.con_error > 0) {
    console.log(
      `Donaciones sincronizadas con los fondos: ${sincronizadas.ingresadas} ingresadas, ${sincronizadas.revertidas} retiradas, ${sincronizadas.con_error} con error.`,
    );
  }
  const aplicacion = crear_aplicacion(contenedor);
  const servidor = aplicacion.listen(configuracion.puerto, () => {
    console.log(`API de SGRICN escuchando en http://localhost:${configuracion.puerto}/api`);
  });

  const verificacion = setInterval(() => {
    contenedor.zonas.verificar_zonas_desatendidas().catch((error: Error) => console.error('[zonas]', error.message));
  }, INTERVALO_VERIFICACION_ZONAS_MS);

  const recarga = setInterval(() => {
    recargar_datos_administrables(contenedor).catch((error: Error) => console.error('[catálogos]', ocultar_secretos(error.message)));
  }, INTERVALO_RECARGA_DATOS_ADMINISTRABLES_MS);

  const detener = async () => {
    clearInterval(verificacion);
    clearInterval(recarga);
    servidor.close();
    await desconectar_mongodb();
    process.exit(0);
  };
  process.on('SIGINT', detener);
  process.on('SIGTERM', detener);
}

iniciar().catch((error: Error) => {
  console.error(ocultar_secretos(error.message));
  process.exit(1);
});
