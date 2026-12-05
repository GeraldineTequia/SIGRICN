import { Eye, EyeOff, Lock, Save } from 'lucide-react';
import { useState } from 'react';
import { ICONOS_CATALOGO, TIPOS_CATALOGO, es_tipo_catalogo, type TipoCatalogo } from '@dominio/reglas/catalogos_dinamicos';
import {
  ESQUEMA_ARTICULO_AYUDA,
  ESQUEMA_CONFIGURACION_SISTEMA,
  ESQUEMA_ELEMENTO_CATALOGO_CREACION,
  ESQUEMA_ELEMENTO_CATALOGO_EDICION,
} from '@dominio/validacion/esquemas';
import { validar_datos } from '@dominio/validacion/validador';
import { CamposFormulario, ResumenErrores } from '../componentes/formularios/CamposFormulario';
import { BotonEnProceso } from '../componentes/formularios/DialogoConfirmacion';
import type { DefinicionCampo } from '../componentes/formularios/tipos_formulario';
import { EncabezadoPagina, RequierePermiso, useTituloPagina } from '../componentes/navegacion/DisenoPrincipal';
import { ModuloCrud } from '../componentes/tablas/ModuloCrud';
import { IconoCatalogo, NOMBRES_ICONOS } from '../componentes/tarjetas/IconoCatalogo';
import { Insignia } from '../componentes/tarjetas/Insignia';
import { useDatosSistema } from '../contextos/ContextoDatosSistema';
import { useOperacion } from '../hooks/useOperacion';
import { useParametrosUrl } from '../hooks/useParametrosUrl';
import { servicio_articulos_ayuda, servicio_configuracion, servicio_elementos_catalogo } from '../servicios/servicios';
import type { ArticuloAyuda, ConfiguracionSistema, ElementoCatalogoApi } from '../tipos/api';
import { formatear_fecha } from '../utilidades/formato';
import { nombre_idioma } from '../utilidades/configuracion_regional';

const OPCIONES_ICONO = ICONOS_CATALOGO.map((icono) => ({ valor: icono, etiqueta: NOMBRES_ICONOS[icono] ?? icono }));

/* ------------------------------- Catálogos ------------------------------- */

