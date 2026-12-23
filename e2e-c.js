const { chromium } = require('playwright');
const SHOTS = '/tmp/diarias-shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
const APP_URL = 'file://' + require('path').join(__dirname, 'index.html');
const src = require('fs').readFileSync(__dirname + '/e2e-b.js', 'utf8');
const SEED = eval('(' + src.match(/const SEED = (\(\) => \{[\s\S]*?\n\});/)[1] + ')');
(async () => {
  const browser = await chromium.launch();
  let problems = 0;
  for (const scheme of ['light', 'dark']) for (const w of [360, 390, 430]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: scheme === 'dark' && w === 390 ? 2 : 1, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', colorScheme: scheme, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await page.clock.install({ time: new Date('2026-12-06T15:00:00-03:00') });
    await page.addInitScript(seed => localStorage.setItem('diarias.v1', JSON.stringify(seed)), SEED());
    await page.goto(APP_URL);
    const audit = async label => {
      const r = await page.evaluate(() => {
        const out = { overflow: document.documentElement.scrollWidth - innerWidth, small: [] };
        const sel = 'button,input:not([type=file]),select,summary,a,textarea,[role=switch]';
        document.querySelectorAll(sel).forEach(el => {
          const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
          if (b.width === 0 || b.height === 0 || cs.visibility === 'hidden') return;
          if (el.closest('label.money') && el.tagName === 'INPUT') return; // o rótulo inteiro é o alvo
          if (b.height < 43.5 || b.width < 43.5) out.small.push(`${el.tagName}.${el.className}[${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}] ${Math.round(b.width)}x${Math.round(b.height)}`);
        });
        return out;
      });
      if (r.overflow > 0 || r.small.length) { problems++; console.log(`✗ ${scheme} ${w}px ${label}: overflow=${r.overflow}`, r.small.slice(0, 6)); }
      return r;
    };
    for (const t of ['home', 'cal', 'pay', 'biz']) {
      await page.locator(`nav.tabbar button[data-tab=${t}]`).click();
      await page.waitForTimeout(500);
      await audit(t);
      if (scheme === 'dark' && w === 390) await page.screenshot({ path: `${SHOTS}/dark-${t}.png`, fullPage: true });
      if (scheme === 'light' && w === 360) await page.screenshot({ path: `${SHOTS}/w360-${t}.png`, fullPage: true });
    }
    // folhas
    await page.locator('nav.tabbar button[data-tab=biz]').click();
    await page.locator('.item').first().click(); await page.waitForTimeout(400);
    await audit('sheet-empresa'); if (scheme === 'light' && w === 390) await page.screenshot({ path: `${SHOTS}/20-empresa-sheet.png` });
    await page.locator('.sheet .icon-btn').first().click();
    await page.getByRole('button', { name: /Feriados/ }).click(); await page.waitForTimeout(400);
    await audit('sheet-feriados'); if (scheme === 'light' && w === 390) await page.screenshot({ path: `${SHOTS}/21-feriados.png` });
    await page.locator('.sheet .icon-btn').first().click();
    await page.locator('nav.tabbar button[data-tab=pay]').click();
    await page.getByRole('tab', { name: 'Comparar' }).click(); await page.waitForTimeout(500); await audit('comparar');
    await page.locator('nav.tabbar button[data-tab=home]').click();
    await page.locator('details.more summary').click(); await page.waitForTimeout(300); await audit('home-mais-opcoes');
    if (errs.length) { problems++; console.log('erros', errs); }
    await ctx.close();
  }
  console.log(problems ? `${problems} problema(s)` : 'Sem rolagem lateral e todos os alvos de toque ≥ 44 px em 360/390/430 px, claro e escuro');
  await browser.close();
})();
