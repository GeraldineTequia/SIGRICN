import { ESQUEMA_PERSONA, ESQUEMA_POBLACION } from '@dominio/validacion/esquemas';
import { validar_estadistica_poblacion, type EstadisticaPoblacion } from '@dominio/reglas/poblacion';
import { EncabezadoPagina, useTituloPagina } from '../../componentes/navegacion/DisenoPrincipal';
import { ListaDetalle, ModuloCrud } from '../../componentes/tablas/ModuloCrud';
import type { DefinicionCampo } from '../../componentes/formularios/tipos_formulario';
import { AvisoEnLinea } from '../../componentes/tarjetas/Estados';
import { Insignia } from '../../componentes/tarjetas/Insignia';
import { useSesion } from '../../contextos/ContextoSesion';
import { useParametrosUrl } from '../../hooks/useParametrosUrl';
import { servicio_personas, servicio_poblacion } from '../../servicios/servicios';
import type { RegistroBase } from '../../tipos/api';
import { formatear_numero, identificador_corto, obtener_etiqueta } from '../../utilidades/formato';
import { CAMPO_EMERGENCIA, CAMPO_FAMILIA, campo_zona, OPCIONES } from '../campos_comunes';
import { CAMPOS_POBLACION } from '../zonas/definicion_zonas';

const DETALLE_POBLACION: ReadonlyArray<[string, keyof RegistroBase]> = [
  ['Personas afectadas', 'personas_afectadas'],
  ['Familias afectadas', 'familias_afectadas'],
  ['Niños y niñas', 'ninos'],
  ['Adolescentes', 'adolescentes'],
  ['Adultos', 'adultos'],
  ['Adultos mayores', 'adultos_mayores'],
  ['Personas con discapacidad', 'personas_discapacidad'],
  ['Personas heridas', 'personas_heridas'],
  ['Personas fallecidas', 'personas_fallecidas'],
  ['Personas desaparecidas', 'personas_desaparecidas'],
  ['Personas evacuadas', 'personas_evacuadas'],
  ['Personas albergadas', 'personas_albergadas'],
  ['Personas pendientes de atención', 'personas_pendientes_atencion'],
];

function DetallePoblacion({ fila }: { fila: RegistroBase }) {
  return (
    <section className="tarjeta">
      <div className="tarjeta_encabezado">
        <div>
          <h2>Registro general de población</h2>
          <p className="texto_suave">Información consolidada para una emergencia y una zona.</p>
        </div>
      </div>
      <ListaDetalle
        elementos={[
          { etiqueta: 'Emergencia', valor: identificador_corto(String(fila.catastrofe_id), 'EM') },
          { etiqueta: 'Zona', valor: identificador_corto(String(fila.zona_id), 'ZN') },
          ...DETALLE_POBLACION.map(([etiqueta, campo]) => ({
            etiqueta,
            valor: formatear_numero(fila[campo]),
          })),
        ]}
      />
    </section>
  );
}

/** HU-025: si la persona no tiene edad, el grupo se muestra como "Pendiente de clasificación". */
function etiqueta_grupo_edad(grupo: unknown): string {
  const valor = String(grupo ?? 'pendiente');
  return valor === 'pendiente' ? 'Pendiente de clasificación' : obtener_etiqueta(valor);
}

const CAMPOS_PERSONA: DefinicionCampo[] = [
  CAMPO_EMERGENCIA,
  campo_zona(true),
  CAMPO_FAMILIA,
  { nombre: 'nombres', etiqueta: 'Nombres', tipo: 'texto', requerido: true },
  { nombre: 'apellidos', etiqueta: 'Apellidos', tipo: 'texto' },
  { nombre: 'documento', etiqueta: 'Documento de identidad', tipo: 'texto', ayuda: 'Se guarda cifrado.' },
  { nombre: 'fecha_nacimiento', etiqueta: 'Fecha de nacimiento', tipo: 'fecha' },
  {
    nombre: 'edad',
    etiqueta: 'Edad',
    tipo: 'entero',
    minimo: 0,
    maximo: 130,
    ayuda: 'El grupo de edad se asigna solo. Sin edad ni fecha, la persona queda "Pendiente de clasificación".',
  },
  { nombre: 'condiciones_vulnerabilidad', etiqueta: 'Condiciones de vulnerabilidad', tipo: 'casillas', opciones: OPCIONES.vulnerabilidades, ancho: 'completo' },
  { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'area', ancho: 'completo', ayuda: 'Se guardan cifradas.' },
];