function SeccionCatalogos({ tipo, al_cambiar_tipo }: { tipo: TipoCatalogo; al_cambiar_tipo: (tipo: TipoCatalogo) => void }) {
  const { nombres_catalogos } = useDatosSistema();
  const { ejecutar } = useOperacion();
  const opciones_tipo = TIPOS_CATALOGO.map((clave) => ({ valor: clave, etiqueta: nombres_catalogos[clave] ?? clave }));
  const campos: DefinicionCampo[] = [
    { nombre: 'tipo', etiqueta: 'Catálogo', tipo: 'seleccion', requerido: true, opciones: opciones_tipo, solo_creacion: true },
    {
      nombre: 'valor',
      etiqueta: 'Valor',
      tipo: 'texto',
      requerido: true,
      solo_creacion: true,
      ayuda: 'Es el dato que se guarda en los registros. No se puede cambiar después; la etiqueta sí.',
    },
    { nombre: 'etiqueta', etiqueta: 'Etiqueta visible', tipo: 'texto', requerido: true },
    { nombre: 'orden', etiqueta: 'Orden', tipo: 'entero', minimo: 0, ayuda: 'Menor número = aparece primero. Si lo dejas vacío, va al final.' },
    { nombre: 'icono', etiqueta: 'Icono', tipo: 'seleccion', opciones: OPCIONES_ICONO, ayuda: 'Se muestra en el dashboard y agrupa categorías: un tipo de necesidad y un tipo de recurso con el mismo ícono se relacionan al planificar asignaciones (p. ej. «Agua potable» y «Agua»).' },
  ];

  // Avisar el cambio de "catalogos" refresca la tabla y los catálogos vigentes de toda la interfaz.
  const cambiar_activo = (fila: ElementoCatalogoApi) =>
    ejecutar(() => servicio_elementos_catalogo.actualizar(fila.id, { activo: !fila.activo }), {
      entidades: ['catalogos'],
      mensaje_exito: () => (fila.activo ? `«${fila.etiqueta}» ya no se ofrece en registros nuevos.` : `«${fila.etiqueta}» vuelve a estar disponible.`),
    });

  return (
    <>
      <div className="fila" style={{ marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <label htmlFor="catalogo-actual">
          <strong>Catálogo</strong>
        </label>
        <select id="catalogo-actual" className="control" style={{ width: 'auto', minWidth: 280 }} value={tipo} onChange={(evento) => al_cambiar_tipo(evento.target.value as TipoCatalogo)}>
          {opciones_tipo.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.etiqueta}
            </option>
          ))}
        </select>
      </div>
      <ModuloCrud<ElementoCatalogoApi>
        key={tipo}
        ocultar_encabezado
        titulo={nombres_catalogos[tipo] ?? 'Catálogo'}
        descripcion=""
        servicio={servicio_elementos_catalogo}
        entidades={['catalogos']}
        parametros_fijos={{ tipo }}
        orden_inicial="orden"
        texto_busqueda="Buscar por valor o etiqueta…"
        filtros={[]}
        formulario={{
          campos,
          esquema_creacion: ESQUEMA_ELEMENTO_CATALOGO_CREACION,
          esquema_edicion: ESQUEMA_ELEMENTO_CATALOGO_EDICION,
          titulo_nuevo: 'Agregar elemento al catálogo',
          titulo_edicion: 'Editar elemento del catálogo',
          texto_boton_nuevo: 'Agregar elemento',
          valores_iniciales: { tipo },
        }}
        mensaje_eliminar={(fila) =>
          `Se eliminará «${fila.etiqueta}» de la base de datos. Si algún registro lo usa, la eliminación se bloqueará: en ese caso desactívalo.`
        }
        acciones_extra={(fila) =>
          fila.protegido ? null : (
            <button type="button" className="boton boton_pequeno" onClick={() => void cambiar_activo(fila)}>
              {fila.activo ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />} {fila.activo ? 'Desactivar' : 'Activar'}
            </button>
          )
        }
        columnas={[
          { clave: 'orden', titulo: 'Orden', orden: 'orden', alineacion: 'derecha', render: (fila) => fila.orden },
          {
            clave: 'etiqueta',
            titulo: 'Elemento',
            orden: 'etiqueta',
            render: (fila) => (
              <>
                <span className="principal_celda fila" style={{ gap: 6 }}>
                  {fila.icono && <IconoCatalogo tipo={fila.tipo} valor={fila.valor} />}
                  {fila.etiqueta}
                </span>
                <span className="secundario_celda">Valor guardado: {fila.valor}</span>
              </>
            ),
          },
          {
            clave: 'estado',
            titulo: 'Estado',
            render: (fila) => (
              <span className="fila" style={{ gap: 6 }}>
                <Insignia valor={fila.activo ? 'activo' : 'inactivo'} />
                {fila.protegido && <Insignia tono="neutro" texto="Protegido" sin_icono />}
              </span>
            ),
          },
        ]}
        encabezado_extra={
          <p className="texto_suave" style={{ marginBottom: 12 }}>
            <Lock size={14} aria-hidden="true" style={{ display: 'inline', marginRight: 4 }} />
            Los elementos protegidos sostienen reglas del sistema (p. ej. «Terremoto» y la regla de magnitud): se puede cambiar su etiqueta, pero no
            desactivarlos ni eliminarlos. Los desactivados dejan de ofrecerse en formularios nuevos, pero los registros que ya los usan siguen siendo válidos.
          </p>
        }
      />
    </>
  );
}

/* --------------------------- Artículos de ayuda --------------------------- */

