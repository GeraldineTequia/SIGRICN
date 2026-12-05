import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { catalogos_vigentes, type TipoCatalogo } from '@dominio/reglas/catalogos_dinamicos';
import { Cargando, ErrorCarga } from '../componentes/tarjetas/Estados';
import { useConsulta } from '../hooks/useConsulta';
import { servicio_catalogos, servicio_configuracion } from '../servicios/servicios';
import type { ConfiguracionSistema, ValoresCatalogos } from '../tipos/api';
import { establecer_configuracion_regional } from '../utilidades/configuracion_regional';

interface ValorDatosSistema {
  configuracion: ConfiguracionSistema;
  nombres_catalogos: Record<TipoCatalogo, string>;
  /** Vuelve a leer catálogos y configuración (p. ej. después de editarlos). */
  recargar: () => void;
}

const ContextoDatosSistema = createContext<ValorDatosSistema | null>(null);

/** Entidades cuyo cambio (avisado por SSE) obliga a releer catálogos y configuración. */
export const ENTIDADES_DATOS_SISTEMA = ['catalogos', 'configuracion'] as const;

async function cargar_datos_sistema(automatica: boolean): Promise<{ valores: ValoresCatalogos; configuracion: ConfiguracionSistema }> {
  const [valores, configuracion] = await Promise.all([servicio_catalogos.valores(automatica), servicio_configuracion.obtener(automatica)]);
  // El registro compartido con el dominio alimenta formularios, filtros, etiquetas y la validación del navegador.
  catalogos_vigentes.reemplazar(Object.values(valores.catalogos).flat());
  establecer_configuracion_regional(configuracion.idioma, configuracion.zona_horaria);
  return { valores, configuracion };
}

/**
 * Catálogos administrables y configuración del sistema, leídos de MongoDB a través de la API.
 * Las páginas autenticadas no se muestran hasta tenerlos (no hay valores de respaldo en el código).
 * Si un administrador los cambia, el servidor lo avisa por SSE y se vuelven a cargar.
 */
export function ProveedorDatosSistema({ children }: { children: ReactNode }) {
  const consulta = useConsulta(cargar_datos_sistema, [], ENTIDADES_DATOS_SISTEMA);
  const datos = consulta.datos;
  const valor = useMemo(
    () => (datos ? { configuracion: datos.configuracion, nombres_catalogos: datos.valores.nombres_catalogos, recargar: consulta.recargar } : null),
    [datos, consulta.recargar],
  );
  if (!valor) {
    return consulta.error ? (
      <div className="tarjeta" style={{ margin: 24 }}>
        <ErrorCarga mensaje={`No se pudieron cargar los catálogos del sistema. ${consulta.error}`} codigo={consulta.codigo_error} al_reintentar={consulta.recargar} />
      </div>
    ) : (
      <Cargando texto="Cargando catálogos y configuración…" />
    );
  }
  return <ContextoDatosSistema.Provider value={valor}>{children}</ContextoDatosSistema.Provider>;
}

export function useDatosSistema(): ValorDatosSistema {
  const valor = useContext(ContextoDatosSistema);
  if (!valor) throw new Error('useDatosSistema debe usarse dentro de ProveedorDatosSistema');
  return valor;
}

/**
 * Suscribe un componente a los cambios de catálogos: cuando se recargan, se vuelve a renderizar con
 * las opciones nuevas. Fuera del proveedor (pantallas públicas) no hace nada.
 */
export function useSuscripcionCatalogos(): void {
  useContext(ContextoDatosSistema);
}
