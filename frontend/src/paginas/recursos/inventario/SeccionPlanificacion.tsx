import { rango_prioridad } from '@dominio/reglas/catalogos';
import { ArrowDownToLine } from 'lucide-react';
import { useState } from 'react';
import { catalogos_vigentes } from '@dominio/reglas/catalogos_dinamicos';
import { Campo } from '../../../componentes/formularios/Campo';
import { AvisoEnLinea, Cargando, ErrorCarga, EstadoVacio } from '../../../componentes/tarjetas/Estados';
import { Insignia } from '../../../componentes/tarjetas/Insignia';
import { useSesion } from '../../../contextos/ContextoSesion';
import { useConsulta } from '../../../hooks/useConsulta';
import { servicio_necesidades, servicio_recursos, servicio_zonas } from '../../../servicios/servicios';
import type { RegistroBase } from '../../../tipos/api';
import { formatear_numero, obtener_etiqueta } from '../../../utilidades/formato';
import { FormularioAsignacion } from '../FormularioAsignacion';
import { CAMPO_EMERGENCIA_ABIERTA } from '../../campos_comunes';

/* ------------------------- Planificación de la asignación (HU-040) ------------------------- */

/** Tipos de recurso de la misma categoría que el tipo de necesidad (definida por el ícono en la colección Catalogos). */
function tipos_recurso_para(tipo_necesidad: string): string[] | null {
  const categoria = catalogos_vigentes.buscar('tipos_necesidad', tipo_necesidad)?.icono;
  if (!categoria) return null;
  const tipos = catalogos_vigentes
    .elementos('tipos_recurso_material')
    .filter((elemento) => elemento.icono === categoria)
    .map((elemento) => elemento.valor);
  return tipos.length > 0 ? tipos : null;
}

export function SeccionPlanificacion() {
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
        (a, b) => rango_prioridad(b.prioridad) - rango_prioridad(a.prioridad),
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
