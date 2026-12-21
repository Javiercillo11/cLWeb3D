# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Astro (static output) + Three.js + GSAP (ScrollToPlugin), modelos hechos en Blender y optimizados con gltf-transform, pruebas con Playwright. Fijado por el brief del usuario. Despliegue en GitHub Pages; primero en la URL del repo (`/cLWeb3D`), el dominio `cloakstudios.app` se decide más adelante.

## Users
Dueños y responsables de negocios locales y pymes, por igual, que quieren digitalizar su negocio y no tienen por qué tener perfil técnico. Llegan a la web para entender qué hace cLoak Studios y pedir un proyecto.

## Product Purpose
Web corporativa de una sola página de cLoak Studios. Presenta los servicios, el proceso de trabajo y a la persona detrás del estudio, y lleva al visitante a enviar una solicitud de contacto.

## Positioning
Un estudio unipersonal: Javier Sánchez trata directamente con cada cliente y construye soluciones a medida, con código mantenible y diseño cuidado.

## Operating Context
Una única landing con cinco secciones a pantalla completa: Portada, Servicios, Proceso, Sobre cLoak, Contacto. Un gesto de scroll salta, animado, a la sección siguiente. Servicios ofrecidos: páginas web para negocios, aplicaciones de gestión de pedidos, carta digital con QR, QR para conseguir reseñas.

## Capabilities and Constraints
- El contenido vive en HTML semántico y debe funcionar sin WebGL y sin JavaScript.
- El 3D se carga en diferido y nunca tapa ni bloquea los controles. El salto por pantallas respeta el scroll normal dentro de una sección más alta que la pantalla, con movimiento reducido y sin JavaScript.
- La web abre con una animación de carga de la C 3D, sola sobre negro; durante 2-3 s; después entra el contenido en penumbra (como muy tarde a los 4,5 s) y por último se enciende la lámpara. Es una decisión de marca que retrasa el LCP de la portada por encima del objetivo general.
- Una bombilla fija sobre la cabecera es la luz de toda la web: ilumina el logo y los dispositivos, los títulos recogen su luz y, al pulsarla, se apaga y deja la página en penumbra.
- Portátil y móvil de Servicios son modelos propios (`blender/build_devices.py`), sin marcas de terceros y con la C de cLoak en la trasera; se giran arrastrando o con las flechas.
- Objetivos: Lighthouse móvil 90+, LCP < 2,5 s, CLS < 0,1, INP < 200 ms.
- Los proyectos mostrados en los dispositivos son ficticios; la propia captura lleva el rótulo «Proyecto de ejemplo».
- Sin decidir: proveedor de envío del formulario (por ahora no envía a ningún sitio), dominio final, texto definitivo de «Sobre cLoak».

## Brand Commitments
- Nombre: cLoak Studios. Símbolo: la C tridimensional con degradado magenta-violeta.
- Paleta: fondo negro `#000` en toda la web, Electric Violet `#8B5CF6`, magenta `#D400F0`, violeta profundo `#7C00C4`, Deep Plum `#180823`, texto `#F7F4FF` / `#A9A1B8`.
- Tipografías: Plus Jakarta Sans (titulares), Inter (contenido e interfaz), JetBrains Mono (numeración e indicadores).
- Curva de movimiento de marca: `cubic-bezier(.22,1,.36,1)`.
- Titular: «Digitalizamos tu negocio. Construimos lo que sueñas.»
- Un único elemento protagonista iluminado por composición; sin exceso de neón, cristal ni gradientes.

## Evidence on Hand
- El logo 3D de la portada es el de `cloak_logo_robusto.blend` (C + «cLoak STUDIOS», materiales originales) en su copia limada `blender/cloak_logo_limado.blend`: mismas caras de frente, con los cantos de la C alisados por `blender/file_logo.py` (exportación: `blender/export_logo.py`), con luz neutra de estudio; se gira arrastrándolo. En la cabecera va el logo de la guía (`cloak_studios_logo_transparente.png`). `blender/out/export/logo.glb` (símbolo C y textos), HDRI de estudio `studio-512.hdr` / `studio-1k.hdr`.
- No hay testimonios, clientes, cifras ni precios: no inventar ninguno.

## Product Principles
- El contenido y la legibilidad van antes que el efecto.
- El 3D mejora la experiencia y nunca es un obstáculo.
- Trato directo: la web habla claro, sin jerga.
- Cada control hace algo; nada decorativo que parezca interactivo.

## Accessibility & Inclusion
WCAG 2.2 AA. Navegación completa con teclado, foco visible, `prefers-reduced-motion` respetado (sin intro, flotación, giros, salto por pantallas ni animaciones ligadas al scroll).
