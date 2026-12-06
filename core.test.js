const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');

test('Páscoa e feriados móveis', () => {
  assert.equal(C.easter(2024), '2024-03-31');
  assert.equal(C.easter(2025), '2025-04-20');
  assert.equal(C.easter(2026), '2026-04-05');
  assert.equal(C.easter(2027), '2027-03-28');
  const h26 = C.holidays(2026, {});
  assert.equal(h26['2026-04-03'], 'Sexta-feira Santa');
  assert.equal(h26['2026-12-25'], 'Natal');
  assert.equal(h26['2026-11-20'], 'Consciência Negra');
  assert.equal(C.holidays(2023, {})['2023-11-20'], undefined);
  const h = C.holidays(2026, { carnival: true, corpus: true });
  assert.equal(h['2026-02-16'], 'Carnaval (segunda)');
  assert.equal(h['2026-02-17'], 'Carnaval (terça)');
  assert.equal(h['2026-06-04'], 'Corpus Christi');
  assert.equal(C.holidays(2026, {})['2026-06-04'], undefined);
});

test('Feriados extras (anual e de data única)', () => {
  const st = { extra: [{ date: '03-19', name: 'Aniversário da cidade' }, { date: '2026-08-10', name: 'Só 2026' }] };
  assert.equal(C.holidays(2026, st)['2026-03-19'], 'Aniversário da cidade');
  assert.equal(C.holidays(2027, st)['2027-03-19'], 'Aniversário da cidade');
  assert.equal(C.holidays(2026, st)['2026-08-10'], 'Só 2026');
  assert.equal(C.holidays(2027, st)['2027-08-10'], undefined);
});

test('Tipo do dia e valor da diária', () => {
  const co = { rates: { wk: 15000, sat: 17000, sun: 19000, hol: 25000 } };
  assert.equal(C.rateFor(co, '2026-10-08', {}), 15000); // quinta
  assert.equal(C.rateFor(co, '2026-10-10', {}), 17000); // sábado
  assert.equal(C.rateFor(co, '2026-10-11', {}), 19000); // domingo
  assert.equal(C.rateFor(co, '2026-10-12', {}), 25000); // feriado (segunda)
  assert.equal(C.rateFor(co, '2026-12-25', {}), 25000);
  const sem = { rates: { wk: 15000, sat: 17000, sun: 19000, hol: null } };
  assert.equal(C.rateFor(sem, '2026-12-25', {}), 15000); // sexta, feriado sem valor próprio
  assert.equal(C.rateFor(sem, '2026-11-15', {}), 19000); // feriado no domingo
});

test('Dinheiro: leitura e total com extras por unidade e descontos', () => {
  assert.equal(C.parseMoney('190'), 19000);
  assert.equal(C.parseMoney('190,5'), 19050);
  assert.equal(C.parseMoney('1.234,56'), 123456);
  assert.equal(C.parseMoney('1.234'), 123400);
  assert.equal(C.parseMoney('R$ 60'), 6000);
  assert.equal(C.parseMoney('-20'), -2000);
  assert.equal(C.parseMoney(''), null);
  const e = {
    base: 19000, avulso: 1000,
    lines: [
      { kind: 'fixed', name: 'Ajuda de custo', value: 3000 },
      { kind: 'unit', name: 'Pessoa levada', value: 2000, qty: 3 },
      { kind: 'discount', name: 'Vale', value: 5000 }
    ]
  };
  assert.equal(C.entryTotal(e), 19000 + 1000 + 3000 + 6000 - 5000);
  e.lines[1].qty = 0;
  assert.equal(C.entryTotal(e), 19000 + 1000 + 3000 - 5000);
});

test('Pagamento: no fim do expediente', () => {
  assert.equal(C.payDate({ type: 'eod' }, '2026-10-08'), '2026-10-08');
});

test('Pagamento: semanal (semana seg-dom, pago em dia da semana seguinte)', () => {
  // 08/10/2026 é quinta; semana termina domingo 11/10
  assert.equal(C.payDate({ type: 'weekly', weekday: 5 }, '2026-10-08'), '2026-10-16');
  assert.equal(C.payDate({ type: 'weekly', weekday: 5 }, '2026-10-11'), '2026-10-16'); // domingo ainda é da mesma semana
  assert.equal(C.payDate({ type: 'weekly', weekday: 5 }, '2026-10-12'), '2026-10-23'); // segunda abre nova semana
  assert.equal(C.payDate({ type: 'weekly', weekday: 1 }, '2026-10-08'), '2026-10-12'); // segunda seguinte
});

test('Pagamento: quinzenal', () => {
  assert.equal(C.payDate({ type: 'biweekly', days: 5 }, '2026-10-08'), '2026-10-20');
  assert.equal(C.payDate({ type: 'biweekly', days: 5 }, '2026-10-15'), '2026-10-20');
  assert.equal(C.payDate({ type: 'biweekly', days: 5 }, '2026-10-16'), '2026-11-05'); // 31/10 + 5
  assert.equal(C.payDate({ type: 'biweekly', days: 5 }, '2026-12-20'), '2027-01-05'); // vira o ano
  assert.equal(C.payDate({ type: 'biweekly', days: 0 }, '2026-02-20'), '2026-02-28');
});

