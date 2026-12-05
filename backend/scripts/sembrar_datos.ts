/**
 * Siembra MANUAL de las colecciones administrables (Catalogos, Configuracion_sistema, Articulos_ayuda).
 * El servidor ya lo hace automáticamente al iniciar; este script sirve para preparar una base nueva
 * sin arrancar la API. Sólo inserta lo que falta: nunca modifica ni borra lo que ya existe.
 * Uso:  npm run sembrar-datos
 */
import { crear_contenedor, preparar_datos_administrables } from '../src/composicion/contenedor';
import { cargar_configuracion } from '../src/configuracion/entorno';
import { crear_indices_colecciones_nuevas } from '../src/infraestructura/persistencia/modelos/modelos';
import { conectar_para_script, ejecutar_script, leer_argumentos } from './utilidades_script';

ejecutar_script(async () => {
  const argumentos = leer_argumentos();
  const configuracion = await conectar_para_script(typeof argumentos.base === 'string' ? argumentos.base : undefined);
  await crear_indices_colecciones_nuevas();
  const contenedor = crear_contenedor({ ...cargar_configuracion(), ...configuracion });
  const resultado = await preparar_datos_administrables(contenedor);
  console.log(`Elementos de catálogo insertados: ${resultado.catalogos}.`);
  console.log(`Configuración del sistema: ${resultado.configuracion ? 'creada' : 'ya existía (sin cambios)'}.`);
  console.log(`Artículos de ayuda insertados: ${resultado.articulos}.`);
});
