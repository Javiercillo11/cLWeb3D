/**
 * Anclas DOM → escena. Cada ancla es un hueco reservado en el HTML; la escena
 * encuadra en él a su protagonista. Las medidas se guardan para no leer layout
 * en cada frame: en coordenadas de documento, o de pantalla si el ancla es fija.
 */
export interface Anchor {
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
  /** El ancla vive en un elemento `position: fixed` (`data-c-fixed`): `y` es de pantalla. */
  fixed: boolean;
  /** Scroll en el que el protagonista descansa en esta ancla. */
  focus: number;
  data: DOMStringMap;
}

export class AnchorTrack {
  anchors: Anchor[] = [];
  constructor(private selector: string) {}

  measure() {
    const sy = scrollY;
    const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const clamp = (v: number) => Math.min(max, Math.max(0, v));
    this.anchors = [...document.querySelectorAll<HTMLElement>(this.selector)]
      .filter((el) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed' || el.closest('[data-header]'))
      .map((el) => {
        const r = el.getBoundingClientRect();
        const fixed = el.dataset.cFixed !== undefined;
        // `data-c-at`: el ancla se alcanza cuando ese elemento llega arriba de la pantalla.
        const at = el.dataset.cAt ? document.querySelector<HTMLElement>(el.dataset.cAt) : null;
        const y = fixed ? r.top : r.top + sy;
        const focus = at ? at.getBoundingClientRect().top + sy : fixed ? 0 : y + r.height / 2 - innerHeight / 2;
        return { el, x: r.left, y, w: r.width, h: r.height, fixed, focus: clamp(focus), data: el.dataset };
      })
      .sort((a, b) => a.focus - b.focus || a.y - b.y);
  }

  /** Par de anclas entre las que está el scroll y progreso suavizado entre ambas. */
  at(scroll: number): { a: Anchor; b: Anchor; t: number } | null {
    const list = this.anchors;
    if (!list.length) return null;
    let i = 0;
    while (i < list.length - 1 && scroll >= list[i + 1].focus) i++;
    const a = list[i];
    const b = list[Math.min(i + 1, list.length - 1)];
    const span = b.focus - a.focus;
    const raw = span > 0 ? Math.min(1, Math.max(0, (scroll - a.focus) / span)) : 0;
    return { a, b, t: raw * raw * (3 - 2 * raw) };
  }
}

export const num = (v: string | undefined, fallback: number) => (v === undefined || v === '' ? fallback : Number(v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));
