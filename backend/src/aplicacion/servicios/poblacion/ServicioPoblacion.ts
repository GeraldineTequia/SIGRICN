import type { IPublicadorEventos } from '../../../dominio/contratos/servicios_externos';
import { ErrorConflicto, ErrorValidacion } from '../../../dominio/errores';
import { validar_estadistica_poblacion, type EstadisticaPoblacion } from '../../../dominio/reglas/poblacion';
import { ESQUEMA_POBLACION } from '../../../dominio/validacion/esquemas';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';
import { exigir_misma_emergencia } from '../comun/reglas_relaciones';

/** Estadísticas agregadas de población (consulta para todos los roles). */
export function crear_servicio_poblacion(
  repositorios: RepositoriosAplicacion,
  auditoria: IRegistroAuditoria,
  publicador: IPublicadorEventos,
): ServicioEntidad {
  return new ServicioEntidad(
    {
      entidad: 'poblacion',
      nombre: 'El registro de población',
      repositorio: repositorios.poblacion,
      esquema_creacion: ESQUEMA_POBLACION,
      esquema_edicion: ESQUEMA_POBLACION,
      permiso_lectura: 'consultar_informacion_operativa',
      permiso_escritura: 'editar_registros_operativos',
      campos_busqueda: [],
      filtros: { catastrofe_id: 'catastrofe_id', zona_id: 'zona_id' },
      ordenes: ['personas_afectadas', 'creado_en'],
      orden_predeterminado: { campo: 'personas_afectadas', direccion: 'desc' },
      campos_restringidos: ['registrado_por'],
      relaciones: [
        { campo: 'catastrofe_id', repositorio: repositorios.emergencias, nombre: 'La emergencia' },
        { campo: 'zona_id', repositorio: repositorios.zonas, nombre: 'La zona' },
      ],
      aplicar_reglas: async (datos, existente, contexto) => {
        const errores = validar_estadistica_poblacion(datos as EstadisticaPoblacion);
        if (Object.keys(errores).length > 0) throw new ErrorValidacion(errores);
        await exigir_misma_emergencia(repositorios.zonas, datos.zona_id, datos.catastrofe_id, 'zona_id', 'La zona');
        // Un registro por pareja emergencia–zona: evita contar dos veces a las mismas personas.
        const duplicado = await repositorios.poblacion.buscar_uno([
          { campo: 'catastrofe_id', operador: 'igual', valor: datos.catastrofe_id },
          { campo: 'zona_id', operador: 'igual', valor: datos.zona_id },
        ]);
        if (duplicado && duplicado.id !== existente?.id) {
          throw new ErrorConflicto('Ya existe un registro de población para esta zona y emergencia. Actualiza ese registro.');
        }
        return existente ? datos : { ...datos, registrado_por: contexto.usuario.id };
      },
    },
    auditoria,
    publicador,
  );
}
