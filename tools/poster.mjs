// Genera las imágenes de respaldo (sin WebGL / movimiento reducido) a partir de la escena real.
// Uso: npm run build && npm run preview, y después: node tools/poster.mjs
import { chromium } from '@playwright/test';
import sharp from 'sharp';
const url = process.env.URL ?? 'http://localhost:4330/cLWeb3D/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 });
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(10000);
// Solo la escena: se oculta el contenido para capturar el logo.
await page.addStyleTag({ content: '.page, .header { visibility: hidden !important }' });
const box = await page.locator('.hero__stage').boundingBox();
const pad = 40;
const buf = await page.screenshot({
  clip: { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 },
});
await sharp(buf).resize({ width: 1200 }).webp({ quality: 82 }).toFile('public/assets/img/c-poster.webp');
const meta = await sharp('public/assets/img/c-poster.webp').metadata();
console.log('c-poster.webp', meta.width, meta.height);
await browser.close();

// Imagen Open Graph (1200 × 630) a partir de la portada real.
{
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(10000);
  await p.addStyleTag({ content: '.hero__actions, .hero__skip, .nav, .header__actions { visibility: hidden !important }' });
  await sharp(await p.screenshot()).jpeg({ quality: 84, mozjpeg: true }).toFile('public/og.jpg');
  console.log('og.jpg');
  await b.close();
}
