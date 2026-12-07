import { PackagePlus, Send } from 'lucide-react';
import { useState } from 'react';
import { ESQUEMA_RECURSO_CREACION, ESQUEMA_RECURSO_EDICION } from '@dominio/validacion/esquemas';
import { Campo } from '../../../componentes/formularios/Campo';
import { BotonEnProceso } from '../../../componentes/formularios/DialogoConfirmacion';
import { Modal } from '../../../componentes/formularios/Modal';
import type { DefinicionCampo } from '../../../componentes/formularios/tipos_formulario';
import { ListaDetalle, ModuloCrud } from '../../../componentes/tablas/ModuloCrud';
import { Cargando, ErrorCarga, EstadoVacio } from '../../../componentes/tarjetas/Estados';
import { Insignia } from '../../../componentes/tarjetas/Insignia';
import { useSesion } from '../../../contextos/ContextoSesion';
import { useConsulta } from '../../../hooks/useConsulta';
import { useOperacion } from '../../../hooks/useOperacion';
import { servicio_centros, servicio_recursos } from '../../../servicios/servicios';
import type { Recurso, RegistroBase } from '../../../tipos/api';
import { formatear_fecha, formatear_numero, obtener_etiqueta } from '../../../utilidades/formato';
import { CAMPO_EMERGENCIA, OPCIONES } from '../../campos_comunes';
import { FormularioAsignacion } from '../FormularioAsignacion';
import { ENTIDADES_INVENTARIO } from './entidades';

/* ------------------------------ Recursos materiales ------------------------------ */

const sin_centro = (datos: Record<string, unknown>) => !datos.centro_acopio_id;

const CAMPOS_RECURSO: DefinicionCampo[] = [
  {
    nombre: 'tipo',
    etiqueta: 'Tipo de recurso',
    tipo: 'seleccion',
    requerido: true,
    opciones: OPCIONES.tipos_recurso,
  },
  { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'texto', requerido: true },
  {
    nombre: 'unidad',
    etiqueta: 'Unidad',
    tipo: 'texto',
    requerido: true,
    ayuda: 'Ejemplo: litros, kits, cajas.',
  },
  {
    nombre: 'cantidad_disponible',
    etiqueta: 'Cantidad inicial',
    tipo: 'entero',
    requerido: true,
    minimo: 0,
    solo_creacion: true,
    ayuda: 'Si el recurso ya existe en la misma bodega, la cantidad se suma al existente.',
  },
  {
    nombre: 'cantidad_minima',
    etiqueta: 'Mínimo operativo',
    tipo: 'entero',
    minimo: 0,
    ayuda: 'Por debajo de este valor se genera una alerta de recursos insuficientes.',
  },
  {
    nombre: 'centro_acopio_id',
    etiqueta: 'Centro de acopio',
    tipo: 'referencia',
    ancho: 'completo',
    ayuda:
      'Sólo se ofrecen centros activos; la ubicación se toma del centro. Déjalo vacío si el recurso está en otra bodega.',
    referencia: {
      listar: (parametros) => servicio_centros.listar({ ...parametros, estado: 'activo' }),
      etiqueta: (registro: RegistroBase) =>
        `${String(registro.nombre)} · ${String(registro.municipio ?? '')}`,
    },
  },
  {
    nombre: 'ubicacion_almacen',
    etiqueta: 'Bodega o ubicación',
    tipo: 'texto',
    requerido: true,
    visible_si: sin_centro,
  },
  {
    nombre: 'departamento',
    etiqueta: 'Departamento',
    tipo: 'texto',
    requerido: true,
    visible_si: sin_centro,
  },
  { nombre: 'municipio', etiqueta: 'Municipio', tipo: 'texto', requerido: true, visible_si: sin_centro },
  { nombre: 'organizacion_responsable', etiqueta: 'Entidad responsable', tipo: 'texto', requerido: true },
  {
    nombre: 'estado',
    etiqueta: 'Estado',
    tipo: 'seleccion',
    requerido: true,
    opciones: OPCIONES.estados_recurso,
  },
  { ...CAMPO_EMERGENCIA, requerido: false, etiqueta: 'Emergencia asociada (opcional)', ancho: 'completo' },
];

