# cLoak Studios — web corporativa 3D

Landing de una sola página: Astro (estático) + Three.js + GSAP. El contenido vive en HTML semántico; el 3D es una isla decorativa que se carga en diferido y tiene respaldo sin WebGL.

## Comandos

- `npm run dev` — servidor de desarrollo (`http://localhost:4321/cLWeb3D/`).
- `npm run build` / `npm run preview` — compilación estática en `dist/` y vista previa.
- `npm test` — suite Playwright (compila y sirve la web en el puerto 4331).
- `npm run check` — tipos y diagnósticos de Astro.
- `npm run assets` — optimiza los GLB de `blender/out/web` hacia `public/assets/3d` (meshopt).
- `node tools/screens.mjs` — regenera las pantallas de ejemplo desde `tools/screens/index.html`.
- `node tools/poster.mjs` — regenera la imagen de respaldo de la C y `og.jpg` (necesita `npm run preview -- --port 4330`).
- `node tools/vitals.mjs` — LCP, CLS y peso en móvil simulado.

## Estructura

- `src/pages/index.astro` y `src/components/` — las cinco secciones.
- `src/styles/` — tokens de marca y estilos base.
- `src/scripts/` — arranque e intro (`app.ts`), carrusel, formulario y revelados.
- `src/three/` — isla 3D: `renderer` (único canvas y bucle), `stage` (escena, luces, entorno, halos), `models` (carga GLB), `materials`, `symbol` (la C), `devices` (portátil y móvil), `director` (coreografía GSAP), `quality` (calidad adaptativa), `anchors` (huecos DOM → escena).
- `blender/cloak_web.blend` — fuente de los modelos (escena `cLoak_Web`).

## Cómo se coloca el 3D

Cada protagonista se encuadra en un hueco del HTML: `[data-c]` para la C (con `data-c-fit`, `data-c-dim`, `data-c-halo`, `data-c-ry`, `data-c-rx`) y `[data-device]` para los dispositivos. Para mover o redimensionar un modelo basta con cambiar el CSS de su hueco.

## Pendiente de configurar

- **Formulario**: define `PUBLIC_FORM_ENDPOINT` (URL que acepte POST JSON) para activar el envío. Sin ella valida y muestra un aviso de que el envío no está conectado.
- **Dominio**: publicado bajo `/cLWeb3D`. Para `cloakstudios.app`, cambia `site` y `base` en `astro.config.mjs` y añade `public/CNAME`.
