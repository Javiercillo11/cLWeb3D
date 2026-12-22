/**
 * «Inicio» estando en Contacto, el de la sección y el del menú: la luz llena la página, resulta ser la de la puerta de la portada y la cámara retrocede
 * hasta que se ve entera. Sin movimiento permitido queda el enlace normal.
 *
 * Todo se dibuja en un lienzo del tamaño de la ventana, recortando la imagen: ampliar la portada con CSS obliga al
 * navegador a crear capas de miles de píxeles y bloquea el equipo.
 */
import gsap from 'gsap';

const root = document.documentElement;
const hero = document.querySelector<HTMLElement>('#portada')!;
const poster = hero?.querySelector<HTMLImageElement>('[data-hero-poster]');
const video = hero?.querySelector<HTMLVideoElement>('[data-hero-video]');

/** La puerta en el primer fotograma, en fracción de la imagen: centro, ancho y alto. */
const DOOR = {
  wide: { x: 0.5, y: 0.572, w: 0.1, h: 0.415 },
  tall: { x: 0.5, y: 0.704, w: 0.265, h: 0.284 },
};

const WHITE = '#fcfcfc'; // el de la puerta
const MAX_WIDTH = 1920; // px del lienzo: en movimiento no se nota y acota el coste en pantallas grandes

/** Cómo cae la imagen en la ventana (object-fit: cover), el centro de la puerta y la escala a la que la llena. */
function frame(W: number, H: number) {
  const d = matchMedia('(max-aspect-ratio: 2/3)').matches ? DOOR.tall : DOOR.wide;
  const [iw, ih] = [poster!.naturalWidth, poster!.naturalHeight];
  const k = Math.max(W / iw, H / ih);
  const [px, py] = getComputedStyle(poster!).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
  const [left, top] = [(W - iw * k) * px, (H - ih * k) * py];
  const [x, y] = [left + d.x * iw * k, top + d.y * ih * k];
  const fill = Math.max(Math.max(x, W - x) / ((d.w * iw * k) / 2), Math.max(y, H - y) / ((d.h * ih * k) / 2));
  return { k, left, top, x, y, scale: fill * 1.35 };
}

function leave(e: MouseEvent, link: HTMLElement) {
  if (!poster?.naturalWidth || !root.classList.contains('motion') || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const view = document.createElement('canvas');
  const ctx = view.getContext('2d');
  if (!ctx) return;
  e.preventDefault(); // scripts/snap.ts ya no anima este enlace
  if (root.classList.contains('portal')) return;
  // Mientras dura: ni saltos (snap.ts) ni el paso inverso del dispositivo a la portada (three/devices.ts).
  root.classList.add('portal');

  const [W, H] = [hero.offsetWidth, innerHeight];
  const res = Math.min(devicePixelRatio, MAX_WIDTH / W);
  view.className = 'portal-light';
  [view.width, view.height] = [Math.round(W * res), Math.round(H * res)];
  document.body.append(view);

  const box = link.getBoundingClientRect();
  const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const reach = Math.hypot(Math.max(from.x, W - from.x), Math.max(from.y, H - from.y));
  const s = { light: 0, zoom: 1, white: 1 };

  /** Luz que crece desde el botón: a 1, todo blanco. */
  const drawLight = () => {
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const r = Math.max(1, (s.light * reach) / 0.55);
    const g = ctx.createRadialGradient(from.x, from.y, 0, from.x, from.y, r);
    g.addColorStop(0, WHITE);
    g.addColorStop(0.55, WHITE);
    g.addColorStop(0.72, 'rgb(255 246 232 / 0.55)');
    g.addColorStop(1, 'rgb(255 246 232 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };

  let f = { k: 1, left: 0, top: 0, x: 0, y: 0, scale: 1 };
  /** La portada vista desde `scale` veces más cerca: solo se copia el trozo de imagen que se ve. */
  const drawZoom = () => {
    const z = f.scale ** s.zoom;
    const at = (v: number, o: number) => o + (v - o) / z; // de la ventana a la portada sin ampliar
    const [x0, y0] = [at(0, f.x), at(0, f.y)];
    ctx.drawImage(poster, (x0 - f.left) / f.k, (y0 - f.top) / f.k, W / z / f.k, H / z / f.k, 0, 0, W, H);
    if (s.white > 0) {
      ctx.globalAlpha = s.white;
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  };

  gsap
    .timeline({
      onComplete: () => {
        view.remove();
        root.classList.remove('portal');
      },
    })
    .to(s, { light: 1, duration: 0.95, ease: 'power2.in', onUpdate: drawLight })
    .add(() => {
      // Todo es blanco: se cambia de sitio sin que se vea.
      root.classList.add('is-snapping');
      scrollTo({ top: 0, behavior: 'instant' });
      root.classList.remove('is-snapping');
      f = frame(W, H);
      history.pushState(null, '', '#portada');
      hero.tabIndex = -1;
      hero.focus({ preventScroll: true });
    })
    // El vídeo espera en el primer fotograma, el mismo que se dibuja.
    .add(() => {
      if (!video?.readyState) return;
      video.pause();
      video.currentTime = 0;
    }, '+=0.15')
    // La puerta ya llena la ventana: se quita la luz y se retrocede.
    .to(s, { white: 0, duration: 0.35, ease: 'none' }, '+=0.05')
    .to(s, { zoom: 0, duration: 2.4, ease: 'power2.inOut', onUpdate: drawZoom }, '<')
    .add(() => void video?.play().catch(() => {}))
    .to(view, { opacity: 0, duration: 0.5, ease: 'power1.inOut' });
}

for (const a of document.querySelectorAll<HTMLElement>('[data-portal]')) a.addEventListener('click', (e) => leave(e, a));

// El del menú, solo desde Contacto; desde Servicios vuelve por la pantalla del dispositivo.
const contact = document.querySelector<HTMLElement>('#contacto');
const home = document.querySelector<HTMLElement>('[data-header] nav a[href="#portada"]');
home?.addEventListener('click', (e) => {
  if (contact && contact.getBoundingClientRect().top < innerHeight / 2) leave(e, home);
});
