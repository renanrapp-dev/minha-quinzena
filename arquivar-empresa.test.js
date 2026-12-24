/* Arquivar empresa mantendo o histórico + donut interativo (jsdom). */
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
  d.entries = [
    { id: 'e1', companyId: 'a', date: t, base: 15000, lines: [], avulso: 0, payDate: t, payCustom: false, note: '', start: '', end: '', brk: 0 },
    { id: 'e2', companyId: 'b', date: t, base: 22000, lines: [], avulso: 0, payDate: t, payCustom: false, note: '', start: '', end: '', brk: 0 }
  ];
  d.settings.name = 'Renan'; d.settings.goal = 50000;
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
  const btn = (txt, root) => [...(root || d).querySelectorAll('button')].find(b => b.textContent.includes(txt));
  const view = () => d.querySelector('#view').textContent;
  const tab = name => click([...d.querySelectorAll('nav.tabbar button')].find(b => b.textContent.includes(name)));
  return { w, d, errors, click, btn, view, tab, app: () => w.__diarias };
}

test('donut: tocar na legenda destaca a empresa no centro e tocar de novo volta', async () => {
  const x = await load();
  const ctr = () => x.d.querySelector('.donut .ctr').textContent;
  assert.match(ctr(), /370/); // total do mês 150+220
  const lg = x.d.querySelector('.legend .lg[aria-label^="Buffet Lua"]');
  x.click(lg);
  assert.match(ctr(), /220/);
  assert.match(ctr(), /Buffet Lua/);
  assert.match(ctr(), /59% do mês/);
  assert.equal(lg.getAttribute('aria-pressed'), 'true');
  x.click(lg);
  assert.match(ctr(), /370/);
  assert.equal(lg.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(x.errors, []);
});

test('arquivar empresa tira da lista mas mantém histórico, totais e pagamentos', async () => {
  const x = await load();
  x.tab('Ajustes');
  x.click(x.d.querySelector('.bizcard[data-id="b"]'));
  assert.ok(x.d.querySelector('.sheet'), 'folha: '+x.errors.join('|')+' :: '+x.view().slice(0,200));
  x.click(x.btn('Arquivar empresa', x.d.querySelector('.sheet')));
  x.click(x.btn('Arquivar e manter o histórico', x.d.querySelector('.sheet')));

  const st = x.app().state;
  assert.equal(st.companies.find(c => c.id === 'b').archived, true);
  assert.equal(st.entries.length, 2, 'lançamentos preservados');

  // fora da lista ativa, dentro das arquivadas
  x.app().render();
  assert.match(x.view(), /Empresas arquivadas \(1\)/);

  // home: chips sem a arquivada, total do mês continua contando o histórico
  x.tab('Início');
  const chips = [...x.d.querySelectorAll('.chips .chip')].map(c => c.textContent);
  assert.ok(chips.some(t => t.includes('Casa Azul')));
  assert.ok(!chips.some(t => t.includes('Buffet Lua')), 'arquivada fora dos chips de lançamento');
  assert.match(x.d.querySelector('.donut .ctr').textContent, /370/, 'total do mês mantém o histórico');

  // pagamentos: histórico da arquivada aparece com nome
  x.tab('Pagamentos');
  assert.match(x.view(), /Buffet Lua/);

  // restaurar volta para a lista ativa
  x.tab('Ajustes');
  x.click(x.btn('Restaurar'));
  assert.equal(x.app().state.companies.find(c => c.id === 'b').archived, false);
  x.tab('Início');
  assert.ok([...x.d.querySelectorAll('.chips .chip')].some(c => c.textContent.includes('Buffet Lua')));
  assert.deepEqual(x.errors, []);
});

test('donut: tocar na fatia destaca, mostra detalhe e tocar no centro volta', async () => {
  const x = await load();
  const ctr = () => x.d.querySelector('.donut .ctr').textContent;
  assert.match(ctr(), /370/);
  const hit = x.d.querySelector('.donut circle.hit[data-name="Casa Azul"]');
  assert.ok(hit, 'área de toque da fatia existe');
  x.click(hit);
  assert.match(ctr(), /150/);
  assert.match(ctr(), /Casa Azul/);
  assert.match(x.d.querySelector('.donutdetail').textContent, /média de/);
  x.click(x.d.querySelector('.donut .ctr'));
  assert.match(ctr(), /370/);
  assert.equal(x.d.querySelectorAll('.donut circle.goalring').length, 0);
  x.tab('Calendário');
  assert.doesNotMatch(x.view(), /Seu ano em/);
  assert.deepEqual(x.errors, []);
});
