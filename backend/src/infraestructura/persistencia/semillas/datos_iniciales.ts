import type { ElementoCatalogo, TipoCatalogo } from '../../../dominio/reglas/catalogos_dinamicos';

/**
 * DATOS INICIALES (semilla) de las colecciones administrables.
 *
 * Sólo se usan para poblar MongoDB la PRIMERA vez (base vacía o catálogo sin elementos).
 * La aplicación nunca los lee en tiempo de ejecución: a partir de la siembra, la única fuente es la
 * base de datos y el administrador los modifica desde "Administración › Catálogos y contenido".
 * Editar este archivo NO cambia una base ya sembrada.
 */

type ElementoSemilla = Pick<ElementoCatalogo, 'valor' | 'etiqueta'> & Partial<Pick<ElementoCatalogo, 'icono' | 'protegido'>>;

/** Lista simple: la etiqueta es el mismo valor. */
const simples = (...valores: string[]): ElementoSemilla[] => valores.map((valor) => ({ valor, etiqueta: valor }));

const SEMILLA: Record<TipoCatalogo, ElementoSemilla[]> = {
  tipos_emergencia: [
    // Protegidos: la regla de magnitud (Terremoto) y la estrategia hídrica (Inundación, Avenida torrencial) dependen de ellos.
    { valor: 'Inundación', etiqueta: 'Inundación', protegido: true },
    { valor: 'Terremoto', etiqueta: 'Terremoto', protegido: true },
    { valor: 'Deslizamiento', etiqueta: 'Deslizamiento' },
    { valor: 'Avenida torrencial', etiqueta: 'Avenida torrencial', protegido: true },
    ...simples('Incendio forestal', 'Vendaval', 'Huracán', 'Sequía', 'Tsunami', 'Erupción volcánica', 'Otro'),
  ],
  tipos_necesidad: [
    { valor: 'Alimentos', etiqueta: 'Alimentos', icono: 'alimentos' },
    { valor: 'Agua potable', etiqueta: 'Agua potable', icono: 'agua' },
    { valor: 'Albergue', etiqueta: 'Albergue', icono: 'albergue' },
    { valor: 'Medicamentos', etiqueta: 'Medicamentos', icono: 'salud' },
    { valor: 'Atención médica', etiqueta: 'Atención médica', icono: 'salud' },
    { valor: 'Ropa', etiqueta: 'Ropa', icono: 'ropa' },
    { valor: 'Higiene', etiqueta: 'Higiene', icono: 'higiene' },
    { valor: 'Transporte', etiqueta: 'Transporte', icono: 'transporte' },
    { valor: 'Apoyo psicosocial', etiqueta: 'Apoyo psicosocial', icono: 'apoyo' },
    { valor: 'Otro', etiqueta: 'Otro', icono: 'general' },
  ],
  tipos_donacion: [
    // "Monetaria" sostiene la regla de método de pago de las donaciones.
    { valor: 'Monetaria', etiqueta: 'Monetaria', protegido: true },
    ...simples('Alimentos', 'Ropa', 'Medicamentos', 'Higiene', 'Otro'),
  ],
  metodos_donacion: [
    ...simples('PSE', 'Transferencia', 'Efectivo', 'Tarjeta'),
    // "Especie" es el método obligatorio de las donaciones en bienes.
    { valor: 'Especie', etiqueta: 'Especie', protegido: true },
  ],
  tipos_donacion_centro: simples('Alimentos', 'Ropa', 'Medicamentos', 'Higiene', 'Agua', 'Monetaria', 'Otro'),
  // El icono agrupa tipos de recurso con tipos de necesidad equivalentes (HU-040); el administrador puede cambiarlo.
  tipos_recurso_material: [
    { valor: 'Agua', etiqueta: 'Agua', icono: 'agua' },
    { valor: 'Alimentos', etiqueta: 'Alimentos', icono: 'alimentos' },
    { valor: 'Kits de emergencia', etiqueta: 'Kits de emergencia', icono: 'higiene' },
    { valor: 'Carpas', etiqueta: 'Carpas', icono: 'albergue' },
    { valor: 'Frazadas', etiqueta: 'Frazadas', icono: 'albergue' },
    { valor: 'Medicamentos', etiqueta: 'Medicamentos', icono: 'salud' },
    { valor: 'Herramientas', etiqueta: 'Herramientas', icono: 'general' },
    { valor: 'Vehículos', etiqueta: 'Vehículos', icono: 'transporte' },
    { valor: 'Combustible', etiqueta: 'Combustible', icono: 'transporte' },
    { valor: 'Otro', etiqueta: 'Otro', icono: 'general' },
  ],
  funciones_recurso_humano: simples(
    'Rescate',
    'Atención médica',
    'Apoyo psicosocial',
    'Logística',
    'Ingeniería estructural',
    'Bomberos',
    'Censo y registro',
    'Comunicaciones',
    'Voluntariado general',
    'Otro',
  ),
  origenes_fondo: simples('Nacional (UNGRD)', 'Departamental', 'Municipal', 'Donación', 'Cooperación internacional', 'Privado', 'Otro'),
  condiciones_vulnerabilidad: [
    { valor: 'discapacidad', etiqueta: 'Discapacidad' },
    { valor: 'movilidad_reducida', etiqueta: 'Movilidad reducida' },
    { valor: 'enfermedad_cronica', etiqueta: 'Enfermedad crónica' },
    { valor: 'embarazo_o_lactancia', etiqueta: 'Embarazo o lactancia' },
    { valor: 'menor_no_acompanado', etiqueta: 'Menor no acompañado' },
    { valor: 'adulto_mayor_sin_red_de_apoyo', etiqueta: 'Adulto mayor sin red de apoyo' },
    { valor: 'requiere_medicamentos', etiqueta: 'Requiere medicamentos' },
    { valor: 'otra', etiqueta: 'Otra' },
  ],
};

