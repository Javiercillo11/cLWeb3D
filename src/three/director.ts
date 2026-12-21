import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import type { Lamp } from './lamp';
import type { SymbolActor } from './symbol';

gsap.registerPlugin(CustomEase);
/** Curva de marca. */
export const EASE = CustomEase.create('brand', '.22,1,.36,1');

/** Segundos que el logo pasa solo, en el centro, antes de que entre el resto de la web. */
const REVEAL_AT = 2.4;
/** Margen para que todo el contenido haya entrado antes de encender la lámpara. */
const LAMP_AFTER = 1.45;

/** Coreografía del logo y de la lámpara: animación de carga, barridos de luz y gestos por sección. */
export class Director {
  private intro?: gsap.core.Timeline;
  private sweepTween?: gsap.core.Timeline;
  private buildTween?: gsap.core.Timeline;

  constructor(
    private symbol: SymbolActor,
    private lamp: Lamp,
  ) {}

  /**
   * Animación de carga, en tres tiempos:
   * 1. El logo, solo en el centro de la pantalla, se revela con un barrido de luz y un giro.
   * 2. Baja a su sitio en la portada y `onReveal` deja entrar el resto de la web, aún en penumbra.
   * 3. Con todo en su sitio, la lámpara se enciende con un parpadeo (`onLampOn`).
   * Con `centered` en falso (la web ya está a la vista) se salta el primer tiempo: el logo se
   * revela directamente en su sitio.
   */
  playIntro(centered: boolean, onReveal: () => void, onLampOn: () => void): Promise<void> {
    const { uniforms: u, pose } = this.symbol;
    const lamp = this.lamp;
    u.uReveal.value = -2.2;
    u.uEdgeI.value = 3;
    Object.assign(pose, { rx: 0.42, ry: -1.05, rz: -0.08, scale: centered ? 1.3 : 0.9, float: 0, center: centered ? 1 : 0, word: 0 });
    // La lámpara empieza apagada; el logo se presenta con su propia luz de estudio.
    lamp.power = 0;
    lamp.fill = 1;

    return new Promise((resolve) => {
      const tl = (this.intro = gsap.timeline({ onComplete: resolve }));
      // Barrido luminoso que revela la C.
      tl.to(u.uReveal, { value: 2.4, duration: 1.4, ease: 'power2.inOut' }, 0.05)
        .to(u.uEdgeI, { value: 0, duration: 0.5, ease: 'power2.out' }, 1.2)
        // Giro desde una posición ligeramente inclinada.
        .to(pose, { rx: 0, ry: 0, rz: 0, duration: 2.2, ease: EASE }, 0.05)
        // El rótulo «cLoak STUDIOS» aparece junto a la C ya revelada.
        .to(pose, { word: 1, duration: 0.8, ease: 'power2.out' }, 1.05)
        // Reflejo magenta recorriendo la superficie.
        .add(this.sweepTimeline(1.0), 1.35);
      let lampAt: number;
      if (centered) {
        // El logo cede el centro: baja a su hueco de la portada mientras entra el resto de la web.
        tl.add(onReveal, REVEAL_AT).to(pose, { center: 0, scale: 1, duration: 1.1, ease: EASE }, REVEAL_AT);
        lampAt = REVEAL_AT + LAMP_AFTER;
      } else {
        tl.to(pose, { scale: 1, duration: 1.4, ease: EASE }, 0.05);
        lampAt = 1.6;
      }
      // La lámpara se enciende con un parpadeo y toma el relevo de la luz de relleno.
      tl.add(onLampOn, lampAt)
        .to(lamp, { power: 0.7, duration: 0.07 }, lampAt)
        .to(lamp, { power: 0.08, duration: 0.07 }, lampAt + 0.09)
        .to(lamp, { power: 0.9, duration: 0.06 }, lampAt + 0.2)
        .to(lamp, { power: 0.3, duration: 0.06 }, lampAt + 0.28)
        .to(lamp, { power: 1, duration: 0.5, ease: 'power2.out' }, lampAt + 0.38)
        .to(lamp, { fill: 0, duration: 0.5 }, lampAt + 0.38)
        // La flotación entra al final, sin salto.
        .to(pose, { float: 1, duration: 0.9, ease: 'power1.inOut' }, lampAt - 0.6);
    });
  }

  skipIntro() {
    this.intro?.progress(1);
  }

  /** Barrido de luz magenta sobre la superficie; interrumpible. */
  sweep(duration = 0.9) {
    if (this.intro?.isActive()) return;
    this.sweepTween?.kill();
    this.sweepTween = this.sweepTimeline(duration);
  }

  /** Gesto de construcción: la C gira un cuarto, encaja y vuelve con un destello. */
  build() {
    if (this.intro?.isActive()) return;
    const pose = this.symbol.pose;
    this.buildTween?.kill();
    this.buildTween = gsap
      .timeline()
      .to(pose, { ry: pose.ry + 0.9, rz: -0.12, scale: 1.08, duration: 0.3, ease: 'power2.out' })
      .to(pose, { ry: 0, rz: 0, scale: 1, duration: 0.8, ease: EASE });
    this.sweep(0.8);
  }

  private sweepTimeline(duration: number) {
    const u = this.symbol.uniforms;
    return gsap
      .timeline()
      .set(u.uSweep, { value: -2.3 })
      .to(u.uSweep, { value: 2.5, duration, ease: 'power1.inOut' }, 0)
      .to(u.uSweepI, { value: 1.5, duration: duration * 0.3, ease: 'power1.out' }, 0)
      .to(u.uSweepI, { value: 0, duration: duration * 0.45, ease: 'power1.in' }, duration * 0.55);
  }
}
