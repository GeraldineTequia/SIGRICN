import { Save } from 'lucide-react';
import { useRef } from 'react';
import { ESQUEMA_ASIGNACION, ESQUEMA_EDICION_ASIGNACION } from '@dominio/validacion/esquemas';
import type { EsquemaValidacion } from '@dominio/validacion/validador';
import { CamposFormulario, ResumenErrores } from '../../componentes/formularios/CamposFormulario';
import { BotonEnProceso, useConfirmacion } from '../../componentes/formularios/DialogoConfirmacion';
import { Modal } from '../../componentes/formularios/Modal';
import type { DefinicionCampo } from '../../componentes/formularios/tipos_formulario';
import { AvisoEnLinea } from '../../componentes/tarjetas/Estados';
import { Insignia } from '../../componentes/tarjetas/Insignia';
import { useConsulta } from '../../hooks/useConsulta';
import { useFormularioEntidad } from '../../hooks/useFormularioEntidad';
import {
  servicio_asignaciones,
  servicio_necesidades,
  servicio_recursos,
  servicio_zonas,
} from '../../servicios/servicios';
import type { Asignacion, RegistroBase, Zona } from '../../tipos/api';
import { formatear_numero, obtener_etiqueta } from '../../utilidades/formato';
import { CAMPO_EMERGENCIA_ABIERTA, campo_zona } from '../campos_comunes';

export const MENSAJE_EXCEDE_DISPONIBILIDAD = 'La cantidad excede la disponibilidad';
export const MENSAJE_ZONA_ATENDIDA = 'Esta zona ya fue atendida completamente';

/** La clave de idempotencia la agrega el servicio al enviar; el formulario no la pide. */
const ESQUEMA_FORMULARIO_ASIGNACION: EsquemaValidacion = Object.fromEntries(
  Object.entries(ESQUEMA_ASIGNACION).filter(([campo]) => campo !== 'clave_idempotencia'),
);

const CAMPO_RECURSO: DefinicionCampo = {
  nombre: 'recurso_id',
  etiqueta: 'Recurso',
  tipo: 'referencia',
  requerido: true,
  ancho: 'completo',
  referencia: {
    listar: (parametros) => servicio_recursos.listar({ ...parametros, estado: 'activo' }),
    etiqueta: (registro: RegistroBase) =>
      `${String(registro.descripcion)} · ${formatear_numero(Number(registro.cantidad_disponible ?? 0))} ${String(registro.unidad)} disponibles`,
  },
};

export const CAMPOS_ASIGNACION: DefinicionCampo[] = [
  { ...CAMPO_RECURSO, solo_creacion: true },
  { ...CAMPO_EMERGENCIA_ABIERTA, solo_creacion: true },
  { ...campo_zona(true, 'Zona de destino'), solo_creacion: true },
  {
    nombre: 'necesidad_id',
    etiqueta: 'Necesidad que atiende (opcional)',
    tipo: 'referencia',
    ancho: 'completo',
    solo_creacion: true,
    ayuda: 'Si eliges una necesidad, cada entrega suma a su cantidad recibida y su estado se actualiza solo.',
    referencia: {
      // Las cubiertas no se ofrecen (el servidor también las rechaza).
      listar: async (parametros) => {
        const pagina = await servicio_necesidades.listar({ ...parametros, limite: 100 });
        return { elementos: pagina.elementos.filter((registro) => registro.estado !== 'atendida') };
      },
      etiqueta: (registro: RegistroBase) =>
        `${obtener_etiqueta(String(registro.tipo))} · ${String(registro.descripcion ?? '')} · faltan ${formatear_numero(Math.max(0, Number(registro.cantidad_requerida ?? 0) - Number(registro.cantidad_recibida ?? 0)))}`,
      // Sólo las necesidades de la zona elegida.
      filtros: (datos) =>
        datos.catastrofe_id && datos.zona_id
          ? { catastrofe_id: String(datos.catastrofe_id), zona_id: String(datos.zona_id) }
          : null,
    },
  },
  {
    nombre: 'cantidad',
    etiqueta: 'Cantidad',
    tipo: 'entero',
    requerido: true,
    minimo: 1,
    solo_creacion: true,
  },
  { nombre: 'responsable', etiqueta: 'Responsable de la entrega', tipo: 'texto', requerido: true },
  { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'fecha_hora', requerido: true },
  { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'area', ancho: 'completo' },
];

interface PropiedadesFormularioAsignacion {
  al_cerrar: () => void;
  /** Edición: sólo responsable, fecha y observaciones (las cantidades cambian con entregas y devoluciones). */
  registro?: Asignacion | null;
  /** Valores iniciales (p. ej. el recurso o la necesidad desde la que se abre). */
  valores_iniciales?: Record<string, unknown>;
}

/**
 * Asignación de un recurso a una zona (HU-036).
 * - Muestra lo disponible y rechaza cantidades mayores antes de enviar.
 * - HU-019: si la zona ya fue atendida completamente, lo advierte y sugiere zonas sin atender de la misma emergencia;
 *   el funcionario puede continuar o cancelar.
 */
