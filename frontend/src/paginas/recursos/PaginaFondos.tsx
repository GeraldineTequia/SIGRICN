import { ListOrdered } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TIPOS_MOVIMIENTO_FONDO } from '@dominio/reglas/catalogos';
import { ESQUEMA_FONDO_CREACION, ESQUEMA_FONDO_EDICION } from '@dominio/validacion/esquemas';
import { Campo } from '../../componentes/formularios/Campo';
import { BotonEnProceso } from '../../componentes/formularios/DialogoConfirmacion';
import { Modal } from '../../componentes/formularios/Modal';
import type { DefinicionCampo, OpcionCampo } from '../../componentes/formularios/tipos_formulario';
import {
  EncabezadoPagina,
  RequierePermiso,
  useTituloPagina,
} from '../../componentes/navegacion/DisenoPrincipal';
import { ModuloCrud } from '../../componentes/tablas/ModuloCrud';
import { AvisoEnLinea, Cargando, ErrorCarga, EstadoVacio } from '../../componentes/tarjetas/Estados';
import { Insignia } from '../../componentes/tarjetas/Insignia';
import { TarjetaIndicador } from '../../componentes/tarjetas/TarjetaIndicador';
import { useSesion } from '../../contextos/ContextoSesion';
import { useConsulta } from '../../hooks/useConsulta';
import { useOperacion } from '../../hooks/useOperacion';
import { useParametrosUrl } from '../../hooks/useParametrosUrl';
import { servicio_fondos } from '../../servicios/servicios';
import type { Fondo, MovimientoFondo } from '../../tipos/api';
import { formatear_fecha, formatear_moneda, obtener_etiqueta } from '../../utilidades/formato';
import { CAMPO_EMERGENCIA, CAMPO_EMERGENCIA_ABIERTA, OPCIONES } from '../campos_comunes';

const ENTIDADES_FONDOS = ['fondos', 'donaciones'];

const CAMPOS_FONDO: DefinicionCampo[] = [
  { ...CAMPO_EMERGENCIA_ABIERTA, ancho: 'completo', solo_creacion: true },
  {
    nombre: 'origen',
    etiqueta: 'Origen',
    tipo: 'seleccion',
    requerido: true,
    opciones: OPCIONES.origenes_fondo,
  },
  { nombre: 'entidad', etiqueta: 'Entidad responsable', tipo: 'texto', requerido: true },
  { nombre: 'concepto', etiqueta: 'Concepto', tipo: 'texto', requerido: true, ancho: 'completo' },
  {
    nombre: 'monto_asignado',
    etiqueta: 'Monto asignado (COP)',
    tipo: 'entero',
    requerido: true,
    minimo: 1,
    solo_creacion: true,
    ayuda:
      'Después de crear el fondo, el monto sólo cambia con movimientos de ajuste (quedan en el historial).',
  },
  {
    nombre: 'estado',
    etiqueta: 'Estado',
    tipo: 'seleccion',
    requerido: true,
    opciones: OPCIONES.estados_fondo,
    solo_edicion: true,
  },
];

/* ------------------------------- Movimientos de un fondo ------------------------------- */

/** Movimiento relacionado que exige cada tipo: qué se ejecuta o anula. */
const RELACIONADO_POR_TIPO: Record<string, { tipo: string; estado: string; texto: string } | undefined> = {
  gasto: { tipo: 'compromiso', estado: 'vigente', texto: 'Compromiso que se ejecuta (opcional)' },
  anulacion_compromiso: { tipo: 'compromiso', estado: 'vigente', texto: 'Compromiso que se anula' },
  anulacion_gasto: { tipo: 'gasto', estado: 'confirmado', texto: 'Gasto que se anula' },
};

