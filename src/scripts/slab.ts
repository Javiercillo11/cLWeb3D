/**
 * El marco de piedra del formulario: un trozo del muro de Servicios (three/room.ts), con el borde roto, canto y la
 * misma luz cálida. Es un sombreador en un lienzo propio detrás del formulario, que solo se dibuja cuando algo cambia.
 * Sin WebGL no se pone `has-slab` y queda el recuadro liso de Contact.astro.
 */
import gsap from 'gsap';

const slab = document.querySelector<HTMLElement>('[data-slab]');
const canvas = slab?.querySelector('canvas');
const motion = document.documentElement.classList.contains('motion');
const TILT = 2.4; // grados

const VERT = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';
const FRAG = /* glsl */ `
  precision highp float;
  uniform vec2 uRes, uHalf, uSide, uLamp; // uSide: hacia dónde asoma el canto, en px
  uniform float uPx, uFrame, uRadius, uRest, uLap;
  const vec3 WARM = vec3(1.0, 0.94, 0.87);
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float mixed(vec2 i, vec2 f) {
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float noise(vec2 p) { vec2 f = fract(p); return mixed(floor(p), f * f * (3.0 - 2.0 * f)); }
  // Sin suavizar: da caras planas y aristas, como una rotura.
  float facet(vec2 p) { return mixed(floor(p), fract(p)); }
  float rough(vec2 p) { return noise(p) * 0.5 + noise(p * 2.3 + 4.1) * 0.3 + noise(p * 5.1 + 9.7) * 0.2; }
  float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
  // Contorno roto de la losa: negativo dentro.
  float outline(vec2 p) {
    vec2 q = p + 900.0;
    return box(p, uHalf + uFrame * 0.72, uRadius * 0.6) + uFrame * ((facet(q / (uFrame * 2.1)) - 0.5) * 0.75 + (facet(q / (uFrame * 0.7) + 7.0) - 0.5) * 0.3);
  }
  float height(vec2 p) {
    float o = clamp(-outline(p) / (uFrame * 0.6), 0.0, 1.0);
    float lip = smoothstep(0.0, uFrame * 0.16, box(p, uHalf, uRadius));
    vec2 q = p + 900.0;
    return uFrame * (0.5 * o * (2.0 - o) * mix(0.4, 1.0, lip) + 0.26 * facet(q / (uFrame * 0.95) + 3.0) + 0.1 * noise(q / (uFrame * 0.2)));
  }
  void main() {
    vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx - uRes / uPx * 0.5;
    if (box(p, uHalf, uRadius) < -2.0) discard;
    float d = outline(p);
    vec2 q = p + 900.0;
    float smoke = smoothstep(0.25, 0.8, rough(q / 46.0));
    vec2 l = uLamp - p;
    float near = uLap * exp(-length(l) / (uFrame * 5.0));

    // Resplandor de detrás, el de la sala.
    vec3 col = vec3(0.0);
    float a = 0.0;
    float halo = exp(-max(d, 0.0) / (uFrame * 0.9)) * (0.07 * uRest + 0.3 * near);
    halo *= smoothstep(0.0, uFrame * 1.4, -box(p, uRes / uPx * 0.5, 0.0)); // sin corte en el límite del lienzo

    // Canto: se busca a qué profundidad se ve; se aclara hacia el fondo, como el del muro.
    float t = 2.0;
    if (d > -1.0)
      for (int i = 1; i <= 12; i++) {
        float k = float(i) / 12.0;
        if (outline(p - uSide * k) < 0.0) { t = k; break; }
      }
    if (t < 1.5) {
      float grit = rough(vec2(q.x + q.y * 0.4, q.y - q.x * 0.4) / 9.0);
      col = WARM * (0.02 + (0.05 + 0.34 * t * t) * (0.45 + 0.9 * grit) * (uRest + 1.8 * near));
      a = 1.0;
    }
    // Cara
    float face = smoothstep(0.6, -0.6, d);
    if (face > 0.0) {
      float h = height(p);
      const float E = 1.2;
      vec3 n = normalize(vec3(h - height(p + vec2(E, 0.0)), h - height(p + vec2(0.0, E)), E));
      float rest = max(dot(n, normalize(vec3(-0.55, -0.75, 0.32))), 0.0);
      float lap = max(dot(n, normalize(vec3(l, uFrame * 1.1))), 0.0);
      float v = (0.35 + 0.65 * smoke) * (rest * 0.3 + 0.018) * uRest + lap * near * 1.5 * (0.5 + 0.5 * smoke);
      // Arista viva junto a la rotura
      v += exp(d / 1.6) * (0.16 * uRest + 0.7 * near) * (0.3 + 0.7 * rest);
      col = mix(col, vec3(0.0196) + v * WARM, face);
      a = max(a, face);
    }
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * a;
    gl_FragColor = vec4(mix(WARM * halo, col, a), max(a, halo));
  }`;