/** Elementos iniciales de un catálogo, ya con orden, estado y marcas completas. */
export function semilla_catalogo(tipo: TipoCatalogo): ElementoCatalogo[] {
  return SEMILLA[tipo].map((elemento, indice) => ({
    tipo,
    valor: elemento.valor,
    etiqueta: elemento.etiqueta,
    activo: true,
    orden: (indice + 1) * 10,
    icono: elemento.icono ?? null,
    protegido: elemento.protegido ?? false,
  }));
}

export const CONFIGURACION_INICIAL = {
  clave: 'general',
  institucion: 'Politécnico Colombiano Jaime Isaza Cadavid',
  descripcion_equipo: 'SGRICN · Proyecto académico 2026',
  integrantes_equipo: [
    'Mateo Monsalve Pino',
    'Nataly Iriarte Castillo',
    'Jesber Nair Quinto Cordoba',
    'Juan Andres Garcia Sepulveda',
    'Maria Geraldine Tequia Rivera',
  ],
  tecnologias: 'MongoDB · Mongoose · Node.js · Express · TypeScript · React · Vite · Leaflet · OpenStreetMap · Chart.js · PDFKit',
  arquitectura: 'Arquitectura en capas · patrones Strategy y State · RF1–RF24 · RNF1–RNF15',
  idioma: 'es-CO',
  zona_horaria: 'America/Bogota',
  porcentaje_afectacion_agravante: 70,
  personas_afectadas_agravante: 1000,
  horas_limite_sin_atencion: 24,
};

export const ARTICULOS_AYUDA_INICIALES: { titulo: string; contenido: string }[] = [
  {
    titulo: 'Registrar una emergencia',
    contenido:
      'Emergencias → «Registrar emergencia». Completa los campos obligatorios; si el tipo es terremoto, indica la magnitud (mínimo 5.0). Busca la dirección y confirma el marcador.',
  },
  {
    titulo: 'Cambiar el estado de una emergencia',
    contenido: 'En el detalle, usa «Cambiar estado». El ciclo es activa → en atención → controlada → finalizada; las demás transiciones se rechazan.',
  },
  {
    titulo: 'Ubicar un registro en el mapa',
    contenido:
      'Escribe país, departamento, municipio, barrio y dirección; pulsa «Buscar dirección», elige la coincidencia, ajusta el marcador si es necesario y «Confirmar ubicación». Si no hay resultados, señala el lugar o guarda como pendiente.',
  },
  {
    titulo: 'Clasificar población',
    contenido: 'Zonas → pestaña «Población». Los grupos de edad no pueden superar el total; las personas sin edad quedan pendientes en «Población afectada».',
  },
  { titulo: 'Asignar recursos', contenido: 'La gestión de recursos comprueba la disponibilidad antes de registrar una operación.' },
  {
    titulo: 'Registrar movimientos de fondos',
    contenido: 'Fondos → selecciona el fondo → «Registrar movimiento». Un gasto puede ejecutar un compromiso sin descontarlo dos veces.',
  },
  { titulo: 'Generar reporte PDF', contenido: 'Informes → Reportes PDF. Elige categorías y filtros. El reporte incluye sólo lo que tu rol puede consultar.' },
  {
    titulo: 'Glosario',
    contenido:
      'Afectación: porcentaje del área dañada. Atención: estado del trabajo en la zona. Disponibilidad: existencias frente al mínimo operativo. Prioridad: urgencia definida por el funcionario. Vulnerabilidad: condición que exige atención especial.',
  },
  {
    titulo: 'Documentación técnica',
    contenido: 'Arquitectura, base de datos, configuración, integraciones, instalación y mantenimiento están en README.md y en la carpeta docs/ del proyecto.',
  },
  {
    titulo: 'Administrar catálogos y contenido',
    contenido:
      'Administración → «Catálogos y contenido» (sólo administradores). Agrega o desactiva tipos de emergencia, de necesidad, de donación y demás listas; edita los artículos de ayuda, el equipo y los parámetros operativos. Los valores protegidos sostienen reglas del sistema y no se pueden desactivar.',
  },
];