function ModalMovimientosFondo({ fondo, al_cerrar }: { fondo: Fondo; al_cerrar: () => void }) {
  const { puede } = useSesion();
  const { ejecutar, en_proceso, errores_campos } = useOperacion();
  const movimientos = useConsulta(() => servicio_fondos.movimientos(fondo.id), [fondo.id], ENTIDADES_FONDOS);
  const [datos, establecer] = useState<Record<string, unknown>>({
    tipo: 'compromiso',
    monto: null,
    concepto: '',
    movimiento_relacionado_id: null,
    sentido: 'aumento',
  });
  const tipo = String(datos.tipo);
  const relacion = RELACIONADO_POR_TIPO[tipo];
  const ejecuta_compromiso = tipo === 'gasto' && Boolean(datos.movimiento_relacionado_id);
  const pide_monto = !relacion || (tipo === 'gasto' && !ejecuta_compromiso);
  const opciones_relacionado: OpcionCampo[] = relacion
    ? (movimientos.datos ?? [])
        .filter((movimiento) => movimiento.tipo === relacion.tipo && movimiento.estado === relacion.estado)
        .map((movimiento) => ({
          valor: movimiento.id,
          etiqueta: `${formatear_fecha(movimiento.fecha)} · ${movimiento.concepto} · ${formatear_moneda(movimiento.monto)}`,
        }))
    : [];

  const campos: DefinicionCampo[] = [
    {
      nombre: 'tipo',
      etiqueta: 'Tipo de movimiento',
      tipo: 'seleccion',
      requerido: true,
      opciones: TIPOS_MOVIMIENTO_FONDO.map((valor) => ({ valor, etiqueta: obtener_etiqueta(valor) })),
    },
    ...(relacion
      ? [
          {
            nombre: 'movimiento_relacionado_id',
            etiqueta: relacion.texto,
            tipo: 'seleccion' as const,
            requerido: tipo !== 'gasto',
            opciones: opciones_relacionado,
          },
        ]
      : []),
    ...(pide_monto
      ? [{ nombre: 'monto', etiqueta: 'Monto (COP)', tipo: 'entero' as const, requerido: true, minimo: 1 }]
      : []),
    ...(tipo === 'ajuste_asignacion'
      ? [
          {
            nombre: 'sentido',
            etiqueta: 'Sentido del ajuste',
            tipo: 'opciones' as const,
            requerido: true,
            opciones: [
              { valor: 'aumento', etiqueta: 'Aumentar lo asignado (ingreso)' },
              { valor: 'reduccion', etiqueta: 'Reducir lo asignado' },
            ],
          },
        ]
      : []),
    { nombre: 'concepto', etiqueta: 'Concepto', tipo: 'texto', requerido: true, ancho: 'completo' },
  ];

  const guardar = async () => {
    const envio: Record<string, unknown> = { tipo, concepto: String(datos.concepto ?? '').trim() };
    if (pide_monto) envio.monto = datos.monto === null || datos.monto === '' ? null : Number(datos.monto);
    if (relacion && datos.movimiento_relacionado_id)
      envio.movimiento_relacionado_id = datos.movimiento_relacionado_id;
    if (tipo === 'ajuste_asignacion') envio.sentido = datos.sentido;
    const resultado = await ejecutar(() => servicio_fondos.registrar_movimiento(fondo.id, envio), {
      entidades: ENTIDADES_FONDOS,
      mensaje_exito: (mensaje) => mensaje,
    });
    if (resultado)
      establecer({ tipo, monto: null, concepto: '', movimiento_relacionado_id: null, sentido: 'aumento' });
  };

  return (
    <Modal
      abierto
      titulo={`Movimientos · ${fondo.concepto}`}
      descripcion={`${fondo.entidad} · Saldo disponible ${formatear_moneda(fondo.monto_disponible)}`}
      al_cerrar={al_cerrar}
      tamano="grande"
    >
      <div className="pila">
        {puede('gestionar_recursos_y_fondos') && fondo.estado === 'activo' && (
          <section className="tarjeta pila" aria-label="Registrar movimiento">
            <h3>Registrar movimiento</h3>
            <div className="formulario_rejilla">
              {campos.map((campo) => (
                <Campo
                  key={campo.nombre}
                  definicion={campo}
                  valor={datos[campo.nombre]}
                  error={errores_campos[campo.nombre]}
                  datos={datos}
                  al_cambiar={(nombre, valor) =>
                    establecer((actuales) => ({
                      ...actuales,
                      [nombre]: valor,
                      ...(nombre === 'tipo' ? { movimiento_relacionado_id: null } : {}),
                    }))
                  }
                />
              ))}
            </div>
            <div className="fila" style={{ justifyContent: 'flex-end' }}>
              <BotonEnProceso type="button" en_proceso={en_proceso} onClick={() => void guardar()}>
                Registrar movimiento
              </BotonEnProceso>
            </div>
          </section>
        )}
        <h3>Historial de movimientos</h3>
        {movimientos.error ? (
          <ErrorCarga
            mensaje={movimientos.error}
            codigo={movimientos.codigo_error}
            al_reintentar={movimientos.recargar}
          />
        ) : !movimientos.datos ? (
          <Cargando />
        ) : movimientos.datos.length === 0 ? (
          <EstadoVacio texto="Este fondo todavía no tiene movimientos." />
        ) : (
          <ul className="lista_resumen">
            {[...movimientos.datos]
              .sort((a: MovimientoFondo, b: MovimientoFondo) =>
                String(b.fecha).localeCompare(String(a.fecha)),
              )
              .map((movimiento) => (
                <li key={movimiento.id}>
                  <span>
                    {obtener_etiqueta(movimiento.tipo)} · {movimiento.concepto}
                    <span className="secundario_celda">
                      {formatear_fecha(movimiento.fecha, true)} · <Insignia valor={movimiento.estado} />
                    </span>
                  </span>
                  <strong>{formatear_moneda(movimiento.monto)}</strong>
                </li>
              ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/* --------------------------------- Resumen por emergencia --------------------------------- */

function ResumenFondos({ catastrofe_id }: { catastrofe_id?: string }) {
  const resumen = useConsulta(
    (automatica) => servicio_fondos.resumen(catastrofe_id, automatica),
    [catastrofe_id],
    ENTIDADES_FONDOS,
  );
  if (resumen.error)
    return (
      <ErrorCarga mensaje={resumen.error} codigo={resumen.codigo_error} al_reintentar={resumen.recargar} />
    );
  const datos = resumen.datos;
  const pendientes = datos?.donaciones_pendientes;
  return (
    <>
      <div className="rejilla_indicadores" style={{ marginBottom: 16 }}>
        <TarjetaIndicador
          titulo="Ingresos asignados"
          valor={datos ? formatear_moneda(datos.monto_asignado, true) : '…'}
          detalle={
            datos
              ? `${datos.cantidad_fondos} fondo(s) · ${formatear_moneda(datos.monto_donaciones, true)} por donaciones confirmadas`
              : undefined
          }
        />
        <TarjetaIndicador
          titulo="Comprometido"
          valor={datos ? formatear_moneda(datos.monto_comprometido, true) : '…'}
        />
        <TarjetaIndicador
          titulo="Utilizado"
          valor={datos ? formatear_moneda(datos.monto_gastado, true) : '…'}
        />
        <TarjetaIndicador
          titulo="Saldo"
          valor={datos ? formatear_moneda(datos.saldo, true) : '…'}
          tono_valor="primario"
          detalle="Ingresos − comprometido − utilizado"
        />
      </div>
      {pendientes && pendientes.cantidad > 0 && (
        <AvisoEnLinea
          tono="advertencia"
          titulo={`${pendientes.cantidad} donación(es) monetaria(s) por ${formatear_moneda(pendientes.valor)} sin confirmar`}
        >
          <p>
            No suman al saldo hasta que se confirmen en <Link to="/donaciones">Donaciones</Link>. Al
            confirmarlas, su valor entra automáticamente al fondo «Donación» de la emergencia.
          </p>
        </AvisoEnLinea>
      )}
    </>
  );
}

/* ------------------------------------------ Página ------------------------------------------ */

/** Fondos financieros por emergencia (RF19, EP-12): sólo para personal con permiso financiero. */
export function PaginaFondos() {
  useTituloPagina('Fondos', 'Recursos y logística');
  const [valores, establecer] = useParametrosUrl();
  const [movimientos, establecer_movimientos] = useState<Fondo | null>(null);
  const catastrofe_id = valores.catastrofe_id || undefined;
  return (
    <RequierePermiso permiso="gestionar_recursos_y_fondos">
      <EncabezadoPagina
        titulo="Fondos"
        descripcion="Presupuesto de cada emergencia: ingresos, compromisos, gastos y saldo calculado automáticamente."
        migas={[{ texto: 'Recursos y logística' }, { texto: 'Fondos' }]}
      />
      <section className="tarjeta" style={{ marginBottom: 16 }}>
        <div className="formulario_rejilla">
          <Campo
            definicion={{
              ...CAMPO_EMERGENCIA,
              requerido: false,
              etiqueta: 'Emergencia',
              ayuda: 'Elige una emergencia para ver su saldo y sus fondos; vacío muestra el total.',
            }}
            valor={catastrofe_id ?? null}
            datos={{ catastrofe_id }}
            al_cambiar={(_nombre, valor) =>
              establecer({ ...valores, catastrofe_id: valor ? String(valor) : '' })
            }
          />
        </div>
      </section>
      <ResumenFondos catastrofe_id={catastrofe_id} />
      <ModuloCrud<Fondo>
        ocultar_encabezado
        titulo="Fondos"
        descripcion=""
        servicio={servicio_fondos}
        entidades={ENTIDADES_FONDOS}
        texto_busqueda="Buscar por entidad, concepto u origen…"
        texto_vacio="No hay fondos registrados para esta selección. El saldo es $0."
        formulario={{
          campos: CAMPOS_FONDO,
          esquema_creacion: ESQUEMA_FONDO_CREACION,
          esquema_edicion: ESQUEMA_FONDO_EDICION,
          titulo_nuevo: 'Registrar fondo',
          titulo_edicion: 'Editar fondo',
          texto_boton_nuevo: 'Registrar fondo',
          valores_iniciales: catastrofe_id ? { catastrofe_id } : undefined,
        }}
        mensaje_eliminar={() =>
          'Un fondo con movimientos no se elimina (se conserva la trazabilidad): ciérralo cambiando su estado.'
        }
        acciones_extra={(fila) => (
          <button type="button" className="boton boton_pequeno" onClick={() => establecer_movimientos(fila)}>
            <ListOrdered size={15} aria-hidden="true" /> Movimientos
          </button>
        )}
        filtros={[
          { nombre: 'origen', etiqueta: 'Origen', tipo: 'seleccion', opciones: OPCIONES.origenes_fondo },
          { nombre: 'estado', etiqueta: 'Estado', tipo: 'seleccion', opciones: OPCIONES.estados_fondo },
        ]}
        columnas={[
          {
            clave: 'concepto',
            titulo: 'Fondo',
            render: (fila) => (
              <>
                <span className="principal_celda">{fila.concepto}</span>
                <span className="secundario_celda">
                  {fila.entidad} · {obtener_etiqueta(fila.origen)}
                </span>
              </>
            ),
          },
          {
            clave: 'monto_asignado',
            titulo: 'Asignado',
            orden: 'monto_asignado',
            alineacion: 'derecha',
            render: (fila) => formatear_moneda(fila.monto_asignado),
          },
          {
            clave: 'monto_comprometido',
            titulo: 'Comprometido',
            alineacion: 'derecha',
            render: (fila) => formatear_moneda(fila.monto_comprometido),
          },
          {
            clave: 'monto_gastado',
            titulo: 'Utilizado',
            alineacion: 'derecha',
            render: (fila) => formatear_moneda(fila.monto_gastado),
          },
          {
            clave: 'monto_disponible',
            titulo: 'Saldo',
            orden: 'monto_disponible',
            alineacion: 'derecha',
            render: (fila) => <strong>{formatear_moneda(fila.monto_disponible)}</strong>,
          },
          { clave: 'estado', titulo: 'Estado', render: (fila) => <Insignia valor={fila.estado} /> },
        ]}
      />
      {movimientos && (
        <ModalMovimientosFondo fondo={movimientos} al_cerrar={() => establecer_movimientos(null)} />
      )}
    </RequierePermiso>
  );
}