function ModalMovimientoRecurso({ recurso, al_cerrar }: { recurso: Recurso; al_cerrar: () => void }) {
  const { ejecutar, en_proceso, errores_campos } = useOperacion();
  const [datos, establecer] = useState<Record<string, unknown>>({
    tipo: 'ingreso',
    cantidad: null,
    motivo: '',
  });
  const campos: DefinicionCampo[] = [
    {
      nombre: 'tipo',
      etiqueta: 'Movimiento',
      tipo: 'opciones',
      requerido: true,
      opciones: [
        { valor: 'ingreso', etiqueta: 'Ingreso de existencias' },
        { valor: 'agotamiento', etiqueta: 'Baja o agotamiento' },
      ],
    },
    { nombre: 'cantidad', etiqueta: 'Cantidad', tipo: 'entero', requerido: true, minimo: 1 },
    { nombre: 'motivo', etiqueta: 'Motivo', tipo: 'texto', requerido: true, ancho: 'completo' },
  ];
  const guardar = async () => {
    const resultado = await ejecutar(
      () =>
        servicio_recursos.registrar_movimiento(recurso.id, {
          tipo: String(datos.tipo),
          cantidad: Number(datos.cantidad),
          motivo: String(datos.motivo ?? ''),
        }),
      { entidades: ENTIDADES_INVENTARIO, mensaje_exito: (mensaje) => mensaje },
    );
    if (resultado) al_cerrar();
  };
  return (
    <Modal
      abierto
      titulo={`Movimiento de inventario · ${recurso.descripcion}`}
      descripcion={`Disponible: ${formatear_numero(recurso.cantidad_disponible)} ${recurso.unidad}. Las asignaciones, entregas y devoluciones se registran desde «Asignaciones».`}
      al_cerrar={al_cerrar}
      pie={
        <>
          <button type="button" className="boton" onClick={al_cerrar}>
            Cancelar
          </button>
          <BotonEnProceso type="button" en_proceso={en_proceso} onClick={() => void guardar()}>
            Registrar movimiento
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

function DetalleRecurso({ recurso }: { recurso: Recurso }) {
  const movimientos = useConsulta(
    () => servicio_recursos.movimientos(recurso.id),
    [recurso.id],
    ['recursos', 'asignaciones'],
  );
  return (
    <div className="pila">
      <ListaDetalle
        elementos={[
          { etiqueta: 'Tipo', valor: recurso.tipo },
          { etiqueta: 'Entidad responsable', valor: recurso.organizacion_responsable },
          {
            etiqueta: 'Ubicación',
            valor: `${recurso.ubicacion_almacen} · ${recurso.municipio}, ${recurso.departamento}`,
          },
          {
            etiqueta: 'Disponible',
            valor: `${formatear_numero(recurso.cantidad_disponible)} ${recurso.unidad}`,
          },
          { etiqueta: 'Asignado (pendiente de entrega)', valor: formatear_numero(recurso.cantidad_asignada) },
          { etiqueta: 'Entregado', valor: formatear_numero(recurso.cantidad_entregada) },
          { etiqueta: 'Disponibilidad', valor: <Insignia valor={recurso.disponibilidad} /> },
        ]}
      />
      <h3>Movimientos</h3>
      {movimientos.error ? (
        <ErrorCarga
          mensaje={movimientos.error}
          codigo={movimientos.codigo_error}
          al_reintentar={movimientos.recargar}
        />
      ) : !movimientos.datos ? (
        <Cargando />
      ) : movimientos.datos.length === 0 ? (
        <EstadoVacio texto="Este recurso todavía no tiene movimientos." />
      ) : (
        <ul className="lista_resumen">
          {movimientos.datos.map((movimiento) => (
            <li key={movimiento.id}>
              {formatear_fecha(movimiento.fecha, true)} · {obtener_etiqueta(movimiento.tipo)} ·{' '}
              {movimiento.motivo}
              <strong>{formatear_numero(movimiento.cantidad)}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SeccionRecursos() {
  const { puede } = useSesion();
  const [movimiento, establecer_movimiento] = useState<Recurso | null>(null);
  const [asignar, establecer_asignar] = useState<Recurso | null>(null);
  const gestiona = puede('gestionar_recursos_y_fondos');
  return (
    <>
      <ModuloCrud<Recurso>
        ocultar_encabezado
        titulo="Recursos materiales"
        descripcion=""
        servicio={servicio_recursos}
        entidades={ENTIDADES_INVENTARIO}
        texto_busqueda="Buscar por descripción, tipo, entidad o bodega…"
        texto_vacio="No se encontraron recursos"
        formulario={{
          campos: CAMPOS_RECURSO,
          esquema_creacion: ESQUEMA_RECURSO_CREACION,
          esquema_edicion: ESQUEMA_RECURSO_EDICION,
          titulo_nuevo: 'Registrar recurso material',
          titulo_edicion: 'Editar recurso material',
          texto_boton_nuevo: 'Registrar recurso',
          valores_iniciales: { estado: 'activo', pais: 'Colombia' },
        }}
        detalle={(fila) => <DetalleRecurso recurso={fila} />}
        mensaje_eliminar={() =>
          'Si el recurso tiene asignaciones o movimientos, la eliminación se bloqueará para conservar la trazabilidad; en ese caso cámbialo a inactivo.'
        }
        acciones_extra={(fila) =>
          gestiona ? (
            <>
              {fila.estado === 'activo' && fila.cantidad_disponible > 0 && (
                <button
                  type="button"
                  className="boton boton_pequeno boton_primario"
                  onClick={() => establecer_asignar(fila)}
                >
                  <Send size={15} aria-hidden="true" /> Asignar
                </button>
              )}
              <button
                type="button"
                className="boton boton_pequeno"
                onClick={() => establecer_movimiento(fila)}
              >
                <PackagePlus size={15} aria-hidden="true" /> Movimiento
              </button>
            </>
          ) : null
        }
        filtros={[
          { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'seleccion', opciones: OPCIONES.tipos_recurso },
          {
            nombre: 'disponibilidad',
            etiqueta: 'Disponibilidad',
            tipo: 'seleccion',
            opciones: OPCIONES.disponibilidades_recurso,
          },
          { nombre: 'estado', etiqueta: 'Estado', tipo: 'seleccion', opciones: OPCIONES.estados_recurso },
          { nombre: 'departamento', etiqueta: 'Departamento', tipo: 'departamento' },
          { nombre: 'municipio', etiqueta: 'Municipio', tipo: 'municipio' },
        ]}
        columnas={[
          {
            clave: 'descripcion',
            titulo: 'Recurso',
            orden: 'descripcion',
            render: (fila) => (
              <>
                <span className="principal_celda">{fila.descripcion}</span>
                <span className="secundario_celda">
                  {fila.tipo} · {fila.organizacion_responsable}
                </span>
              </>
            ),
          },
          {
            clave: 'ubicacion',
            titulo: 'Ubicación',
            render: (fila) => (
              <>
                {fila.ubicacion_almacen}
                <span className="secundario_celda">
                  {fila.municipio}, {fila.departamento}
                </span>
              </>
            ),
          },
          {
            clave: 'cantidad_disponible',
            titulo: 'Disponible',
            orden: 'cantidad_disponible',
            alineacion: 'derecha',
            render: (fila) => (
              <>
                {formatear_numero(fila.cantidad_disponible)} {fila.unidad}
                <span className="secundario_celda">Asignado: {formatear_numero(fila.cantidad_asignada)}</span>
              </>
            ),
          },
          {
            clave: 'disponibilidad',
            titulo: 'Disponibilidad',
            render: (fila) => (
              <>
                <Insignia valor={fila.disponibilidad} />
                {fila.estado !== 'activo' && <Insignia tono="neutro" texto="Inactivo" sin_icono />}
              </>
            ),
          },
        ]}
      />
      {movimiento && (
        <ModalMovimientoRecurso recurso={movimiento} al_cerrar={() => establecer_movimiento(null)} />
      )}
      {asignar && (
        <FormularioAsignacion
          al_cerrar={() => establecer_asignar(null)}
          valores_iniciales={{ recurso_id: asignar.id, catastrofe_id: asignar.catastrofe_id ?? null }}
        />
      )}
    </>
  );
}
