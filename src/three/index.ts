import { Director } from './director';
import type { DeviceActor } from './devices';
import { Lamp } from './lamp';
import { Quality } from './quality';
import { Renderer } from './renderer';
import { Stage } from './stage';
import { SymbolActor } from './symbol';

export interface SceneHandle {
  skipIntro(): void;
  introDone: Promise<void>;
}

export interface BootOptions {
  /**
   * Se consulta justo antes de empezar la animación de carga: completa (logo solo en el centro),
   * abreviada (la web ya está a la vista: el logo se revela en su sitio) o ninguna.
   */
  intro(): 'full' | 'in-place' | 'none';
  /** La C deja el centro de la pantalla: es el momento de mostrar el resto de la web. */
  onReveal(): void;
  /** La lámpara se enciende: la página deja la penumbra. */
  onLampOn(): void;
}

/** Arranca la isla 3D. Lanza si WebGL no está disponible. */
export async function boot(canvas: HTMLCanvasElement, opts: BootOptions): Promise<SceneHandle> {
  const root = document.documentElement;
  const renderer = new Renderer(canvas);
  const stage = new Stage(renderer.gl);
  const symbol = new SymbolActor(stage);
  const lamp = new Lamp(stage);
  const director = new Director(symbol, lamp);

  const fallback = () => {
    renderer.stop();
    root.classList.remove('gl-on', 'gl-pending');
  };
  let devices: DeviceActor | undefined;
  const quality = new Quality(renderer, { simplifyMaterials: () => symbol.simplify(), fallback });

  const measureDom = () => {
    symbol.track.measure();
    devices?.measure();
  };
  const measure = () => {
    stage.resize(renderer.width, renderer.height);
    measureDom();
  };
  renderer.addResizeListener(measure);
  measure();
  // El layout cambia al cargar fuentes o contenido: se vuelve a medir.
  new ResizeObserver(measureDom).observe(document.body);

  await symbol.load();

  let scroll = scrollY;
  let idle = 0;
  addEventListener(
    'scroll',
    () => {
      scroll = scrollY;
      renderer.setWanted(true);
    },
    { passive: true },
  );
  if (matchMedia('(pointer: fine)').matches) {
    addEventListener(
      'pointermove',
      (e) => {
        symbol.pointer.x = (e.clientX / innerWidth) * 2 - 1;
        symbol.pointer.y = (e.clientY / innerHeight) * 2 - 1;
      },
      { passive: true },
    );
  }

  renderer.setFrame((dt, time) => {
    // El canvas va por encima de la página: con el menú móvil abierto no debe taparlo.
    const covered = root.classList.contains('menu-open');
    symbol.update(dt, time, scroll, renderer.width, renderer.height, covered);
    devices?.update(dt, time, scroll, renderer.height, covered);
    lamp.update(renderer.width, renderer.height, covered);
    renderer.gl.render(stage.scene, stage.camera);
    // Sin nada visible no se dibuja: el bucle se reanuda con el siguiente scroll.
    idle = symbol.visible || devices?.visible || lamp.visible ? 0 : idle + dt;
    if (idle > 0.4) renderer.setWanted(false);
    else quality.sample(dt);
  });

  // Compila los programas antes del primer frame para evitar un tirón al aparecer.
  await renderer.gl.compileAsync(stage.scene, stage.camera);
  const mode = opts.intro();
  const introDone = mode === 'none' ? Promise.resolve() : director.playIntro(mode === 'full', opts.onReveal, opts.onLampOn);
  renderer.start();
  root.classList.add('gl-on');

  // Respuesta luminosa: el CTA principal dispara un barrido sobre la C.
  document.querySelectorAll<HTMLElement>('[data-sweep]').forEach((el) => {
    el.addEventListener('pointerenter', () => director.sweep());
    el.addEventListener('focus', () => director.sweep());
  });

  document.addEventListener('c:gesture', () => director.build());

  // Los dispositivos solo se descargan cuando la sección de servicios se acerca.
  const deviceEl = document.querySelector<HTMLElement>('[data-device]');
  if (deviceEl) {
    const near = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        const { DeviceActor } = await import('./devices');
        const actor = new DeviceActor(stage, deviceEl);
        actor.measure();
        await actor.load();
        await renderer.gl.compileAsync(stage.scene, stage.camera);
        devices = actor;
        renderer.setWanted(true);
        // La animación de entrada se lanza cuando el hueco ocupa de verdad la pantalla.
        const enter = new IntersectionObserver(
          ([en]) => {
            if (!en.isIntersecting) return;
            enter.disconnect();
            actor.open();
          },
          { threshold: 0.45 },
        );
        enter.observe(deviceEl);
      },
      { rootMargin: '10% 0px' },
    );
    near.observe(deviceEl);
  }

  return { skipIntro: () => director.skipIntro(), introDone };
}
