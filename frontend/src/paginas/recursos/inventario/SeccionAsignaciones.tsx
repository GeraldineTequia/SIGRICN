import { Send, Truck, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Campo } from '../../../componentes/formularios/Campo';
import { BotonEnProceso } from '../../../componentes/formularios/DialogoConfirmacion';
import { Modal } from '../../../componentes/formularios/Modal';
import type { DefinicionCampo } from '../../../componentes/formularios/tipos_formulario';
import { ModuloCrud } from '../../../componentes/tablas/ModuloCrud';
import { Insignia } from '../../../componentes/tarjetas/Insignia';
import { useSesion } from '../../../contextos/ContextoSesion';
import { useOperacion } from '../../../hooks/useOperacion';
import { servicio_asignaciones } from '../../../servicios/servicios';
import type { Asignacion } from '../../../tipos/api';
import { formatear_fecha, formatear_numero } from '../../../utilidades/formato';
import { OPCIONES } from '../../campos_comunes';
import { FormularioAsignacion } from '../FormularioAsignacion';
import { ENTIDADES_INVENTARIO } from './entidades';

/* ---------------------------------- Asignaciones ---------------------------------- */

function ModalMovimientoAsignacion({
  asignacion,
  tipo,
  al_cerrar,
}: {
  asignacion: Asignacion;
  tipo: 'entrega' | 'devolucion';
  al_cerrar: () => void;
}) {
  const { ejecutar, en_proceso, errores_campos } = useOperacion();
  const [datos, establecer] = useState<Record<string, unknown>>({
    cantidad: asignacion.cantidad_pendiente,
    observaciones: '',
  });
  const campos: DefinicionCampo[] = [
    {
      nombre: 'cantidad',
      etiqueta: 'Cantidad',
      tipo: 'entero',
      requerido: true,
      minimo: 1,
      maximo: asignacion.cantidad_pendiente,
    },
    { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'area', ancho: 'completo' },
  ];
  const guardar = async () => {
    const resultado = await ejecutar(
      () =>
        servicio_asignaciones.registrar_movimiento(asignacion.id, {
          tipo,
          cantidad: Number(datos.cantidad),
          observaciones: (datos.observaciones as string) || null,
        }),
      { entidades: ENTIDADES_INVENTARIO, mensaje_exito: (mensaje) => mensaje },
    );
    if (resultado) al_cerrar();
  };
  return (
    <Modal
      abierto
      titulo={tipo === 'entrega' ? 'Registrar entrega' : 'Registrar devolución al inventario'}
      descripcion={`${asignacion.recurso_descripcion ?? 'Recurso'} → ${asignacion.zona_nombre ?? 'zona'}. Pendiente: ${formatear_numero(asignacion.cantidad_pendiente)} ${String(asignacion.recurso_unidad ?? '')}.`}
      al_cerrar={al_cerrar}
      pie={
        <>
          <button type="button" className="boton" onClick={al_cerrar}>
            Cancelar
          </button>
          <BotonEnProceso type="button" en_proceso={en_proceso} onClick={() => void guardar()}>
            {tipo === 'entrega' ? 'Confirmar entrega' : 'Confirmar devolución'}
          </BotonEnProceso>
        </>
      }
    >
      <div className="formulario_rejilla">
        {campos.map((campo) => (
          <Campo
            key={campo.nombre}
            definicion={campo}
            valor={datos[campo.nombre]}
            error={errores_campos[campo.nombre]}
            datos={datos}
            al_cambiar={(nombre, valor) => establecer((actuales) => ({ ...actuales, [nombre]: valor }))}
          />
        ))}
      </div>
    </Modal>
  );
}

