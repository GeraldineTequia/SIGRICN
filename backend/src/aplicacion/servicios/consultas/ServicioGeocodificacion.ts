import type { CoincidenciaGeocodificacion, IGeocodificador } from '../../../dominio/contratos/servicios_externos';
import { ErrorAplicacion, ErrorSinPermiso, ErrorValidacion } from '../../../dominio/errores';
import { tiene_permiso } from '../../../dominio/reglas/permisos';
import { validar_datos } from '../../../dominio/validacion/validador';
import type { ContextoSolicitud, ParametrosConsulta } from '../../dto/contexto';

const ESQUEMA_GEOCODIFICACION = {
  pais: { tipo: 'texto', etiqueta: 'País', requerido: true, max_longitud: 80 },
  departamento: { tipo: 'texto', etiqueta: 'Departamento', requerido: true, max_longitud: 80 },
  municipio: { tipo: 'texto', etiqueta: 'Municipio', requerido: true, max_longitud: 80 },
  barrio: { tipo: 'texto', etiqueta: 'Barrio', max_longitud: 120 },
  direccion: { tipo: 'texto', etiqueta: 'Dirección', requerido: true, min_longitud: 3, max_longitud: 200 },
} as const;

export const MENSAJE_FALLO_GEOCODIFICACION =
  'El servicio de geocodificación no está disponible en este momento. Puedes señalar el lugar en el mapa o guardar el registro como pendiente de ubicación.';

/** Geocodificación (sección 14): sólo funcionario y administrador registran ubicaciones. */
export class ServicioGeocodificacion {
  private readonly _geocodificador: IGeocodificador;

  constructor(geocodificador: IGeocodificador) {
    this._geocodificador = geocodificador;
  }

  async buscar(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<CoincidenciaGeocodificacion[]> {
    if (!tiene_permiso(contexto.usuario.rol, 'editar_registros_operativos')) throw new ErrorSinPermiso();
    const validacion = validar_datos(parametros, ESQUEMA_GEOCODIFICACION);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    try {
      return await this._geocodificador.buscar({
        pais: String(validacion.datos.pais),
        departamento: String(validacion.datos.departamento),
        municipio: String(validacion.datos.municipio),
        barrio: validacion.datos.barrio ? String(validacion.datos.barrio) : undefined,
        direccion: String(validacion.datos.direccion),
      });
    } catch {
      // Mensaje único sin importar el proveedor: indica cómo continuar sin inventar una ubicación.
      throw new ErrorAplicacion('SERVICIO_EXTERNO', MENSAJE_FALLO_GEOCODIFICACION);
    }
  }

  async inversa(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<{ direccion_aproximada: string | null }> {
    if (!tiene_permiso(contexto.usuario.rol, 'editar_registros_operativos')) throw new ErrorSinPermiso();
    const latitud = Number(parametros.latitud);
    const longitud = Number(parametros.longitud);
    if (!Number.isFinite(latitud) || !Number.isFinite(longitud) || Math.abs(latitud) > 90 || Math.abs(longitud) > 180) {
      throw new ErrorValidacion({ punto: 'El punto seleccionado no es válido.' });
    }
    return { direccion_aproximada: await this._geocodificador.buscar_inversa(latitud, longitud) };
  }
}
