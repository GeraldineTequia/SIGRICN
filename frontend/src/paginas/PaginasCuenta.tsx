import { BookOpen, Lock, Mail, Search, Shield, ShieldCheck, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PERMISOS, type Permiso } from '@dominio/reglas/permisos';
import { BotonEnProceso } from '../componentes/formularios/DialogoConfirmacion';
import { EncabezadoPagina, useTituloPagina } from '../componentes/navegacion/DisenoPrincipal';
import { AvisoEnLinea, Cargando, ErrorCarga, EstadoVacio, UltimaActualizacion } from '../componentes/tarjetas/Estados';
import { Insignia } from '../componentes/tarjetas/Insignia';
import { useAvisos } from '../contextos/ContextoAvisos';
import { useDatosSistema } from '../contextos/ContextoDatosSistema';
import { useSesion, useUsuarioActual } from '../contextos/ContextoSesion';
import { useTema } from '../contextos/ContextoTema';
import { useTiempoReal } from '../contextos/ContextoTiempoReal';
import { useConsulta } from '../hooks/useConsulta';
import { servicio_articulos_ayuda, servicio_autenticacion } from '../servicios/servicios';
import { guardar_preferencia, leer_preferencia } from '../utilidades/almacenamiento_local';
import { nombre_idioma } from '../utilidades/configuracion_regional';
import { formatear_fecha, iniciales, obtener_etiqueta } from '../utilidades/formato';

const MODULOS_POR_PERMISO: Partial<Record<Permiso, string>> = {
  consultar_informacion_operativa: 'Consulta de emergencias, zonas, recursos y donaciones',
  editar_registros_operativos: 'Registro y edición operativa',
  cambiar_estados: 'Cambios de estado',
  gestionar_recursos_y_fondos: 'Recursos, asignaciones y fondos',
  administrar_cuentas: 'Usuarios y roles',
  consultar_datos_restringidos: 'Datos personales restringidos',
  administrar_configuracion: 'Catálogos, configuración y ayuda',
};

/**
 * Mi perfil. Es de sólo lectura: el rol "usuario" sólo puede realizar operaciones de su propia
 * autenticación; el cambio de contraseña usa el flujo seguro de recuperación por correo.
 */
export function PaginaPerfil() {
  useTituloPagina('Mi cuenta', 'Perfil');
  const usuario = useUsuarioActual();
  const { inactividad_minutos } = useSesion();
  const { mostrar_aviso } = useAvisos();
  const [enviando, establecer_enviando] = useState(false);
  const permisos = (Object.keys(PERMISOS) as Permiso[]).filter((permiso) => (PERMISOS[permiso] as readonly string[]).includes(usuario.rol) && MODULOS_POR_PERMISO[permiso]);

  const solicitar_cambio = async () => {
    establecer_enviando(true);
    try {
      const resultado = await servicio_autenticacion.solicitar_recuperacion(usuario.correo);
      mostrar_aviso({
        tipo: resultado.correo_configurado ? 'exito' : 'advertencia',
        titulo: resultado.correo_configurado ? 'Enlace solicitado' : 'Envío no verificado',
        mensaje: resultado.correo_configurado ? 'Revisa tu correo para cambiar la contraseña.' : 'El servidor no tiene correo configurado; comunícate con el administrador.',
        persistente: !resultado.correo_configurado,
      });
    } catch (causa) {
      mostrar_aviso({ tipo: 'error', titulo: 'No se pudo solicitar el cambio', mensaje: causa instanceof Error ? causa.message : undefined });
    } finally {
      establecer_enviando(false);
    }
  };

  return (
    <>
      <EncabezadoPagina titulo="Mi perfil" descripcion="Datos personales, rol y seguridad de tu cuenta." migas={[{ texto: 'Administración' }, { texto: 'Mi perfil' }]} />
      <div className="dos_columnas">
        <section className="tarjeta pila" aria-labelledby="titulo-informacion">
          <div className="tarjeta_encabezado" style={{ marginBottom: 0 }}>
            <h2 id="titulo-informacion">
              <User size={20} aria-hidden="true" /> Información personal
            </h2>
            <Insignia tono="primario" texto={`Cuenta ${obtener_etiqueta(usuario.estado).toLowerCase()}`} />
          </div>
          <div className="fila">
            <span className="avatar" aria-hidden="true" style={{ width: 56, height: 56, fontSize: '1.2rem' }}>
              {iniciales(usuario.nombre, usuario.apellido)}
            </span>
            <div>
              <span className="etiqueta_campo">Nombre completo</span>
              <p style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--color_titulo)' }}>
                {usuario.nombre} {usuario.apellido}
              </p>
            </div>
          </div>
          <dl className="metadatos" style={{ gap: 10 }}>
            <div>
              <dt>Correo</dt>
              <dd>{usuario.correo}</dd>
            </div>
            <div>
              <dt>Rol</dt>
              <dd>{obtener_etiqueta(usuario.rol)}</dd>
            </div>
            <div>
              <dt>Permisos</dt>
              <dd>{permisos.map((permiso) => MODULOS_POR_PERMISO[permiso]).join(' · ')}</dd>
            </div>
          </dl>
          <AvisoEnLinea tono="primario">
            <p>Para corregir tus datos personales o tu rol, solicita el cambio a un funcionario o administrador (queda auditado).</p>
          </AvisoEnLinea>
          <div className="tarjeta_lista">
            <span className="icono_indicador" data-tono="advertencia" aria-hidden="true">
              <Lock size={18} />
            </span>
            <div className="cuerpo">
              <strong>Seguridad</strong>
              <small>Cambio de contraseña mediante un enlace de un solo uso enviado a tu correo.</small>
            </div>
            <BotonEnProceso type="button" en_proceso={enviando} className="boton boton_pequeno" onClick={solicitar_cambio}>
              <Mail size={15} aria-hidden="true" /> Actualizar
            </BotonEnProceso>
          </div>
        </section>
        <aside className="panel_control">
          <div className="tarjeta pila">
            <h2 className="fila">
              <Shield size={20} aria-hidden="true" /> Panel de control
            </h2>
            <ul className="lista_resumen">
              <li>
                Rol vigente <strong>{obtener_etiqueta(usuario.rol)}</strong>
              </li>
              <li>
                Cierre por inactividad <strong>{inactividad_minutos} minutos</strong>
              </li>
              <li>
                Sesión <strong>Activa en este navegador</strong>
              </li>
            </ul>
            <Link to="/configuracion" className="boton">
              Preferencias de la interfaz
            </Link>
            <UltimaActualizacion fecha={new Date()} />
          </div>
        </aside>
      </div>
    </>
  );
}

