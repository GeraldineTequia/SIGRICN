import { Droplets, HeartHandshake, Home, Package, Pill, Shirt, Sparkles, Truck, Utensils, type LucideIcon } from 'lucide-react';
import { catalogos_vigentes, type TipoCatalogo } from '@dominio/reglas/catalogos_dinamicos';

/** Traducción de la clave de icono guardada en la colección Catalogos al icono de la interfaz. */
const ICONOS: Record<string, LucideIcon> = {
  agua: Droplets,
  alimentos: Utensils,
  albergue: Home,
  salud: Pill,
  ropa: Shirt,
  higiene: Sparkles,
  transporte: Truck,
  apoyo: HeartHandshake,
  general: Package,
};

/** Icono del elemento de catálogo indicado (el administrador lo elige al crear o editar el elemento). */
export function IconoCatalogo({ tipo, valor, tamano = 16 }: { tipo: TipoCatalogo; valor: string; tamano?: number }) {
  const icono = catalogos_vigentes.buscar(tipo, valor)?.icono ?? 'general';
  const Icono = ICONOS[icono] ?? Package;
  return <Icono size={tamano} aria-hidden="true" />;
}
