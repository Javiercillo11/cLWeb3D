import gsap from 'gsap';
import {
  BoxGeometry,
  Color,
  CustomBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
  ZeroFactor,
} from 'three';
import type { Stage } from './stage';

/** Luz cálida de la bombilla. */
const WARM = 0xfff0dc;
/** Difusor de la lámpara apagada. */
const GLASS = 0x3f3d3b;
/**
 * Medidas en píxeles desde el borde superior de la pantalla. Es una lámpara cuadrada mínima:
 * un cable fino y un cuadrado luminoso con su marco, todo en 20 px, por encima del menú.
 */
const CABLE = { w: 1.2, h: 6 };
const SIDE = 11;
const FRAME = 1.5;
const CENTER = 6 + FRAME + SIDE / 2;

/**
 * Lámpara cuadrada sobre la cabecera, centrada y fija: es la luz de toda la web. Ilumina desde arriba
 * el logo y los dispositivos (luz puntual) y deja ver su resplandor sobre la página; los textos
 * recogen la misma luz en CSS (ver base.css). Se apaga y se enciende pulsándola (`lamp:set`),
 * y a oscuras la escena se queda con un resto de luz de ambiente.
 */
export class Lamp {
  readonly root = new Group();
  /** Encendido (0..1), animable: la animación de carga la enciende con un parpadeo. */
  power = 1;
  /** Interruptor (0..1): lo que el usuario decide al pulsar la bombilla. */
  private on = 1;
  /**
   * Luz de relleno (0..1) para la animación de carga: con la lámpara aún apagada, el logo
   * se presenta con su luz de estudio.
   */
  fill = 0;
  private warm = new Color(WARM);
  visible = false;

  private light = new PointLight(WARM, 0, 0, 2);
  private box = new BoxGeometry(1, 1, 1);
  private cable = new Mesh(this.box, new MeshBasicMaterial({ color: 0x2c2c31 }));
  private frame = new Mesh(this.box, new MeshBasicMaterial({ color: 0x6f6d75 }));
  /** Difusor: el cuadrado que se ilumina. */
  private panel = new Mesh(this.box, new MeshBasicMaterial({ color: WARM, depthTest: false }));
  private glow: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(private stage: Stage) {
    this.panel.renderOrder = 3;
    // Resplandor: suma luz sobre la página sin tapar nada (el canvas es transparente).
    this.glow = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
        uniforms: { uPower: { value: 0 }, uColor: { value: new Color(WARM) } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform float uPower; uniform vec3 uColor;
          void main() {
            // El foco está en lo alto del plano: halo corto alrededor y un haz ancho y tenue hacia abajo.
            vec2 p = vec2(vUv.x - 0.5, 0.94 - vUv.y);
            float d = length(p * vec2(1.0, 0.72));
            float halo = exp(-d * 28.0) * 0.6;
            float beam = exp(-d * 5.0) * smoothstep(-0.02, 0.3, p.y) * 0.04;
            float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
            float a = (halo + beam) * uPower;
            // Tramado solo donde hay luz: evita bandas sin aclarar el negro del fondo.
            vec3 col = uColor * a + (n - 0.5) / 255.0 * smoothstep(0.0, 0.02, a);
            gl_FragColor = vec4(max(col, 0.0), 0.0);
          }`,
      }),
    );
    this.glow.renderOrder = -1;
    this.root.add(this.light, this.cable, this.frame, this.panel, this.glow);
    this.root.visible = false;
    stage.scene.add(this.root);
    document.addEventListener('lamp:set', (e) => {
      const lit = (e as CustomEvent<boolean>).detail;
      gsap.to(this, { on: lit ? 1 : 0, duration: lit ? 0.5 : 0.35, ease: 'power2.out', overwrite: true });
    });
  }

  /** `covered`: el menú móvil está abierto; la bombilla no debe verse encima. */
  update(vw: number, vh: number, covered: boolean) {
    const st = this.stage;
    const y = CENTER;
    const power = this.power * this.on;
    // A oscuras, logo y dispositivos conservan un resto de luz de ambiente.
    st.scene.environmentIntensity = 0.22 + 0.78 * Math.max(power, this.fill);
    this.visible = !covered;
    this.root.visible = this.visible;
    if (!this.visible) return;

    const u = st.unitsPerPx;
    const wx = st.toWorldX(vw / 2);
    const wy = st.toWorldY(y);
    this.cable.position.set(wx, st.toWorldY(CABLE.h / 2), 0);
    this.cable.scale.set(CABLE.w * u, CABLE.h * u, CABLE.w * u);
    const outer = (SIDE + FRAME * 2) * u;
    this.frame.position.set(wx, wy, 0);
    this.frame.scale.set(outer, outer, 2 * u);
    this.panel.position.set(wx, wy, 0);
    this.panel.scale.set(SIDE * u, SIDE * u, 2 * u);
    // Apagada sigue viéndose, como un difusor sin luz: es lo que hay que pulsar para encenderla.
    this.panel.material.color.set(GLASS).lerp(this.warm, power);
    // La luz, algo por delante del plano del logo, para que bañe sus caras frontales.
    this.light.position.set(wx, wy, 2.2);
    this.light.intensity = 15 * power;
    const size = Math.max(vw, vh) * 1.5 * u;
    this.glow.position.set(wx, wy - size * 0.44, 0);
    this.glow.scale.set(size, size, 1);
    this.glow.material.uniforms.uPower.value = power;
  }
}
