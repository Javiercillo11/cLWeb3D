// Salto por pantallas: un gesto de scroll lleva, animado, a la sección siguiente o anterior.
// Rueda, teclado y enlaces internos se gestionan aquí; en pantallas táctiles el salto lo hace
// el navegador con `scroll-snap` (ver base.css). Sin movimiento permitido el scroll es el normal.
import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';

const root = document.documentElement;
const sections = [...document.querySelectorAll<HTMLElement>('main > section')];

if (root.classList.contains('motion') && sections.length > 1) {
  gsap.registerPlugin(ScrollToPlugin, CustomEase);
  const ease = CustomEase.create('snap', '.6,0,.2,1');
  const DURATION = 0.9;
  /** Margen (px) para dar por alcanzado el borde de una sección. */
  const EDGE = 4;

  let tween: gsap.core.Tween | undefined;
  let lockedUntil = 0;
  let lastWheel = 0;
  let lastDelta = 0;

  const topOf = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
  const busy = () => !!tween?.isActive();

  function animate(y: number) {
    const max = root.scrollHeight - innerHeight;
    const to = Math.round(Math.min(max, Math.max(0, y)));
    tween?.kill();
    if (Math.abs(to - scrollY) < 2) return;
    // Mientras dura el salto el ajuste nativo no debe corregir cada paso.
    root.classList.add('is-snapping');
    tween = gsap.to(window, {
      scrollTo: { y: to, autoKill: false },
      duration: DURATION,
      ease,
      onComplete: () => {
        root.classList.remove('is-snapping');
        lockedUntil = performance.now() + 120;
      },
      onInterrupt: () => root.classList.remove('is-snapping'),
    });
  }

  /** Sección en la que está la parte alta de la pantalla. */
  function current() {
    let i = 0;
    while (i < sections.length - 1 && topOf(sections[i + 1]) <= scrollY + EDGE) i++;
    return i;
  }

  /**
   * Destino de un paso en la dirección dada, o `null` si toca scroll normal: dentro de
   * una sección más alta que la pantalla, o más allá de la primera o la última.
   */
  function target(dir: 1 | -1): number | null {
    const i = current();
    const top = topOf(sections[i]);
    const bottom = top + sections[i].offsetHeight;
    if (dir > 0) {
      if (bottom - (scrollY + innerHeight) > EDGE || i === sections.length - 1) return null;
      return topOf(sections[i + 1]);
    }
    if (scrollY - top > EDGE || i === 0) return null;
    // Al volver, una sección alta se retoma por su final.
    const prev = sections[i - 1];
    const prevTop = topOf(prev);
    return Math.max(prevTop, prevTop + prev.offsetHeight - innerHeight);
  }

  addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.deltaY === 0) return;
      const now = performance.now();
      // Gesto nuevo: tras una pausa, o cuando el impulso crece (la inercia del trackpad solo decae).
      const fresh = now - lastWheel > 140 || Math.abs(e.deltaY) > Math.abs(lastDelta) * 1.3 + 4;
      lastWheel = now;
      lastDelta = e.deltaY;
      if (busy()) return e.preventDefault();
      const to = target(e.deltaY > 0 ? 1 : -1);
      if (to === null) return;
      e.preventDefault();
      if (now >= lockedUntil && fresh) animate(to);
    },
    { passive: false },
  );

  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const el = e.target as HTMLElement;
    if (el.closest?.('input, textarea, select, [contenteditable], [data-device]')) return;
    const space = e.key === ' ';
    if (space && el.closest('button, a, summary')) return;
    let to: number | null = null;
    if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = root.scrollHeight;
    else if (e.key === 'PageDown' || e.key === 'ArrowDown' || (space && !e.shiftKey)) to = target(1);
    else if (e.key === 'PageUp' || e.key === 'ArrowUp' || (space && e.shiftKey)) to = target(-1);
    else return;
    if (busy()) return e.preventDefault();
    if (to === null) return;
    e.preventDefault();
    animate(to);
  });

  // Enlaces internos a una sección: mismo salto animado.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const el = sections.find((s) => s.id && s.id === a.hash.slice(1));
    if (!el) return;
    e.preventDefault();
    animate(topOf(el));
    history.pushState(null, '', a.hash);
    // El foco sigue al destino, como en la navegación nativa por ancla.
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  });
}
