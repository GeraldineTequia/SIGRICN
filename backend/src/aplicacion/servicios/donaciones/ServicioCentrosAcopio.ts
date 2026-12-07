import type { IPublicadorEventos } from '../../../dominio/contratos/servicios_externos';
import { tiene_permiso } from '../../../dominio/reglas/permisos';
import { ESQUEMA_CENTRO_DONACION } from '../../../dominio/validacion/esquemas';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';

export function crear_servicio_centros(
  repositorios: RepositoriosAplicacion,
  auditoria: IRegistroAuditoria,
  publicador: IPublicadorEventos,
): ServicioEntidad {
  return new ServicioEntidad(
    {
      entidad: 'centros',
      nombre: 'El centro de donación',
      repositorio: repositorios.centros,
      esquema_creacion: ESQUEMA_CENTRO_DONACION,
      esquema_edicion: ESQUEMA_CENTRO_DONACION,
      permiso_lectura: 'consultar_informacion_operativa',
      // HU-034: sólo el administrador registra centros de acopio y los activa o desactiva.
      permiso_escritura: 'gestionar_centros_acopio',
      // HU-035: quien no administra centros sólo ve los activos.
      condiciones_lectura: (contexto) =>
        tiene_permiso(contexto.usuario.rol, 'gestionar_centros_acopio') ? [] : [{ campo: 'estado', operador: 'igual', valor: 'activo' }],
      campos_busqueda: ['nombre', 'direccion', 'barrio', 'municipio'],
      filtros: { departamento: 'departamento', municipio: 'municipio', estado: 'estado' },
      ordenes: ['nombre', 'municipio', 'estado'],
      orden_predeterminado: { campo: 'nombre', direccion: 'asc' },
      campos_direccion: { direccion: 'direccion' },
      dependencias_eliminacion: [{ repositorio: repositorios.donaciones, campo: 'centro_donacion_id', descripcion: 'donaciones' }],
    },
    auditoria,
    publicador,
  );
}