export function SeccionAsignaciones() {
  const { puede } = useSesion();
  const [nueva, establecer_nueva] = useState(false);
  const [edicion, establecer_edicion] = useState<Asignacion | null>(null);
  const [movimiento, establecer_movimiento] = useState<{
    asignacion: Asignacion;
    tipo: 'entrega' | 'devolucion';
  } | null>(null);
  const gestiona = puede('gestionar_recursos_y_fondos');
  const abierta = (fila: Asignacion) =>
    ['asignada', 'entregada_parcialmente'].includes(fila.estado) && fila.cantidad_pendiente > 0;
  return (
    <>
      {gestiona && (
        <div className="fila" style={{ justifyContent: 'flex-end', marginBottom: 14 }}>
          <button type="button" className="boton boton_primario" onClick={() => establecer_nueva(true)}>
            <Send size={18} aria-hidden="true" /> Asignar recurso
          </button>
        </div>
      )}
      <ModuloCrud<Asignacion>
        ocultar_encabezado
        titulo="Asignaciones"
        descripcion=""
        servicio={servicio_asignaciones}
        entidades={ENTIDADES_INVENTARIO}
        orden_inicial="-fecha"
        texto_busqueda="Buscar por responsable u observaciones…"
        texto_vacio="No hay asignaciones registradas"
        puede_editar_fila={() => false}
        texto_eliminar="Anular"
        mensaje_eliminar={() =>
          'Al anular, la cantidad que todavía no se entregó vuelve al inventario. Lo ya entregado se conserva en el historial.'
        }
        permite_eliminar={gestiona}
        acciones_extra={(fila) =>
          gestiona && abierta(fila) ? (
            <>
              <button
                type="button"
                className="boton boton_pequeno boton_primario"
                onClick={() => establecer_movimiento({ asignacion: fila, tipo: 'entrega' })}
              >
                <Truck size={15} aria-hidden="true" /> Entregar
              </button>
              <button
                type="button"
                className="boton boton_pequeno"
                onClick={() => establecer_movimiento({ asignacion: fila, tipo: 'devolucion' })}
              >
                <Undo2 size={15} aria-hidden="true" /> Devolver
              </button>
              <button type="button" className="boton boton_pequeno" onClick={() => establecer_edicion(fila)}>
                Editar
              </button>
            </>
          ) : null
        }
        filtros={[
          { nombre: 'estado', etiqueta: 'Estado', tipo: 'seleccion', opciones: OPCIONES.estados_asignacion },
          { nombre: 'desde', etiqueta: 'Desde', tipo: 'fecha' },
          { nombre: 'hasta', etiqueta: 'Hasta', tipo: 'fecha' },
        ]}
        columnas={[
          {
            clave: 'fecha',
            titulo: 'Fecha',
            orden: 'fecha',
            render: (fila) => formatear_fecha(fila.fecha, true),
          },
          {
            clave: 'recurso',
            titulo: 'Recurso y destino',
            render: (fila) => (
              <>
                <span className="principal_celda">{String(fila.recurso_descripcion ?? 'Recurso')}</span>
                <span className="secundario_celda">
                  {String(fila.zona_nombre ?? '')} · {String(fila.emergencia_titulo ?? '')}
                </span>
                {fila.necesidad_descripcion && (
                  <span className="secundario_celda">Necesidad: {fila.necesidad_descripcion}</span>
                )}
              </>
            ),
          },
          {
            clave: 'cantidad',
            titulo: 'Entregado',
            orden: 'cantidad',
            render: (fila) => (
              <>
                {formatear_numero(fila.cantidad_entregada)} / {formatear_numero(fila.cantidad)}{' '}
                {String(fila.recurso_unidad ?? '')}
                <span className="secundario_celda">{fila.porcentaje_entregado}% entregado</span>
              </>
            ),
          },
          { clave: 'responsable', titulo: 'Responsable', render: (fila) => fila.responsable },
          {
            clave: 'estado',
            titulo: 'Estado',
            orden: 'estado',
            render: (fila) => <Insignia valor={fila.estado} />,
          },
        ]}
      />
      {nueva && <FormularioAsignacion al_cerrar={() => establecer_nueva(false)} />}
      {edicion && <FormularioAsignacion registro={edicion} al_cerrar={() => establecer_edicion(null)} />}
      {movimiento && (
        <ModalMovimientoAsignacion {...movimiento} al_cerrar={() => establecer_movimiento(null)} />
      )}
    </>
  );
}