const CAMPOS_ARTICULO: DefinicionCampo[] = [
  { nombre: 'titulo', etiqueta: 'Título', tipo: 'texto', requerido: true, ancho: 'completo' },
  { nombre: 'contenido', etiqueta: 'Contenido', tipo: 'area', requerido: true, ancho: 'completo' },
  { nombre: 'orden', etiqueta: 'Orden', tipo: 'entero', minimo: 0, ayuda: 'Menor número = aparece primero. Si lo dejas vacío, va al final.' },
];

function SeccionArticulos() {
  const { ejecutar } = useOperacion();
  const cambiar_publicacion = (fila: ArticuloAyuda) =>
    ejecutar(() => servicio_articulos_ayuda.actualizar(fila.id, { activo: !fila.activo }), {
      entidades: ['articulos_ayuda'],
      mensaje_exito: () => (fila.activo ? 'El artículo dejó de mostrarse en la ayuda.' : 'El artículo se publicó en la ayuda.'),
    });
  return (
    <ModuloCrud<ArticuloAyuda>
      ocultar_encabezado
      titulo="Artículos de ayuda"
      descripcion=""
      servicio={servicio_articulos_ayuda}
      entidades={['articulos_ayuda']}
      orden_inicial="orden"
      texto_busqueda="Buscar en títulos y contenido…"
      filtros={[]}
      formulario={{
        campos: CAMPOS_ARTICULO,
        esquema_creacion: ESQUEMA_ARTICULO_AYUDA,
        esquema_edicion: ESQUEMA_ARTICULO_AYUDA,
        titulo_nuevo: 'Nuevo artículo de ayuda',
        titulo_edicion: 'Editar artículo de ayuda',
        texto_boton_nuevo: 'Nuevo artículo',
      }}
      acciones_extra={(fila) => (
        <button type="button" className="boton boton_pequeno" onClick={() => void cambiar_publicacion(fila)}>
          {fila.activo ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />} {fila.activo ? 'Ocultar' : 'Publicar'}
        </button>
      )}
      columnas={[
        { clave: 'orden', titulo: 'Orden', orden: 'orden', alineacion: 'derecha', render: (fila) => fila.orden },
        {
          clave: 'titulo',
          titulo: 'Artículo',
          orden: 'titulo',
          render: (fila) => (
            <>
              <span className="principal_celda">{fila.titulo}</span>
              <span className="secundario_celda">{fila.contenido.length > 120 ? `${fila.contenido.slice(0, 120)}…` : fila.contenido}</span>
            </>
          ),
        },
        { clave: 'estado', titulo: 'Estado', render: (fila) => <Insignia tono={fila.activo ? 'primario' : 'neutro'} texto={fila.activo ? 'Publicado' : 'Oculto'} sin_icono /> },
      ]}
    />
  );
}

/* ------------------------ Configuración del sistema ------------------------ */

const CAMPOS_CONFIGURACION: DefinicionCampo[] = [
  { nombre: 'institucion', etiqueta: 'Institución', tipo: 'texto', requerido: true, ancho: 'completo' },
  { nombre: 'descripcion_equipo', etiqueta: 'Descripción del proyecto', tipo: 'texto', requerido: true, ancho: 'completo' },
  { nombre: 'integrantes_texto', etiqueta: 'Integrantes del equipo (uno por línea)', tipo: 'area', requerido: true, ancho: 'completo' },
  { nombre: 'tecnologias', etiqueta: 'Tecnologías', tipo: 'area', ancho: 'completo' },
  { nombre: 'arquitectura', etiqueta: 'Arquitectura', tipo: 'texto', ancho: 'completo' },
  { nombre: 'idioma', etiqueta: 'Idioma (código regional)', tipo: 'texto', requerido: true, ayuda: 'Formato de fechas y números. Ejemplo: es-CO.' },
  { nombre: 'zona_horaria', etiqueta: 'Zona horaria', tipo: 'texto', requerido: true, ayuda: 'Nombre IANA. Ejemplo: America/Bogota.' },
  {
    nombre: 'porcentaje_afectacion_agravante',
    etiqueta: 'Afectación agravante (%)',
    tipo: 'entero',
    requerido: true,
    minimo: 1,
    maximo: 100,
    ayuda: 'Desde este porcentaje, la prioridad sugerida de una zona sube un nivel.',
  },
  {
    nombre: 'personas_afectadas_agravante',
    etiqueta: 'Personas afectadas agravante',
    tipo: 'entero',
    requerido: true,
    minimo: 1,
    ayuda: 'Desde esta cantidad, la prioridad sugerida de una zona sube un nivel.',
  },
  {
    nombre: 'horas_limite_sin_atencion',
    etiqueta: 'Horas límite sin atención',
    tipo: 'entero',
    requerido: true,
    minimo: 1,
    maximo: 720,
    ayuda: 'Zonas de prioridad alta o crítica sin atender después de este tiempo generan una alerta.',
  },
];

