import { expect, test } from '@playwright/test';
import { expectNoOverflow, trackErrors } from './helpers';

test.describe('servicios', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./#servicios');
  });

  test('las flechas cambian de servicio y lo anuncian', async ({ page }) => {
    const errors = trackErrors(page);
    const carousel = page.getByRole('group', { name: 'Servicios' });
    const live = carousel.locator('[data-live]');
    await expect(carousel.getByRole('heading', { name: 'Páginas web' })).toBeVisible();

    await carousel.getByRole('button', { name: 'Servicio siguiente' }).click();
    await expect(carousel.getByRole('heading', { name: 'Gestión de pedidos' })).toBeVisible();
    // Margen amplio: con WebGL por software el cambio de dispositivo ocupa el hilo principal.
    await expect(carousel.getByRole('heading', { name: 'Páginas web' })).toBeHidden({ timeout: 15_000 });
    await expect(live).toHaveText('Servicio 2 de 4: Gestión de pedidos');

    await carousel.getByRole('button', { name: 'Servicio siguiente' }).click();
    await carousel.getByRole('button', { name: 'Servicio siguiente' }).click();
    await expect(carousel.getByRole('heading', { name: 'QR para reseñas' })).toBeVisible();
    // Vuelta circular.
    await carousel.getByRole('button', { name: 'Servicio siguiente' }).click();
    await expect(carousel.getByRole('heading', { name: 'Páginas web' })).toBeVisible();
    await carousel.getByRole('button', { name: 'Servicio anterior' }).click();
    await expect(carousel.getByRole('heading', { name: 'QR para reseñas' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('el selector PC/móvil solo aparece cuando hay ambas vistas', async ({ page }) => {
    const carousel = page.getByRole('group', { name: 'Servicios' });
    const device = carousel.locator('[data-device]');
    const pc = carousel.getByRole('button', { name: 'Ver PC' });
    const ph = carousel.getByRole('button', { name: 'Ver móvil' });
    await expect(pc).toHaveAttribute('aria-pressed', 'true');
    await expect(device).toHaveAttribute('data-screen', 'web-pc');

    await ph.click();
    await expect(ph).toHaveAttribute('aria-pressed', 'true');
    await expect(device).toHaveAttribute('data-screen', 'web-ph');
    await expect(carousel.locator('[data-live]')).toHaveText('Vista de móvil');

    // La preferencia se conserva al cambiar de servicio.
    await carousel.getByRole('button', { name: 'Servicio siguiente' }).click();
    await expect(device).toHaveAttribute('data-screen', 'ped-ph');
    await pc.click();
    await expect(device).toHaveAttribute('data-screen', 'ped-pc');

    // Carta y reseñas solo tienen vista de móvil.
    await carousel.getByRole('button', { name: 'Servicio siguiente' }).click();
    await expect(pc).toBeHidden();
    await expect(device).toHaveAttribute('data-screen', 'carta');
  });

  test('se maneja con teclado', async ({ page }) => {
    const carousel = page.getByRole('group', { name: 'Servicios' });
    await carousel.getByRole('button', { name: 'Servicio siguiente' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(carousel.getByRole('heading', { name: 'Gestión de pedidos' })).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(carousel.getByRole('heading', { name: 'Páginas web' })).toBeVisible();
  });

  test('solo quedan el dispositivo, las flechas y el selector PC/móvil centrado', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./#servicios');
    const svc = page.locator('#servicios');
    await expect(svc.getByText('Proyecto de ejemplo')).toHaveCount(0);
    await expect(svc.getByRole('link')).toHaveCount(0);
    await expect(svc.locator('[data-count], [data-dot]')).toHaveCount(0);
    const toggle = (await svc.locator('[data-toggle]').boundingBox())!;
    expect(Math.abs(toggle.x + toggle.width / 2 - 720)).toBeLessThan(2);
  });

  test('el dispositivo es el protagonista: grande, centrado y con textos cortos', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./#servicios');
    const device = (await page.locator('[data-device]').boundingBox())!;
    // Ocupa el centro de la pantalla y al menos el 45 % de su alto.
    expect(Math.abs(device.x + device.width / 2 - 720)).toBeLessThan(2);
    expect(device.height).toBeGreaterThan(900 * 0.45);
    for (const slide of await page.locator('[data-slide]').all()) {
      expect((await slide.locator('h3').innerText()).length).toBeLessThanOrEqual(22);
      expect((await slide.locator('.slide__text').innerText()).length).toBeLessThanOrEqual(70);
    }
    // Toda la sección cabe en una pantalla.
    const section = (await page.locator('#servicios').boundingBox())!;
    expect(section.height).toBeLessThanOrEqual(901);
  });

  test('el dispositivo 3D se gira arrastrando y con las flechas, sin cambiar de servicio', async ({ page }) => {
    const errors = trackErrors(page);
    const device = page.locator('[data-device]');
    await expect(device).toHaveClass(/is-live/, { timeout: 20_000 });
    const box = (await device.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.3, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, y + 30, { steps: 8 });
    await expect(device).toHaveClass(/is-dragging/);
    await page.mouse.up();
    await expect(device).not.toHaveClass(/is-dragging/);
    await expect(page.getByRole('heading', { name: 'Páginas web' })).toBeVisible();

    // Con el foco en el dispositivo las flechas lo giran: ni cambian de servicio ni de pantalla.
    await device.focus();
    const before = await page.evaluate(() => scrollY);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(300);
    await expect(page.getByRole('heading', { name: 'Páginas web' })).toBeVisible();
    expect(await page.evaluate(() => scrollY)).toBe(before);
    expect(errors).toEqual([]);
  });

  test('en móvil cabe sin scroll horizontal y el gesto vertical sigue siendo scroll', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto('./#servicios');
    const device = page.locator('[data-device]');
    expect(await device.evaluate((el) => getComputedStyle(el).touchAction)).toBe('pan-y');
    await page.getByRole('button', { name: 'Servicio siguiente' }).click();
    await expect(page.getByRole('heading', { name: 'Gestión de pedidos' })).toBeVisible();
    await expectNoOverflow(page);
    await ctx.close();
  });

  test('los dispositivos 3D solo se descargan al acercarse la sección', async ({ page }) => {
    const glb: string[] = [];
    page.on('request', (r) => /laptop\.glb|phone\.glb/.test(r.url()) && glb.push(r.url()));
    await page.goto('./');
    await expect(page.locator('html')).toHaveClass(/gl-on/, { timeout: 15_000 });
    await page.waitForTimeout(700);
    expect(glb).toEqual([]);
    await page.locator('#servicios').scrollIntoViewIfNeeded();
    await expect.poll(() => glb.length, { timeout: 10_000 }).toBe(2);
  });
});
