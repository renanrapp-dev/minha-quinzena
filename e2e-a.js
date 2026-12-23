const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const SHOTS = '/tmp/diarias-shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
const APP_URL = 'file://' + require('path').join(__dirname, 'index.html');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', hasTouch: true, isMobile: true, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  await page.clock.install({ time: new Date('2026-12-06T15:00:00-03:00') });
  await page.goto(APP_URL);
  const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__diarias.state)));
  const ok = m => console.log('✓', m);

  // vazio
  assert.match(await page.locator('h1').innerText(), /domingo/i);
  await page.screenshot({ path: SHOTS + '/00-vazio.png' });
  await page.getByRole('button', { name: 'Adicionar empresa' }).click();
  await page.waitForSelector('.sheet');
  // cadastrar empresa pela interface
  await page.locator('.sheet input[type=text]').first().fill('Casa Azul');
  await page.getByLabel('Semana', { exact: true }).fill('150');
  await page.getByLabel('Sábado', { exact: true }).fill('170');
  await page.getByLabel('Domingo', { exact: true }).fill('190');
  await page.getByLabel('Feriado', { exact: true }).fill('250');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Adicionar extra' }).click();
  const rows = page.locator('.exrow');
  await rows.nth(0).locator('input[type=text]').first().fill('Ajuda de custo');
  await rows.nth(0).locator('.money input').fill('30');
  await rows.nth(0).locator('.switch').click(); // já vem marcado
  await rows.nth(1).locator('input[type=text]').first().fill('Pessoa levada');
  await rows.nth(1).locator('select').selectOption('unit');
  await rows.nth(1).locator('.money input').fill('20');
  await rows.nth(2).locator('input[type=text]').first().fill('Vale');
  await rows.nth(2).locator('select').selectOption('discount');
  await rows.nth(2).locator('.money input').fill('50');
  await page.locator('.sheet select[aria-label="Regra de pagamento"]').selectOption('weekly');
  await page.screenshot({ path: SHOTS + '/01-empresa-editor.png' });
  await page.getByRole('button', { name: 'Salvar empresa' }).click();
  await page.waitForSelector('.sheet', { state: 'detached' });
  let s = await st();
  assert.equal(s.companies.length, 1);
  assert.deepEqual(s.companies[0].rates, { wk: 15000, sat: 17000, sun: 19000, hol: 25000 });
  assert.equal(s.companies[0].extras.length, 3);
  assert.equal(s.companies[0].pay.type, 'weekly');
  ok('empresa cadastrada pela interface (valores por tipo de dia, 3 extras, pagamento semanal)');

  // Início: domingo -> 190 + ajuda de custo (30, já marcado)
  await page.locator('nav.tabbar button[data-tab=home]').click();
  assert.match(await page.locator('.hero .big').innerText(), /220,00/);
  ok('diária pré-preenchida pelo tipo do dia (domingo 190 + ajuda 30 = 220)');
  // pessoas levadas: 2 × 20
  await page.getByRole('button', { name: 'Mais', exact: true }).click();
  await page.getByRole('button', { name: 'Mais', exact: true }).click();
  assert.match(await page.locator('.hero .big').innerText(), /260,00/);
  // desconto Vale 50
  await page.locator('.extra').nth(2).locator('.switch').click();
  assert.match(await page.locator('.hero .big').innerText(), /210,00/);
  await page.locator('.extra').nth(2).locator('.switch').click();
  assert.match(await page.locator('.hero .big').innerText(), /260,00/);
  ok('extra por unidade (2×20) e desconto (−50) somam corretamente');
  assert.match(await page.locator('.hero .cap').nth(1).innerText(), /sex, 11\/12/);
  ok('data de pagamento semanal: domingo 06/12 → sexta 11/12');
  await page.screenshot({ path: SHOTS + '/02-inicio-calculadora.png' });
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  s = await st();
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0].payDate, '2026-12-11');
  assert.equal(s.entries[0].base, 19000);
  assert.equal(s.entries[0].lines.length, 2);
  ok('lançamento salvo');
  await page.waitForTimeout(700);
  await page.screenshot({ path: SHOTS + '/03-inicio-resumo.png', fullPage: true });

  // Folga hoje bloqueada pois há lançamento
  await page.getByRole('button', { name: 'Folga', exact: true }).click();
  assert.match(await page.locator('.toast').innerText(), /já tem lançamento/);
  ok('folga bloqueada em dia com lançamento');

  // Mais opções: trocar data de pagamento só neste dia
  await page.locator('details.more summary').click();
  await page.locator('input[aria-label="Data de pagamento"]').fill('2026-12-20');
  await page.locator('input[aria-label="Data de pagamento"]').dispatchEvent('change');
  assert.match(await page.locator('.hero .cap').nth(1).innerText(), /20\/12/);
  await page.getByRole('button', { name: 'Voltar à regra da empresa' }).click();
  assert.match(await page.locator('.hero .cap').nth(1).innerText(), /11\/12/);
  ok('data de pagamento trocada só no lançamento e restaurada');

  // Calendário: feriado de Natal usa valor de feriado
  await page.locator('nav.tabbar button[data-tab=cal]').click();
  await page.screenshot({ path: SHOTS + '/04-calendario.png', fullPage: true });
  await page.getByRole('button', { name: /25 de dezembro/ }).click();
  await page.waitForSelector('.sheet');
  assert.equal(await page.locator('.sheet .money.big input').inputValue(), '250,00');
  assert.match(await page.locator('.sheet .pill').first().innerText(), /Feriado · Natal/);
  ok('feriado (Natal) usa a diária de feriado e aparece o nome');
  await page.screenshot({ path: SHOTS + '/05-dia-sheet.png' });
  await page.locator('.sheet .icon-btn').first().click();
  // Sexta-feira Santa 2027 (móvel): 26/03/2027
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Próximo mês' }).click();
  assert.match(await page.locator('.card button.b').first().innerText(), /abril 2027/i);
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  assert.ok(await page.getByRole('button', { name: /26 de março, Sexta-feira Santa/ }).count() === 1);
  ok('feriado móvel (Sexta-feira Santa 26/03/2027) calculado');
  await page.getByRole('button', { name: 'Ir para hoje' }).click();

  // modo folgas em lote
  await page.getByRole('button', { name: 'Marcar folgas em vários dias' }).click();
  await page.getByRole('button', { name: /^8 de dezembro/ }).click();
  await page.getByRole('button', { name: /^9 de dezembro/ }).click();
  await page.getByRole('button', { name: /^10 de dezembro/ }).click();
  await page.getByRole('button', { name: /^9 de dezembro/ }).click(); // desmarca
  s = await st();
  assert.deepEqual(Object.keys(s.offs).sort(), ['2026-12-08', '2026-12-10']);
  await page.screenshot({ path: SHOTS + '/06-calendario-folgas.png', fullPage: true });
  await page.getByRole('button', { name: 'Concluir folgas' }).click();
  ok('modo de folgas em vários dias (marcar e desmarcar)');

  // lançar em dia antigo pelo calendário
  await page.getByRole('button', { name: /^3 de dezembro/ }).click();
  await page.waitForSelector('.sheet');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  s = await st();
  assert.equal(s.entries.length, 2);
  assert.equal(s.entries[1].date, '2026-12-03');
  assert.equal(s.entries[1].base, 15000); // quinta
  assert.equal(s.entries[1].payDate, '2026-12-11'); // semana 30/11–06/12 → sexta 11/12
  ok('lançamento em data antiga (quinta 03/12 = 150, paga 11/12)');
  // editar e excluir
  await page.getByRole('button', { name: /^3 de dezembro/ }).click();
  await page.waitForSelector('.sheet');
  await page.locator('.sheet .money.big input').fill('180');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  s = await st(); assert.equal(s.entries[1].base, 18000);
  await page.getByRole('button', { name: /^3 de dezembro/ }).click();
  await page.waitForSelector('.sheet');
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await page.getByRole('button', { name: /Toque de novo para excluir/ }).click();
  s = await st(); assert.equal(s.entries.length, 1);
  ok('edição e exclusão (dois toques)');

  console.log('ERROS DE CONSOLE:', errors.length ? errors : 'nenhum');
  await browser.close();
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
