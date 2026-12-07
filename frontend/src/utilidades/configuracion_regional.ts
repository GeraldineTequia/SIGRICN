/**
 * Idioma y zona horaria con que la interfaz formatea fechas y números.
 * Los valores vigentes se leen de la configuración del sistema (colección Configuracion_sistema)
 * al abrir la sesión; mientras tanto (pantallas públicas de inicio de sesión y registro) se usa el
 * formato del navegador, sin suponer ningún país.
 */
interface ConfiguracionRegional {
  idioma: string | undefined;
  zona_horaria: string | undefined;
}

const regional: ConfiguracionRegional = { idioma: undefined, zona_horaria: undefined };

export function establecer_configuracion_regional(idioma: string, zona_horaria: string): void {
  regional.idioma = idioma || undefined;
  regional.zona_horaria = zona_horaria || undefined;
}

export function idioma_vigente(): string | undefined {
  return regional.idioma;
}

export function zona_horaria_vigente(): string | undefined {
  return regional.zona_horaria;
}

/** Nombre legible de un código regional (p. ej. "es-CO" → "español (Colombia)"). */
export function nombre_idioma(codigo: string): string {
  try {
    return new Intl.DisplayNames([codigo], { type: 'language' }).of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}
