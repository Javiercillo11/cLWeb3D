// Arranque de la página: animación de carga con la C y carga diferida de la isla 3D.
import './reveal';
import './snap';
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.querySelector<HTMLCanvasElement>('[data-stage]');
const skipBtn = document.querySelector<HTMLButtonElement>('[data-skip-intro]');

/**
 * Plazo, desde el inicio de la navegación, para que el 3D empiece la animación de carga. Si no
 * llega a tiempo (red o equipo lentos), el contenido se muestra ya y el logo aparecerá en su sitio.
 */
const START_BY_MS = 1500;
let startTimer = 0;
/** Tope de CSS (base.css) que muestra el contenido aunque el hilo principal esté ocupado. */
const CSS_REVEAL_MS = 4500;
let handle: { skipIntro(): void } | undefined;
let introEnded = false;
let skipped = false;

// Lámpara: pulsarla apaga o enciende la luz de toda la web.
const lampBtn = document.querySelector<HTMLButtonElement>('[data-lamp]');
function setLamp(lit: boolean) {
  root.classList.toggle('lamp-off', !lit);
  lampBtn?.setAttribute('aria-pressed', String(lit));
}
lampBtn?.addEventListener('click', () => {
  const lit = root.classList.contains('lamp-off');
  setLamp(lit);
  document.dispatchEvent(new CustomEvent('lamp:set', { detail: lit }));
});
/** Final de la animación de carga: la lámpara, apagada hasta entonces, se enciende. */
let lampStarted = false;
function lampOn() {
  if (lampStarted) return;
  lampStarted = true;
  setLamp(true);
}

/** Fin de la animación de carga: entran la cabecera y el contenido de la portada. */
function endIntro() {
  if (introEnded) return;
  introEnded = true;
  // Si llega tarde, el tope de CSS ya ha mostrado el contenido: no se vuelve a animar su entrada.
  if (performance.now() > CSS_REVEAL_MS) root.classList.add('intro-skip');
  root.classList.add('intro-done');
  performance.mark('intro-done');
  skipEvents.forEach((ev) => removeEventListener(ev, skipIntro));
}
/** Salto por parte del usuario: todo queda en su estado final, sin transiciones. */
function skipIntro() {
  skipped = true;
  if (!introEnded) root.classList.add('intro-skip');
  handle?.skipIntro();
  endIntro();
  lampOn();
}
const skipEvents = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
const wantsIntro = root.classList.contains('motion') && root.classList.contains('gl-pending') && scrollY <= 40 && !location.hash;

if (wantsIntro) {
  // La web arranca a oscuras: el contenido entra en penumbra y luego se enciende la lámpara.
  setLamp(false);
  setTimeout(lampOn, 9000); // por si el 3D no llega a encenderla
  // Cualquier interacción salta la animación de inmediato.
  skipEvents.forEach((ev) => addEventListener(ev, skipIntro, { passive: true, once: true }));
  skipBtn?.addEventListener('click', skipIntro);
  startTimer = window.setTimeout(endIntro, Math.max(0, START_BY_MS - performance.now()));
} else {
  skipIntro();
}


async function start3D() {
  if (!canvas || !root.classList.contains('gl-pending')) return;
  try {
    const { boot } = await import('../three/index');
    const h = await boot(canvas, {
      // Se decide en el momento de empezar: si la web ya se ha mostrado, el logo se revela en su sitio.
      intro: () => {
        clearTimeout(startTimer);
        const mode = skipped ? 'none' : introEnded ? 'in-place' : 'full';
        // Por reloj, por si los fotogramas van lentos y la animación se alarga: el contenido no espera más.
        if (mode === 'full') setTimeout(endIntro, 3200);
        if (mode !== 'none') setTimeout(lampOn, 5200);
        return mode;
      },
      onReveal: endIntro,
      onLampOn: lampOn,
    });
    handle = h;
    if (skipped) h.skipIntro();
  } catch (err) {
    // Sin WebGL (o si falla la carga) queda la imagen de respaldo.
    root.classList.remove('gl-pending', 'gl-on');
    endIntro();
    lampOn();
    console.info('[cLoak] 3D no disponible, se usa el render de respaldo.', err);
  }
}

if (!reduced) {
  // Tras el primer pintado, para no competir con el contenido.
  requestAnimationFrame(() => setTimeout(start3D, 0));
}