/** HU-025 y HU-027: personas afectadas, su grupo de edad y su vulnerabilidad. Datos restringidos. */
function ListadoPersonasIndividuales() {
  return (
    <ModuloCrud<RegistroBase>
      ocultar_encabezado
      titulo="Personas afectadas"
      descripcion=""
      servicio={servicio_personas}
      entidades={['personas']}
      texto_busqueda="Buscar por nombre o apellido…"
      texto_vacio={(filtros) => (filtros.condicion_vulnerabilidad || filtros.grupo_edad || filtros.zona_id ? 'No hay personas que cumplan los filtros' : 'No hay personas registradas')}
      filtros={[
        { nombre: 'grupo_edad', etiqueta: 'Grupo de edad', tipo: 'seleccion', opciones: OPCIONES.grupos_edad.map((opcion) => ({ ...opcion, etiqueta: etiqueta_grupo_edad(opcion.valor) })) },
        { nombre: 'condicion_vulnerabilidad', etiqueta: 'Vulnerabilidad', tipo: 'seleccion', opciones: OPCIONES.vulnerabilidades },
      ]}
      formulario={{
        campos: CAMPOS_PERSONA,
        esquema_creacion: ESQUEMA_PERSONA,
        esquema_edicion: ESQUEMA_PERSONA,
        titulo_nuevo: 'Registrar persona afectada',
        titulo_edicion: 'Editar persona afectada',
        texto_boton_nuevo: 'Registrar persona',
      }}
      detalle={(fila) => (
        <ListaDetalle
          elementos={[
            { etiqueta: 'Nombre', valor: `${String(fila.nombres ?? '')} ${String(fila.apellidos ?? '')}`.trim() },
            { etiqueta: 'Documento', valor: String(fila.documento ?? '') || 'No registrado' },
            { etiqueta: 'Edad', valor: fila.edad === null || fila.edad === undefined ? 'No registrada' : `${String(fila.edad)} años` },
            { etiqueta: 'Grupo de edad', valor: etiqueta_grupo_edad(fila.grupo_edad) },
            {
              etiqueta: 'Vulnerabilidad',
              valor: ((fila.condiciones_vulnerabilidad as string[] | null) ?? []).map(obtener_etiqueta).join(', ') || 'Ninguna registrada',
            },
            { etiqueta: 'Zona', valor: identificador_corto(String(fila.zona_id), 'ZN') },
            { etiqueta: 'Observaciones', valor: String(fila.observaciones ?? '') || '—' },
          ]}
        />
      )}
      columnas={[
        {
          clave: 'nombre',
          titulo: 'Persona',
          orden: 'apellidos',
          render: (fila) => <span className="principal_celda">{`${String(fila.nombres ?? '')} ${String(fila.apellidos ?? '')}`.trim()}</span>,
        },
        { clave: 'edad', titulo: 'Edad', orden: 'edad', alineacion: 'derecha', render: (fila) => (fila.edad === null || fila.edad === undefined ? '—' : String(fila.edad)) },
        { clave: 'grupo', titulo: 'Grupo de edad', render: (fila) => <Insignia valor={String(fila.grupo_edad ?? 'pendiente')} texto={etiqueta_grupo_edad(fila.grupo_edad)} /> },
        {
          clave: 'vulnerabilidad',
          titulo: 'Vulnerabilidad',
          render: (fila) => ((fila.condiciones_vulnerabilidad as string[] | null) ?? []).map(obtener_etiqueta).join(', ') || '—',
        },
        { clave: 'zona', titulo: 'Zona', render: (fila) => <span className="identificador">{identificador_corto(String(fila.zona_id), 'ZN')}</span> },
      ]}
    />
  );
}