/** `rest`: luz fija; `lap`, `angle`: la que da la vuelta; `depth`: canto; `tx`, `ty`: inclinación (-1..1). */
const state = { rest: 1, lap: 0, angle: 0, depth: 1, tx: 0, ty: 0 };
let draw = () => {};
let queued = false;
const request = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    draw();
  });
};

function start(host: HTMLElement, view: HTMLCanvasElement) {
  const gl = view.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  if (!gl) return;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'a');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const at = { res: u('uRes'), half: u('uHalf'), side: u('uSide'), lamp: u('uLamp'), px: u('uPx'), frame: u('uFrame'), radius: u('uRadius'), rest: u('uRest'), lap: u('uLap') };

  host.classList.add('has-slab');
  view.addEventListener('webglcontextlost', () => {
    draw = () => {};
    host.classList.remove('has-slab');
  });

  draw = () => {
    // Medidas de maquetación: no les afecta la inclinación.
    const [w, h, cw, ch] = [host.offsetWidth, host.offsetHeight, view.offsetWidth, view.offsetHeight];
    if (!w || !cw) return;
    const px = Math.min(devicePixelRatio, 2);
    const [bw, bh] = [Math.round(cw * px), Math.round(ch * px)];
    if (view.width !== bw || view.height !== bh) [view.width, view.height] = [bw, bh];
    gl.viewport(0, 0, bw, bh);
    const frame = parseFloat(getComputedStyle(host).getPropertyValue('--frame'));
    // La luz recorre el perímetro: del ángulo al punto del borde.
    const [c, s] = [Math.sin(state.angle), -Math.cos(state.angle)];
    const k = Math.min((w + frame) / 2 / Math.max(Math.abs(c), 1e-4), (h + frame) / 2 / Math.max(Math.abs(s), 1e-4));
    const deep = frame * 0.62 * state.depth;
    gl.uniform2f(at.res, bw, bh);
    gl.uniform2f(at.half, w / 2, h / 2);
    gl.uniform2f(at.side, deep * (0.4 - 0.9 * state.tx), deep * (1 - 0.5 * state.ty));
    gl.uniform2f(at.lamp, c * k, s * k);
    gl.uniform1f(at.px, px);
    gl.uniform1f(at.frame, frame);
    gl.uniform1f(at.radius, parseFloat(getComputedStyle(host).borderTopLeftRadius));
    gl.uniform1f(at.rest, state.rest);
    gl.uniform1f(at.lap, state.lap);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  new ResizeObserver(() => draw()).observe(host);

  // Se inclina apenas con el ratón; con un campo activo se queda quieta.
  if (!motion || !matchMedia('(hover: hover) and (min-width: 60rem)').matches) return;
  const lean = (tx: number, ty: number) =>
    gsap.to(state, {
      tx,
      ty,
      duration: 0.7,
      ease: 'power2.out',
      overwrite: 'auto',
      onUpdate: () => {
        host.style.transform = `perspective(1400px) rotateX(${-state.ty * TILT}deg) rotateY(${state.tx * TILT}deg)`;
        request();
      },
      // Sin transformación, el texto vuelve a ser nítido.
      onComplete: () => void (!tx && !ty && host.style.removeProperty('transform')),
    });
  const busy = () => host.contains(document.activeElement);
  host.closest('section')!.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || busy()) return;
    const r = host.getBoundingClientRect();
    const to = (v: number, a: number, size: number) => gsap.utils.clamp(-1, 1, ((v - a) / size) * 2 - 1);
    lean(to(e.clientX, r.left, r.width), to(e.clientY, r.top, r.height));
  });
  host.closest('section')!.addEventListener('pointerleave', () => lean(0, 0));
  host.addEventListener('focusin', () => lean(0, 0));
}

if (slab && canvas) start(slab, canvas);

/** La luz da una vuelta a la piedra: al entrar y al enviar. */
export function light() {
  if (!motion || !slab?.classList.contains('has-slab')) return;
  gsap.fromTo(state, { angle: 1 }, { angle: 7.6, duration: 1.7, ease: 'sine.inOut', onUpdate: request, overwrite: 'auto' });
  gsap.fromTo(state, { lap: 0 }, { keyframes: [{ lap: 1, duration: 0.25 }, { lap: 1, duration: 0.85 }, { lap: 0, duration: 0.6 }], overwrite: 'auto' });
}

/** La losa sale del muro: viene de atrás, gana canto y se enciende. */
export function rise() {
  if (!motion || !slab?.classList.contains('has-slab')) return;
  gsap.fromTo(slab, { scale: 0.93, y: 26, opacity: 0 }, { scale: 1, y: 0, opacity: 1, duration: 0.9, ease: 'expo.out', clearProps: 'scale,translate,transform,opacity' });
  gsap.fromTo(state, { depth: 0, rest: 0 }, { depth: 1, rest: 1, duration: 1.3, ease: 'power2.out', onUpdate: request });
  light();
}
