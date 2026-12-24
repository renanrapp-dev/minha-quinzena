/* Calendário: filtro, subtotal da semana, seletor de mês, estatísticas (jsdom). */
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
  const t = C.today(), tp = C.parse(t);
  const d1 = C.iso(tp.y, tp.m, 5), d2 = C.iso(tp.y, tp.m, 6);
  const ent = (id, cid, date, base) => ({ id, companyId: cid, date, base, lines: [], avulso: 0, payDate: date, payCustom: true, note: '', start: '', end: '', brk: 0 });
  d.entries = [ent('e1', 'a', d1, 15000), ent('e2', 'b', d2, 22000)];
  d.offs = { [C.iso(tp.y, tp.m, 7)]: true };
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

test('calendário: subtotal da semana, filtro destaca empresa e estatísticas destacam dias', async () => {
  const x = await load();
  x.tab('Calendário');
  assert.doesNotMatch(x.view(), /Semana:/);
  assert.match(x.view(), /Períodos de pagamento/);
  assert.match(x.view(), /Média por dia trabalhado/);
  assert.match(x.view(), /Melhor dia/);
  const chip = [...x.d.querySelectorAll('.payfilter .chip')].find(c => c.textContent.includes('Casa Azul'));
  assert.ok(chip, 'filtro por empresa presente');
  x.click(chip);
  assert.ok(x.d.querySelectorAll('.day.dimmed').length > 0, 'dias da outra empresa apagados');
  assert.match(x.view(), /da empresa no mês/);
  const chip2 = [...x.d.querySelectorAll('.payfilter .chip')].find(c => c.textContent.includes('Casa Azul'));
  x.click(chip2);
  assert.match(x.view(), /no mês · ver pagamentos/);

  const folgas = [...x.d.querySelectorAll('.statbtn')].find(b => b.textContent.includes('folgas'));
  x.click(folgas);
  assert.ok(x.d.querySelectorAll('.day.dimmed').length > 20, 'destaque de folgas apaga o resto');
  assert.deepEqual(x.errors, []);
});

test('calendário: tocar no mês abre seletor e voltar para hoje aparece fora do mês atual', async () => {
  const x = await load();
  x.tab('Calendário');
  x.click(x.d.querySelector('[aria-label="Escolher mês"]'));
  assert.ok(x.d.querySelector('.monthgrid'), 'seletor de mês aberto');
  assert.equal(x.d.querySelectorAll('.monthcell').length, 12);
  const cells = [...x.d.querySelectorAll('.monthcell')];
  const other = cells.find(c => !c.classList.contains('sel'));
  x.click(other);
  assert.match(x.view(), /Voltar para hoje/);
  x.click([...x.d.querySelectorAll('button')].find(b => b.textContent === 'Voltar para hoje'));
  assert.doesNotMatch(x.view(), /Voltar para hoje/);
  assert.deepEqual(x.errors, []);
});