function Interruptor({ etiqueta, activo, al_cambiar, descripcion }: { etiqueta: string; activo: boolean; al_cambiar: (valor: boolean) => void; descripcion?: string }) {
  return (
    <div className="tarjeta_lista">
      <div className="cuerpo">
        <strong id={`interruptor-${etiqueta}`}>{etiqueta}</strong>
        {descripcion && <small>{descripcion}</small>}
      </div>
      <button type="button" role="switch" className="interruptor" aria-checked={activo} aria-labelledby={`interruptor-${etiqueta}`} onClick={() => al_cambiar(!activo)} />
    </div>
  );
}

/** Configuración de la interfaz (RNF13): preferencias guardadas en este navegador. */
export function PaginaConfiguracion() {
  useTituloPagina('Configuración', 'Sistema y soporte');
  const { tema, establecer_tema } = useTema();
  const { estado_conexion, ultima_sincronizacion } = useTiempoReal();
  const { inactividad_minutos } = useSesion();
  const { mostrar_aviso } = useAvisos();
  const { configuracion } = useDatosSistema();
  const [lateral, establecer_lateral] = useState<boolean>(() => leer_preferencia('lateral_colapsada', false));
  return (
    <>
      <EncabezadoPagina titulo="Configuración" descripcion="Preferencias y continuidad del sistema." migas={[{ texto: 'E · Cuenta, sistema y soporte' }, { texto: 'Configuración' }]} />
      <div className="dos_columnas">
        <section className="tarjeta pila" aria-label="Preferencias">
          <h2>Modo claro / oscuro y accesibilidad</h2>
          <Interruptor etiqueta="Modo oscuro" activo={tema === 'oscuro'} al_cambiar={(activo) => establecer_tema(activo ? 'oscuro' : 'claro')} descripcion="Conserva la identidad y el contraste en ambos modos." />
          <Interruptor etiqueta="Barra lateral compacta" activo={lateral} al_cambiar={establecer_lateral} descripcion="Muestra sólo los iconos del menú (se aplica al recargar)." />
          <h2>Seguridad y sincronización</h2>
          <ul className="lista_resumen">
            <li>
              Cierre por inactividad <strong>{inactividad_minutos} minutos</strong>
            </li>
            <li>
              Tiempo real (SSE) <strong>{estado_conexion === 'conectado' ? 'Conectado' : 'Reconectando'}</strong>
            </li>
            <li>
              Último cambio recibido <strong>{ultima_sincronizacion ? formatear_fecha(ultima_sincronizacion, true) : 'Sin cambios desde que abriste la sesión'}</strong>
            </li>
            <li>
              Idioma · zona horaria · moneda{' '}
              <strong>
                {nombre_idioma(configuracion.idioma)} · {configuracion.zona_horaria} · {configuracion.moneda}
              </strong>
            </li>
          </ul>
        </section>
        <aside className="panel_control">
          <div className="tarjeta pila">
            <p>Las preferencias se guardan sólo en este navegador.</p>
            <button
              type="button"
              className="boton boton_primario boton_grande"
              onClick={() => {
                guardar_preferencia('lateral_colapsada', lateral);
                mostrar_aviso({ tipo: 'exito', titulo: 'Preferencias guardadas' });
              }}
            >
              Guardar preferencias
            </button>
            <UltimaActualizacion fecha={new Date()} />
          </div>
        </aside>
      </div>
    </>
  );
}

