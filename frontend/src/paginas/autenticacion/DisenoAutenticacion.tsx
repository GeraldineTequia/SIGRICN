import { HeartHandshake, MapPinned, PackageCheck, Radar, ShieldCheck, Siren } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { LogoSgricn } from '../../componentes/navegacion/BarraLateral';

type Variante = 'inicio' | 'registro' | 'recuperacion';

/** Rutas públicas que comparten el diseño de tarjeta dividida y la variante de mensaje de cada una. */
const VARIANTE_POR_RUTA: Record<string, Variante> = {
  '/iniciar-sesion': 'inicio',
  '/registro': 'registro',
  '/recuperar-contrasena': 'recuperacion',
  '/restablecer-contrasena': 'recuperacion',
};

/** Mensaje informativo del panel derecho. No contiene acciones: cada formulario ya tiene sus propios enlaces. */
const MENSAJES: Record<Variante, { etiqueta: string; titulo: string; texto: string }> = {
  inicio: {
    etiqueta: 'Centro de coordinación',
    titulo: 'Coordina la ayuda cuando más importa',
    texto: 'Emergencias, zonas afectadas, recursos y donaciones reunidos en un solo lugar para decidir y actuar más rápido.',
  },
  registro: {
    etiqueta: 'Red de respuesta',
    titulo: 'Súmate a la respuesta ante emergencias',
    texto: 'Con tu cuenta puedes consultar la situación de cada emergencia, conocer las necesidades de las zonas y apoyar con donaciones.',
  },
  recuperacion: {
    etiqueta: 'Acceso seguro',
    titulo: 'Recupera tu acceso con tranquilidad',
    texto: 'Te enviamos un código de un solo uso a tu correo para que restablezcas tu contraseña de forma segura.',
  },
};

const CAPACIDADES = [
  { icono: Siren, texto: 'Emergencias' },
  { icono: MapPinned, texto: 'Zonas afectadas' },
  { icono: PackageCheck, texto: 'Recursos y fondos' },
  { icono: HeartHandshake, texto: 'Donaciones' },
];

/** Ilustración decorativa: curvas de nivel, cuadrícula y puntos de una ruta de atención. Sólo adorno (aria-hidden). */
function IlustracionMapa() {
  return (
    <svg className="autenticacion_neu_ilustracion" viewBox="0 0 400 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <g className="autenticacion_neu_cuadricula">
        {Array.from({ length: 11 }, (_, i) => (
          <line key={`v${i}`} x1={i * 40} y1="0" x2={i * 40} y2="640" />
        ))}
        {Array.from({ length: 17 }, (_, i) => (
          <line key={`h${i}`} x1="0" y1={i * 40} x2="400" y2={i * 40} />
        ))}
      </g>
      <g className="autenticacion_neu_curvas" transform="rotate(-18 300 470)">
        <ellipse cx="300" cy="470" rx="70" ry="48" />
        <ellipse cx="300" cy="470" rx="130" ry="92" />
        <ellipse cx="300" cy="470" rx="190" ry="136" />
        <ellipse cx="300" cy="470" rx="250" ry="180" />
        <ellipse cx="300" cy="470" rx="310" ry="224" />
      </g>
      <polyline className="autenticacion_neu_ruta" points="84,436 206,380 320,442" />
      <g className="autenticacion_neu_pulso" transform="translate(206 380)">
        <circle r="14" />
        <circle r="14" />
      </g>
      {[
        [84, 436],
        [206, 380],
        [320, 442],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`} className="autenticacion_neu_pin" transform={`translate(${x} ${y})`}>
          <path d="M0,-20 C-11,-20 -17,-12 -17,-3 C-17,9 0,26 0,26 C0,26 17,9 17,-3 C17,-12 11,-20 0,-20Z" />
          <circle cy="-3" r="5.5" />
        </g>
      ))}
    </svg>
  );
}

/**
 * Diseño de las pantallas públicas (inicio de sesión, registro y recuperación): una tarjeta dividida con el
 * formulario y la marca a la izquierda y un panel informativo en degradado institucional a la derecha.
 */
export function DisenoAutenticacion({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: ReactNode }) {
  const ubicacion = useLocation();
  const variante = VARIANTE_POR_RUTA[ubicacion.pathname];

  if (!variante) {
    return (
      <div className="pagina_autenticacion">
        <section className="autenticacion_marca" aria-label="SGRICN">
          <div className="fila">
            <span className="lateral_logo">
              <LogoSgricn />
            </span>
            <span className="lateral_nombre">
              <strong>S.G.R.I.C.N</strong>
              <span>Sistema de Gestión de Recursos e Información para Catástrofes Naturales</span>
            </span>
          </div>
          <div>
            <p>Emergencias, zonas afectadas, población, recursos y donaciones en un solo centro de mando.</p>
          </div>
        </section>
        <main className="autenticacion_formulario" id="contenido">
          <div className="tarjeta pila">
            <div>
              <h2 style={{ fontSize: '1.5rem' }}>{titulo}</h2>
              <p className="texto_suave" style={{ marginTop: 6 }}>{descripcion}</p>
            </div>
            {children}
          </div>
        </main>
      </div>
    );
  }

  const mensaje = MENSAJES[variante];
  return (
    <main className={`autenticacion_neu autenticacion_neu--${variante}`} id="contenido">
      <div className="autenticacion_neu_panel">
        <section className="autenticacion_neu_formulario" aria-label={titulo}>
          <div className="autenticacion_neu_logo">
            <span className="autenticacion_neu_logo_icono">
              <LogoSgricn />
            </span>
            <div>
              <strong>S.G.R.I.C.N</strong>
              <span>Sistema de Gestión de Recursos e Información para Catástrofes Naturales</span>
            </div>
          </div>
          <div className="autenticacion_neu_encabezado">
            <h1>{titulo}</h1>
            <p>{descripcion}</p>
          </div>
          {children}
        </section>

        <aside className="autenticacion_neu_info" aria-label="Acerca de SGRICN">
          <IlustracionMapa />
          <div className="autenticacion_neu_info_contenido">
            <span className="autenticacion_neu_etiqueta">
              {variante === 'recuperacion' ? <ShieldCheck size={16} aria-hidden="true" /> : <Radar size={16} aria-hidden="true" />}
              {mensaje.etiqueta}
            </span>
            <h2>{mensaje.titulo}</h2>
            <p>{mensaje.texto}</p>
          </div>
          <ul className="autenticacion_neu_capacidades">
            {CAPACIDADES.map(({ icono: Icono, texto }) => (
              <li key={texto}>
                <Icono size={20} aria-hidden="true" />
                <span>{texto}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  );
}
