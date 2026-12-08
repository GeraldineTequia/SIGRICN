import { Eye, EyeOff, LogIn, Mail, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { validar_contrasena } from '@dominio/reglas/contrasena';
import { ESQUEMA_INICIO_SESION, ESQUEMA_REGISTRO, ESQUEMA_RESTABLECER, ESQUEMA_SOLICITUD_RECUPERACION } from '@dominio/validacion/esquemas';
import { validar_datos } from '@dominio/validacion/validador';
import { Campo } from '../../componentes/formularios/Campo';
import { BotonEnProceso } from '../../componentes/formularios/DialogoConfirmacion';
import type { DefinicionCampo } from '../../componentes/formularios/tipos_formulario';
import { AvisoEnLinea } from '../../componentes/tarjetas/Estados';
import { useAvisos } from '../../contextos/ContextoAvisos';
import { useSesion } from '../../contextos/ContextoSesion';
import { ErrorApi } from '../../servicios/cliente_api';
import { servicio_autenticacion } from '../../servicios/servicios';
import { DisenoAutenticacion } from './DisenoAutenticacion';

function useFormularioSimple(campos_iniciales: Record<string, unknown>) {
  const [datos, establecer] = useState<Record<string, unknown>>(campos_iniciales);
  const [errores, establecer_errores] = useState<Record<string, string>>({});
  const [en_proceso, establecer_en_proceso] = useState(false);
  const cambiar = (nombre: string, valor: unknown) => {
    establecer((actuales) => ({ ...actuales, [nombre]: valor }));
    establecer_errores((actuales) => ({ ...actuales, [nombre]: '' }));
  };
  const ejecutar = async (validar: () => Record<string, string>, operacion: () => Promise<void>) => {
    const encontrados = Object.fromEntries(Object.entries(validar()).filter(([, mensaje]) => mensaje));
    establecer_errores(encontrados);
    if (Object.keys(encontrados).length > 0) return;
    establecer_en_proceso(true);
    try {
      await operacion();
    } catch (causa) {
      if (causa instanceof ErrorApi) establecer_errores({ ...causa.errores, general: causa.message });
      else establecer_errores({ general: 'No fue posible completar la solicitud.' });
    } finally {
      establecer_en_proceso(false);
    }
  };
  return { datos, cambiar, errores, en_proceso, ejecutar };
}

const CAMPO_CORREO: DefinicionCampo = { nombre: 'correo', etiqueta: 'Correo electrónico', tipo: 'correo', requerido: true };

function CampoContrasena({ nombre, etiqueta, valor, error, al_cambiar, autocompletar }: { nombre: string; etiqueta: string; valor: unknown; error?: string; al_cambiar: (nombre: string, valor: unknown) => void; autocompletar: string }) {
  const [visible, establecer_visible] = useState(false);
  const id = `campo-${nombre}`;
  return (
    <div className="campo">
      <label htmlFor={id}>
        {etiqueta} <span className="requerido">*</span>
      </label>
      <div className="campo_contrasena">
        <input
          id={id}
          className="control"
          type={visible ? 'text' : 'password'}
          autoComplete={autocompletar}
          value={String(valor ?? '')}
          onChange={(evento) => al_cambiar(nombre, evento.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button type="button" className="campo_contrasena_alternar" onClick={() => establecer_visible((actual) => !actual)} aria-pressed={visible} aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {error && (
        <span id={`${id}-error`} className="error_campo" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

const CAMPO_CORREO_INICIO: DefinicionCampo = { ...CAMPO_CORREO, autocompletar: 'off' };

/**
 * Evita que el navegador rellene solo el correo y la contraseña guardados: los campos empiezan en
 * sólo lectura (los navegadores no autocompletan campos de sólo lectura) y se habilitan cuando el
 * usuario los toca. Así, al cerrar sesión, el inicio de sesión siempre aparece limpio.
 */
function useSinAutollenado() {
  const referencia = useRef<HTMLFormElement>(null);
  useEffect(() => {
    referencia.current?.querySelectorAll('input').forEach((campo) => {
      campo.readOnly = true;
    });
  }, []);
  const habilitar = (evento: SyntheticEvent) => {
    if (evento.target instanceof HTMLInputElement) evento.target.readOnly = false;
  };
  return { ref: referencia, autoComplete: 'off', onFocusCapture: habilitar, onPointerDownCapture: habilitar };
}

export function PaginaInicioSesion() {
  const { usuario, iniciar_sesion } = useSesion();
  const formulario = useFormularioSimple({ correo: '', password: '' });
  const sin_autollenado = useSinAutollenado();
  if (usuario) return <Navigate to="/" replace />;
  return (
    <DisenoAutenticacion titulo="Iniciar sesión" descripcion="Ingresa con tu correo y contraseña.">
      <form
        {...sin_autollenado}
        className="pila"
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          void formulario.ejecutar(
            () => validar_datos(formulario.datos, ESQUEMA_INICIO_SESION).errores,
            () => iniciar_sesion(String(formulario.datos.correo), String(formulario.datos.password)),
          );
        }}
      >
        {formulario.errores.general && <AvisoEnLinea tono="peligro" rol="alert">{<p>{formulario.errores.general}</p>}</AvisoEnLinea>}
        <Campo definicion={CAMPO_CORREO_INICIO} valor={formulario.datos.correo} error={formulario.errores.correo} datos={formulario.datos} al_cambiar={formulario.cambiar} />
        <CampoContrasena nombre="password" etiqueta="Contraseña" valor={formulario.datos.password} error={formulario.errores.password} al_cambiar={formulario.cambiar} autocompletar="off" />
        <BotonEnProceso type="submit" en_proceso={formulario.en_proceso} className="boton boton_primario boton_grande">
          {!formulario.en_proceso && <LogIn size={20} aria-hidden="true" />} Iniciar sesión
        </BotonEnProceso>
        <div className="autenticacion_neu_enlaces">
          <Link to="/recuperar-contrasena">¿Olvidaste tu contraseña?</Link>
          <p>
            ¿Aún no tienes cuenta? <Link to="/registro">Regístrate</Link>
          </p>
        </div>
      </form>
    </DisenoAutenticacion>
  );
}

const CAMPOS_REGISTRO: DefinicionCampo[] = [
  { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
  { nombre: 'apellido', etiqueta: 'Apellido', tipo: 'texto', requerido: true },
  CAMPO_CORREO,
  { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'telefono', requerido: true, ayuda: 'Entre 7 y 20 dígitos.' },
];

export function PaginaRegistro() {
  const { usuario } = useSesion();
  const navegar = useNavigate();
  const { mostrar_aviso } = useAvisos();
  const formulario = useFormularioSimple({ nombre: '', apellido: '', correo: '', telefono: '', password: '', confirmacion_password: '' });
  if (usuario) return <Navigate to="/" replace />;
  return (
    <DisenoAutenticacion titulo="Crear cuenta" descripcion="Las cuentas nuevas tienen rol «usuario» (consulta). Un funcionario o administrador puede asignar otros permisos.">
      <form
        className="pila"
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          void formulario.ejecutar(
            () => ({ ...validar_datos(formulario.datos, ESQUEMA_REGISTRO).errores, ...validar_contrasena(formulario.datos.password, formulario.datos.confirmacion_password) }),
            async () => {
              const mensaje = await servicio_autenticacion.registrar(formulario.datos);
              mostrar_aviso({ tipo: 'exito', titulo: mensaje });
              navegar('/iniciar-sesion');
            },
          );
        }}
      >
        {formulario.errores.general && <AvisoEnLinea tono="peligro" rol="alert">{<p>{formulario.errores.general}</p>}</AvisoEnLinea>}
        <div className="formulario_rejilla">
          {CAMPOS_REGISTRO.map((campo) => (
            <Campo key={campo.nombre} definicion={campo} valor={formulario.datos[campo.nombre]} error={formulario.errores[campo.nombre]} datos={formulario.datos} al_cambiar={formulario.cambiar} />
          ))}
        </div>
        <CampoContrasena nombre="password" etiqueta="Contraseña" valor={formulario.datos.password} error={formulario.errores.password} al_cambiar={formulario.cambiar} autocompletar="new-password" />
        <p className="ayuda_campo">Mínimo 8 caracteres, con al menos una letra y un número.</p>
        <CampoContrasena nombre="confirmacion_password" etiqueta="Confirmar contraseña" valor={formulario.datos.confirmacion_password} error={formulario.errores.confirmacion_password} al_cambiar={formulario.cambiar} autocompletar="new-password" />
        <BotonEnProceso type="submit" en_proceso={formulario.en_proceso} className="boton boton_primario boton_grande">
          {!formulario.en_proceso && <UserPlus size={20} aria-hidden="true" />} Registrarme
        </BotonEnProceso>
        <div className="autenticacion_neu_enlaces">
          <p>
            ¿Ya tienes cuenta? <Link to="/iniciar-sesion">Inicia sesión</Link>
          </p>
        </div>
      </form>
    </DisenoAutenticacion>
  );
}

const CAMPO_CODIGO: DefinicionCampo = {
  nombre: 'codigo',
  etiqueta: 'Código de verificación',
  tipo: 'texto',
  requerido: true,
  ayuda: 'Los 6 dígitos que enviamos a tu correo.',
};

/** HU-004 paso 1: el usuario pide un código de verificación que llega a su correo. */
export function PaginaRecuperarContrasena() {
  const formulario = useFormularioSimple({ correo: '' });
  const navegar = useNavigate();
  const [resultado, establecer_resultado] = useState<{ mensaje: string; correo_configurado: boolean } | null>(null);
  return (
    <DisenoAutenticacion titulo="¿Olvidaste tu contraseña?" descripcion="Te enviaremos un código de verificación de un solo uso, válido durante 15 minutos.">
      {resultado && !resultado.correo_configurado ? (
        <div className="pila">
          <AvisoEnLinea tono="advertencia" titulo="Envío no verificado">
            <p>El servidor no tiene un servicio de correo configurado, por lo que el código no pudo enviarse. Comunícate con el administrador del sistema.</p>
          </AvisoEnLinea>
          <Link to="/iniciar-sesion" className="boton">
            Volver a iniciar sesión
          </Link>
        </div>
      ) : (
        <form
          className="pila"
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            void formulario.ejecutar(
              () => validar_datos(formulario.datos, ESQUEMA_SOLICITUD_RECUPERACION).errores,
              async () => {
                const respuesta = await servicio_autenticacion.solicitar_recuperacion(String(formulario.datos.correo));
                establecer_resultado(respuesta);
                if (respuesta.correo_configurado) {
                  navegar('/restablecer-contrasena', { state: { correo: String(formulario.datos.correo), mensaje: respuesta.mensaje } });
                }
              },
            );
          }}
        >
          {formulario.errores.general && <AvisoEnLinea tono="peligro" rol="alert">{<p>{formulario.errores.general}</p>}</AvisoEnLinea>}
          <Campo definicion={CAMPO_CORREO} valor={formulario.datos.correo} error={formulario.errores.correo} datos={formulario.datos} al_cambiar={formulario.cambiar} />
          <BotonEnProceso type="submit" en_proceso={formulario.en_proceso} className="boton boton_primario boton_grande">
            {!formulario.en_proceso && <Mail size={20} aria-hidden="true" />} Enviar código
          </BotonEnProceso>
          <div className="autenticacion_neu_enlaces">
            <Link to="/restablecer-contrasena">Ya tengo un código</Link>
            <Link to="/iniciar-sesion">Volver a iniciar sesión</Link>
          </div>
        </form>
      )}
    </DisenoAutenticacion>
  );
}

/** HU-004 paso 2: el usuario escribe el código recibido y su nueva contraseña. */
export function PaginaRestablecerContrasena() {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const { mostrar_aviso } = useAvisos();
  const estado = (ubicacion.state ?? {}) as { correo?: string; mensaje?: string };
  const formulario = useFormularioSimple({ correo: estado.correo ?? '', codigo: '', password: '', confirmacion_password: '' });
  return (
    <DisenoAutenticacion titulo="Restablecer contraseña" descripcion="Escribe el código que recibiste por correo y tu nueva contraseña.">
      <form
        className="pila"
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          const cuerpo = { ...formulario.datos, codigo: String(formulario.datos.codigo ?? '').trim() };
          void formulario.ejecutar(
            () => {
              const errores: Record<string, string> = {
                ...validar_datos(cuerpo, ESQUEMA_RESTABLECER).errores,
                ...validar_contrasena(formulario.datos.password, formulario.datos.confirmacion_password),
              };
              if (!errores.codigo && !/^\d{6}$/.test(cuerpo.codigo)) errores.codigo = 'El código tiene 6 dígitos.';
              return errores;
            },
            async () => {
              mostrar_aviso({ tipo: 'exito', titulo: await servicio_autenticacion.restablecer(cuerpo) });
              navegar('/iniciar-sesion');
            },
          );
        }}
      >
        {estado.mensaje && !formulario.errores.general && (
          <AvisoEnLinea tono="primario" titulo="Revisa tu correo" rol="status">
            <p>{estado.mensaje}</p>
          </AvisoEnLinea>
        )}
        {formulario.errores.general && (
          <AvisoEnLinea tono="peligro" rol="alert">
            <p>{formulario.errores.general}</p>
            <p>
              <Link to="/recuperar-contrasena">Solicitar un código nuevo</Link>
            </p>
          </AvisoEnLinea>
        )}
        <Campo definicion={CAMPO_CORREO} valor={formulario.datos.correo} error={formulario.errores.correo} datos={formulario.datos} al_cambiar={formulario.cambiar} />
        <Campo definicion={CAMPO_CODIGO} valor={formulario.datos.codigo} error={formulario.errores.codigo} datos={formulario.datos} al_cambiar={formulario.cambiar} />
        <CampoContrasena nombre="password" etiqueta="Nueva contraseña" valor={formulario.datos.password} error={formulario.errores.password} al_cambiar={formulario.cambiar} autocompletar="new-password" />
        <CampoContrasena nombre="confirmacion_password" etiqueta="Confirmar contraseña" valor={formulario.datos.confirmacion_password} error={formulario.errores.confirmacion_password} al_cambiar={formulario.cambiar} autocompletar="new-password" />
        <BotonEnProceso type="submit" en_proceso={formulario.en_proceso} className="boton boton_primario boton_grande">
          Guardar nueva contraseña
        </BotonEnProceso>
      </form>
    </DisenoAutenticacion>
  );
}
