import type { IPublicadorEventos } from '../../../dominio/contratos/servicios_externos';
import { ErrorSinPermiso, ErrorValidacion } from '../../../dominio/errores';
import { GRUPOS_EDAD } from '../../../dominio/reglas/catalogos';
import { catalogos_vigentes } from '../../../dominio/reglas/catalogos_dinamicos';
import { tiene_permiso } from '../../../dominio/reglas/permisos';
import { calcular_edad, clasificar_grupo_edad } from '../../../dominio/reglas/poblacion';
import { ESQUEMA_PERSONA } from '../../../dominio/validacion/esquemas';
import type { CondicionCampo, IRepositorioEntidad } from '../../../dominio/contratos/repositorio';
import type { ContextoSolicitud, ParametrosConsulta, RespuestaListado } from '../../dto/contexto';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';
import { exigir_misma_emergencia } from '../comun/reglas_relaciones';

/** Máximo de personas que se descifran para filtrar por condición de vulnerabilidad. */
const LIMITE_PERSONAS_FILTRO = 5000;

/** Personas afectadas: registro individual restringido; documento y condiciones se cifran (RNF5). */
export class ServicioPersonas extends ServicioEntidad {
  private readonly _repositorio_personas: IRepositorioEntidad;

  constructor(repositorios: RepositoriosAplicacion, auditoria: IRegistroAuditoria, publicador: IPublicadorEventos) {
    super(
      {
        entidad: 'personas',
        nombre: 'La persona',
        repositorio: repositorios.personas,
        esquema_creacion: ESQUEMA_PERSONA,
        esquema_edicion: ESQUEMA_PERSONA,
        permiso_lectura: 'consultar_datos_restringidos',
        permiso_escritura: 'editar_registros_operativos',
        campos_busqueda: ['nombres', 'apellidos'],
        filtros: { catastrofe_id: 'catastrofe_id', zona_id: 'zona_id', familia_id: 'familia_id', grupo_edad: 'grupo_edad' },
        ordenes: ['apellidos', 'nombres', 'edad', 'creado_en'],
        orden_predeterminado: { campo: 'creado_en', direccion: 'desc' },
        relaciones: [
          { campo: 'catastrofe_id', repositorio: repositorios.emergencias, nombre: 'La emergencia' },
          { campo: 'zona_id', repositorio: repositorios.zonas, nombre: 'La zona' },
        ],
        dependencias_eliminacion: [{ repositorio: repositorios.necesidades, campo: 'persona_id', descripcion: 'necesidades' }],
        roles_eventos: ['funcionario', 'administrador'],
        aplicar_reglas: async (datos, existente, contexto) => {
          await exigir_misma_emergencia(repositorios.zonas, datos.zona_id, datos.catastrofe_id, 'zona_id', 'La zona');
          await exigir_misma_emergencia(repositorios.familias, datos.familia_id, datos.catastrofe_id, 'familia_id', 'La familia');
          const fecha = typeof datos.fecha_nacimiento === 'string' ? datos.fecha_nacimiento : null;
          if (fecha) {
            const edad_por_fecha = calcular_edad(fecha);
            if (edad_por_fecha === null) throw new ErrorValidacion({ fecha_nacimiento: 'La fecha de nacimiento no puede estar en el futuro.' });
            if (typeof datos.edad === 'number' && datos.edad !== edad_por_fecha) {
              throw new ErrorValidacion({ edad: `La edad no coincide con la fecha de nacimiento (${edad_por_fecha} años).` });
            }
            datos.edad = edad_por_fecha;
          }
          // Clasificación automática; si falta la edad queda "pendiente" (nunca se inventa).
          const grupo_edad = clasificar_grupo_edad(datos.edad as number | null, fecha);
          return { ...datos, grupo_edad, ...(existente ? {} : { registrado_por: contexto.usuario.id }) };
        },
      },
      auditoria,
      publicador,
    );
    this._repositorio_personas = repositorios.personas;
  }

  /**
   * HU-027. Las condiciones de vulnerabilidad se guardan cifradas, así que no pueden filtrarse en la base:
   * con el filtro `condicion_vulnerabilidad` se descifran las personas que cumplen los demás filtros,
   * se filtran en memoria y se pagina el resultado.
   */
  override async listar(parametros: ParametrosConsulta, contexto: ContextoSolicitud, condiciones_extra: CondicionCampo[] = []): Promise<RespuestaListado> {
    const condicion = typeof parametros.condicion_vulnerabilidad === 'string' ? parametros.condicion_vulnerabilidad.trim() : '';
    if (!condicion) return super.listar(parametros, contexto, condiciones_extra);
    this.exigir_permiso(contexto, this.definicion.permiso_lectura);
    const consulta = this.construir_consulta(parametros);
    const todas = await this.definicion.repositorio.listar({ ...consulta, condiciones: [...consulta.condiciones, ...condiciones_extra], pagina: 1, limite: LIMITE_PERSONAS_FILTRO });
    const coincidentes = todas.elementos.filter((persona) => ((persona.condiciones_vulnerabilidad as string[] | null) ?? []).includes(condicion));
    const inicio = (consulta.pagina - 1) * consulta.limite;
    return {
      elementos: coincidentes.slice(inicio, inicio + consulta.limite).map((registro) => this.presentar(registro, contexto)),
      total: coincidentes.length,
      pagina: consulta.pagina,
      limite: consulta.limite,
      total_paginas: Math.max(1, Math.ceil(coincidentes.length / consulta.limite)),
    };
  }

  /**
   * Resumen agregado (sin datos personales): disponible para todos los roles.
   * Las condiciones de vulnerabilidad se cuentan por separado porque pueden solaparse.
   */
  async resumen(contexto: ContextoSolicitud, catastrofe_id?: string): Promise<Record<string, unknown>> {
    if (!tiene_permiso(contexto.usuario.rol, 'consultar_informacion_operativa')) throw new ErrorSinPermiso();
    const condiciones = catastrofe_id ? [{ campo: 'catastrofe_id', operador: 'igual' as const, valor: catastrofe_id }] : [];
    const personas = await this._repositorio_personas.listar_todos(condiciones, 20000);
    const por_grupo = Object.fromEntries(GRUPOS_EDAD.map((grupo) => [grupo, 0]));
    const por_condicion = Object.fromEntries(catalogos_vigentes.valores('condiciones_vulnerabilidad').map((condicion) => [condicion, 0]));
    for (const persona of personas) {
      const grupo = String(persona.grupo_edad ?? 'pendiente');
      por_grupo[grupo] = (por_grupo[grupo] ?? 0) + 1;
      for (const condicion of (persona.condiciones_vulnerabilidad as string[] | null) ?? []) {
        if (condicion in por_condicion) por_condicion[condicion] += 1;
      }
    }
    return { total_registradas: personas.length, por_grupo_edad: por_grupo, por_condicion_vulnerabilidad: por_condicion };
  }
}
