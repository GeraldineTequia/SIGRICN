import type { Registro } from '../../dominio/contratos/repositorio';
import type { CriteriosPrioridadZona } from '../../dominio/reglas/prioridad_zona';
import type { ContextoSolicitud } from '../dto/contexto';

/**
 * Contratos entre módulos de la aplicación. Cada módulo depende de la interfaz mínima que
 * necesita del otro (principios de inversión de dependencias y segregación de interfaces);
 * el contenedor inyecta la implementación concreta.
 */

/** Emergencias → asignaciones y recursos humanos: la primera ayuda inicia la atención (HU-010). */
export interface IInicioAtencionEmergencia {
  iniciar_atencion_por_asignacion(emergencia_id: string, contexto: ContextoSolicitud): Promise<void>;
}

/** Zonas → asignaciones: la primera ayuda inicia la atención de la zona (EP-05). */
export interface IInicioAtencionZona {
  iniciar_atencion_por_asignacion(zona_id: string, contexto: ContextoSolicitud): Promise<void>;
}

/** Fondos → donaciones: ingreso y reverso de donaciones monetarias (HU-048). */
export interface IFondosDonaciones {
  ingresar_donacion(donacion: Registro, contexto: ContextoSolicitud | null): Promise<void>;
  revertir_donacion(donacion: Registro, contexto: ContextoSolicitud | null): Promise<void>;
}

/** Configuración → reportes PDF: idioma y zona horaria vigentes, leídos de la base. */
export interface IConfiguracionRegional {
  vigente(): Promise<{ idioma: string; zona_horaria: string }>;
}

/** Configuración → zonas y alertas: parámetros operativos leídos de la base. */
export interface IParametrosOperativos {
  criterios_prioridad(): Promise<CriteriosPrioridadZona>;
  horas_limite_sin_atencion(): Promise<number>;
}