export function FormularioAsignacion({
  al_cerrar,
  registro = null,
  valores_iniciales,
}: PropiedadesFormularioAsignacion) {
  const confirmar = useConfirmacion();
  // Lo disponible del recurso elegido (se actualiza al cargarlo) para validar la cantidad antes de enviar.
  const disponible = useRef<number | null>(null);
  const formulario = useFormularioEntidad<Asignacion>({
    campos: CAMPOS_ASIGNACION,
    esquema_creacion: ESQUEMA_FORMULARIO_ASIGNACION,
    esquema_edicion: ESQUEMA_EDICION_ASIGNACION,
    servicio: servicio_asignaciones,
    registro,
    valores_iniciales: { fecha: new Date().toISOString(), ...valores_iniciales },
    entidades: ['asignaciones', 'recursos', 'emergencias', 'zonas', 'necesidades', 'alertas'],
    reglas_extra: (envio): Record<string, string> => {
      const maximo = disponible.current;
      return !registro && maximo !== null && Number(envio.cantidad) > maximo
        ? { cantidad: `${MENSAJE_EXCEDE_DISPONIBILIDAD} (máximo ${formatear_numero(maximo)}).` }
        : {};
    },
  });
  const { datos, cambiar } = formulario;
  const recurso_id = registro ? null : (datos.recurso_id as string | null);
  const zona_id = registro ? null : (datos.zona_id as string | null);
  const catastrofe_id = datos.catastrofe_id as string | null;

  const recurso = useConsulta(
    () => (recurso_id ? servicio_recursos.obtener(recurso_id) : Promise.resolve(null)),
    [recurso_id],
    ['recursos'],
  );
  disponible.current = recurso.datos ? Number(recurso.datos.cantidad_disponible) : null;
  const zona = useConsulta(
    () => (zona_id ? servicio_zonas.obtener(zona_id) : Promise.resolve(null)),
    [zona_id],
    ['zonas'],
  );
  const zona_atendida = zona.datos?.estado_atencion === 'atendida_completamente';
  const sugerencias = useConsulta(
    () =>
      zona_atendida && catastrofe_id
        ? servicio_zonas.listar({ catastrofe_id, estado_atencion: 'sin_atender', limite: 5 })
        : Promise.resolve({
            elementos: [] as Zona[],
            paginacion: { total: 0, pagina: 1, limite: 5, total_paginas: 1 },
          }),
    [zona_atendida, catastrofe_id],
    ['zonas'],
  );

  const guardar = async () => {
    if (zona_atendida) {
      const continuar = await confirmar({
        titulo: MENSAJE_ZONA_ATENDIDA,
        mensaje:
          'Asignar más recursos a esta zona puede duplicar la ayuda mientras otras zonas esperan. ¿Deseas continuar de todos modos?',
        texto_confirmar: 'Continuar con la asignación',
      });
      if (!continuar) return;
    }
    if (await formulario.enviar()) al_cerrar();
  };

  return (
    <Modal
      abierto
      titulo={registro ? 'Editar asignación' : 'Asignar recurso'}
      descripcion="Los campos marcados con * son obligatorios. La disponibilidad se descuenta en el mismo instante en que se confirma."
      al_cerrar={al_cerrar}
      tamano="grande"
      pie={
        <>
          <button type="button" className="boton" onClick={al_cerrar}>
            Cancelar
          </button>
          <BotonEnProceso type="button" en_proceso={formulario.en_proceso} onClick={() => void guardar()}>
            {!formulario.en_proceso && <Save size={18} aria-hidden="true" />}{' '}
            {registro ? 'Guardar cambios' : 'Confirmar asignación'}
          </BotonEnProceso>
        </>
      }
    >
      <div className="pila">
        <ResumenErrores errores={formulario.errores} campos={CAMPOS_ASIGNACION} />
        {recurso.datos && (
          <AvisoEnLinea
            tono={recurso.datos.disponibilidad === 'disponible' ? 'primario' : 'advertencia'}
            titulo={`Disponible: ${formatear_numero(recurso.datos.cantidad_disponible)} ${recurso.datos.unidad}`}
          >
            <p>
              {recurso.datos.descripcion} · {recurso.datos.ubicacion_almacen} ·{' '}
              <Insignia valor={recurso.datos.disponibilidad} />
            </p>
          </AvisoEnLinea>
        )}
        {zona_atendida && (
          <AvisoEnLinea tono="advertencia" titulo={MENSAJE_ZONA_ATENDIDA}>
            {(sugerencias.datos?.elementos.length ?? 0) > 0 ? (
              <>
                <p>Estas zonas de la misma emergencia todavía no reciben ayuda:</p>
                <div className="opciones_chip">
                  {sugerencias.datos?.elementos.map((sugerida) => (
                    <button
                      key={sugerida.id}
                      type="button"
                      className="chip"
                      onClick={() => cambiar('zona_id', sugerida.id)}
                    >
                      {sugerida.barrio || sugerida.direccion} · {sugerida.municipio}
                      {sugerida.prioridad ? ` · prioridad ${String(sugerida.prioridad)}` : ''}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p>No hay otras zonas sin atender en esta emergencia. Puedes continuar o cancelar.</p>
            )}
          </AvisoEnLinea>
        )}
        <CamposFormulario
          campos={CAMPOS_ASIGNACION}
          datos={datos}
          errores={formulario.errores}
          al_cambiar={cambiar}
          es_edicion={formulario.es_edicion}
        />
      </div>
    </Modal>
  );
}
