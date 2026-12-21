import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  type WebGLRenderer,
} from 'three';

const FOV = 28;
const DIST = 12;

type Box = [color: number, intensity: number, pos: [number, number, number], scale: [number, number, number]];

/**
 * Plató neutro de estudio, el único de la escena: el logo se ve con los colores de su .blend
 * (que también se ilumina solo con un HDRI de estudio) y el aluminio y el vidrio de los
 * dispositivos, con su color real.
 */
const NEUTRAL: Box[] = [
  [0xffffff, 5.5, [0, 10, 3], [12, 0.3, 9]], // gran softbox cenital
  [0xf4f6ff, 3.2, [-9, 4, 9], [8, 7, 0.3]], // relleno frontal izquierdo
  [0xffffff, 7, [11, 1, 2], [0.3, 9, 5]], // tira lateral derecha
  [0xe9ecff, 6, [-10, 2, -6], [0.3, 8, 6]], // contraluz frío
  [0xffffff, 5, [3, 3, 11], [6, 0.35, 0.3]], // tira fina frontal: brillo en cantos y cristal
  [0x8b5cf6, 1.1, [-6, -6, 6], [6, 0.3, 6]], // acento violeta de marca desde abajo
];

/** Escena única: cámara e iluminación de estudio por entorno. */
export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 1, 40);
  /** Unidades de mundo por píxel CSS en el plano z = 0. */
  unitsPerPx = 0.01;
  private vw = 1;
  private vh = 1;

  constructor(gl: WebGLRenderer) {
    this.camera.position.set(0, 0, DIST);
    this.scene.environment = buildEnvironment(gl, NEUTRAL, 0x0b0b0d);
  }

  resize(width: number, height: number) {
    this.vw = width;
    this.vh = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.unitsPerPx = (2 * DIST * Math.tan((FOV * Math.PI) / 360)) / height;
  }

  /** Convierte un punto en píxeles de viewport a coordenadas de mundo en z = 0. */
  toWorldX(px: number) {
    return (px - this.vw / 2) * this.unitsPerPx;
  }
  toWorldY(py: number) {
    return -(py - this.vh / 2) * this.unitsPerPx;
  }
}

/** Entorno de estudio generado en tiempo de ejecución (0 KB de descarga), prefiltrado con PMREM. */
function buildEnvironment(gl: WebGLRenderer, boxes: Box[], roomColor: number) {
  const env = new Scene();
  const box = new BoxGeometry(1, 1, 1);
  const room = new Mesh(box, new MeshBasicMaterial({ color: roomColor, side: BackSide }));
  room.scale.setScalar(40);
  env.add(room);
  for (const [color, intensity, pos, scale] of boxes) {
    const m = new Mesh(box, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity) }));
    m.position.set(...pos);
    m.scale.set(...scale);
    env.add(m);
  }
  const pmrem = new PMREMGenerator(gl);
  const tex = pmrem.fromScene(env, 0.035).texture;
  pmrem.dispose();
  env.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) (m.material as MeshBasicMaterial).dispose();
  });
  box.dispose();
  return tex;
}
