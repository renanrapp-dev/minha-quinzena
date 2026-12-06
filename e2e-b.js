const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('fs');
const SHOTS = '/tmp/claude-0/-home-claude/5fe925d2-13c4-554c-be04-d3ed0c9fa197/scratchpad/shots';
const SEED = () => {
  const mk = (id, co, date, pay, base, lines = [], avulso = 0) => ({ id, companyId: co, date, base, lines, avulso, payDate: pay, payCustom: false, note: '' });
  const ajuda = { extraId: 'x1', name: 'Ajuda de custo', kind: 'fixed', value: 3000, qty: 1 };
  const pess = q => ({ extraId: 'x2', name: 'Pessoa levada', kind: 'unit', value: 2000, qty: q });
  const vale = { extraId: 'x3', name: 'Vale', kind: 'discount', value: 5000, qty: 1 };
  return {
    v: 1,
    companies: [
      { id: 'A', name: 'Casa Azul', color: '#5548e6', rates: { wk: 15000, sat: 17000, sun: 19000, hol: 25000 }, extras: [{ id: 'x1', name: 'Ajuda de custo', kind: 'fixed', value: 3000, defaultOn: true }, { id: 'x2', name: 'Pessoa levada', kind: 'unit', value: 2000, defaultOn: false }, { id: 'x3', name: 'Vale', kind: 'discount', value: 5000, defaultOn: false }], pay: { type: 'weekly', weekday: 5, days: 5, day: 5, period: 'day' }, goal: 300000 },
      { id: 'B', name: 'Loja Sol', color: '#10b981', rates: { wk: 12000, sat: 12000, sun: 14000, hol: null }, extras: [], pay: { type: 'biweekly', weekday: 5, days: 5, day: 5, period: 'day' }, goal: 0 },
      { id: 'C', name: 'Buffet Lua', color: '#f59e0b', rates: { wk: 20000, sat: 22000, sun: 22000, hol: null }, extras: [], pay: { type: 'monthly', weekday: 5, days: 5, day: 10, period: 'day' }, goal: 0 }
    ],
    entries: [
      mk('e1', 'A', '2026-11-23', '2026-11-27', 15000, [ajuda, pess(2)]),
      mk('e2', 'A', '2026-11-24', '2026-11-27', 15000, [ajuda]),
      mk('e3', 'A', '2026-11-30', '2026-12-04', 15000, [ajuda, vale]),
      mk('e4', 'A', '2026-12-01', '2026-12-04', 15000, [ajuda, pess(3)]),
      mk('e5', 'B', '2026-11-17', '2026-11-20', 12000),
      mk('e6', 'B', '2026-12-02', '2026-12-20', 12000, [], 1500),
      mk('e7', 'B', '2026-12-03', '2026-12-20', 12000),
      mk('e8', 'C', '2026-12-05', '2027-01-10', 22000),
      mk('e9', 'A', '2026-12-06', '2026-12-11', 19000, [ajuda])
    ],
    offs: { '2026-12-07': true, '2026-12-13': true, '2026-12-14': true },
    confirmed: { 'A|2026-11-27': 36000 + 4000 - 0 + 0 },
    settings: { goal: 300000, carnival: false, corpus: false, extra: [] }
  };
};
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', hasTouch: true, isMobile: true, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  await page.clock.install({ time: new Date('2026-12-06T15:00:00-03:00') });
  await page.addInitScript(seed => { if (!localStorage.getItem('diarias.v1')) localStorage.setItem('diarias.v1', JSON.stringify(seed)); }, SEED());
  await page.goto('file:///home/claude/diarias-src/dist/Diarias.html');
  const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__diarias.state)));
  const ok = m => console.log('✓', m);
  const tab = t => page.locator(`nav.tabbar button[data-tab=${t}]`).click();
  const shot = async n => { await page.waitForTimeout(800); await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); };

  // confirmado e-1 e e-2: total 150+30+40 + 150+30 = 400 => seed correto
  await tab('pay');
  await shot('10-pagamentos-proximos');
  // A confirmar: A|12-04 (já passou). Confirmar com um toque
  const before = await page.locator('.pay .pill.warn').count();
  assert.ok(before >= 2, 'esperava A confirmar >= 2, achou ' + before);
  assert.equal(await page.locator('.pay .pill.ok').count(), 0);
  // confirma o primeiro
  const firstBtn = page.getByRole('button', { name: 'Caiu na conta' }).first();
  await firstBtn.click();
  let s = await st();
  assert.ok(Object.keys(s.confirmed).length >= 2);
  assert.equal(await page.locator('.pay .pill.warn').count(), before - 1);
  ok('A confirmar → um toque em "Caiu na conta" confirma');
  // Histórico
  await page.getByRole('tab', { name: 'Histórico' }).click();
  assert.ok(await page.locator('.pay').count() >= 2);
  await shot('11-pagamentos-historico');
  ok('histórico lista recebidos');
  // Detalhe com composição
  await page.getByRole('tab', { name: 'Próximos' }).click();
  await page.locator('.pay').filter({ hasText: 'Casa Azul' }).first().locator('button').first().click();
  await page.waitForSelector('.sheet');
  await page.waitForTimeout(400);
  const txt = await page.locator('.sheet .comp').innerText();
  assert.match(txt, /Diárias \(2\)/);
  assert.match(txt, /Ajuda de custo/);
  assert.match(txt, /Pessoa levada \(3 un\.\)/);
  assert.match(txt, /Vale/);
  await page.screenshot({ path: SHOTS + '/12-detalhe-pagamento.png' });
  ok('detalhe: diárias, cada extra (unidades) e descontos');
  await page.locator('.sheet .icon-btn').first().click();

  // Comparar
  await page.getByRole('tab', { name: 'Comparar' }).click();
  await shot('13-comparar');
  const cmp = await page.locator('.card').last().innerText();
  assert.match(cmp, /Casa Azul/);
  assert.match(cmp, /Média por dia/);
  ok('comparar empresas (total, dias, média por dia)');

  // Home: resumo
  await tab('home');
  await shot('14-inicio-completo');
  const home = await page.locator('.view').innerText();
  assert.match(home, /A CONFIRMAR|PRÓXIMO PAGAMENTO/);
  ok('início mostra resumo e anel');

  // Importar
  await tab('biz');
  await shot('15-empresas');
  await page.getByRole('button', { name: /Importar lançamentos/ }).click();
  await page.waitForSelector('.sheet');
  await page.locator('.sheet textarea').fill('08/10 190 60\n09/10 folga\n10/10 loja sol 200,50\nlixo');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.preview > div').count(), 4);
  await page.screenshot({ path: SHOTS + '/16-importar.png' });
  await page.getByRole('button', { name: /Importar 3 lançamentos/ }).click();
  s = await st();
  const e1 = s.entries.find(e => e.date === '2026-10-08'); assert.equal(e1.base, 19000); assert.equal(e1.avulso, 6000);
  assert.equal(s.offs['2026-10-09'], true);
  assert.equal(s.entries.find(e => e.date === '2026-10-10').companyId, 'B');
  ok('importação por texto colado (valor + extra, folga, empresa no texto)');

  // Backup: exportar e importar
  await page.getByRole('button', { name: /^Backup/ }).click();
  await page.waitForSelector('.sheet');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar backup/ }).click()]);
  const path = await dl.path(); const j = JSON.parse(fs.readFileSync(path, 'utf8'));
  assert.equal(j.app, 'diarias'); assert.equal(j.data.entries.length, s.entries.length);
  ok('backup exportado: ' + dl.suggestedFilename());
  // altera estado e restaura
  await page.evaluate(() => { window.__diarias.state.entries.length = 0; });
  await page.locator('.sheet input[type=file]').setInputFiles(path);
  await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '/17-backup.png' });
  await page.getByRole('button', { name: 'Substituir meus dados' }).click();
  await page.getByRole('button', { name: /Confirmar: substituir tudo/ }).click();
  s = await st(); assert.equal(s.entries.length, j.data.entries.length);
  ok('backup importado (dois toques para substituir)');
  // arquivo inválido
  fs.writeFileSync('/tmp/ruim.json', '{nao e json');
  await page.getByRole('button', { name: /^Backup/ }).click();
  await page.locator('.sheet input[type=file]').setInputFiles('/tmp/ruim.json');
  await page.waitForTimeout(300);
  assert.match(await page.locator('.sheet .banner').innerText(), /inválido/);
  await page.locator('.sheet .icon-btn').first().click();
  ok('arquivo de backup inválido é recusado');

  // Limpar tudo em dois passos
  await page.getByRole('button', { name: 'Limpar tudo', exact: true }).click();
  s = await st(); assert.ok(s.entries.length > 0);
  await page.screenshot({ path: SHOTS + '/18-limpar-passo2.png' });
  await page.getByRole('button', { name: /Sim, apagar tudo/ }).click();
  s = await st(); assert.equal(s.entries.length, 0); assert.equal(s.companies.length, 0);
  ok('limpar tudo só apaga após o segundo toque (sem alert/confirm)');

  // persistência: nova página no mesmo contexto (sem o script que injeta os dados de teste)
  const p2 = await ctx.newPage();
  await p2.goto('file:///home/claude/diarias-src/dist/Diarias.html');
  assert.equal(await p2.evaluate(() => window.__diarias.state.companies.length), 0);
  ok('dados apagados continuam apagados após recarregar (localStorage)');
  console.log('ERROS DE CONSOLE:', errors.length ? errors : 'nenhum');
  await browser.close();
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
