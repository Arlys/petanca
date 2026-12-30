import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// Todo el juego acaba en un único dist/index.html que se abre con doble clic.
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { chunkSizeWarningLimit: 8000 } });
