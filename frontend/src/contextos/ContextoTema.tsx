import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { guardar_preferencia, leer_preferencia } from '../utilidades/almacenamiento_local';

type Tema = 'claro' | 'oscuro';

interface ValorTema {
  tema: Tema;
  alternar_tema: () => void;
}

const ContextoTema = createContext<ValorTema | null>(null);

function tema_inicial(): Tema {
  const guardado = leer_preferencia<Tema | null>('tema', null);
  if (guardado) return guardado;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
}

/**
 * Modo claro/oscuro (RNF13) guardado en el navegador.
 * Las pantallas públicas (inicio de sesión, registro, recuperación) siempre se ven en modo claro.
 */
export function ProveedorTema({ children }: { children: ReactNode }) {
  const [tema, establecer_tema_estado] = useState<Tema>(tema_inicial);

  // Sólo se guarda la preferencia: el tema lo aplica useAplicarTema() en las pantallas con sesión.
  useEffect(() => {
    guardar_preferencia('tema', tema);
  }, [tema]);

  const alternar_tema = useCallback(() => establecer_tema_estado((actual) => (actual === 'claro' ? 'oscuro' : 'claro')), []);
  const valor = useMemo(() => ({ tema, alternar_tema }), [tema, alternar_tema]);
  return <ContextoTema.Provider value={valor}>{children}</ContextoTema.Provider>;
}

export function useTema(): ValorTema {
  const valor = useContext(ContextoTema);
  if (!valor) throw new Error('useTema debe usarse dentro de ProveedorTema');
  return valor;
}

/**
 * Aplica el tema preferido mientras el componente que lo llama está montado (el diseño privado).
 * Al desmontarse (cerrar sesión, ir a una pantalla pública) la página vuelve al modo claro.
 */
export function useAplicarTema(): void {
  const { tema } = useTema();
  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    return () => {
      delete document.documentElement.dataset.tema;
    };
  }, [tema]);
}
