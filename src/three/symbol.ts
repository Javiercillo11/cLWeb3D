import { Group, type Mesh, type MeshStandardMaterial } from 'three';
import { type Anchor, AnchorTrack, damp, lerp, num } from './anchors';
import { createSymbolMaterial, createSymbolUniforms } from './materials';
import { loadModel } from './models';
import type { Stage } from './stage';

/** Medidas del símbolo en unidades de modelo. */
const MODEL_W = 2.3816;
const MODEL_H = 2.0;
/** Logo completo (C + «cLoak STUDIOS»): ancho total y centro, medidos desde el centro de la C. */
const LOCKUP_W = 5.1654;
const LOCKUP_CX = 1.3919;
const PITCH_MAX = 0.6;
/** Segundos sin tocarlo antes de volver a la pose de reposo. */
const SETTLE_AFTER = 2.4;

/**
 * El logo, tal cual está modelado en cloak_logo_robusto.blend: misma geometría y mismos
 * materiales. Sigue a sus anclas `[data-c]`: en la portada es el logo completo (la C con
 * el rótulo «cLoak STUDIOS», ancla `data-c-lockup`) y, al avanzar, el rótulo se desvanece y la C vuela a su sitio en la cabecera. Los gestos (intro, barrido, construcción)
 * se suman encima mediante `pose`, que anima el director.
 */
export class SymbolActor {
  readonly root = new Group();
  readonly uniforms = createSymbolUniforms();
  readonly track = new AnchorTrack('[data-c]');
  /**
   * Desplazamientos animables sumados a la posición de reposo.
   * `center` (0..1) lleva la C al centro de la pantalla durante la animación de carga.
   */
  readonly pose = { rx: 0, ry: 0, rz: 0, scale: 1, float: 1, center: 0, word: 1 };
  /** Inclinación hacia el puntero (-1..1). */
  readonly pointer = { x: 0, y: 0 };
  visible = false;

  private mesh?: Mesh;
  /** C y rótulo; se desplaza para que el giro pivote en el centro de lo que se ve. */
  private body = new Group();
  private word?: Group;
  private wordMats: MeshStandardMaterial[] = [];
  private cur = { x: 0, y: 0, s: 0, dim: 1, rx: 0, ry: 0, px: 0, py: 0, lock: 0 };
  private first = true;
  /** Giro que aplica el usuario al arrastrar el logo en la portada. */
  private user = { yaw: 0, pitch: 0, vy: 0, vp: 0, held: false, idle: 0 };

  constructor(private stage: Stage) {
    this.root.visible = false;
    this.root.add(this.body);
    stage.scene.add(this.root);
  }