function a_formulario(configuracion: ConfiguracionSistema): Record<string, unknown> {
  return {
    institucion: configuracion.institucion,
    descripcion_equipo: configuracion.descripcion_equipo,
    integrantes_texto: configuracion.integrantes_equipo.join('\n'),
    tecnologias: configuracion.tecnologias,
    arquitectura: configuracion.arquitectura,
    idioma: configuracion.idioma,
    zona_horaria: configuracion.zona_horaria,
    porcentaje_afectacion_agravante: configuracion.porcentaje_afectacion_agravante,
    personas_afectadas_agravante: configuracion.personas_afectadas_agravante,
    horas_limite_sin_atencion: configuracion.horas_limite_sin_atencion,
  };
}

function a_envio(datos: Record<string, unknown>): Record<string, unknown> {
  const texto = (valor: unknown) => (typeof valor === 'string' ? valor.trim() : valor === null || valor === undefined ? '' : String(valor));
  const numero = (valor: unknown) => (valor === null || valor === undefined || valor === '' ? null : Number(String(valor).replace(',', '.')));
  return {
    institucion: texto(datos.institucion),
    descripcion_equipo: texto(datos.descripcion_equipo),
    integrantes_equipo: texto(datos.integrantes_texto)
      .split('\n')
      .map((linea) => linea.trim())
      .filter(Boolean),
    tecnologias: texto(datos.tecnologias) || null,
    arquitectura: texto(datos.arquitectura) || null,
    idioma: texto(datos.idioma),
    zona_horaria: texto(datos.zona_horaria),
    porcentaje_afectacion_agravante: numero(datos.porcentaje_afectacion_agravante),
    personas_afectadas_agravante: numero(datos.personas_afectadas_agravante),
    horas_limite_sin_atencion: numero(datos.horas_limite_sin_atencion),
  };
}

