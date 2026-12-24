/* Pagamentos: grupos por urgência, atraso, filtro e histórico por mês (jsdom). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const C = require('./core.js');
const html = fs.readFileSync('index.html', 'utf8');

function seed() {
  const d = C.blank();
  d.companies = [
    { id: 'a', name: 'Casa Azul', color: '#5548e6', rates: { wk: 15000, sat: 17000, sun: 19000, hol: 25000 }, extras: [] },
    { id: 'b', name: 'Buffet Lua', color: '#f59e0b', rates: { wk: 22000, sat: 24000, sun: 24000, hol: null }, extras: [] }
  ];
  const t = C.today();
  const ent = (id, cid, payDate, base) => ({ id, companyId: cid, date: payDate, base, lines: [], avulso: 0, payDate, payCustom: true, note: '', start: '', end: '', brk: 0 });
  d.entries = [
    ent('e1', 'a', C.addDays(t, -3), 15000),   // vencido, a confirmar
    ent('e2', 'b', C.addDays(t, 3), 22000),    // próximos 7 dias
    ent('e3', 'a', C.addDays(t, 20), 15000),   // depois
    ent('e4', 'a', t, 15000),                  // recebido neste mês
    ent('e5', 'b', C.addDays(t, -40), 22000)   // recebido em mês anterior
  ];
  d.confirmed = { [`a|${t}`]: 15000, [`b|${C.addDays(t, -40)}`]: 22000 };
  d.settings.name = 'Renan';
  return C.migrate(d);
}

async function load() {
  const errors = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Could not load|Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(html, {
    url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.localStorage.setItem('diarias.v1', JSON.stringify(seed()));
      w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
      w.scrollTo = () => {};
      w.addEventListener('error', e => errors.push(e.message));
    }
  });
  await new Promise(r => setTimeout(r, 80));
  const w = dom.window, d = w.document;
  const click = el => { assert.ok(el, 'elemento para clicar existe'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); };
  const view = () => d.querySelector('#view').textContent;
  const tab = name => click([...d.querySelectorAll('nav.tabbar button')].find(b => b.textContent.includes(name)));
  return { w, d, errors, click, view, tab };
}

test('próximos agrupados por urgência, com atraso em dias e próximo pagamento no resumo', async () => {
  const x = await load();
  x.tab('Pagamentos');
  assert.match(x.view(), /A confirmar/);
  assert.match(x.view(), /Venceu há 3 dias/);
  assert.match(x.view(), /Nos próximos 7 dias/);
  assert.match(x.view(), /Depois/);
  assert.match(x.view(), /Próximo:/);
  assert.deepEqual(x.errors, []);
});

test('filtro por empresa e histórico agrupado por mês recolhido', async () => {
  const x = await load();
  x.tab('Pagamentos');
  const chip = [...x.d.querySelectorAll('.payfilter .chip')].find(c => c.textContent.includes('Buffet Lua'));
  x.click(chip);
  assert.doesNotMatch(x.view(), /Venceu há 3 dias/, 'filtro esconde a outra empresa');
  assert.match(x.view(), /Buffet Lua/);
  assert.ok(![...x.d.querySelectorAll('.payfilter .chip')].some(c => c.textContent.includes('Todas')), 'sem chip Todas');
  const chip2 = [...x.d.querySelectorAll('.payfilter .chip')].find(c => c.textContent.includes('Buffet Lua'));
  x.click(chip2); // tocar de novo na selecionada limpa o filtro
  assert.match(x.view(), /Venceu há 3 dias/);

  x.click([...x.d.querySelectorAll('.seg button')].find(b => b.textContent === 'Histórico'));
  const months = x.d.querySelectorAll('.paygroup');
  assert.ok(months.length >= 2, 'histórico agrupado por mês');
  assert.ok(x.d.querySelector('details.histmonth'), 'mês antigo recolhido');
  assert.deepEqual(x.errors, []);
});
