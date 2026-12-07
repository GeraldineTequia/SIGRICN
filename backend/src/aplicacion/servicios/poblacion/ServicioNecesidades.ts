import type { IPublicadorEventos } from '../../../dominio/contratos/servicios_externos';
import { ErrorConflicto, ErrorValidacion } from '../../../dominio/errores';
import { estado_por_avance } from '../../../dominio/reglas/recursos_y_fondos';
import { ESQUEMA_NECESIDAD } from '../../../dominio/validacion/esquemas';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';
import { exigir_misma_emergencia } from '../comun/reglas_relaciones';

/** Necesidades de zona, familia o persona (RF16), siempre vinculadas a su emergencia. */
export function crear_servicio_necesidades(
  repositorios: RepositoriosAplicacion,
  auditoria: IRegistroAuditoria,
  publicador: IPublicadorEventos,
  generar_alerta_critica: (necesidad: Record<string, unknown> & { id: string }, responsable: string) => Promise<void>,
  /** HU-051: comprueba si el inventario alcanza para las necesidades pendientes. */
  verificar_cobertura: (necesidad: Record<string, unknown> & { id: string }, responsable: string) => Promise<void> = async () => undefined,
): ServicioEntidad {
  return new ServicioEntidad(
    {
      entidad: 'necesidades',
      nombre: 'La necesidad',
      repositorio: repositorios.necesidades,
      esquema_creacion: ESQUEMA_NECESIDAD,
      esquema_edicion: ESQUEMA_NECESIDAD,
      permiso_lectura: 'consultar_informacion_operativa',
      permiso_escritura: 'editar_registros_operativos',
      campos_busqueda: ['tipo', 'descripcion', 'responsable'],
      filtros: {
        catastrofe_id: 'catastrofe_id',
        zona_id: 'zona_id',
        ambito: 'ambito',
        tipo: 'tipo',
        prioridad: 'prioridad',
        estado: 'estado',
      },
      ordenes: ['prioridad', 'estado', 'cantidad_requerida', 'creado_en'],
      orden_predeterminado: { campo: 'creado_en', direccion: 'desc' },
      // Las necesidades de personas o familias no exponen a qué persona o familia pertenecen al rol usuario.
      campos_restringidos: ['familia_id', 'persona_id', 'registrado_por'],
      relaciones: [{ campo: 'catastrofe_id', repositorio: repositorios.emergencias, nombre: 'La emergencia' }],
      aplicar_reglas: async (datos, existente, contexto) => {
        const ambito = datos.ambito;
        const errores: Record<string, string> = {};
        if (ambito === 'zona' && !datos.zona_id) errores.zona_id = 'Selecciona la zona de la necesidad.';
        if (ambito === 'familia' && !datos.familia_id) errores.familia_id = 'Selecciona la familia de la necesidad.';
        if (ambito === 'persona' && !datos.persona_id) errores.persona_id = 'Selecciona la persona de la necesidad.';
        if (Object.keys(errores).length > 0) throw new ErrorValidacion(errores);
        if (ambito !== 'familia') datos.familia_id = null;
        if (ambito !== 'persona') datos.persona_id = null;
        // La zona se deriva de la familia o persona para mantener una sola fuente de verdad.
        const familia = await exigir_misma_emergencia(repositorios.familias, datos.familia_id, datos.catastrofe_id, 'familia_id', 'La familia');
        const persona = await exigir_misma_emergencia(repositorios.personas, datos.persona_id, datos.catastrofe_id, 'persona_id', 'La persona');
        if (familia) datos.zona_id = familia.zona_id;
        if (persona) datos.zona_id = persona.zona_id;
        const zona = await exigir_misma_emergencia(repositorios.zonas, datos.zona_id, datos.catastrofe_id, 'zona_id', 'La zona');
        if (zona) datos.zona_id = zona.id;
        if (datos.cantidad_recibida === undefined || datos.cantidad_recibida === null) datos.cantidad_recibida = 0;
        // HU-029: el estado lo decide el avance (pendiente → en proceso → cubierta), no el formulario.
        datos.estado = estado_por_avance(Number(datos.cantidad_requerida), Number(datos.cantidad_recibida));
        // Evita duplicados: misma emergencia, mismo destinatario y mismo tipo mientras no esté atendida.
        if (datos.estado !== 'atendida') {
          const condiciones = [
            { campo: 'catastrofe_id', operador: 'igual' as const, valor: datos.catastrofe_id },
            { campo: 'tipo', operador: 'igual' as const, valor: datos.tipo },
            { campo: 'estado', operador: 'en' as const, valor: ['pendiente', 'en_proceso'] },
            { campo: 'ambito', operador: 'igual' as const, valor: ambito },
          ];
          const destino = ambito === 'zona' ? 'zona_id' : ambito === 'familia' ? 'familia_id' : 'persona_id';
          condiciones.push({ campo: destino, operador: 'igual', valor: datos[destino] });
          const duplicada = await repositorios.necesidades.buscar_uno(condiciones);
          if (duplicada && duplicada.id !== existente?.id) {
            // HU-028 escenario 3: se devuelve la necesidad existente para que la interfaz ofrezca actualizarla.
            throw new ErrorConflicto('Esta necesidad ya está registrada. Puedes actualizar la existente en lugar de crear otra.', {
              necesidad_existente: duplicada.id,
            });
          }
        }
        return existente ? datos : { ...datos, registrado_por: contexto.usuario.id };
      },
      enriquecer: (registro) => {
        const requerida = Number(registro.cantidad_requerida ?? 0);
        const recibida = Number(registro.cantidad_recibida ?? 0);
        return { ...registro, porcentaje_cubierto: requerida > 0 ? Math.min(100, Math.round((recibida / requerida) * 100)) : 0 };
      },
      despues_de_guardar: async (registro, _accion, contexto) => {
        const responsable = `${contexto.usuario.nombre} ${contexto.usuario.apellido}`;
        if (registro.prioridad === 'critica' && registro.estado !== 'atendida') {
          await generar_alerta_critica(registro, responsable);
        }
        if (registro.estado !== 'atendida') await verificar_cobertura(registro, responsable);
      },
    },
    auditoria,
    publicador,
  );
}
