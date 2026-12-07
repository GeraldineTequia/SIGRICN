import { METODO_DONACION_ESPECIE, TIPO_DONACION_MONETARIA } from '@dominio/reglas/catalogos';
import { useConfirmacion } from '../../componentes/formularios/DialogoConfirmacion';
import type { DefinicionCampo } from '../../componentes/formularios/tipos_formulario';
import { EncabezadoPagina, useTituloPagina } from '../../componentes/navegacion/DisenoPrincipal';
import { ModuloCrud } from '../../componentes/tablas/ModuloCrud';
import { Insignia } from '../../componentes/tarjetas/Insignia';
import { useSesion } from '../../contextos/ContextoSesion';
import { useOperacion } from '../../hooks/useOperacion';
import { servicio_donaciones } from '../../servicios/servicios';
import type { Donacion } from '../../tipos/api';
import { formatear_fecha, formatear_moneda, obtener_etiqueta } from '../../utilidades/formato';
import { CAMPO_CENTRO, CAMPO_EMERGENCIA_ABIERTA, OPCIONES } from '../campos_comunes';
import { ESQUEMA_DONACION } from '@dominio/validacion/esquemas';

const CAMPOS_DONACION: DefinicionCampo[] = [
  CAMPO_EMERGENCIA_ABIERTA,
  CAMPO_CENTRO,
  { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'seleccion', requerido: true, opciones: OPCIONES.tipos_donacion },
  { nombre: 'metodo_pago', etiqueta: 'Método', tipo: 'seleccion', requerido: true, opciones: OPCIONES.metodos, ayuda: 'Las donaciones en bienes usan «Especie».' },
  { nombre: 'valor', etiqueta: 'Valor (COP)', tipo: 'entero', requerido: true, minimo: 0, ayuda: 'En bienes, valor estimado.' },
  { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'fecha_hora', requerido: true },
  { nombre: 'donante_nombre', etiqueta: 'Nombre del donante', tipo: 'texto' },
  { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'area', ancho: 'completo' },
];

function SeccionDonaciones() {
  const { puede } = useSesion();
  const { ejecutar } = useOperacion();
  const confirmar = useConfirmacion();

  const cambiar_estado = async (fila: Donacion, estado: string) => {
    if (
      !(await confirmar({
        titulo: `Marcar como «${obtener_etiqueta(estado)}»`,
        mensaje:
          estado === 'confirmada'
            ? 'Confirma sólo si verificaste el soporte del pago. Si es monetaria, su valor se sumará automáticamente al fondo «Donación» de la emergencia.'
            : estado === 'anulada' && fila.estado === 'confirmada'
              ? 'Su valor se retirará del fondo de donaciones de la emergencia. Si ese dinero ya se comprometió o gastó, la anulación se rechazará.'
              : 'Registrar una donación no equivale a un pago: confirma sólo si verificaste el soporte administrativo.',
      }))
    ) return;

    await ejecutar(() => servicio_donaciones.cambiar_estado(fila.id, estado), {
      entidades: ['donaciones', 'fondos'],
      mensaje_exito: (respuesta) => respuesta.mensaje,
    });
  };

  // Las transiciones y la posibilidad de editar las calcula el backend (una sola fuente de reglas).
  return (
    <ModuloCrud<Donacion>
      ocultar_encabezado
      titulo="Donaciones"
      descripcion=""
      servicio={servicio_donaciones}
      entidades={['donaciones']}
      orden_inicial="-fecha"
      texto_busqueda="Buscar por tipo, método o descripción…"
      formulario={{
        campos: CAMPOS_DONACION,
        esquema_creacion: ESQUEMA_DONACION,
        esquema_edicion: ESQUEMA_DONACION,
        titulo_nuevo: 'Registrar donación',
        titulo_edicion: 'Editar donación',
        texto_boton_nuevo: 'Registrar donación',
        // "Monetaria" y "Especie" son elementos protegidos del catálogo (sostienen la regla de método de pago);
        // el método inicial es el primer método activo de la base que admite dinero.
        valores_iniciales: { fecha: new Date().toISOString(), tipo: TIPO_DONACION_MONETARIA, metodo_pago: OPCIONES.metodos().find((opcion) => opcion.valor !== METODO_DONACION_ESPECIE)?.valor ?? null },
        clase_modal: 'modal_donaciones',
      }}
      puede_editar_fila={(fila) => fila.es_editable === true}
      mensaje_eliminar={() => 'Sólo se eliminan donaciones recién registradas; las verificadas o confirmadas se anulan para conservar la trazabilidad.'}
      acciones_extra={(fila) =>
        puede('registrar_donaciones')
          ? (fila.transiciones_permitidas ?? []).map((estado) => (
              <button key={estado} type="button" className="boton boton_pequeno" onClick={() => void cambiar_estado(fila, estado)}>
                {obtener_etiqueta(estado)}
              </button>
            ))
          : null
      }
      filtros={[
        { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'seleccion', opciones: OPCIONES.tipos_donacion },
        { nombre: 'estado', etiqueta: 'Estado', tipo: 'seleccion', opciones: OPCIONES.estados_donacion },
        { nombre: 'metodo_pago', etiqueta: 'Método', tipo: 'seleccion', opciones: OPCIONES.metodos },
        { nombre: 'desde', etiqueta: 'Desde', tipo: 'fecha' },
        { nombre: 'hasta', etiqueta: 'Hasta', tipo: 'fecha' },
      ]}
      columnas={[
        { clave: 'fecha', titulo: 'Fecha', orden: 'fecha', render: (fila) => formatear_fecha(fila.fecha, true) },
        { clave: 'tipo', titulo: 'Tipo', orden: 'tipo', render: (fila) => <>{String(fila.tipo)}<span className="secundario_celda">{String(fila.metodo_pago)}</span></> },
        { clave: 'valor', titulo: 'Valor', orden: 'valor', alineacion: 'derecha', render: (fila) => formatear_moneda(fila.valor) },
        ...(puede('consultar_datos_restringidos') ? [{ clave: 'donante', titulo: 'Donante', render: (fila: Donacion) => String(fila.donante_nombre ?? '—') }] : []),
        { clave: 'estado', titulo: 'Estado', orden: 'estado', render: (fila) => <Insignia valor={String(fila.estado)} /> },
      ]}
    />
  );
}

/** Donaciones registradas (EP-11). Los fondos financieros están en «Fondos» (/fondos). */
export function PaginaDonaciones() {
  useTituloPagina('Donaciones', 'C · Donaciones');
  return (
    <>
      <EncabezadoPagina
        titulo="Donaciones"
        descripcion="Registro administrativo de donaciones."
        migas={[{ texto: 'Recursos y Logística' }, { texto: 'Donaciones' }]}
        etiquetas={<Insignia tono="primario" texto="Donaciones" sin_icono />}
      />
      <div role="tabpanel">
        <SeccionDonaciones />
      </div>
    </>
  );
}
