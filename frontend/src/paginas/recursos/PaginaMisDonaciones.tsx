import { METODOS_PAGO_EN_LINEA } from '@dominio/contratos/servicios_externos';
import { CreditCard, HandHeart } from 'lucide-react';
import { useState } from 'react';
import { ESQUEMA_DONACION_EN_LINEA } from '@dominio/validacion/esquemas';
import { validar_datos } from '@dominio/validacion/validador';
import { Campo } from '../../componentes/formularios/Campo';
import { BotonEnProceso } from '../../componentes/formularios/DialogoConfirmacion';
import { Modal } from '../../componentes/formularios/Modal';
import type { DefinicionCampo } from '../../componentes/formularios/tipos_formulario';
import { EncabezadoPagina, useTituloPagina } from '../../componentes/navegacion/DisenoPrincipal';
import { Paginacion, TablaDatos } from '../../componentes/tablas/TablaDatos';
import { AvisoEnLinea, ErrorCarga } from '../../componentes/tarjetas/Estados';
import { Insignia } from '../../componentes/tarjetas/Insignia';
import { useAvisos } from '../../contextos/ContextoAvisos';
import { useConsulta } from '../../hooks/useConsulta';
import { ErrorApi } from '../../servicios/cliente_api';
import { servicio_donaciones, type MiDonacion } from '../../servicios/servicios';
import { formatear_fecha, formatear_moneda, obtener_etiqueta } from '../../utilidades/formato';
import { CAMPO_EMERGENCIA_ABIERTA } from '../campos_comunes';

/** EP-11: los métodos en línea los fija la regla del dominio; su etiqueta sale del catálogo de la base. */
const METODOS_PAGO = () => METODOS_PAGO_EN_LINEA.map((valor) => ({ valor, etiqueta: obtener_etiqueta(valor) }));

const CAMPOS_DONACION: DefinicionCampo[] = [
  { ...CAMPO_EMERGENCIA_ABIERTA, etiqueta: 'Emergencia a la que quieres donar' },
  { nombre: 'valor', etiqueta: 'Valor (COP)', tipo: 'entero', requerido: true, minimo: 1, ayuda: 'Debe ser mayor a $0.' },
  { nombre: 'metodo_pago', etiqueta: 'Método de pago', tipo: 'seleccion', requerido: true, opciones: METODOS_PAGO },
];

const DATOS_INICIALES = { catastrofe_id: '', valor: '', metodo_pago: METODOS_PAGO_EN_LINEA[0] };

interface PagoEnCurso {
  referencia: string;
  valor: number;
  metodo_pago: string;
  pasarela_simulada: boolean;
}

/**
 * EP-11 · Donaciones ciudadanas: realizar una donación en línea (HU-041), pasarela de pagos (HU-044)
 * y consultar el historial propio (HU-043).
 */
