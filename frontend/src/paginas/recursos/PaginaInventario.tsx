import { ArrowDownToLine, PackagePlus, Send, Truck, Undo2, UserCheck, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { catalogos_vigentes } from '@dominio/reglas/catalogos_dinamicos';
import {
  ESQUEMA_RECURSO_CREACION,
  ESQUEMA_RECURSO_EDICION,
  ESQUEMA_RECURSO_HUMANO,
} from '@dominio/validacion/esquemas';
import { Campo } from '../../componentes/formularios/Campo';
import { BotonEnProceso } from '../../componentes/formularios/DialogoConfirmacion';
import { Modal } from '../../componentes/formularios/Modal';
import type { DefinicionCampo } from '../../componentes/formularios/tipos_formulario';
import { EncabezadoPagina, useTituloPagina } from '../../componentes/navegacion/DisenoPrincipal';
import { ListaDetalle, ModuloCrud } from '../../componentes/tablas/ModuloCrud';
import { AvisoEnLinea, Cargando, ErrorCarga, EstadoVacio } from '../../componentes/tarjetas/Estados';
import { Insignia } from '../../componentes/tarjetas/Insignia';
import { useSesion } from '../../contextos/ContextoSesion';
import { useConsulta } from '../../hooks/useConsulta';
import { useOperacion } from '../../hooks/useOperacion';
import { useParametrosUrl } from '../../hooks/useParametrosUrl';
import {
  servicio_asignaciones,
  servicio_necesidades,
  servicio_centros,
  servicio_recursos,
  servicio_recursos_humanos,
  servicio_zonas,
} from '../../servicios/servicios';
import type { Asignacion, Recurso, RecursoHumano, RegistroBase } from '../../tipos/api';
import { formatear_fecha, formatear_numero, obtener_etiqueta } from '../../utilidades/formato';
import { CAMPO_EMERGENCIA, CAMPO_EMERGENCIA_ABIERTA, OPCIONES, campo_zona } from '../campos_comunes';
import { FormularioAsignacion } from './FormularioAsignacion';

const ENTIDADES_INVENTARIO = ['recursos', 'asignaciones', 'emergencias', 'zonas', 'necesidades', 'alertas'];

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

function SeccionRecursos() {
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

function SeccionAsignaciones() {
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

/* ------------------------------------ Equipos ------------------------------------ */

const CAMPOS_EQUIPO: DefinicionCampo[] = [
  {
    nombre: 'nombre',
    etiqueta: 'Nombre de la persona o equipo',
    tipo: 'texto',
    requerido: true,
    ancho: 'completo',
  },
  {
    nombre: 'funcion',
    etiqueta: 'Función o especialidad',
    tipo: 'seleccion',
    requerido: true,
    opciones: OPCIONES.funciones_humanas,
  },
  { nombre: 'entidad', etiqueta: 'Entidad', tipo: 'texto', requerido: true },
  { nombre: 'integrantes', etiqueta: 'Integrantes', tipo: 'entero', requerido: true, minimo: 1 },
  { nombre: 'telefono_contacto', etiqueta: 'Teléfono de contacto', tipo: 'telefono' },
  {
    nombre: 'disponibilidad',
    etiqueta: 'Disponibilidad',
    tipo: 'seleccion',
    requerido: true,
    opciones: OPCIONES.disponibilidades_humano.filter((opcion) => opcion.valor !== 'asignado'),
  },
  { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'area', ancho: 'completo' },
];

function ModalAsignarEquipo({ equipo, al_cerrar }: { equipo: RecursoHumano; al_cerrar: () => void }) {
  const { ejecutar, en_proceso, errores_campos } = useOperacion();
  const [datos, establecer] = useState<Record<string, unknown>>({ catastrofe_id: null, zona_id: null });
  const campos: DefinicionCampo[] = [CAMPO_EMERGENCIA_ABIERTA, campo_zona(true, 'Zona de destino')];
  const guardar = async () => {
    const resultado = await ejecutar(
      () =>
        servicio_recursos_humanos.asignar(equipo.id, {
          catastrofe_id: String(datos.catastrofe_id ?? ''),
          zona_id: String(datos.zona_id ?? ''),
        }),
      {
        entidades: ['recursos_humanos', 'zonas', 'emergencias'],
        mensaje_exito: (mensaje) => mensaje,
      },
    );
    if (resultado) al_cerrar();
  };
  return (
    <Modal
      abierto
      titulo={`Asignar equipo · ${equipo.nombre}`}
      al_cerrar={al_cerrar}
      pie={
        <>
          <button type="button" className="boton" onClick={al_cerrar}>
            Cancelar
          </button>
          <BotonEnProceso type="button" en_proceso={en_proceso} onClick={() => void guardar()}>
            Asignar equipo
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

function SeccionEquipos() {
  const { puede } = useSesion();
  const { ejecutar } = useOperacion();
  const [asignar, establecer_asignar] = useState<RecursoHumano | null>(null);
  const gestiona = puede('gestionar_recursos_y_fondos');
  return (
    <>
      <ModuloCrud<RecursoHumano>
        ocultar_encabezado
        titulo="Equipos humanos"
        descripcion=""
        servicio={servicio_recursos_humanos}
        entidades={['recursos_humanos']}
        texto_busqueda="Buscar por nombre, entidad o función…"
        texto_vacio="No hay equipos registrados"
        formulario={{
          campos: CAMPOS_EQUIPO,
          esquema_creacion: ESQUEMA_RECURSO_HUMANO,
          esquema_edicion: ESQUEMA_RECURSO_HUMANO,
          titulo_nuevo: 'Registrar equipo humano',
          titulo_edicion: 'Editar equipo humano',
          texto_boton_nuevo: 'Registrar equipo',
          valores_iniciales: { disponibilidad: 'disponible', integrantes: 1 },
        }}
        mensaje_eliminar={() => 'Un equipo asignado no se elimina: primero libera su asignación.'}
        acciones_extra={(fila) =>
          !gestiona ? null : fila.disponibilidad === 'disponible' ? (
            <button
              type="button"
              className="boton boton_pequeno boton_primario"
              onClick={() => establecer_asignar(fila)}
            >
              <UserCheck size={15} aria-hidden="true" /> Asignar
            </button>
          ) : fila.disponibilidad === 'asignado' ? (
            <button
              type="button"
              className="boton boton_pequeno"
              onClick={() =>
                void ejecutar(() => servicio_recursos_humanos.liberar(fila.id), {
                  entidades: ['recursos_humanos'],
                  mensaje_exito: (mensaje) => mensaje,
                })
              }
            >
              <UserMinus size={15} aria-hidden="true" /> Liberar
            </button>
          ) : null
        }
        filtros={[
          { nombre: 'funcion', etiqueta: 'Función', tipo: 'seleccion', opciones: OPCIONES.funciones_humanas },
          {
            nombre: 'disponibilidad',
            etiqueta: 'Disponibilidad',
            tipo: 'seleccion',
            opciones: OPCIONES.disponibilidades_humano,
          },
        ]}
        columnas={[
          {
            clave: 'nombre',
            titulo: 'Equipo',
            orden: 'nombre',
            render: (fila) => (
              <>
                <span className="principal_celda">{fila.nombre}</span>
                <span className="secundario_celda">
                  {fila.entidad} · {formatear_numero(fila.integrantes)} integrante(s)
                </span>
              </>
            ),
          },
          { clave: 'funcion', titulo: 'Función', orden: 'funcion', render: (fila) => fila.funcion },
          {
            clave: 'disponibilidad',
            titulo: 'Disponibilidad',
            orden: 'disponibilidad',
            render: (fila) => <Insignia valor={fila.disponibilidad} />,
          },
        ]}
      />
      {asignar && <ModalAsignarEquipo equipo={asignar} al_cerrar={() => establecer_asignar(null)} />}
    </>
  );
}

/* ------------------------- Planificación de la asignación (HU-040) ------------------------- */

const ORDEN_PRIORIDAD: Record<string, number> = { critica: 4, alta: 3, media: 2, baja: 1 };

/** Tipos de recurso de la misma categoría que el tipo de necesidad (el administrador la define en los catálogos). */
function tipos_recurso_para(tipo_necesidad: string): string[] | null {
  const categoria = catalogos_vigentes.buscar('tipos_necesidad', tipo_necesidad)?.icono;
  if (!categoria) return null;
  const tipos = catalogos_vigentes
    .elementos('tipos_recurso_material')
    .filter((elemento) => elemento.icono === categoria)
    .map((elemento) => elemento.valor);
  return tipos.length > 0 ? tipos : null;
}

function SeccionPlanificacion() {
  const { puede } = useSesion();
  const [filtro, establecer_filtro] = useState<Record<string, unknown>>({ catastrofe_id: null });
  const [necesidad, establecer_necesidad] = useState<RegistroBase | null>(null);
  const [asignar, establecer_asignar] = useState<Record<string, unknown> | null>(null);
  const catastrofe_id = filtro.catastrofe_id as string | null;

  const datos = useConsulta(
    async (automatica) => {
      if (!catastrofe_id) return null;
      const [zonas, necesidades] = await Promise.all([
        servicio_zonas.listar({ catastrofe_id, limite: 100 }, automatica),
        servicio_necesidades.listar({ catastrofe_id, limite: 100, orden: '-prioridad' }, automatica),
      ]);
      return {
        zonas: zonas.elementos,
        necesidades: necesidades.elementos.filter((registro) => registro.estado !== 'atendida'),
      };
    },
    [catastrofe_id],
    ['zonas', 'necesidades', 'asignaciones'],
  );
  const tipo_necesidad = necesidad ? String(necesidad.tipo) : null;
  const recursos = useConsulta(
    async (automatica) => {
      if (!tipo_necesidad) return null;
      const activos = (
        await servicio_recursos.listar(
          { estado: 'activo', limite: 100, orden: '-cantidad_disponible' },
          automatica,
        )
      ).elementos.filter((recurso) => recurso.cantidad_disponible > 0);
      const tipos = tipos_recurso_para(tipo_necesidad);
      return {
        recursos: tipos ? activos.filter((recurso) => tipos.includes(recurso.tipo)) : activos,
        filtrado: tipos !== null,
      };
    },
    [tipo_necesidad],
    ['recursos'],
  );

  const necesidades_de = (zona_id: string) =>
    (datos.datos?.necesidades ?? [])
      .filter((registro) => String(registro.zona_id) === zona_id)
      .sort(
        (a, b) => (ORDEN_PRIORIDAD[String(b.prioridad)] ?? 0) - (ORDEN_PRIORIDAD[String(a.prioridad)] ?? 0),
      );

  return (
    <div className="pila">
      <AvisoEnLinea tono="primario" titulo="Vista de apoyo">
        <p>
          Zonas de la emergencia de mayor a menor prioridad, con sus necesidades pendientes. Elige una
          necesidad para ver los recursos disponibles de ese tipo. Nada se asigna automáticamente.
        </p>
      </AvisoEnLinea>
      <section className="tarjeta">
        <div className="formulario_rejilla">
          <Campo
            definicion={{ ...CAMPO_EMERGENCIA_ABIERTA, ancho: 'completo' }}
            valor={catastrofe_id}
            datos={filtro}
            al_cambiar={(nombre, valor) => {
              establecer_filtro({ [nombre]: valor });
              establecer_necesidad(null);
            }}
          />
        </div>
      </section>
      {!catastrofe_id ? null : datos.error ? (
        <ErrorCarga mensaje={datos.error} codigo={datos.codigo_error} al_reintentar={datos.recargar} />
      ) : !datos.datos ? (
        <Cargando />
      ) : (
        <div className="dos_columnas">
          <section className="tarjeta pila" aria-label="Zonas priorizadas">
            <h2>Zonas por prioridad</h2>
            {datos.datos.zonas.length === 0 ? (
              <EstadoVacio texto="No hay zonas registradas" />
            ) : (
              <ul className="lista_resumen">
                {datos.datos.zonas.map((zona) => {
                  const pendientes = necesidades_de(zona.id);
                  return (
                    <li key={zona.id} style={{ display: 'block' }}>
                      <div
                        className="fila"
                        style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}
                      >
                        <strong>
                          {zona.barrio || zona.direccion} · {zona.municipio}
                        </strong>
                        <span className="fila" style={{ gap: 6 }}>
                          <Insignia valor={zona.prioridad ?? ''} prefijo="Prioridad" />
                          <Insignia valor={zona.estado_atencion} />
                        </span>
                      </div>
                      {pendientes.length === 0 ? (
                        <p className="texto_suave">Sin necesidades pendientes.</p>
                      ) : (
                        <div className="opciones_chip" style={{ marginTop: 6 }}>
                          {pendientes.map((registro) => (
                            <button
                              key={registro.id}
                              type="button"
                              className="chip"
                              aria-pressed={necesidad?.id === registro.id}
                              onClick={() => establecer_necesidad(registro)}
                            >
                              {obtener_etiqueta(String(registro.tipo))} ·{' '}
                              {formatear_numero(
                                Number(registro.cantidad_requerida ?? 0) -
                                  Number(registro.cantidad_recibida ?? 0),
                              )}{' '}
                              pendientes · {obtener_etiqueta(String(registro.prioridad))}
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <aside className="panel_control">
            <div className="tarjeta pila">
              <h2>Recursos disponibles</h2>
              {!necesidad ? (
                <p className="texto_suave">Selecciona una necesidad para ver los recursos de ese tipo.</p>
              ) : recursos.error ? (
                <ErrorCarga
                  mensaje={recursos.error}
                  codigo={recursos.codigo_error}
                  al_reintentar={recursos.recargar}
                />
              ) : !recursos.datos ? (
                <Cargando />
              ) : (
                <>
                  {!recursos.datos.filtrado && (
                    <p className="texto_suave">
                      El tipo «{obtener_etiqueta(String(necesidad.tipo))}» no tiene tipos de recurso de la
                      misma categoría en los catálogos: se muestran todos los recursos disponibles.
                    </p>
                  )}
                  {recursos.datos.recursos.length === 0 ? (
                    <EstadoVacio texto="No se encontraron recursos" />
                  ) : (
                    <ul className="lista_resumen">
                      {recursos.datos.recursos.map((recurso) => (
                        <li key={recurso.id}>
                          <span>
                            {recurso.descripcion}
                            <span className="secundario_celda">
                              {formatear_numero(recurso.cantidad_disponible)} {recurso.unidad} ·{' '}
                              {recurso.ubicacion_almacen}
                            </span>
                          </span>
                          {puede('gestionar_recursos_y_fondos') && (
                            <button
                              type="button"
                              className="boton boton_pequeno boton_primario"
                              onClick={() =>
                                establecer_asignar({
                                  recurso_id: recurso.id,
                                  catastrofe_id,
                                  zona_id: necesidad.zona_id ?? null,
                                  // HU-036: la asignación queda vinculada a la necesidad elegida.
                                  necesidad_id: necesidad.id,
                                  cantidad: Math.max(
                                    1,
                                    Math.min(
                                      recurso.cantidad_disponible,
                                      Number(necesidad.cantidad_requerida ?? 0) -
                                        Number(necesidad.cantidad_recibida ?? 0),
                                    ),
                                  ),
                                })
                              }
                            >
                              <ArrowDownToLine size={15} aria-hidden="true" /> Asignar
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}
      {asignar && (
        <FormularioAsignacion al_cerrar={() => establecer_asignar(null)} valores_iniciales={asignar} />
      )}
    </div>
  );
}

/* ------------------------------------- Página ------------------------------------- */

const PESTANAS = [
  ['recursos', 'Recursos materiales'],
  ['asignaciones', 'Asignaciones'],
  ['planificacion', 'Planificar asignación'],
  ['equipos', 'Equipos humanos'],
] as const;

/** Inventario de recursos materiales, asignación y distribución, y equipos humanos (EP-09, EP-10). */
export function PaginaInventario() {
  useTituloPagina('Inventario y asignaciones', 'Recursos y logística');
  const [valores, establecer] = useParametrosUrl();
  const pestana = PESTANAS.some(([clave]) => clave === valores.pestana) ? valores.pestana : 'recursos';
  return (
    <>
      <EncabezadoPagina
        titulo="Inventario y asignaciones"
        descripcion="Recursos materiales, su asignación a las zonas y los equipos humanos disponibles."
        migas={[{ texto: 'Recursos y logística' }, { texto: 'Inventario' }]}
      />
      <div className="pestanas" role="tablist" aria-label="Secciones">
        {PESTANAS.map(([clave, texto]) => (
          <button
            key={clave}
            type="button"
            role="tab"
            className="pestana"
            aria-selected={pestana === clave}
            onClick={() => establecer({ pestana: clave })}
          >
            {texto}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {pestana === 'recursos' && <SeccionRecursos />}
        {pestana === 'asignaciones' && <SeccionAsignaciones />}
        {pestana === 'planificacion' && <SeccionPlanificacion />}
        {pestana === 'equipos' && <SeccionEquipos />}
      </div>
    </>
  );
}
