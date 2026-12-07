import { UserCheck, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { ESQUEMA_RECURSO_HUMANO } from '@dominio/validacion/esquemas';
import { Campo } from '../../../componentes/formularios/Campo';
import { BotonEnProceso } from '../../../componentes/formularios/DialogoConfirmacion';
import { Modal } from '../../../componentes/formularios/Modal';
import type { DefinicionCampo } from '../../../componentes/formularios/tipos_formulario';
import { ModuloCrud } from '../../../componentes/tablas/ModuloCrud';
import { Insignia } from '../../../componentes/tarjetas/Insignia';
import { useSesion } from '../../../contextos/ContextoSesion';
import { useOperacion } from '../../../hooks/useOperacion';
import { servicio_recursos_humanos } from '../../../servicios/servicios';
import type { RecursoHumano } from '../../../tipos/api';
import { formatear_numero } from '../../../utilidades/formato';
import { CAMPO_EMERGENCIA_ABIERTA, OPCIONES, campo_zona } from '../../campos_comunes';

/* ------------------------------------ Equipos ------------------------------------ */

const CAMPOS_EQUIPO: DefinicionCampo[] = [
  {
    nombre: 'nombre',
    etiqueta: 'Nombre de la persona o equipo',
    tipo: 'texto',
    requerido: true,
    ancho: 'completo',
  },
  {
    nombre: 'funcion',
    etiqueta: 'Función o especialidad',
    tipo: 'seleccion',
    requerido: true,
    opciones: OPCIONES.funciones_humanas,
  },
  { nombre: 'entidad', etiqueta: 'Entidad', tipo: 'texto', requerido: true },
  { nombre: 'integrantes', etiqueta: 'Integrantes', tipo: 'entero', requerido: true, minimo: 1 },
  { nombre: 'telefono_contacto', etiqueta: 'Teléfono de contacto', tipo: 'telefono' },
  {
    nombre: 'disponibilidad',
    etiqueta: 'Disponibilidad',
    tipo: 'seleccion',
    requerido: true,
    opciones: OPCIONES.disponibilidades_humano.filter((opcion) => opcion.valor !== 'asignado'),
  },
  { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'area', ancho: 'completo' },
];

function ModalAsignarEquipo({ equipo, al_cerrar }: { equipo: RecursoHumano; al_cerrar: () => void }) {
  const { ejecutar, en_proceso, errores_campos } = useOperacion();
  const [datos, establecer] = useState<Record<string, unknown>>({ catastrofe_id: null, zona_id: null });
  const campos: DefinicionCampo[] = [CAMPO_EMERGENCIA_ABIERTA, campo_zona(true, 'Zona de destino')];
  const guardar = async () => {
    const resultado = await ejecutar(
      () =>
        servicio_recursos_humanos.asignar(equipo.id, {
          catastrofe_id: String(datos.catastrofe_id ?? ''),
          zona_id: String(datos.zona_id ?? ''),
        }),
      {
        entidades: ['recursos_humanos', 'zonas', 'emergencias'],
        mensaje_exito: (mensaje) => mensaje,
      },
    );
    if (resultado) al_cerrar();
  };
  return (
    <Modal
      abierto
      titulo={`Asignar equipo · ${equipo.nombre}`}
      al_cerrar={al_cerrar}
      pie={
        <>
          <button type="button" className="boton" onClick={al_cerrar}>
            Cancelar
          </button>
          <BotonEnProceso type="button" en_proceso={en_proceso} onClick={() => void guardar()}>
            Asignar equipo
          </BotonEnProceso>
        </>
      }
    >
      <div className="formulario_rejilla">
        {campos.map((campo) => (
          <Campo
            key={campo.nombre}
            definicion={campo}
            valor={datos[campo.nombre]}
            error={errores_campos[campo.nombre]}
            datos={datos}
            al_cambiar={(nombre, valor) => establecer((actuales) => ({ ...actuales, [nombre]: valor }))}
          />
        ))}
      </div>
    </Modal>
  );
}

export function SeccionEquipos() {
  const { puede } = useSesion();
  const { ejecutar } = useOperacion();
  const [asignar, establecer_asignar] = useState<RecursoHumano | null>(null);
  const gestiona = puede('gestionar_recursos_y_fondos');
  return (
    <>
      <ModuloCrud<RecursoHumano>
        ocultar_encabezado
        titulo="Equipos humanos"
        descripcion=""
        servicio={servicio_recursos_humanos}
        entidades={['recursos_humanos']}
        texto_busqueda="Buscar por nombre, entidad o función…"
        texto_vacio="No hay equipos registrados"
        formulario={{
          campos: CAMPOS_EQUIPO,
          esquema_creacion: ESQUEMA_RECURSO_HUMANO,
          esquema_edicion: ESQUEMA_RECURSO_HUMANO,
          titulo_nuevo: 'Registrar equipo humano',
          titulo_edicion: 'Editar equipo humano',
          texto_boton_nuevo: 'Registrar equipo',
          valores_iniciales: { disponibilidad: 'disponible', integrantes: 1 },
        }}
        mensaje_eliminar={() => 'Un equipo asignado no se elimina: primero libera su asignación.'}
        acciones_extra={(fila) =>
          !gestiona ? null : fila.disponibilidad === 'disponible' ? (
            <button
              type="button"
              className="boton boton_pequeno boton_primario"
              onClick={() => establecer_asignar(fila)}
            >
              <UserCheck size={15} aria-hidden="true" /> Asignar
            </button>
          ) : fila.disponibilidad === 'asignado' ? (
            <button
              type="button"
              className="boton boton_pequeno"
              onClick={() =>
                void ejecutar(() => servicio_recursos_humanos.liberar(fila.id), {
                  entidades: ['recursos_humanos'],
                  mensaje_exito: (mensaje) => mensaje,
                })
              }
            >
              <UserMinus size={15} aria-hidden="true" /> Liberar
            </button>
          ) : null
        }
        filtros={[
          { nombre: 'funcion', etiqueta: 'Función', tipo: 'seleccion', opciones: OPCIONES.funciones_humanas },
          {
            nombre: 'disponibilidad',
            etiqueta: 'Disponibilidad',
            tipo: 'seleccion',
            opciones: OPCIONES.disponibilidades_humano,
          },
        ]}
        columnas={[
          {
            clave: 'nombre',
            titulo: 'Equipo',
            orden: 'nombre',
            render: (fila) => (
              <>
                <span className="principal_celda">{fila.nombre}</span>
                <span className="secundario_celda">
                  {fila.entidad} · {formatear_numero(fila.integrantes)} integrante(s)
                </span>
              </>
            ),
          },
          { clave: 'funcion', titulo: 'Función', orden: 'funcion', render: (fila) => fila.funcion },
          {
            clave: 'disponibilidad',
            titulo: 'Disponibilidad',
            orden: 'disponibilidad',
            render: (fila) => <Insignia valor={fila.disponibilidad} />,
          },
        ]}
      />
      {asignar && <ModalAsignarEquipo equipo={asignar} al_cerrar={() => establecer_asignar(null)} />}
    </>
  );
}