export function PaginaMisDonaciones() {
  useTituloPagina('Donar', 'Recursos y logística');
  const { mostrar_aviso } = useAvisos();
  const [datos, establecer_datos] = useState<Record<string, unknown>>(DATOS_INICIALES);
  const [errores, establecer_errores] = useState<Record<string, string>>({});
  const [enviando, establecer_enviando] = useState(false);
  const [pago, establecer_pago] = useState<PagoEnCurso | null>(null);
  const [respondiendo, establecer_respondiendo] = useState<'aprobado' | 'rechazado' | null>(null);
  const [pagina, establecer_pagina] = useState(1);
  const historial = useConsulta((automatica) => servicio_donaciones.mias({ pagina: String(pagina), limite: '10' }, automatica), [pagina], ['donaciones']);

  const cambiar = (nombre: string, valor: unknown) => {
    establecer_datos((actuales) => ({ ...actuales, [nombre]: valor }));
    establecer_errores((actuales) => ({ ...actuales, [nombre]: '' }));
  };

  const donar = async () => {
    const envio: Record<string, unknown> = { ...datos, valor: datos.valor === '' || datos.valor === null ? null : Number(datos.valor) };
    const encontrados = Object.fromEntries(Object.entries(validar_datos(envio, ESQUEMA_DONACION_EN_LINEA).errores).filter(([, mensaje]) => mensaje));
    establecer_errores(encontrados);
    if (Object.keys(encontrados).length > 0) return;
    establecer_enviando(true);
    try {
      const resultado = await servicio_donaciones.donar_en_linea({
        catastrofe_id: String(envio.catastrofe_id),
        valor: Number(envio.valor),
        metodo_pago: String(envio.metodo_pago),
      });
      establecer_pago({ referencia: resultado.referencia, valor: Number(envio.valor), metodo_pago: String(envio.metodo_pago), pasarela_simulada: resultado.pasarela_simulada });
      void historial.recargar();
    } catch (causa) {
      if (causa instanceof ErrorApi) {
        establecer_errores({ ...causa.errores });
        mostrar_aviso({ tipo: 'error', titulo: 'No se pudo iniciar la donación', mensaje: causa.message });
      } else {
        mostrar_aviso({ tipo: 'error', titulo: 'No se pudo iniciar la donación' });
      }
    } finally {
      establecer_enviando(false);
    }
  };

  const responder_pago = async (resultado: 'aprobado' | 'rechazado') => {
    if (!pago) return;
    establecer_respondiendo(resultado);
    try {
      const respuesta = await servicio_donaciones.responder_pago_prueba(pago.referencia, resultado);
      const confirmada = respuesta.registro.estado === 'confirmada';
      mostrar_aviso({ tipo: confirmada ? 'exito' : 'advertencia', titulo: confirmada ? 'Donación confirmada' : 'Pago rechazado', mensaje: respuesta.mensaje });
      establecer_pago(null);
      if (confirmada) establecer_datos(DATOS_INICIALES);
      void historial.recargar();
    } catch (causa) {
      mostrar_aviso({ tipo: 'error', titulo: 'No se pudo procesar el pago', mensaje: causa instanceof ErrorApi ? causa.message : undefined });
    } finally {
      establecer_respondiendo(null);
    }
  };

  const cerrar_pago = () => {
    establecer_pago(null);
    mostrar_aviso({ tipo: 'informacion', titulo: 'Donación pendiente', mensaje: 'Tu donación queda "pendiente" hasta que la pasarela responda.' });
  };

  return (
    <>
      <EncabezadoPagina
        titulo="Donar a una emergencia"
        descripcion="Elige una emergencia activa, el valor y el método de pago. Tu aporte se suma a los fondos de la emergencia cuando el pago se confirma."
        migas={[{ texto: 'Recursos y logística' }, { texto: 'Donar' }]}
      />
      <div className="dos_columnas">
        <section className="tarjeta pila" aria-labelledby="titulo-realizar-donacion">
          <h2 id="titulo-realizar-donacion">Realizar donación</h2>
          <form
            className="pila"
            noValidate
            onSubmit={(evento) => {
              evento.preventDefault();
              void donar();
            }}
          >
            {CAMPOS_DONACION.map((campo) => (
              <Campo key={campo.nombre} definicion={campo} valor={datos[campo.nombre]} error={errores[campo.nombre]} datos={datos} al_cambiar={cambiar} />
            ))}
            <BotonEnProceso type="submit" en_proceso={enviando} className="boton boton_primario boton_grande">
              {!enviando && <HandHeart size={20} aria-hidden="true" />} Donar ahora
            </BotonEnProceso>
          </form>
        </section>

        <section className="tarjeta pila" aria-labelledby="titulo-mis-donaciones">
          <h2 id="titulo-mis-donaciones">Mis donaciones</h2>
          {historial.error ? (
            <ErrorCarga mensaje={historial.error} codigo={historial.codigo_error} al_reintentar={historial.recargar} />
          ) : (
            <>
              <TablaDatos<MiDonacion>
                descripcion="Historial de mis donaciones"
                cargando={historial.cargando && !historial.datos}
                filas={historial.datos?.elementos ?? []}
                texto_vacio="Aún no has realizado donaciones"
                columnas={[
                  { clave: 'emergencia', titulo: 'Emergencia', render: (fila) => fila.emergencia_titulo ?? '—' },
                  { clave: 'valor', titulo: 'Valor', alineacion: 'derecha', render: (fila) => formatear_moneda(fila.valor) },
                  { clave: 'fecha', titulo: 'Fecha', render: (fila) => formatear_fecha(fila.fecha, true) },
                  { clave: 'estado', titulo: 'Estado', render: (fila) => <Insignia valor={fila.estado} texto={obtener_etiqueta(fila.estado)} /> },
                ]}
              />
              <Paginacion paginacion={historial.datos?.paginacion ?? null} al_cambiar={establecer_pagina} />
            </>
          )}
        </section>
      </div>

      <Modal
        abierto={pago !== null}
        titulo="Pasarela de pagos"
        descripcion={pago ? `${formatear_moneda(pago.valor)} · ${pago.metodo_pago} · Referencia ${pago.referencia}` : undefined}
        al_cerrar={cerrar_pago}
        pie={
          <>
            <button type="button" className="boton" onClick={cerrar_pago} disabled={respondiendo !== null}>
              Pagar después
            </button>
            <BotonEnProceso type="button" en_proceso={respondiendo === 'rechazado'} disabled={respondiendo !== null} className="boton" onClick={() => void responder_pago('rechazado')}>
              Rechazar pago
            </BotonEnProceso>
            <BotonEnProceso type="button" en_proceso={respondiendo === 'aprobado'} disabled={respondiendo !== null} className="boton boton_primario" onClick={() => void responder_pago('aprobado')}>
              {respondiendo !== 'aprobado' && <CreditCard size={18} aria-hidden="true" />} Aprobar pago
            </BotonEnProceso>
          </>
        }
      >
        {pago?.pasarela_simulada && (
          <AvisoEnLinea tono="advertencia" titulo="Modo de prueba">
            <p>Esta pasarela es simulada: no se realiza ningún cobro. Elige el resultado del pago para continuar.</p>
          </AvisoEnLinea>
        )}
      </Modal>
    </>
  );
}
