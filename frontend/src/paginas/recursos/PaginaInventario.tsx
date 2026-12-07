import { EncabezadoPagina, useTituloPagina } from '../../componentes/navegacion/DisenoPrincipal';
import { useParametrosUrl } from '../../hooks/useParametrosUrl';
import { SeccionAsignaciones } from './inventario/SeccionAsignaciones';
import { SeccionEquipos } from './inventario/SeccionEquipos';
import { SeccionPlanificacion } from './inventario/SeccionPlanificacion';
import { SeccionRecursos } from './inventario/SeccionRecursos';

/* ------------------------------------- Página ------------------------------------- */

const PESTANAS = [
  ['recursos', 'Recursos materiales'],
  ['asignaciones', 'Asignaciones'],
  ['planificacion', 'Planificar asignación'],
  ['equipos', 'Equipos humanos'],
] as const;

/** Inventario de recursos materiales, asignación y distribución, y equipos humanos (EP-09, EP-10). */
export function PaginaInventario() {
  useTituloPagina('Inventario y asignaciones', 'Recursos y logística');
  const [valores, establecer] = useParametrosUrl();
  const pestana = PESTANAS.some(([clave]) => clave === valores.pestana) ? valores.pestana : 'recursos';
  return (
    <>
      <EncabezadoPagina
        titulo="Inventario y asignaciones"
        descripcion="Recursos materiales, su asignación a las zonas y los equipos humanos disponibles."
        migas={[{ texto: 'Recursos y logística' }, { texto: 'Inventario' }]}
      />
      <div className="pestanas" role="tablist" aria-label="Secciones">
        {PESTANAS.map(([clave, texto]) => (
          <button
            key={clave}
            type="button"
            role="tab"
            className="pestana"
            aria-selected={pestana === clave}
            onClick={() => establecer({ pestana: clave })}
          >
            {texto}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {pestana === 'recursos' && <SeccionRecursos />}
        {pestana === 'asignaciones' && <SeccionAsignaciones />}
        {pestana === 'planificacion' && <SeccionPlanificacion />}
        {pestana === 'equipos' && <SeccionEquipos />}
      </div>
    </>
  );
}
