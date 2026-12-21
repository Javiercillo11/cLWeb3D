import { defineConfig } from 'astro/config';

// Publicación inicial en GitHub Pages bajo la ruta del repositorio.
// Al pasar a cloakstudios.app: site = 'https://cloakstudios.app' y base = '/'.
export default defineConfig({
  site: 'https://javiercillo11.github.io',
  base: '/cLWeb3D',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
});