export function PaginaAyuda() {
  useTituloPagina('Ayuda y documentación', 'E · Cuenta, sistema y soporte');
  const [busqueda, establecer_busqueda] = useState('');
  const [texto_consulta, establecer_texto_consulta] = useState('');
  // La búsqueda se hace en MongoDB (colección Articulos_ayuda), esperando a que el usuario deje de escribir.
  useEffect(() => {
    const temporizador = window.setTimeout(() => establecer_texto_consulta(busqueda.trim()), 300);
    return () => window.clearTimeout(temporizador);
  }, [busqueda]);
  const articulos = useConsulta(
    (automatica) => servicio_articulos_ayuda.listar({ limite: 100, orden: 'orden', ...(texto_consulta ? { busqueda: texto_consulta } : {}) }, automatica),
    [texto_consulta],
    ['articulos_ayuda'],
  );
  const resultados = articulos.datos?.elementos ?? [];
  return (
    <>
      <EncabezadoPagina titulo="Ayuda y documentación" descripcion="Guías y referencia operativa / técnica." migas={[{ texto: 'E · Cuenta, sistema y soporte' }, { texto: 'Ayuda' }]} />
      <section className="tarjeta pila">
        <div className="campo">
          <label htmlFor="buscar-ayuda">Buscador de ayuda</label>
          <div className="fila" style={{ flexWrap: 'nowrap' }}>
            <input id="buscar-ayuda" className="control" type="search" placeholder="Ejemplo: asignar recursos" value={busqueda} onChange={(evento) => establecer_busqueda(evento.target.value)} />
            <Search size={20} aria-hidden="true" />
          </div>
        </div>
        {articulos.error ? (
          <ErrorCarga mensaje={articulos.error} codigo={articulos.codigo_error} al_reintentar={articulos.recargar} />
        ) : !articulos.datos ? (
          <Cargando texto="Cargando guías…" />
        ) : (
          <p aria-live="polite" className="texto_suave">
            {resultados.length} guía(s) encontrada(s).
          </p>
        )}
        {!articulos.datos ? null : resultados.length === 0 ? (
          <EstadoVacio texto="No encontramos guías con ese texto." />
        ) : (
          <ul className="lista_tarjetas">
            {resultados.map((articulo) => (
              <li key={articulo.id}>
                <details className="tarjeta_lista" style={{ display: 'block' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--color_titulo)' }}>
                    <BookOpen size={16} aria-hidden="true" style={{ display: 'inline', marginRight: 8 }} />
                    {articulo.titulo}
                  </summary>
                  <p style={{ marginTop: 8, whiteSpace: 'pre-line' }}>{articulo.contenido}</p>
                </details>
              </li>
            ))}
          </ul>
        )}
        <Insignia tono="advertencia" texto="Centro de ayuda disponible" sin_icono />
      </section>
    </>
  );
}

/** Equipo, institución y tecnologías: se leen de la configuración del sistema (MongoDB). */
export function PaginaEquipo() {
  useTituloPagina('Equipo de desarrollo', 'E · Cuenta, sistema y soporte');
  const { configuracion } = useDatosSistema();
  return (
    <>
      <EncabezadoPagina titulo="Equipo de desarrollo" descripcion={configuracion.institucion} migas={[{ texto: 'E · Cuenta, sistema y soporte' }, { texto: 'Equipo' }]} />
      <div className="dos_columnas">
        <section className="tarjeta pila">
          {configuracion.integrantes_equipo.length === 0 ? (
            <EstadoVacio texto="Aún no se registran integrantes del equipo." />
          ) : (
            <ul className="lista_resumen">
              {configuracion.integrantes_equipo.map((nombre) => (
                <li key={nombre}>{nombre}</li>
              ))}
            </ul>
          )}
          {configuracion.descripcion_equipo && <Insignia tono="advertencia" texto={configuracion.descripcion_equipo} sin_icono />}
        </section>
        <aside className="panel_control">
          <div className="tarjeta pila">
            <h2 className="fila">
              <ShieldCheck size={20} aria-hidden="true" /> Tecnologías
            </h2>
            {configuracion.tecnologias && <p>{configuracion.tecnologias}</p>}
            {configuracion.arquitectura && <p className="texto_suave">{configuracion.arquitectura}</p>}
            <Link to="/ayuda" className="boton boton_primario">
              Ver documentación técnica
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}

export function PaginaNoEncontrada() {
  useTituloPagina('Página no encontrada');
  return (
    <section className="tarjeta pila" style={{ maxWidth: 560 }}>
      <h1>Página no encontrada</h1>
      <p>La dirección no existe o el registro fue eliminado.</p>
      <Link to="/" className="boton boton_primario">
        Volver al centro de mando
      </Link>
    </section>
  );
}
