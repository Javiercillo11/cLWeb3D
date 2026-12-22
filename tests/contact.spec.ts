import { expect, test } from '@playwright/test';

test.describe('contacto', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./#contacto');
  });

  test('explica los errores con texto y lleva el foco al primer campo inválido', async ({ page }) => {
    await page.getByRole('button', { name: 'Enviar solicitud' }).click();
    await expect(page.locator('[data-error-for="nombre"]')).toHaveText('Escribe tu nombre.');
    await expect(page.locator('[data-error-for="email"]')).toContainText('Escribe tu email');
    await expect(page.locator('[data-error-for="servicio"]')).toHaveText('Elige el servicio que te interesa.');
    await expect(page.locator('[data-status]')).toHaveText('Hay 4 campos por revisar.');
    await expect(page.getByLabel('Nombre')).toBeFocused();
    await expect(page.getByLabel('Nombre')).toHaveAttribute('aria-invalid', 'true');

    await page.getByLabel('Email').fill('no-es-un-email');
    await page.getByLabel('Email').blur();
    await expect(page.locator('[data-error-for="email"]')).toContainText('Revisa el email');
    // El error desaparece al corregir.
    await page.getByLabel('Email').fill('ana@ejemplo.com');
    await expect(page.locator('[data-error-for="email"]')).toBeEmpty();
  });

  test('valida, confirma el envío y permite enviar otra solicitud', async ({ page }) => {
    await page.getByLabel('Nombre').fill('Ana Ruiz');
    await page.getByLabel('Email').fill('ana@ejemplo.com');
    await page.getByLabel('Servicio', { exact: true }).selectOption('carta');
    await page.getByLabel('Mensaje').fill('Quiero una carta digital para mi restaurante.');
    await page.getByRole('button', { name: 'Enviar solicitud' }).click();

    const done = page.locator('[data-done]');
    await expect(done).toBeVisible();
    await expect(done).toBeFocused();
    await expect(page.locator('[data-form]')).toBeHidden();
    await done.getByRole('button', { name: 'Enviar otra solicitud' }).click();
    await expect(page.getByLabel('Nombre')).toBeFocused();
    await expect(page.getByLabel('Nombre')).toHaveValue('');
  });

  test('el marco de piedra rodea el formulario, se inclina con el ratón y se queda quieto al escribir', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./#contacto');
    const slab = page.locator('[data-slab]');
    const stone = slab.locator('canvas');
    await expect(slab).toHaveClass(/has-slab/);
    await expect(slab).toHaveCSS('opacity', '1', { timeout: 20_000 });
    const [form, frame] = [(await page.locator('[data-form]').boundingBox())!, (await stone.boundingBox())!];
    expect(frame.x).toBeLessThan(form.x);
    expect(frame.x + frame.width).toBeGreaterThan(form.x + form.width);
    await page.mouse.move(form.x + form.width - 20, form.y + 40);
    await expect(slab).toHaveAttribute('style', /rotateY/);
    await page.getByLabel('Nombre').focus();
    await expect(slab).toHaveCSS('transform', 'none', { timeout: 20_000 });
    await page.mouse.move(form.x + 20, form.y + 200);
    await page.waitForTimeout(300);
    await expect(slab).toHaveCSS('transform', 'none');
  });

  test('el campo trampa no es alcanzable con teclado ni visible', async ({ page }) => {
    const trap = page.locator('#f-web');
    await expect(trap).toHaveAttribute('tabindex', '-1');
    await expect(trap).not.toBeInViewport();
  });
});
