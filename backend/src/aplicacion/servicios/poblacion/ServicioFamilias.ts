import type { IPublicadorEventos } from '../../../dominio/contratos/servicios_externos';
import { ESQUEMA_FAMILIA } from '../../../dominio/validacion/esquemas';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';
import { exigir_misma_emergencia } from '../comun/reglas_relaciones';

/** Familias afectadas: datos de acceso restringido (RF15). */
export function crear_servicio_familias(
  repositorios: RepositoriosAplicacion,
  auditoria: IRegistroAuditoria,
  publicador: IPublicadorEventos,
): ServicioEntidad {
  return new ServicioEntidad(
    {
      entidad: 'familias',
      nombre: 'La familia',
      repositorio: repositorios.familias,
      esquema_creacion: ESQUEMA_FAMILIA,
      esquema_edicion: ESQUEMA_FAMILIA,
      permiso_lectura: 'consultar_datos_restringidos',
      permiso_escritura: 'editar_registros_operativos',
      campos_busqueda: ['nombre_referencia'],
      filtros: { catastrofe_id: 'catastrofe_id', zona_id: 'zona_id' },
      ordenes: ['nombre_referencia', 'creado_en'],
      orden_predeterminado: { campo: 'creado_en', direccion: 'desc' },
      relaciones: [
        { campo: 'catastrofe_id', repositorio: repositorios.emergencias, nombre: 'La emergencia' },
        { campo: 'zona_id', repositorio: repositorios.zonas, nombre: 'La zona' },
      ],
      dependencias_eliminacion: [
        { repositorio: repositorios.personas, campo: 'familia_id', descripcion: 'personas' },
        { repositorio: repositorios.necesidades, campo: 'familia_id', descripcion: 'necesidades' },
      ],
      roles_eventos: ['funcionario', 'administrador'],
      aplicar_reglas: async (datos, existente, contexto) => {
        await exigir_misma_emergencia(repositorios.zonas, datos.zona_id, datos.catastrofe_id, 'zona_id', 'La zona');
        return existente ? datos : { ...datos, registrado_por: contexto.usuario.id };
      },
    },
    auditoria,
    publicador,
  );
}