test('Pagamento: mensal (dia fixo do mês seguinte)', () => {
  assert.equal(C.payDate({ type: 'monthly', day: 10 }, '2026-10-08'), '2026-11-10');
  assert.equal(C.payDate({ type: 'monthly', day: 5 }, '2026-12-31'), '2027-01-05');
  assert.equal(C.payDate({ type: 'monthly', day: 31 }, '2026-01-10'), '2026-02-28'); // ajusta p/ fim do mês
  assert.equal(C.payDate({ type: 'monthly', day: 30 }, '2028-01-10'), '2028-02-29'); // bissexto
});

test('Pagamento: X dias após o período', () => {
  assert.equal(C.payDate({ type: 'after', period: 'day', days: 7 }, '2026-10-08'), '2026-10-15');
  assert.equal(C.payDate({ type: 'after', period: 'week', days: 3 }, '2026-10-08'), '2026-10-14');
  assert.equal(C.payDate({ type: 'after', period: 'fortnight', days: 10 }, '2026-10-20'), '2026-11-10');
  assert.equal(C.payDate({ type: 'after', period: 'month', days: 15 }, '2026-12-03'), '2027-01-15');
});

test('Pagamento: manual devolve null', () => {
  assert.equal(C.payDate({ type: 'manual' }, '2026-10-08'), null);
});

test('Grupos de pagamento: status, confirmação e mudança de valor', () => {
  const mk = (id, date, pay, base) => ({ id, companyId: 'A', date, payDate: pay, base, lines: [], avulso: 0 });
  const entries = [mk(1, '2026-10-08', '2026-10-16', 10000), mk(2, '2026-10-09', '2026-10-16', 12000), mk(3, '2026-10-19', '2026-10-23', 9000)];
  let g = C.groupEntries(entries, {}, '2026-10-17');
  assert.equal(g.length, 2);
  assert.equal(g[0].total, 22000);
  assert.equal(g[0].status, 'confirmar'); // já passou a data
  assert.equal(g[1].status, 'agendado');
  g = C.groupEntries(entries, { 'A|2026-10-16': 22000 }, '2026-10-17');
  assert.equal(g[0].status, 'recebido');
  entries.push(mk(4, '2026-10-10', '2026-10-16', 5000));
  g = C.groupEntries(entries, { 'A|2026-10-16': 22000 }, '2026-10-17');
  assert.equal(g[0].status, 'confirmar'); // valor mudou: precisa confirmar de novo
  assert.equal(g[0].changed, true);
});

test('Composição do pagamento', () => {
  const entries = [
    { base: 20000, avulso: 0, lines: [{ kind: 'fixed', name: 'Ajuda', value: 3000 }, { kind: 'unit', name: 'Pessoa', value: 2000, qty: 2 }] },
    { base: 20000, avulso: 500, lines: [{ kind: 'fixed', name: 'Ajuda', value: 3000 }, { kind: 'unit', name: 'Pessoa', value: 2000, qty: 1 }, { kind: 'discount', name: 'Vale', value: 4000 }] }
  ];
  const r = C.composition(entries);
  assert.equal(r.days, 2);
  assert.equal(r.base, 40000);
  assert.equal(r.avulso, 500);
  assert.deepEqual(r.extras.map(x => [x.name, x.qty, x.total]), [['Ajuda', 2, 6000], ['Pessoa', 3, 6000]]);
  assert.deepEqual(r.discounts.map(x => [x.name, x.total]), [['Vale', -4000]]);
  assert.equal(r.total, 40000 + 500 + 6000 + 6000 - 4000);
});

test('Importar texto colado', () => {
  const ctx = { today: '2026-12-06', defaultCompanyId: 'A', companies: [{ id: 'A', name: 'Casa Azul' }, { id: 'B', name: 'Loja Sol' }] };
  const rows = C.parseImport('08/10 190 60\n09/10 folga\n10/10 loja sol 200,50\n11/10/2025 R$ 180\nabc\n31/02 100\n12/10', ctx);
  assert.equal(rows[0].ok, true);
  assert.deepEqual([rows[0].date, rows[0].base, rows[0].avulso, rows[0].companyId], ['2026-10-08', 19000, 6000, 'A']);
  assert.deepEqual([rows[1].off, rows[1].date], [true, '2026-10-09']);
  assert.deepEqual([rows[2].companyId, rows[2].base, rows[2].avulso], ['B', 20050, 0]);
  assert.deepEqual([rows[3].date, rows[3].base], ['2025-10-11', 18000]);
  assert.equal(rows[4].ok, false);
  assert.equal(rows[5].ok, false);
  assert.equal(rows[6].ok, false);
  // sem ano e muito no futuro vira ano passado
  const r2 = C.parseImport('15/02 100', ctx);
  assert.equal(r2[0].date, '2026-02-15');
  const r3 = C.parseImport('15/03 100', { ...ctx, today: '2026-01-10' });
  assert.equal(r3[0].date, '2025-03-15');
});

test('Migração de dados mantém estrutura', () => {
  const d = C.migrate({ companies: [{ id: 'x' }] });
  assert.equal(d.v, 1);
  assert.deepEqual(d.entries, []);
  assert.equal(d.settings.corpus, false);
  assert.equal(C.migrate(null).v, 1);
});
