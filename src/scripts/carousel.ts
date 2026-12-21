// Carrusel de servicios. Gestiona el estado (servicio y dispositivo), la
// accesibilidad y el teclado; la escena 3D escucha el evento `svc:change`. Arrastrar sobre
// el dispositivo lo gira (ver three/devices.ts): los servicios se cambian con las flechas.
export type Kind = 'pc' | 'ph';
export interface SvcChange {
  index: number;
  kind: Kind;
  screen: string;
  dir: 1 | -1;
  reason: 'slide' | 'device' | 'init';
}

const root = document.querySelector<HTMLElement>('[data-carousel]');
if (root) {
  const slides = [...root.querySelectorAll<HTMLElement>('[data-slide]')];
  const live = root.querySelector<HTMLElement>('[data-live]')!;
  const toggle = root.querySelector<HTMLElement>('[data-toggle]')!;
  const toggleBtns = [...toggle.querySelectorAll<HTMLButtonElement>('button')];
  const device = root.querySelector<HTMLElement>('[data-device]')!;
  const shots = [...root.querySelectorAll<HTMLElement>('[data-shot]')];

  let index = 0;
  let wanted: Kind = 'pc'; // preferencia del usuario; se mantiene entre servicios que la admiten

  const kindFor = (i: number): Kind => (slides[i].dataset.pc && wanted === 'pc' ? 'pc' : 'ph');
  const screenFor = (i: number, k: Kind) => slides[i].dataset[k]!;

  function render(dir: 1 | -1, reason: SvcChange['reason'], prev = index) {
    const kind = kindFor(index);
    const screen = screenFor(index, kind);

    if (reason === 'slide') {
      const from = slides[prev];
      const to = slides[index];
      // El título sale hacia un lado y el nuevo entra desde el contrario.
      from.style.setProperty('--dir', String(-dir));
      to.classList.add('no-anim');
      to.style.setProperty('--dir', String(dir));
      void to.offsetWidth;
      to.classList.remove('no-anim');
    }
    slides.forEach((s, i) => {
      s.classList.toggle('is-active', i === index);
      s.toggleAttribute('inert', i !== index);
    });

    // El selector solo aparece cuando el servicio tiene versión de PC y de móvil.
    toggle.hidden = !slides[index].dataset.pc;
    toggleBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
    device.dataset.kind = kind;
    device.dataset.screen = screen;
    shots.forEach((s) => s.classList.toggle('is-active', s.dataset.shot === screen));

    if (reason !== 'init') {
      const title = slides[index].querySelector('h3')!.textContent;
      live.textContent =
        reason === 'device'
          ? `Vista de ${kind === 'pc' ? 'PC' : 'móvil'}`
          : `Servicio ${index + 1} de ${slides.length}: ${title}`;
    }
    document.dispatchEvent(
      new CustomEvent<SvcChange>('svc:change', { detail: { index, kind, screen, dir, reason } }),
    );
  }

  function go(to: number, dir?: 1 | -1) {
    const n = slides.length;
    const next = ((to % n) + n) % n;
    if (next === index) return;
    const prev = index;
    const d = dir ?? (next > index ? 1 : -1);
    index = next;
    render(d, 'slide', prev);
  }

  root.querySelector('[data-prev]')!.addEventListener('click', () => go(index - 1, -1));
  root.querySelector('[data-next]')!.addEventListener('click', () => go(index + 1, 1));
  toggleBtns.forEach((b) =>
    b.addEventListener('click', () => {
      const k = b.dataset.kind as Kind;
      if (k === wanted && kindFor(index) === k) return;
      wanted = k;
      render(k === 'ph' ? 1 : -1, 'device');
    }),
  );

  root.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest('a')) return;
    if (e.key === 'ArrowRight') go(index + 1, 1);
    else if (e.key === 'ArrowLeft') go(index - 1, -1);
  });

  render(1, 'init');
}
