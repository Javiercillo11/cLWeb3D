// Graba la maqueta de la hamburguesería (cLoakStudiosApp/MaquetaHamburgueseria) para las pantallas 3D:
// un bucle corto y mudo por dispositivo, más su primer fotograma como imagen fija.
// Uso: node tools/site-video.mjs [url]. Necesita ffmpeg.
import { chromium } from '@playwright/test';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const url = process.argv[2] ?? 'https://cloakstudiosapp.github.io/MaquetaHamburgueseria/';
const ASSETS = path.resolve(import.meta.dirname, '../public/assets');
const FPS = 25;
const FADE = 12; // fotogramas fundidos entre el final y el principio
const BG = '#110e09';
// `bar`: franja superior (px del vídeo) que en el móvil ocupa la barra de estado.
const SHOTS = [
  { name: 'burger-pc', w: 1280, h: 720, bar: 0, view: { width: 1280, height: 720 }, dpr: 1, crf: 27 },
  { name: 'burger-ph', w: 540, h: 1176, bar: 56, view: { width: 390, height: 809 }, dpr: 540 / 390, crf: 27 },
];
const run = promisify(execFile);
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Guion: [segundos, intro, scroll] por tramos; entre dos puntos se interpola con suavizado. */
async function script(page) {
  const m = await page.evaluate(() => {
    const top = (el) => el.getBoundingClientRect().top + scrollY;
    const flat = document.documentElement.classList.contains('flat');
    const H = document.querySelector('#stage').clientHeight;
    const carta = top(document.querySelector('#carta'));
    const items = [...document.querySelectorAll('.item')].slice(0, 3);
    return {
      story: document.querySelector('#story').offsetHeight - H,
      // En escritorio cada hamburguesa dura 0,9 pantallas de scroll; en móvil la carta es una lista.
      menu: items.map((el, i) => (flat ? top(el) + el.offsetHeight / 2 - H / 2 : carta + H * 0.9 * (i + 0.12))),
    };
  });
  const keys = [[0, 1.76, 0], [2.5, 4.24, 0], [3, 4.24, 0], [6.4, 4.24, m.story * 0.47], [7.3, 4.24, m.story * 0.47], [10.4, 4.24, m.story * 0.95], [11.1, 4.24, m.story * 0.95]];
  let t = 11.1;
  for (const y of m.menu) keys.push([(t += 1.1), 4.24, y], [(t += 0.7), 4.24, y]);
  return keys;
}

function at(keys, t) {
  const i = Math.max(1, keys.findIndex((k) => k[0] >= t));
  const [a, b] = [keys[i - 1], keys[i]];
  const k = (t - a[0]) / (b[0] - a[0]);
  // La caída de los ingredientes va a su velocidad; el scroll, suavizado.
  return { intro: a[1] + (b[1] - a[1]) * k, scroll: Math.round(a[2] + (b[2] - a[2]) * ease(k)) };
}

const tmp = await mkdtemp(path.join(tmpdir(), 'site-'));
const browser = await chromium.launch();
try {
  await Promise.all(SHOTS.map(async ({ name, w, h, bar, view, dpr, crf }) => {
    const dir = path.join(tmp, name);
    await mkdir(dir);
    const page = await browser.newPage({ viewport: view, deviceScaleFactor: dpr });
    await page.goto(url);
    // Todos los clips de la maqueta decodificados y la pantalla de carga fuera.
    await page.waitForFunction(() => window.__state?.().done.every(Boolean) && window.__state().introDone && !document.querySelector('#carga'), null, { timeout: 180_000 });
    const s = await page.evaluate(() => window.__state());
    if (!s.A || !s.B || !s.C) throw new Error('La maqueta no ha podido decodificar sus vídeos');
    const keys = await script(page);
    const frames = Math.floor(keys.at(-1)[0] * FPS);
    for (let i = 0; i < frames; i++) {
      await page.evaluate(async (r) => {
        window.__REC = r;
        scrollTo({ top: r.scroll, behavior: 'instant' });
        const raf = () => new Promise((f) => requestAnimationFrame(f));
        await raf();
        await raf();
        for (let n = 0; n < 60 && !window.__exact(); n++) await raf();
      }, at(keys, i / FPS));
      await page.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 95 });
    }
    const fit = `scale=${w}:${h - bar},pad=${w}:${h}:0:${bar}:color=${BG},setsar=1,format=yuv420p`;
    const mp4 = `${ASSETS}/video/${name}.mp4`;
    await run('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', `${dir}/%04d.jpg`, '-filter_complex',
      `[0]${fit},split[a][b];[a]trim=start_frame=${FADE},setpts=PTS-STARTPTS[m];[b]trim=end_frame=${FADE},setpts=PTS-STARTPTS[s];[m][s]xfade=duration=${FADE / FPS}:offset=${(frames - 2 * FADE) / FPS}`,
      '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(crf), '-movflags', '+faststart', mp4]);
    // La imagen fija sale del propio vídeo: el relevo entre ambos no se nota.
    await run('ffmpeg', ['-v', 'error', '-y', '-i', mp4, '-frames:v', '1', `${dir}/still.png`]);
    const webp = `${ASSETS}/screens/${name}.webp`;
    await sharp(`${dir}/still.png`).webp({ quality: 80 }).toFile(webp);
    const kb = async (f) => `${((await stat(f)).size / 1024).toFixed(0)} KB`;
    console.log(name, `${w}×${h}`, `${frames} fotogramas`, await kb(mp4), await kb(webp));
  }));
} finally {
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