function SeccionConfiguracion() {
  const { configuracion } = useDatosSistema();
  const { ejecutar, en_proceso, errores_campos } = useOperacion();
  const [datos, establecer_datos] = useState<Record<string, unknown>>(() => a_formulario(configuracion));
  const [errores_locales, establecer_errores] = useState<Record<string, string>>({});
  // Los errores de la lista de integrantes se muestran en el campo de texto que la edita.
  const traducir = (errores: Record<string, string>) => {
    const { integrantes_equipo, ...resto } = errores;
    return integrantes_equipo ? { ...resto, integrantes_texto: integrantes_equipo } : resto;
  };
  const errores = traducir({ ...errores_campos, ...errores_locales });

  const guardar = async () => {
    const envio = a_envio(datos);
    const validacion = validar_datos(envio, ESQUEMA_CONFIGURACION_SISTEMA);
    const locales = { ...validacion.errores };
    if (Array.isArray(envio.integrantes_equipo) && envio.integrantes_equipo.length === 0) locales.integrantes_equipo = 'Indica al menos un integrante.';
    establecer_errores(locales);
    if (Object.keys(locales).length > 0) return;
    const resultado = await ejecutar(() => servicio_configuracion.actualizar(envio), { entidades: ['configuracion'], mensaje_exito: (respuesta) => respuesta.mensaje });
    // Avisar el cambio de "configuracion" vuelve a cargar la configuración vigente en toda la interfaz.
    if (resultado) establecer_datos(a_formulario(resultado.registro));
  };

  return (
    <div className="dos_columnas">
      <section className="tarjeta pila" aria-label="Configuración del sistema">
        <ResumenErrores errores={errores} campos={CAMPOS_CONFIGURACION} />
        <CamposFormulario
          campos={CAMPOS_CONFIGURACION}
          datos={datos}
          errores={errores}
          es_edicion
          al_cambiar={(nombre, valor) => {
            establecer_datos((actuales) => ({ ...actuales, [nombre]: valor }));
            establecer_errores((actuales) => {
              const copia = { ...actuales };
              delete copia[nombre];
              if (nombre === 'integrantes_texto') delete copia.integrantes_equipo;
              return copia;
            });
          }}
        />
        <div className="fila" style={{ justifyContent: 'flex-end' }}>
          <BotonEnProceso type="button" en_proceso={en_proceso} onClick={() => void guardar()}>
            {!en_proceso && <Save size={18} aria-hidden="true" />} Guardar configuración
          </BotonEnProceso>
        </div>
      </section>
      <aside className="panel_control">
        <div className="tarjeta pila">
          <h2>Valores vigentes</h2>
          <ul className="lista_resumen">
            <li>
              Idioma <strong>{nombre_idioma(configuracion.idioma)}</strong>
            </li>
            <li>
              Zona horaria <strong>{configuracion.zona_horaria}</strong>
            </li>
            <li>
              Moneda <strong>{configuracion.moneda}</strong>
            </li>
            <li>
              Última modificación <strong>{configuracion.actualizado_en ? formatear_fecha(configuracion.actualizado_en, true) : '—'}</strong>
            </li>
          </ul>
          <p className="texto_suave">
            La moneda no es editable: todos los montos se guardan como pesos colombianos enteros. Los cambios se aplican de inmediato a todos los usuarios conectados.
          </p>
        </div>
      </aside>
    </div>
  );
}

/* --------------------------------- Página --------------------------------- */

const PESTANAS = [
  ['catalogos', 'Catálogos'],
  ['ayuda', 'Artículos de ayuda'],
  ['configuracion', 'Configuración del sistema'],
] as const;

/** Administración de las colecciones administrables de MongoDB (sólo administradores). */
export function PaginaAdministracion() {
  useTituloPagina('Catálogos y contenido', 'Administración');
  const [valores, establecer] = useParametrosUrl();
  const pestana = PESTANAS.some(([clave]) => clave === valores.pestana) ? valores.pestana : 'catalogos';
  const tipo: TipoCatalogo = es_tipo_catalogo(valores.catalogo) ? valores.catalogo : TIPOS_CATALOGO[0];
  return (
    <RequierePermiso permiso="administrar_configuracion">
      <EncabezadoPagina
        titulo="Catálogos y contenido"
        descripcion="Listas de valores, ayuda y parámetros del sistema guardados en la base de datos."
        migas={[{ texto: 'Administración' }, { texto: 'Catálogos y contenido' }]}
      />
      <div className="pestanas" role="tablist" aria-label="Secciones">
        {PESTANAS.map(([clave, texto]) => (
          <button key={clave} type="button" role="tab" className="pestana" aria-selected={pestana === clave} onClick={() => establecer({ pestana: clave })}>
            {texto}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {pestana === 'catalogos' && <SeccionCatalogos tipo={tipo} al_cambiar_tipo={(nuevo) => establecer({ pestana: 'catalogos', catalogo: nuevo })} />}
        {pestana === 'ayuda' && <SeccionArticulos />}
        {pestana === 'configuracion' && <SeccionConfiguracion />}
      </div>
    </RequierePermiso>
  );
}
