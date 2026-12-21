import gsap from 'gsap';
import {
  AdditiveBlending,
  Color,
  DataTexture,
  Group,
  type Mesh,
  MeshStandardMaterial,
  type Object3D,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';
import { damp } from './anchors';
import { EASE } from './director';
import { loadModel } from './models';
import type { Stage } from './stage';

type Kind = 'pc' | 'ph';
interface Change {
  kind: Kind;
  screen: string;
  dir: 1 | -1;
  reason: 'slide' | 'device' | 'init';
}

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const LID_OPEN = -1.885; // rad (108°)
/** Caja visual de cada dispositivo (unidades de modelo) para encuadrarlo en su hueco. */
const BOX = { pc: { w: 3.3, h: 2.5 }, ph: { w: 1.2, h: 2.15 } };
/** Pose de reposo: de frente; el portátil, apenas desde arriba para que se vea el teclado. */
const REST = { pc: { pitch: 0.16, yaw: 0 }, ph: { pitch: 0, yaw: 0 } };
const PITCH_MAX = 0.6;
/** Segundos sin tocarlo antes de volver a la pose de reposo. */
const SETTLE_AFTER = 2.4;

/** Material de pantalla: mezcla dos capturas con un barrido de luz. */
function createScreenMaterial(black: Texture) {
  return new ShaderMaterial({
    uniforms: {
      uA: { value: black },
      uB: { value: black },
      uMix: { value: 1 },
      uPower: { value: 0 },
      uGlow: { value: new Color(0xb46bff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D uA; uniform sampler2D uB;
      uniform float uMix; uniform float uPower; uniform vec3 uGlow;
      void main() {
        float axis = (vUv.x + vUv.y * 0.3) / 1.3;
        float front = uMix * 1.3 - 0.15;
        float keep = smoothstep(front - 0.015, front + 0.015, axis);
        vec3 col = mix(texture2D(uB, vUv).rgb, texture2D(uA, vUv).rgb, keep);
        float moving = step(0.001, uMix) * step(uMix, 0.999);
        float d = (axis - front) / 0.07;
        col += uGlow * exp(-d * d) * moving;
        col *= uPower;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * Portátil y smartphone del carrusel de servicios. Comparten hueco y pantalla lógica.
 * Se giran arrastrando sobre su hueco (o con las flechas del teclado) y vuelven solos
 * a su pose de reposo.
 */
export class DeviceActor {
  readonly root = new Group();
  visible = false;

  private rig = new Group();
  private models = {} as Record<Kind, Object3D>;
  private screens = {} as Record<Kind, ShaderMaterial>;
  private lid?: Object3D;
  private keys?: MeshStandardMaterial;
  private textures = new Map<string, Promise<Texture>>();
  private loader = new TextureLoader();
  private black: Texture;
  private rect = { x: 0, y: 0, w: 1, h: 1 };
  /** Centro vertical de la sección (documento): el dispositivo se centra en la pantalla, no en su hueco. */
  private mid = 0;
  private kind: Kind = 'pc';
  private opened = false;
  private ready = false;
  /** Valores animados por GSAP. */
  private pose = { spin: 0, kick: 0, scale: 0.9 };
  private cur = { s: 0 };
  /** Giro que aplica el usuario, sumado a la pose de reposo. */
  private user = { yaw: 0, pitch: 0, vy: 0, vp: 0, held: false, idle: 0 };
  private swap?: gsap.core.Timeline;

  constructor(
    private stage: Stage,
    private el: HTMLElement,
  ) {
    const px = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    px.needsUpdate = true;
    this.black = px;
    this.root.add(this.rig);
    this.root.visible = false;
    stage.scene.add(this.root);
  }

  measure() {
    const r = this.el.getBoundingClientRect();
    this.rect = { x: r.left, y: r.top + scrollY, w: r.width, h: r.height };
    const s = (this.el.closest('section') ?? this.el).getBoundingClientRect();
    this.mid = s.top + scrollY + s.height / 2;
  }

  private texture(name: string) {
    let t = this.textures.get(name);
    if (!t) {
      t = this.loader.loadAsync(`${base}assets/screens/${name}.webp`).then((tex) => {
        tex.colorSpace = SRGBColorSpace;
        tex.flipY = false; // UV de glTF
        tex.anisotropy = 8;
        return tex;
      });
      this.textures.set(name, t);
    }
    return t;
  }

  async load() {
    const kind = (this.el.dataset.kind as Kind) ?? 'pc';
    const screen = this.el.dataset.screen ?? 'web-pc';
    const [laptop, phone, first] = await Promise.all([loadModel('laptop'), loadModel('phone'), this.texture(screen)]);
    this.models = { pc: laptop, ph: phone };

    // Reflejo del cristal sobre la pantalla: solo suma el brillo del entorno.
    const glass = new MeshStandardMaterial({
      color: 0x000000,
      roughness: 0.04,
      metalness: 0,
      // Con mapa propio: `envMapIntensity` no afecta al entorno de la escena.
      envMap: this.stage.scene.environment,
      envMapIntensity: 0.3,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    for (const k of ['pc', 'ph'] as Kind[]) {
      const mat = createScreenMaterial(this.black);
      this.screens[k] = mat;
      this.models[k].traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        const std = m.material as MeshStandardMaterial;
        if (std.name === 'Dev_Screen') m.material = mat;
        else if (std.name === 'Dev_Glass') {
          m.material = glass;
          m.renderOrder = 2;
        } else {
          if (std.name === 'Dev_KeyTop') {
            // Las leyendas hacen de retroiluminación; se encienden al abrir.
            this.keys = std;
            std.emissiveIntensity = 0;
            if (std.map) std.map.anisotropy = 8;
          }
        }
      });
    }
    this.lid = laptop.getObjectByName('Laptop_Lid');
    // Cada modelo se centra en su caja visual para girar sobre su centro.
    laptop.position.set(0, -0.98, 0.2);
    phone.position.set(0, 0, 0);
    this.rig.add(laptop, phone);

    this.setKind(kind);
    this.screens[kind].uniforms.uB.value = first;
    this.root.visible = true;
    this.ready = true;

    document.addEventListener('svc:change', (e) => this.onChange((e as CustomEvent<Change>).detail));
    this.bindInput();
    // El resto de capturas se descargan después, sin prisa.
    setTimeout(() => {
      document.querySelectorAll<HTMLElement>('[data-shot]').forEach((s) => this.texture(s.dataset.shot!));
    }, 1500);
  }

  /** Arrastrar (ratón, dedo o lápiz) y flechas del teclado giran el dispositivo. */
  private bindInput() {
    const el = this.el;
    const u = this.user;
    let lastX = 0;
    let lastY = 0;
    let lastT = 0;
    el.tabIndex = 0;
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
      const k = 3.6 / Math.max(240, this.rect.w);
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

    el.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-0.35, 0], ArrowRight: [0.35, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
      if (!step) return;
      // Las flechas aquí giran el dispositivo: no cambian de servicio ni de pantalla.
      e.preventDefault();
      e.stopPropagation();
      u.vy = step[0] * 6;
      u.vp = step[1] * 6;
      u.idle = 0;
    });
  }

  /** Entrada: el portátil aparece cerrado, se abre por la bisagra y la pantalla se enciende con un barrido. */
  open() {
    if (this.opened || !this.ready) return;
    this.opened = true;
    const s = this.screens[this.kind].uniforms;
    const tl = gsap.timeline();
    tl.to(this.pose, { scale: 1, duration: 1.0, ease: EASE }, 0);
    if (this.kind === 'pc' && this.lid) {
      this.lid.rotation.x = 0;
      tl.to(this.lid.rotation, { x: LID_OPEN, duration: 1.15, ease: 'power3.inOut' }, 0.1);
    }
    s.uPower.value = 1;
    s.uMix.value = 0;
    tl.to(s.uMix, { value: 1, duration: 0.9, ease: 'power2.inOut' }, this.kind === 'pc' ? 0.9 : 0.3);
    if (this.keys) tl.to(this.keys, { emissiveIntensity: 0.85, duration: 0.8, ease: 'power2.out' }, 0.9);
  }

  private async onChange(d: Change) {
    if (d.reason === 'init') return;
    const tex = await this.texture(d.screen);
    if (!this.opened) {
      // Aún no ha entrado en pantalla: se prepara el estado sin animar.
      this.setKind(d.kind);
      this.screens[d.kind].uniforms.uB.value = tex;
      return;
    }
    this.swap?.kill();
    const tl = (this.swap = gsap.timeline());

    if (d.kind !== this.kind) {
      // Cambio de dispositivo: medio giro, relevo de modelo al quedar de canto y vuelta.
      const to = d.kind;
      tl.to(this.pose, { spin: (Math.PI / 2) * d.dir, scale: 0.86, duration: 0.32, ease: 'power2.in' }, 0)
        .add(() => {
          this.setKind(to);
          const u = this.screens[to].uniforms;
          u.uA.value = tex;
          u.uB.value = tex;
          u.uMix.value = 1;
          u.uPower.value = 1;
          if (to === 'pc' && this.lid) this.lid.rotation.x = LID_OPEN;
          if (this.keys) this.keys.emissiveIntensity = 0.85;
          this.pose.spin = (-Math.PI / 2) * d.dir;
          // El dispositivo nuevo entra en su pose de reposo.
          Object.assign(this.user, { yaw: 0, pitch: 0, vy: 0, vp: 0 });
        })
        .to(this.pose, { spin: 0, scale: 1, duration: 0.48, ease: EASE });
      return;
    }
    // Mismo dispositivo: leve giro en la dirección del cambio y barrido de luz en la pantalla.
    const u = this.screens[this.kind].uniforms;
    u.uA.value = u.uMix.value > 0.5 ? u.uB.value : u.uA.value;
    u.uB.value = tex;
    u.uMix.value = 0;
    tl.to(u.uMix, { value: 1, duration: 0.6, ease: 'power2.inOut' }, 0)
      .to(this.pose, { kick: -0.3 * d.dir, duration: 0.22, ease: 'power2.out' }, 0)
      .to(this.pose, { kick: 0, duration: 0.5, ease: EASE }, 0.22);
  }

  private setKind(k: Kind) {
    this.kind = k;
    this.models.pc.visible = k === 'pc';
    this.models.ph.visible = k === 'ph';
  }

  update(dt: number, time: number, scroll: number, vh: number, covered: boolean) {
    if (!this.ready) return;
    const st = this.stage;
    const r = this.rect;
    const top = r.y - scroll;
    this.visible = !covered && top + r.h > -vh * 0.2 && top < vh * 1.2;
    this.root.visible = this.visible;
    if (!this.visible) return;

    // Giro del usuario: inercia al soltar y, tras un rato quieto, vuelta suave al reposo.
    const u = this.user;
    if (!u.held) {
      u.yaw += u.vy * dt;
      u.pitch = Math.min(PITCH_MAX, Math.max(-PITCH_MAX, u.pitch + u.vp * dt));
      u.vy = damp(u.vy, 0, 3.2, dt);
      u.vp = damp(u.vp, 0, 5, dt);
      u.idle += dt;
      if (u.idle > SETTLE_AFTER) {
        // Por el camino corto: nunca deshace vueltas completas.
        u.yaw = Math.atan2(Math.sin(u.yaw), Math.cos(u.yaw));
        u.yaw = damp(u.yaw, 0, 2.4, dt);
        u.pitch = damp(u.pitch, 0, 2.4, dt);
      }
    }

    const box = BOX[this.kind];
    // Alto disponible, simétrico respecto al centro de la pantalla y sin salirse del hueco.
    const mid = Math.min(Math.max(this.mid, r.y), r.y + r.h);
    const h = 2 * Math.min(mid - r.y, r.y + r.h - mid);
    const fit = Math.min(r.w / box.w, h / box.h);
    this.cur.s = this.cur.s ? damp(this.cur.s, fit, 10, dt) : fit;
    const scale = this.cur.s * st.unitsPerPx * this.pose.scale;
    const bob = u.held ? 0 : Math.sin(time * 0.8) * 0.02;
    this.root.position.set(st.toWorldX(r.x + r.w / 2), st.toWorldY(mid - scroll) + bob * scale, 0);
    this.root.scale.setScalar(scale);
    const rest = REST[this.kind];
    this.rig.rotation.set(rest.pitch + u.pitch, rest.yaw + u.yaw + this.pose.spin + this.pose.kick, 0);
  }
}
