import type { Registro } from '../../../dominio/contratos/repositorio';
import { obtener_etiqueta } from '../../../dominio/reglas/catalogos';
import { catalogos_vigentes } from '../../../dominio/reglas/catalogos_dinamicos';
import { calcular_disponibilidad } from '../../../dominio/reglas/recursos_y_fondos';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import { ROLES_OPERATIVOS, type IGeneradorAlertas } from '../../puertos/alertas';

function fecha_hoy(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Comprobación compartida: alerta si un recurso queda por debajo de su mínimo o agotado (RF22).
 * La clave de deduplicación incluye el día para no repetir la misma alerta en cada movimiento.
 */
export async function alertar_si_insuficiente(alertas: IGeneradorAlertas, recurso: Registro, responsable: string): Promise<void> {
  const disponibilidad = calcular_disponibilidad(Number(recurso.cantidad_disponible ?? 0), recurso.cantidad_minima as number | null);
  if (disponibilidad === 'disponible') return;
  await alertas.generar({
    tipo: 'recurso_insuficiente',
    severidad: disponibilidad === 'agotado' ? 'critica' : 'alta',
    titulo: `${obtener_etiqueta(disponibilidad)}: ${recurso.descripcion}`,
    mensaje: `Quedan ${recurso.cantidad_disponible} ${recurso.unidad} en ${recurso.ubicacion_almacen} (mínimo operativo: ${recurso.cantidad_minima ?? 0}).`,
    entidad: 'recursos',
    entidad_id: recurso.id,
    roles_destinatarios: ROLES_OPERATIVOS,
    responsable,
    clave_deduplicacion: `recurso_insuficiente:${recurso.id}:${disponibilidad}:${fecha_hoy()}`,
  });
}

/**
 * HU-051 escenario 1: alerta de recursos insuficientes cuando lo disponible no alcanza para las
 * necesidades pendientes. Tipos de necesidad y de recurso se relacionan por la categoría (ícono) del
 * catálogo, la misma relación que usa la vista de apoyo a la asignación (HU-040). Cuenta los recursos
 * activos de la emergencia y los que no están reservados para ninguna emergencia.
 */
export async function alertar_si_recursos_no_alcanzan(
  repositorios: Pick<RepositoriosAplicacion, 'necesidades' | 'recursos'>,
  alertas: IGeneradorAlertas,
  necesidad: Registro,
  responsable: string,
): Promise<void> {
  const catastrofe_id = necesidad.catastrofe_id ? String(necesidad.catastrofe_id) : null;
  const categoria = catalogos_vigentes.buscar('tipos_necesidad', String(necesidad.tipo ?? ''))?.icono;
  if (!catastrofe_id || !categoria || categoria === 'general') return;
  const de_la_categoria = (tipo: 'tipos_necesidad' | 'tipos_recurso_material') =>
    catalogos_vigentes.elementos(tipo).filter((elemento) => elemento.icono === categoria).map((elemento) => elemento.valor);
  const tipos_recurso = de_la_categoria('tipos_recurso_material');
  // Necesidades sin recurso material equivalente (p. ej. apoyo psicosocial) no se comparan con el inventario.
  if (tipos_recurso.length === 0) return;
  const [necesidades, recursos] = await Promise.all([
    repositorios.necesidades.listar_todos(
      [
        { campo: 'catastrofe_id', operador: 'igual', valor: catastrofe_id },
        { campo: 'tipo', operador: 'en', valor: de_la_categoria('tipos_necesidad') },
        { campo: 'estado', operador: 'en', valor: ['pendiente', 'en_proceso'] },
      ],
      1000,
    ),
    repositorios.recursos.listar_todos(
      [
        { campo: 'tipo', operador: 'en', valor: tipos_recurso },
        { campo: 'estado', operador: 'igual', valor: 'activo' },
        { campo: 'catastrofe_id', operador: 'en', valor: [catastrofe_id, null] },
      ],
      1000,
    ),
  ]);
  const pendiente = necesidades.reduce((total, actual) => total + Math.max(0, Number(actual.cantidad_requerida ?? 0) - Number(actual.cantidad_recibida ?? 0)), 0);
  const disponible = recursos.reduce((total, actual) => total + Number(actual.cantidad_disponible ?? 0), 0);
  if (pendiente <= disponible) return;
  await alertas.generar({
    tipo: 'recurso_insuficiente',
    severidad: disponible === 0 ? 'critica' : 'alta',
    titulo: `Recursos insuficientes: ${obtener_etiqueta(String(necesidad.tipo))}`,
    mensaje: `Las necesidades pendientes de esta categoría suman ${pendiente} unidades y el inventario disponible (${tipos_recurso.join(', ')}) es de ${disponible}. Faltan ${pendiente - disponible}.`,
    entidad: 'necesidades',
    entidad_id: necesidad.id,
    roles_destinatarios: ROLES_OPERATIVOS,
    responsable,
    clave_deduplicacion: `recursos_no_alcanzan:${catastrofe_id}:${categoria}:${fecha_hoy()}`,
  });
}
