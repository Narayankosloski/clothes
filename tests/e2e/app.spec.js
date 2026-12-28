const { test, expect } = require('@playwright/test');

// Em modo demo o Firebase nem é usado; bloqueamos os CDNs para ficar determinístico
// (isto também cobre o cenário "sem internet" do plano).
async function blockExternal(page) {
  await page.route('**://www.gstatic.com/**', r => r.abort());
  await page.route('**://fonts.googleapis.com/**', r => r.abort());
  await page.route('**://fonts.gstatic.com/**', r => r.abort());
}

// Erros que interessam: JS e console.error do app. Recursos de rede bloqueados (CDNs)
// são esperados no cenário offline e ficam de fora.
function collectErrors(page) {
  const errors = [];
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Failed to load resource|net::ERR_|ERR_FAILED|ERR_INTERNET|ERR_NAME|ERR_CONNECTION/i.test(t)) return;
    errors.push(t);
  });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}

// Gera uma foto PNG decodificável no próprio navegador: o headless shell não decodifica
// o PNG 1x1 manual, mas o canvas gera imagens que o createImageBitmap lê sem problema.
async function makePhoto(page) {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 24; c.height = 24;
    const x = c.getContext('2d'); x.fillStyle = '#4b2a86'; x.fillRect(0, 0, 24, 24);
    return c.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

test.beforeEach(async ({ page }) => { await blockExternal(page); });

test('tela de entrada e login demo', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Deslize e leve.');
  await page.click('#start');
  await expect(page.locator('.card.swipe')).toBeVisible();
  expect(errors).toEqual([]);
});

test('deslizar quero/passo avança até "Você viu tudo."', async ({ page }) => {
  await page.goto('/');
  await page.click('#start');
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.card.swipe')).toBeVisible();
    await page.click(i % 2 ? '.no' : '.yes');
    await page.waitForTimeout(300);
  }
  await expect(page.locator('h2')).toHaveText('Você viu tudo.');
});

test('aba Quero mostra link de WhatsApp após interesse', async ({ page }) => {
  await page.goto('/');
  await page.click('#start');
  await page.click('.yes');
  await page.waitForTimeout(300);
  await page.click('nav button[data-tab="likes"]');
  await expect(page.locator('a[href*="wa.me"]')).toHaveCount(1);
});

test('publicar anúncio e excluir com confirmação', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.click('#start');
  await page.click('nav button[data-tab="sell"]');
  await page.fill('input[name="title"]', 'Moeda rara');
  await page.fill('input[name="price"]', '120');
  await page.fill('textarea[name="description"]', 'Estado de nova.');
  await page.fill('input[name="whatsapp"]', '5541999990000');
  await page.setInputFiles('input[name="photo"]', { name: 'foto.png', mimeType: 'image/png', buffer: await makePhoto(page) });
  await page.click('button:has-text("Publicar anúncio")');
  // Publicar já navega para "Anúncios"; espera o anúncio aparecer sem clique extra (evita corrida).
  await expect(page.locator('.row', { hasText: 'Moeda rara' })).toBeVisible();
  const del = page.locator('.row', { hasText: 'Moeda rara' }).locator('button[data-id]');
  await del.click();
  await expect(del).toHaveText('Confirmar exclusão');
  await del.click();
  await expect(page.locator('.row', { hasText: 'Moeda rara' })).toHaveCount(0);
  expect(errors, 'erros de console ao publicar').toEqual([]);
});

test('tema claro/escuro persiste após recarregar', async ({ page }) => {
  await page.goto('/');
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.click('#theme');
  const after = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(after).not.toBe(before);
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(after);
});

test('layout em viewports e temas: sem erro, sem rolagem lateral, botões >= 44px', async ({ page }) => {
  const errors = collectErrors(page);
  for (const [w, h] of [[360, 740], [412, 915], [1366, 768]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear()); // reinicia o login demo a cada viewport
    await page.reload();
    await page.click('#start');
    await expect(page.locator('.card.swipe')).toBeVisible();
    for (const dark of [false, true]) {
      const want = dark ? 'dark' : 'light';
      if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== want) await page.click('#theme');
      const noH = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      expect(noH, `rolagem lateral em ${w}x${h} ${want}`).toBe(true);
      const small = await page.evaluate(() => [...document.querySelectorAll('nav button')].filter(b => b.getBoundingClientRect().height < 44).length);
      expect(small, `botão < 44px em ${w}x${h} ${want}`).toBe(0);
    }
  }
  expect(errors).toEqual([]);
});

test('lista vazia: aba Quero sem interesse', async ({ page }) => {
  await page.goto('/');
  await page.click('#start');
  await page.click('nav button[data-tab="likes"]');
  await expect(page.locator('main p')).toContainText('Nada aqui ainda');
});