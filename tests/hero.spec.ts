import { expect, test } from '@playwright/test';
import { expectNoOverflow, heightFor, trackErrors, WIDTHS } from './helpers';

test.describe('portada', () => {
  for (const w of WIDTHS) {
    test(`se compone sin desbordes a ${w}px`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.setViewportSize({ width: w, height: heightFor(w) });
      await page.goto('./');
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toContainText('Digitalizamos tu negocio.');
      const cta = page.getByRole('link', { name: 'Explorar servicios' });
      await expect(cta).toBeVisible();
      // El CTA principal cabe en la primera pantalla.
      const box = (await cta.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(heightFor(w));
      expect(box.height).toBeGreaterThanOrEqual(44);
      await expectNoOverflow(page);
      expect(errors).toEqual([]);
    });
  }

  test('la animación de carga muestra solo la C y después entra el resto de la web', async ({ page }) => {
    await page.goto('./', { waitUntil: 'commit' });
    // Mientras dura, ni la cabecera ni el texto de la portada están a la vista.
    await expect(page.locator('html')).toHaveClass(/motion/);
    if (!(await page.evaluate(() => document.documentElement.classList.contains('intro-done')))) {
      expect(await page.locator('.hero__copy').evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(1);
    }
    await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 10_000 });
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
    // El logo pasa al menos 2 s solo, y la lámpara se enciende al final, con todo ya en su sitio.
    const revealed = await page.evaluate(() => performance.getEntriesByName('intro-done')[0].startTime);
    expect(revealed).toBeGreaterThan(2000);
    await expect(page.getByRole('button', { name: 'Luz de la página' })).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 });
    await expect(page.locator('html')).not.toHaveClass(/lamp-off/);
  });

  test('el logo de la portada se gira arrastrándolo con el ratón', async ({ page }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./');
    const stage = page.locator('.hero__stage');
    await expect(stage).toHaveClass(/is-live/, { timeout: 20_000 });
    await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 10_000 });
    const box = (await stage.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.3, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, y + 30, { steps: 8 });
    await expect(stage).toHaveClass(/is-dragging/);
    await page.mouse.up();
    await expect(stage).not.toHaveClass(/is-dragging/);
    // Arrastrar no desplaza la página.
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(errors).toEqual([]);
  });

  test('la cabecera lleva el logo en lugar del texto, sin línea de separación', async ({ page }) => {
    await page.goto('./#servicios');
    const header = page.locator('[data-header]');
    await expect(header).toHaveClass(/is-stuck/);
    const brand = header.getByRole('link', { name: 'cLoak Studios, ir al inicio' });
    await expect(brand).toHaveText('');
    await expect(brand.locator('[data-c]')).toHaveCount(1);
    expect(await header.evaluate((el) => getComputedStyle(el).borderBottomWidth)).toBe('0px');
    // Fondo negro en toda la web.
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
  });

  test('la animación de carga termina sola y el contenido tiene un tope de 4,5 s', async ({ page }) => {
    await page.goto('./', { waitUntil: 'commit' });
    // El tope vive en CSS: se cumple aunque el arranque del 3D (aquí, por software) ocupe el hilo principal.
    const delay = () =>
      page.evaluate(() => {
        const el = document.querySelector('.hero__copy');
        if (document.documentElement.classList.contains('intro-done')) return '4.5s';
        return el ? getComputedStyle(el).animationDelay : '';
      });
    // Con sondeo: en `commit` la hoja de estilos puede no haber llegado todavía.
    await expect.poll(delay).toBe('4.5s');
    await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Saltar intro' })).toBeHidden();
  });

  test('la intro se salta con el botón y con cualquier tecla', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Saltar intro' }).click();
    await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 1000 });

    await page.reload();
    await page.keyboard.press('Tab');
    await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 1000 });
  });

  test('el 3D arranca con WebGL y el canvas es decorativo', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('./');
    await expect(page.locator('html')).toHaveClass(/gl-on/, { timeout: 15_000 });
    const canvas = page.locator('canvas.stage');
    await expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(await canvas.evaluate((c) => getComputedStyle(c).pointerEvents)).toBe('none');
    expect(await page.locator('canvas').count()).toBe(1);
    expect(errors).toEqual([]);
  });

  test('con movimiento reducido no hay intro ni 3D y queda la imagen de respaldo', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto('./');
    await expect(page.locator('html')).toHaveClass(/intro-done/);
    await expect(page.locator('html')).not.toHaveClass(/gl-pending|motion/);
    await expect(page.locator('.hero .poster')).toBeVisible();
    await expect(page.locator('canvas.stage')).toBeHidden();
    await page.waitForTimeout(800);
    expect(requests.some((u) => /three\..*\.js|\.glb/.test(u)), 'no se descarga el 3D').toBe(false);
  });

  test('sin WebGL la página funciona con la imagen de respaldo', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (/webgl/.test(type)) return null;
        return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof orig;
    });
    await page.goto('./');
    await expect(page.locator('html')).not.toHaveClass(/gl-pending/, { timeout: 15_000 });
    await expect(page.locator('.hero .poster')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Explorar servicios' })).toBeVisible();
  });

  test('sin JavaScript el contenido y la navegación siguen disponibles', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('./');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Servicios' })).toBeVisible();
    await expect(page.locator('.hero .poster')).toBeVisible();
    await ctx.close();
  });
});