/**
 * Población afectada: estadística agregada por emergencia y zona (HU-024) y, para quien tiene
 * permiso sobre datos restringidos, el registro individual de personas (HU-025, HU-027).
 */
export function PaginaPersonas() {
  useTituloPagina('Población afectada', 'Gestión de crisis');
  const { puede } = useSesion();
  const [valores, establecer] = useParametrosUrl();
  const ve_personas = puede('consultar_datos_restringidos');
  const pestana = ve_personas && valores.pestana === 'personas' ? 'personas' : 'totales';

  return (
    <>
      <EncabezadoPagina
        titulo="Población afectada"
        descripcion="Totales por emergencia y zona y, con permiso, el registro individual de personas."
        migas={[{ texto: 'Gestión de crisis' }, { texto: 'Población afectada' }]}
      />

      {ve_personas && (
        <div className="pestanas" role="tablist" aria-label="Secciones">
          {[
            ['totales', 'Totales por zona'],
            ['personas', 'Personas y vulnerabilidad'],
          ].map(([clave, texto]) => (
            <button key={clave} type="button" role="tab" className="pestana" aria-selected={pestana === clave} onClick={() => establecer({ pestana: clave })}>
              {texto}
            </button>
          ))}
        </div>
      )}

      {pestana === 'personas' ? (
        <>
          <AvisoEnLinea tono="primario" titulo="Datos restringidos">
            <p>El documento, las condiciones de vulnerabilidad y las observaciones se guardan cifrados. Sólo funcionarios y administradores pueden verlos.</p>
          </AvisoEnLinea>
          <div style={{ height: 14 }} />
          <ListadoPersonasIndividuales />
        </>
      ) : (
        <ListadoTotales />
      )}
    </>
  );
}

function ListadoTotales() {
  return (
    <>
      <AvisoEnLinea tono="primario" titulo="Registro general">
        <p>
          Cada registro corresponde a una emergencia y una zona. Toda la información de población se guarda junta
          en <strong>Poblacion_afectada</strong>, exactamente con sus cantidades de personas, familias y categorías de afectación.
        </p>
      </AvisoEnLinea>
      <div style={{ height: 14 }} />
      <ModuloCrud<RegistroBase>
        ocultar_encabezado
        titulo="Población afectada"
        descripcion=""
        servicio={servicio_poblacion}
        entidades={['poblacion']}
        filtros={[]}
        texto_busqueda="Buscar por registro…"
        orden_inicial="-personas_afectadas"
        formulario={{
          campos: CAMPOS_POBLACION,
          esquema_creacion: ESQUEMA_POBLACION,
          esquema_edicion: ESQUEMA_POBLACION,
          titulo_nuevo: 'Registrar población afectada',
          titulo_edicion: 'Editar población afectada',
          texto_boton_nuevo: 'Registrar población',
          reglas_extra: (envio) => validar_estadistica_poblacion(envio as EstadisticaPoblacion),
        }}
        detalle={(fila) => <DetallePoblacion fila={fila} />}
        columnas={[
          {
            clave: 'emergencia',
            titulo: 'Emergencia',
            render: (fila) => <span className="identificador">{identificador_corto(String(fila.catastrofe_id), 'EM')}</span>,
          },
          {
            clave: 'zona',
            titulo: 'Zona',
            render: (fila) => <span className="identificador">{identificador_corto(String(fila.zona_id), 'ZN')}</span>,
          },
          {
            clave: 'personas_afectadas',
            titulo: 'Población afectada',
            orden: 'personas_afectadas',
            alineacion: 'derecha',
            render: (fila) => formatear_numero(fila.personas_afectadas),
          },
          {
            clave: 'familias_afectadas',
            titulo: 'Familias afectadas',
            alineacion: 'derecha',
            render: (fila) => formatear_numero(fila.familias_afectadas),
          },
          {
            clave: 'pendientes',
            titulo: 'Pendientes de atención',
            alineacion: 'derecha',
            render: (fila) => formatear_numero(fila.personas_pendientes_atencion),
          },
        ]}
      />
    </>
  );
}
