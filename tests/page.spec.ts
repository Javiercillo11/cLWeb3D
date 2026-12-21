import { expect, test } from '@playwright/test';
import { expectNoOverflow, heightFor, trackErrors, WIDTHS } from './helpers';

test.describe('página completa', () => {
  for (const w of WIDTHS) {
    test(`recorrido sin desbordes ni errores a ${w}px`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.setViewportSize({ width: w, height: heightFor(w) });
      await page.goto('./');
      for (const id of ['servicios', 'proceso', 'sobre', 'contacto']) {
        await page.locator(`#${id}`).scrollIntoViewIfNeeded();
        await expect(page.locator(`#${id} h2`)).toBeVisible();
        await expectNoOverflow(page);
      }
      // Ningún texto se sale de su sección ni queda cortado por la derecha.
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('h1, h2, h3, p, a, button, label')]
          .filter((el) => (el as HTMLElement).offsetParent && !el.closest('.hp, .sr-only, [inert]'))
          .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          .map((el) => el.textContent?.trim().slice(0, 40)),
      );
      expect(cut).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test('estructura semántica: un h1, un h2 por sección y metadatos', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main > section')).toHaveCount(5);
    for (const s of await page.locator('main > section').all()) await expect(s.locator('h2, h1')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{80,}/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /cLWeb3D\/$/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og\.jpg$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    for (const img of await page.locator('img').all()) await expect(img).toHaveAttribute('alt');
  });

  test('navegación: los enlaces de cabecera llevan a su sección y marcan la activa', async ({ page }) => {
    await page.goto('./');
    const nav = page.getByRole('navigation', { name: 'Secciones' });
    for (const [name, id] of [['Servicios', 'servicios'], ['Proceso', 'proceso'], ['Sobre cLoak', 'sobre']] as const) {
      await nav.getByRole('link', { name, exact: true }).click();
      await expect(page.locator(`#${id}`)).toBeInViewport();
      await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'true', { timeout: 15_000 });
    }
    await page.getByRole('link', { name: 'Hablemos' }).click();
    await expect(page.locator('#contacto')).toBeInViewport();
  });

  test('salto por pantallas: un gesto de rueda o una tecla lleva a la sección siguiente', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./');
    await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 10_000 });
    const top = (id: string) => page.evaluate((id) => Math.round(document.getElementById(id)!.getBoundingClientRect().top), id);
    // Con WebGL por software los fotogramas son lentos y la animación se alarga: se espera a que termine.
    const arrives = async (id: string) => {
      await expect.poll(() => top(id), { timeout: 20_000 }).toBe(0);
      await expect(page.locator('html')).not.toHaveClass(/is-snapping/, { timeout: 20_000 });
      await page.waitForTimeout(400);
    };
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, 120);
    await arrives('servicios');
    await page.keyboard.press('PageDown');
    await arrives('proceso');
    await page.mouse.wheel(0, -120);
    await arrives('servicios');
    // Cada sección ocupa al menos una pantalla.
    const heights = await page.evaluate(() => [...document.querySelectorAll('main > section')].map((s) => s.getBoundingClientRect().height));
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(900);
  });

  test('con movimiento reducido el scroll es el normal, sin saltos', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./');
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => scrollY)).toBe(120);
  });

  test('la bombilla está en todas las pantallas y se apaga y enciende al pulsarla', async ({ page }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./#proceso');
    await expect(page.locator('html')).toHaveClass(/gl-on/, { timeout: 20_000 });
    const lamp = page.getByRole('button', { name: 'Luz de la página' });
    await expect(lamp).toBeVisible();
    await expect(lamp).toHaveAttribute('aria-pressed', 'true');
    const box = (await lamp.boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - 720)).toBeLessThan(2);
    expect(box.y).toBe(0);
    await lamp.click();
    await expect(lamp).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).toHaveClass(/lamp-off/);
    // El contenido queda en penumbra, pero legible.
    await expect.poll(() => page.locator('.page').evaluate((el) => getComputedStyle(el).opacity)).toBe('0.32');
    await lamp.click();
    await expect(page.locator('html')).not.toHaveClass(/lamp-off/);
    expect(errors).toEqual([]);
  });

  test('menú móvil: abre, cierra con Escape y navega', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('./');
    const btn = page.getByRole('button', { name: 'Menú' });
    const link = page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Proceso' });
    await expect(link).toBeHidden();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(link).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(link).toBeHidden();
    await expect(btn).toBeFocused();
    await btn.click();
    await link.click();
    await expect(page.locator('#proceso')).toBeInViewport();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
  });

  test('teclado: el foco es visible y recorre los controles en orden', async ({ page }) => {
    await page.goto('./');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
    const seen: string[] = [];
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const cs = getComputedStyle(el);
        return { name: (el.getAttribute('aria-label') || el.textContent || '').trim(), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 };
      });
      expect(info.outline, `foco visible en «${info.name}»`).toBe(true);
      seen.push(info.name);
    }
    expect(seen.slice(0, 6)).toEqual(['cLoak Studios, ir al inicio', 'Servicios', 'Proceso', 'Sobre cLoak', 'Hablemos', 'Explorar servicios']);
  });

  test('móvil de gama media: carga lenta y CPU limitada mantienen LCP y CLS en objetivo', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = trackErrors(page);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      const w = window as unknown as { __v: { lcp: number; cls: number } };
      w.__v = { lcp: 0, cls: 0 };
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (w.__v.lcp = e.startTime))).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) =>
        l.getEntries().forEach((e) => {
          const s = e as unknown as { value: number; hadRecentInput: boolean };
          if (!s.hadRecentInput) w.__v.cls += s.value;
        }),
      ).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('./');
    await expect(page.locator('h1')).toBeVisible();
    await page.waitForTimeout(4000);
    // Scroll hasta el final: el contenido sigue respondiendo aunque el 3D vaya lento.
    for (let i = 0; i < 10; i++) {
      await page.mouse.wheel(0, 700);
      await page.waitForTimeout(150);
    }
    await expect(page.locator('#contacto h2')).toBeVisible();
    const v = await page.evaluate(() => (window as unknown as { __v: { lcp: number; cls: number } }).__v);
    // La animación de carga retiene el contenido a propósito (logo solo durante 2-3 s; tope en 4,5 s).
    expect(v.lcp).toBeLessThan(5000);
    expect(v.cls).toBeLessThan(0.1);
    expect(errors).toEqual([]);
    await ctx.close();
  });
});