  async load() {
    const [model, word] = await Promise.all([loadModel('c-symbol'), loadModel('wordmark')]);
    word.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const mat = m.material as MeshStandardMaterial;
      mat.transparent = true;
      this.wordMats.push(mat);
    });
    this.word = word;
    this.body.add(word);
    model.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) this.mesh = m;
    });
    if (!this.mesh) throw new Error('c-symbol.glb sin malla');
    this.mesh.updateMatrix();
    this.uniforms.uObj.value.copy(this.mesh.matrix);
    this.mesh.material = createSymbolMaterial(this.uniforms);
    this.body.add(this.mesh);
    this.root.visible = true;
    const hero = document.querySelector<HTMLElement>('[data-c-lockup]');
    if (hero) this.bindInput(hero);
  }

  /** En la portada el logo se gira arrastrándolo (ratón, dedo o lápiz); al soltarlo vuelve solo. */
  private bindInput(el: HTMLElement) {
    const u = this.user;
    let lastX = 0;
    let lastY = 0;
    let lastT = 0;
    el.classList.add('is-live');
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      u.held = true;
      u.vy = u.vp = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = e.timeStamp;
      el.setPointerCapture(e.pointerId);
      el.classList.add('is-dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!u.held) return;
      const dt = Math.max(1, e.timeStamp - lastT) / 1000;
      // Una pasada de lado a lado del hueco es algo más de media vuelta.
      const k = 3.6 / Math.max(240, el.clientWidth);
      const dy = (e.clientX - lastX) * k;
      const dp = (e.clientY - lastY) * k * 0.7;
      u.yaw += dy;
      u.pitch = Math.min(PITCH_MAX, Math.max(-PITCH_MAX, u.pitch + dp));
      u.vy = dy / dt;
      u.vp = dp / dt;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = e.timeStamp;
    });
    const release = (e: PointerEvent) => {
      if (!u.held) return;
      u.held = false;
      u.idle = 0;
      // Si el puntero llevaba un rato quieto no hay inercia.
      if (e.timeStamp - lastT > 80) u.vy = u.vp = 0;
      el.classList.remove('is-dragging');
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  }

  simplify() {
    if (!this.mesh) return;
    const old = this.mesh.material as { dispose(): void };
    this.mesh.material = createSymbolMaterial(this.uniforms, true);
    old.dispose();
  }

  /** `covered`: hay un panel de la página abierto por debajo de la cabecera (menú móvil). */
  update(dt: number, time: number, scroll: number, vw: number, vh: number, covered: boolean) {
    const seg = this.track.at(scroll);
    if (!seg) {
      this.visible = false;
      this.root.visible = false;
      return;
    }
    const { a, b, t } = seg;
    const st = this.stage;
    const lockOf = (k: Anchor) => (k.data.cLockup !== undefined ? 1 : 0);
    // `data-c-fit` limita el alto; a lo ancho el logo puede ocupar todo su hueco.
    const fit = (k: Anchor) => Math.min(k.w / (lockOf(k) ? LOCKUP_W : MODEL_W), (k.h * num(k.data.cFit, 1)) / MODEL_H);
    const lock = lerp(lockOf(a), lockOf(b), t);
    const top = (k: Anchor) => k.y + k.h / 2 - (k.fixed ? 0 : scroll);

    const px = lerp(a.x + a.w / 2, b.x + b.w / 2, t);
    const py = lerp(top(a), top(b), t);
    const size = lerp(fit(a), fit(b), t); // px por unidad de modelo
    const dim = lerp(num(a.data.cDim, 1), num(b.data.cDim, 1), t);
    const ry = lerp(num(a.data.cRy, 0), num(b.data.cRy, 0), t);
    const rx = lerp(num(a.data.cRx, 0), num(b.data.cRx, 0), t);

    const c = this.cur;
    if (this.first) {
      Object.assign(c, { x: px, y: py, s: size, dim, ry, rx, lock });
      this.first = false;
    } else {
      // La posición va pegada al scroll; el resto se amortigua.
      c.x = damp(c.x, px, 22, dt);
      c.y = damp(c.y, py, 22, dt);
      c.s = damp(c.s, size, 14, dt);
      c.dim = damp(c.dim, dim, 8, dt);
      c.ry = damp(c.ry, ry, 6, dt);
      c.rx = damp(c.rx, rx, 6, dt);
      c.lock = damp(c.lock, lock, 14, dt);
    }
    c.px = damp(c.px, this.pointer.x, 4, dt);
    c.py = damp(c.py, this.pointer.y, 4, dt);

    // Giro del usuario: inercia al soltar y, tras un rato quieto, vuelta suave al reposo.
    const u = this.user;
    if (!u.held) {
      u.yaw += u.vy * dt;
      u.pitch = Math.min(PITCH_MAX, Math.max(-PITCH_MAX, u.pitch + u.vp * dt));
      u.vy = damp(u.vy, 0, 3.2, dt);
      u.vp = damp(u.vp, 0, 5, dt);
      u.idle += dt;
      // Fuera de la portada vuelve enseguida: en la cabecera el logo no se gira.
      if (u.idle > SETTLE_AFTER || lock < 0.5) {
        // Por el camino corto: nunca deshace vueltas completas.
        u.yaw = Math.atan2(Math.sin(u.yaw), Math.cos(u.yaw));
        u.yaw = damp(u.yaw, 0, 2.4, dt);
        u.pitch = damp(u.pitch, 0, 2.4, dt);
      }
    }

    // Animación de carga: la C ocupa el centro de la pantalla, sola.
    const k = this.pose.center;
    const x = lerp(c.x, vw / 2, k);
    const y = lerp(c.y, vh / 2, k);

    const halfH = (c.s * MODEL_H) / 2;
    // Con el menú abierto solo se ve si ya descansa en la cabecera.
    const docked = t > 0.98 && b.fixed;
    this.visible = c.s > 0.5 && c.dim > 0.01 && y + halfH * 2 > 0 && y - halfH * 2 < vh && !(covered && !docked);
    this.root.visible = this.visible;
    if (!this.visible) return;

    // Cuanto más pequeña, menos se mueve: en la cabecera queda casi quieta.
    const calm = Math.min(1, c.s / 60);
    const scale = c.s * st.unitsPerPx * this.pose.scale;
    const f = u.held ? 0 : this.pose.float * calm;
    const bob = Math.sin(time * 0.9) * 0.045 * f;
    this.root.position.set(st.toWorldX(x), st.toWorldY(y) + bob * scale, 0);
    this.root.scale.setScalar(scale);
    this.root.rotation.set(
      c.rx + this.pose.rx + u.pitch * c.lock + Math.sin(time * 0.7) * 0.03 * f + c.py * 0.1 * f,
      c.ry + this.pose.ry + u.yaw * c.lock + Math.sin(time * 0.5) * 0.09 * f + c.px * 0.22 * f,
      this.pose.rz,
    );
    this.uniforms.uDim.value = c.dim;

    // Rótulo: presente en la portada, se desvanece en cuanto la C emprende el viaje a la cabecera.
    this.body.position.x = -LOCKUP_CX * c.lock;
    const ink = Math.min(1, Math.max(0, c.lock * 2 - 1)) * this.pose.word;
    if (this.word) this.word.visible = ink > 0.01;
    for (const m of this.wordMats) m.opacity = ink;
  }
}
