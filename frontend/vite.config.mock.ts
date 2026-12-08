import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { apiSimulada } from './mock/api_simulada';

/** Configuración del modo demostración (npm run dev:demo): igual que la normal, pero la API la simula Vite. */
export default defineConfig({
  plugins: [react(), apiSimulada()],
  resolve: { alias: { '@dominio': path.resolve(__dirname, '../backend/src/dominio') } },
  server: { port: 5173, fs: { allow: [path.resolve(__dirname, '..')] } },
});
