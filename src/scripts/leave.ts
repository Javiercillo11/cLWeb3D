/**
 * «Servicios» del menú estando en Contacto: el mismo paso que desde la portada, pero lo que se aleja hasta la pantalla
 * del dispositivo es Contacto. Se le hace una foto tal como está (con lo que se haya escrito) y three/devices.ts la usa
 * en lugar del vídeo. Si el navegador no deja leer la foto, queda el salto normal de scripts/snap.ts.
 */
import fontUrl from '@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2?url';
import { stonePhoto } from './wall';

const root = document.documentElement;
const contact = document.querySelector<HTMLElement>('#contacto');
const services = document.querySelector<HTMLElement>('#servicios');
const footer = document.querySelector<HTMLElement>('.footer');
const link = document.querySelector<HTMLAnchorElement>('[data-header] nav a[href="#servicios"]');
const XHTML = 'http://www.w3.org/1999/xhtml';
const MAX_WIDTH = 2560; // px de la foto

const dataUrl = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = fail;
    r.readAsDataURL(blob);
  });
};

/** Lo que no cambia de una foto a otra: estilos, tipografía y logo. Dentro de un SVG no se puede cargar nada de fuera. */
let kit: Promise<{ css: string; logo: string }> | undefined;
const prepare = () =>
  (kit ??= (async () => {
    // El texto original de las hojas: `cssRules` devuelve vacías las propiedades `font: var(…)` que luego se matizan.
    const sheets = [...document.querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]')].map((el) =>
      el instanceof HTMLLinkElement ? fetch(el.href).then((r) => r.text()) : el.textContent,
    );
    const [font, logo, ...text] = await Promise.all([dataUrl(fontUrl), dataUrl(footer!.querySelector('img')!.src), ...sheets]);
    const css = `${text.join('\n').replace(/@font-face\s*\{[^}]*\}/g, '')}
      @font-face { font-family: 'Archivo Variable'; src: url(${font}); font-weight: 100 900; font-stretch: 62% 125%; }
      *, *::before, *::after { animation: none !important; transition: none !important; }`;
    return { css, logo };
  })());

/** Contacto y lo que asome del pie, en un lienzo del tamaño de la ventana. */
async function photo() {
  const { css, logo } = await prepare();
  const [W, H] = [innerWidth, innerHeight];
  const page = document.createElementNS(XHTML, 'body') as HTMLElement;
  page.style.cssText = `width:${root.clientWidth}px;height:${H}px;min-height:0;overflow:hidden;position:relative`;
  const top = contact!.getBoundingClientRect().top;
  const holder = document.createElementNS(XHTML, 'div') as HTMLElement;
  holder.style.cssText = `position:absolute;left:0;right:0;top:${top}px`;
  const copy = contact!.cloneNode(true) as HTMLElement;
  holder.append(copy, footer!.cloneNode(true));

  // La copia no lleva lo que se ha escrito ni lo dibujado en el lienzo.
  const fields = contact!.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select');
  copy.querySelectorAll('input, textarea, select').forEach((el, i) => {
    const { value } = fields[i];
    if (el instanceof HTMLTextAreaElement) {
      el.textContent = value;
      el.style.height = `${fields[i].offsetHeight}px`;
    } else if (el instanceof HTMLSelectElement) [...el.options].forEach((o) => o.toggleAttribute('selected', o.value === value));
    else el.setAttribute('value', value);
  });
  const stone = copy.querySelector('canvas')!;
  const url = stonePhoto();
  if (url) {
    const img = document.createElementNS(XHTML, 'img') as HTMLImageElement;
    for (const { name, value } of [...stone.attributes]) if (!/^(width|height)$/.test(name)) img.setAttribute(name, value);
    img.src = url;
    stone.replaceWith(img);
  } else stone.remove();
  holder.querySelector<HTMLImageElement>('.footer img')!.src = logo;
  holder.querySelectorAll('[loading]').forEach((el) => el.removeAttribute('loading'));

  const style = document.createElementNS(XHTML, 'style');
  style.textContent = css;
  page.append(style, holder);
  const xml = new XMLSerializer().serializeToString(page);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();

  const view = document.createElement('canvas');
  const k = Math.min(devicePixelRatio, MAX_WIDTH / W);
  [view.width, view.height] = [Math.round(W * k), Math.round(H * k)];
  const ctx = view.getContext('2d')!;
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.drawImage(img, 0, 0, view.width, view.height);
  ctx.getImageData(0, 0, 1, 1); // falla si el navegador no deja usarla en WebGL
  return view;
}

const frames = (n: number) => new Promise<void>((done) => {
  const next = () => (n-- > 0 ? requestAnimationFrame(next) : done());
  next();
});

async function leave() {
  root.classList.add('is-leaving'); // ni saltos ni otra pulsación
  let view: HTMLCanvasElement | undefined;
  try {
    // Si tarda demasiado, mejor el salto normal que un clic que no responde.
    view = await Promise.race([photo(), new Promise<never>((_, fail) => setTimeout(() => fail(new Error('lenta')), 1500))]);
  } catch (err) {
    console.info('[cLoak] Sin foto de Contacto, salto normal.', err);
  }
  if (!view) {
    root.classList.remove('is-leaving');
    link!.dataset.plain = '';
    link!.click();
    delete link!.dataset.plain;
    return;
  }
  // La foto tapa el cambio de sitio hasta que la escena 3D dibuja la misma imagen.
  view.className = 'contact-photo';
  document.body.append(view);
  document.dispatchEvent(new CustomEvent('svc:arrive', { detail: view }));
  root.classList.add('is-snapping');
  document.dispatchEvent(new CustomEvent('snap:start', { detail: services!.offsetTop })); // primer servicio (carousel.ts)
  scrollTo({ top: services!.offsetTop, behavior: 'instant' });
  history.pushState(null, '', '#servicios');
  services!.tabIndex = -1;
  services!.focus({ preventScroll: true });
  for (let i = 0; i < 60 && !root.classList.contains('bridge'); i++) await frames(1);
  await frames(2);
  view.remove();
  root.classList.remove('is-snapping', 'is-leaving');
}

if (contact && services && footer && link && root.classList.contains('motion')) {
  // Al llegar a Contacto se prepara lo que tarda, para que el clic responda al momento.
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    setTimeout(() => prepare().catch(() => {}), 800);
  });
  near.observe(contact);

  link.addEventListener('click', (e) => {
    if ('plain' in link.dataset || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (!root.classList.contains('has-bridge') || contact.getBoundingClientRect().top > innerHeight / 2) return;
    e.preventDefault();
    if (!root.matches('.is-leaving, .portal, .is-snapping, .is-bridging')) void leave();
  });
}
