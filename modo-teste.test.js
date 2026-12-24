/* Modo teste: isolamento total dos dados reais (clique a clique em jsdom). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const C = require('./core.js');
const html = fs.readFileSync('index.html', 'utf8');

function seed() {
  const d = C.blank();
  d.companies = [{ id: 'real1', name: 'Empresa Real', color: '#5548e6', rates: { wk: 15000, sat: 17000, sun: 19000, hol: 25000 } }];
  d.entries = [{ id: 'e1', companyId: 'real1', date: C.today(), base: 15000, lines: [], avulso: 0, payDate: C.today(), payCustom: false, note: '', start: '', end: '', brk: 0 }];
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
  const byLabel = l => d.querySelector(`[aria-label="${l}"]`);
  const storageDump = () => {
    const out = {};
    for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); out[k] = w.localStorage.getItem(k); }
    return out;
  };
  return { w, d, errors, click, byLabel, storageDump, app: () => w.__diarias };
}

test('olhinho entra zerado com faixa MODO TESTE, sair restaura, reentrar zera de novo', async () => {
  const x = await load();
  assert.match(x.d.querySelector('#view').textContent, /Empresa Real/);
  const before = x.storageDump();

  // entra no modo teste
  x.click(x.byLabel('Entrar no modo teste'));
  assert.equal(x.app().testMode, true);
  assert.match(x.d.querySelector('#view').textContent, /MODO TESTE/);
  assert.match(x.d.querySelector('#view').textContent, /Cadastre sua primeira empresa/);
  assert.doesNotMatch(x.d.querySelector('#view').textContent, /Empresa Real/);
  assert.equal(x.app().state.companies.length, 0);
  assert.equal(x.app().state.entries.length, 0);

  // lança dados de teste mexendo direto no estado + save (como a UI faz)
  const st = x.app().state;
  st.companies.push({ id: 'demo1', name: 'Empresa Demo', color: '#0ea5e9', rates: { wk: 10000, sat: 10000, sun: 10000, hol: 10000 } });
  st.entries.push({ id: 'd1', companyId: 'demo1', date: C.today(), base: 10000, lines: [], avulso: 0, payDate: C.today(), payCustom: false, note: '', start: '', end: '', brk: 0 });
  st.settings.goal = 999999;
  x.app().render();
  assert.match(x.d.querySelector('#view').textContent, /Empresa Demo/);

  // isolamento: nenhuma chave real foi tocada
  assert.deepEqual(x.storageDump(), before);

  // sai pelo olhinho: dados reais voltam
  x.click(x.byLabel('Sair do modo teste'));
  assert.equal(x.app().testMode, false);
  assert.doesNotMatch(x.d.querySelector('#view').textContent, /MODO TESTE/);
  assert.match(x.d.querySelector('#view').textContent, /Empresa Real/);
  assert.equal(x.app().state.companies[0].name, 'Empresa Real');
  assert.equal(x.app().state.entries.length, 1);
  assert.deepEqual(x.storageDump(), before);

  // reentra: zerado do início, sem o que foi lançado no teste anterior
  x.click(x.byLabel('Entrar no modo teste'));
  assert.equal(x.app().state.companies.length, 0);
  assert.equal(x.app().state.entries.length, 0);
  assert.doesNotMatch(x.d.querySelector('#view').textContent, /Empresa Demo/);

  // sai pela faixa
  const sair = [...x.d.querySelectorAll('.testbanner button')].find(b => b.textContent === 'Sair');
  x.click(sair);
  assert.equal(x.app().testMode, false);
  assert.match(x.d.querySelector('#view').textContent, /Empresa Real/);
  assert.deepEqual(x.storageDump(), before);
  assert.deepEqual(x.errors, []);
});

test('backup fica bloqueado no modo teste', async () => {
  const x = await load();
  x.click(x.byLabel('Entrar no modo teste'));
  // aba Ajustes (biz) -> Backup
  const tabs = [...x.d.querySelectorAll('nav.tabbar button')];
  x.click(tabs[tabs.length - 1]);
  const bk = [...x.d.querySelectorAll('button')].find(b => /Backup/.test(b.textContent));
  x.click(bk);
  assert.match(x.d.querySelector('.toast').textContent, /Backup fica desligado no modo teste/);
  assert.equal(x.d.querySelector('.sheet'), null);
  assert.deepEqual(x.errors, []);
});
