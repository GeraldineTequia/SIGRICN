import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { catalogos_vigentes } from '@dominio/reglas/catalogos_dinamicos';
import { Cargando, ErrorCarga } from '../componentes/tarjetas/Estados';
import { useConsulta } from '../hooks/useConsulta';
import { servicio_catalogos, servicio_configuracion } from '../servicios/servicios';
import type { ConfiguracionSistema } from '../tipos/api';
import { establecer_configuracion_regional } from '../utilidades/configuracion_regional';

interface ValorDatosSistema {
  configuracion: ConfiguracionSistema;
}

const ContextoDatosSistema = createContext<ValorDatosSistema | null>(null);

async function cargar_datos_sistema(automatica: boolean): Promise<ConfiguracionSistema> {
  const [valores, configuracion] = await Promise.all([servicio_catalogos.valores(automatica), servicio_configuracion.obtener(automatica)]);
  // El registro compartido con el dominio alimenta formularios, filtros, etiquetas y la validación del navegador.
  catalogos_vigentes.reemplazar(Object.values(valores.catalogos).flat());
  establecer_configuracion_regional(configuracion.idioma, configuracion.zona_horaria);
  return configuracion;
}

/**
 * Catálogos y configuración del sistema, leídos de MongoDB a través de la API.
 * Las páginas autenticadas no se muestran hasta tenerlos (no hay valores de respaldo en el código).
 */
export function ProveedorDatosSistema({ children }: { children: ReactNode }) {
  const consulta = useConsulta(cargar_datos_sistema, []);
  const configuracion = consulta.datos;
  const valor = useMemo(() => (configuracion ? { configuracion } : null), [configuracion]);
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
