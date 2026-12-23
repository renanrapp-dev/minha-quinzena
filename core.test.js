const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./core.js');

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
  assert.equal(d.v, 2);
  assert.deepEqual(d.entries, []);
  assert.deepEqual(d.clt, []);
  assert.equal(d.settings.corpus, false);
  assert.equal(C.migrate(null).v, 2);
});

test('Pagamento: períodos com dia fixo (1–15 paga dia 20; 16–fim paga dia 6 do mês seguinte)', () => {
  const pay = { type: 'periods', periods: C.defaultPeriods() };
  assert.equal(C.payDate(pay, '2026-10-01'), '2026-10-20');
  assert.equal(C.payDate(pay, '2026-10-15'), '2026-10-20');
  assert.equal(C.payDate(pay, '2026-10-16'), '2026-11-06');
  assert.equal(C.payDate(pay, '2026-10-31'), '2026-11-06');
  assert.equal(C.payDate(pay, '2026-02-28'), '2026-03-06');
  assert.equal(C.payDate(pay, '2026-12-20'), '2027-01-06'); // vira o ano
  // dia de pagamento maior que o mês: ajusta para o último dia
  assert.equal(C.payDate({ type: 'periods', periods: [{ from: 1, to: 31, day: 31, month: 'next' }] }, '2026-01-10'), '2026-02-28');
  // três períodos
  const tres = { type: 'periods', periods: [{ from: 1, to: 10, day: 15, month: 'same' }, { from: 11, to: 20, day: 25, month: 'same' }, { from: 21, to: 31, day: 5, month: 'next' }] };
  assert.deepEqual(['2026-05-10', '2026-05-11', '2026-05-21'].map(d => C.payDate(tres, d)), ['2026-05-15', '2026-05-25', '2026-06-05']);
  assert.deepEqual(C.periodGaps(pay.periods), []);
  assert.deepEqual(C.periodGaps([{ from: 1, to: 15 }, { from: 18, to: 31 }]), [16, 17]);
});

test('Horas trabalhadas', () => {
  assert.equal(C.workedMinutes('07:00', '16:00', 60), 480);
  assert.equal(C.workedMinutes('08:00', '17:30', 0), 570);
  assert.equal(C.workedMinutes('22:00', '06:00', 0), 480); // vira a meia-noite
  assert.equal(C.workedMinutes('07:00', '', 0), null);
  assert.equal(C.workedMinutes('7:00', '16:00', 90), 450);
  assert.equal(C.workedMinutes('08:00', '09:00', 120), 0);
  assert.equal(C.fmtHours(480), '8h');
  assert.equal(C.fmtHours(570), '9h30');
  assert.equal(C.fmtHours(65), '1h05');
  assert.equal(C.fmtHours(null), '—');
});

test('CLT: INSS progressivo 2026 e teto', () => {
  assert.equal(C.calcInss(162100), 12158); // 7,5% de 1.621,00 (arredonda 121,575)
  assert.equal(C.calcInss(300000), 24860);
  assert.equal(C.calcInss(1000000), 98809); // teto: R$ 988,09
  assert.equal(C.calcInss(2000000), 98809);
  assert.equal(C.calcInss(0), 0);
});

test('CLT: IRRF 2026 (isenção até 5 mil, redutor até 7.350, tabela acima)', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) <= 1, `${a} ≠ ${b}`);
  assert.equal(C.calcIrrf(300000, C.calcInss(300000), 0).tax, 0);
  assert.equal(C.calcIrrf(500000, C.calcInss(500000), 0).tax, 0); // exatamente 5.000
  // exemplo da Receita: R$ 6.000 sem outras deduções → desconto simplificado + redutor = R$ 394,53
  near(C.calcIrrf(600000, 0, 0).tax, 39453);
  assert.equal(C.calcIrrf(600000, 0, 0).simplified, true);
  // com INSS real de 6.000 as deduções legais vencem o simplificado
  const inss6 = C.calcInss(600000);
  const r = C.calcIrrf(600000, inss6, 0);
  assert.equal(r.simplified, false);
  assert.ok(r.tax > 30000 && r.tax < 40000);
  // acima de 7.350: sem redutor — 10.000 com INSS do teto
  const r10 = C.calcIrrf(1000000, C.calcInss(1000000), 0);
  near(r10.tax, Math.round((1000000 - 98809) * 0.275 - 90873));
  // dependentes reduzem o imposto
  assert.ok(C.calcIrrf(600000, inss6, 2).tax < r.tax);
});

test('CLT: dias úteis, 5º dia útil e antecipação', () => {
  const st = {};
  assert.equal(C.nthBusinessDay(2026, 12, 5, st), '2026-12-07'); // 1,2,3,4 (ter–sex) e 7 (seg)
  assert.equal(C.nthBusinessDay(2027, 1, 5, st), '2027-01-08'); // 01/01 é feriado
  assert.equal(C.isBusinessDay('2026-12-25', st), false);
  assert.equal(C.prevBusinessDay('2026-12-20', st), '2026-12-18'); // domingo → sexta
  assert.equal(C.countBusinessDays('2026-12', st), 22); // 23 dias de seg–sex menos o Natal
  assert.equal(C.addMonth('2026-12', 1), '2027-01');
  assert.equal(C.addMonth('2026-01', -1), '2025-12');
});

const JOB = { id: 'J', name: 'Empresa CLT', color: '#0ea5e9', salary: 300000, dependents: 0, admission: '2024-03-10', trackFrom: '2026-10',
  sched: { start: '08:00', end: '17:00', brk: 60, days: [1, 2, 3, 4, 5] }, payRule: { type: 'util', n: 5 }, advance: { on: true, day: 20, pct: 40, adjust: 'prev' },
  d13: { p1: { m: 11, d: 30 }, p2: { m: 12, d: 20 } }, adicionais: [], benefits: [], vt: { on: true, cap: 0 }, health: 15000, outros: [] };

test('CLT: holerite do mês (salário 3.000, VT 6%, plano 150, adiantamento 40%)', () => {
  const p = C.payroll(JOB, {}, '2026-11', {});
  assert.equal(p.gross, 300000);
  assert.equal(p.inss, 24860);
  assert.equal(p.irrf, 0);
  assert.equal(p.deductions.find(d => d.name.startsWith('Vale')).value, 18000);
  assert.equal(p.netComputed, 300000 - 24860 - 18000 - 15000);
  assert.equal(p.advance, 120000);
  assert.equal(p.salaryPay, p.net - 120000);
  assert.equal(p.fgts, 24000);
  assert.equal(p.divisor, 200); // 8h líquidas × 5 dias = 40 h/sem
});

test('CLT: divisor, horas extras, faltas e ajustes', () => {
  assert.equal(C.cltDivisor(JOB), 200); // 8h líquidas × 5 dias = 40 h/sem → 200
  const p = C.payroll(JOB, { he50: 10, he100: 2, faltas: 1, extras: [{ name: 'Bônus', value: 10000 }, { name: 'Desc. extra', value: -5000 }] }, '2026-11', {});
  const hourly = 300000 / 200; // 1.500 centavos
  assert.equal(p.proventos.find(x => x.name.startsWith('Horas extras 50')).value, Math.round(hourly * 1.5 * 10));
  assert.equal(p.proventos.find(x => x.name.startsWith('Horas extras 100')).value, Math.round(hourly * 2 * 2));
  assert.equal(p.proventos.find(x => x.name.startsWith('Faltas')).value, -10000);
  assert.equal(p.gross, 300000 - 10000 + 22500 + 6000 + 10000);
  assert.equal(p.deductions.find(d => d.name === 'Desc. extra').value, 5000);
  const real = C.payroll(JOB, { realNet: 250000 }, '2026-11', {});
  assert.equal(real.net, 250000); assert.equal(real.usedReal, true);
});

test('CLT: adicional (periculosidade 30%) entra na base', () => {
  const j = Object.assign({}, JOB, { adicionais: [{ name: 'Periculosidade', kind: 'pct', value: 30 }] });
  const p = C.payroll(j, {}, '2026-11', {});
  assert.equal(p.gross, 390000);
  assert.equal(p.inss, C.calcInss(390000));
});

test('CLT: 13º salário em duas parcelas', () => {
  const t = C.thirteenth(JOB, 2026, {});
  assert.equal(t.avos, 12);
  assert.equal(t.gross, 300000);
  assert.equal(t.p1, 150000);
  assert.equal(t.p2, 300000 - 24860 - 0 - 150000);
  assert.equal(t.p1Date, '2026-11-30');
  assert.equal(t.p2Date, '2026-12-18'); // 20/12 é domingo → antecipa
  // admitido no meio do ano: avos proporcionais (≥ 15 dias no mês conta)
  assert.equal(C.thirteenth(Object.assign({}, JOB, { admission: '2026-03-10' }), 2026, {}).avos, 10); // mar–dez
  assert.equal(C.thirteenth(Object.assign({}, JOB, { admission: '2026-03-20' }), 2026, {}).avos, 9); // 12 dias em março não conta
  assert.equal(C.thirteenth(Object.assign({}, JOB, { admission: '2027-01-05' }), 2026, {}).avos, 0);
});

test('CLT: lista de pagamentos só até o mês atual e 13º só a partir de novembro', () => {
  const pays = C.cltPayments(JOB, {}, '2026-12-10', {});
  const keys = pays.map(p => p.key);
  assert.ok(keys.includes('clt:J:2026-10:adv') && keys.includes('clt:J:2026-12:sal'));
  assert.ok(!keys.includes('clt:J:2027-01:adv')); // sem projeção de meses futuros
  assert.ok(keys.includes('clt:J:2026:13a') && keys.includes('clt:J:2026:13b'));
  assert.equal(pays.find(p => p.key === 'clt:J:2026-11:sal').payDate, '2026-12-07');
  assert.equal(pays.find(p => p.key === 'clt:J:2026-12:adv').payDate, '2026-12-18');
  assert.equal(C.cltPayments(JOB, {}, '2026-10-30', {}).some(p => p.kind === '13a'), false);
  const g = C.cltGroups(pays, { 'clt:J:2026-10:adv': 120000 }, '2026-12-10');
  assert.equal(g.find(x => x.key === 'clt:J:2026-10:adv').status, 'recebido');
  assert.equal(g.find(x => x.key === 'clt:J:2026-12:adv').status, 'agendado');
  assert.equal(g.find(x => x.key === 'clt:J:2026-11:sal').status, 'confirmar');
});

test('benefícios: data de crédito e pagamentos', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const b = { id: 'b1', name: 'VA', value: 80000, rule: { type: 'util', n: 1, when: 'same' } };
  assert.equal(C.benefitDate(b, '2026-12', st), '2026-12-01');
  assert.equal(C.benefitDate({ rule: { type: 'dia', day: 28, adjust: 'prev', when: 'prev' } }, '2026-12', st), '2026-11-27');
  const j = Object.assign({}, JOB, { id: 'J', trackFrom: '2026-12', benefits: [b] });
  const ps = C.cltPayments(j, {}, '2026-12-10', st).filter(p => p.ben);
  assert.equal(ps.length, 1); assert.equal(ps[0].total, 80000); assert.equal(ps[0].payDate, '2026-12-01');
});

test('semanal na mesma semana (seg a sex, paga sábado)', () => {
  const P = { type: 'weekly', weekday: 6, when: 'same' };
  assert.equal(C.payDate(P, '2026-12-14'), '2026-12-19'); // segunda -> sábado da mesma semana
  assert.equal(C.payDate(P, '2026-12-18'), '2026-12-19'); // sexta
  assert.equal(C.payDate(P, '2026-12-19'), '2026-12-19'); // o próprio sábado
  assert.equal(C.payDate(P, '2026-12-20'), '2026-12-26'); // domingo: sábado já passou, vai para o seguinte
  assert.equal(C.payDate({ type: 'weekly', weekday: 6 }, '2026-12-14'), '2026-12-26'); // sem a opção, continua semana seguinte
  assert.equal(C.payDate({ type: 'weekly', weekday: 1, when: 'same' }, '2026-12-16'), '2026-12-21'); // segunda já passou
});

test('pagamento em dia útil (adjust prev/next, padrão mantém)', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  // mensal dia 26: 26/12/2026 é sábado e 25/12 é feriado (sexta)
  assert.equal(C.payDate({ type: 'monthly', day: 26 }, '2026-11-10', st), '2026-12-26');
  assert.equal(C.payDate({ type: 'monthly', day: 26, adjust: 'none' }, '2026-11-10', st), '2026-12-26');
  assert.equal(C.payDate({ type: 'monthly', day: 26, adjust: 'prev' }, '2026-11-10', st), '2026-12-24');
  assert.equal(C.payDate({ type: 'monthly', day: 26, adjust: 'next' }, '2026-11-10', st), '2026-12-28');
  // quinzenal: fim da quinzena 15/12 + 5 dias = 20/12 (domingo)
  assert.equal(C.payDate({ type: 'biweekly', days: 5, adjust: 'prev' }, '2026-12-10', st), '2026-12-18');
  assert.equal(C.payDate({ type: 'biweekly', days: 5, adjust: 'next' }, '2026-12-10', st), '2026-12-21');
  // períodos: 1–15 paga dia 20 do mesmo mês (20/12/2026 é domingo)
  const per = { type: 'periods', periods: C.defaultPeriods() };
  assert.equal(C.payDate(per, '2026-12-10', st), '2026-12-20');
  assert.equal(C.payDate({ ...per, adjust: 'prev' }, '2026-12-10', st), '2026-12-18');
  // X dias após: mês de novembro + 26 dias = 26/12 (sábado)
  assert.equal(C.payDate({ type: 'after', period: 'month', days: 26, adjust: 'next' }, '2026-11-10', st), '2026-12-28');
  // tipos sem ajuste: no dia, semanal e manual ignoram adjust
  assert.equal(C.payDate({ type: 'eod', adjust: 'next' }, '2026-12-20', st), '2026-12-20');
  assert.equal(C.payDate({ type: 'weekly', weekday: 6, when: 'same', adjust: 'prev' }, '2026-12-14', st), '2026-12-19');
  assert.equal(C.payDate({ type: 'manual', adjust: 'next' }, '2026-12-20', st), null);
});

test('quinzena atual: total, média e projeção', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const mk = (date, base) => ({ date, base, lines: [], avulso: 0 });
  const es = [mk('2026-12-21', 20000), mk('2026-12-22', 20000), mk('2026-12-23', 20000), mk('2026-12-10', 99900)];
  const f = C.fortnightInfo(es, '2026-12-23', st, {});
  assert.equal(f.start, '2026-12-16'); assert.equal(f.end, '2026-12-31');
  assert.equal(f.total, 60000); assert.equal(f.days, 3); assert.equal(f.avg, 20000);
  assert.equal(f.remaining, 5); // 24, 28, 29, 30 e 31 (25 é feriado; 26–27 fim de semana)
  assert.equal(f.projection, 160000);
  // hoje ainda não lançado conta como dia restante
  const f2 = C.fortnightInfo(es.slice(0, 2), '2026-12-23', st, {});
  assert.equal(f2.remaining, 6);
  // folga marcada não entra na projeção
  const f3 = C.fortnightInfo(es, '2026-12-23', st, { '2026-12-24': true });
  assert.equal(f3.remaining, 4);
  // primeira quinzena
  const f4 = C.fortnightInfo([], '2026-12-05', st, {});
  assert.equal(f4.start, '2026-12-01'); assert.equal(f4.end, '2026-12-15');
  assert.equal(f4.total, 0); assert.equal(f4.projection, 0);
});

test('migração garante received/paidOn e hideValues', () => {
  const d = C.migrate({ v: 1, companies: [], entries: [] });
  assert.deepEqual(d.received, {}); assert.deepEqual(d.paidOn, {});
  assert.equal(d.settings.hideValues, false);
  const d2 = C.migrate({ received: { 'A|2026-12-20': 185000 } });
  assert.equal(d2.received['A|2026-12-20'], 185000);
});

test('adicional noturno: minutos reais entre 22h e 5h', () => {
  assert.equal(C.nightMinutes('07:00', '19:00'), 0); // turno diurno
  assert.equal(C.nightMinutes('19:00', '07:00'), 420); // 7h reais → 8h pagas (52min30s)
  assert.equal(C.nightMinutes('19:00', '07:00') / 52.5, 8);
  assert.equal(C.nightMinutes('22:00', '06:00'), 420); // 22h–24h + 0h–5h
  assert.equal(C.nightMinutes('18:00', '02:00'), 240); // 22h–2h
  assert.equal(C.nightMinutes('04:00', '12:00'), 60); // 4h–5h
  assert.equal(C.nightMinutes('08:00', '17:00'), 0);
  assert.equal(C.nightMinutes('', '07:00'), 0);
});

test('escala 2x2: ciclo a partir da âncora, inclusive feriado e antes da âncora', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const j = { sched: { start: '19:00', end: '07:00', brk: 60, days: [1, 2, 3, 4, 5] }, scale: { type: '2x2', anchor: '2026-12-01' } };
  const dez = C.scaleWorkDays(j, '2026-12', st);
  assert.equal(dez.length, 16);
  assert.deepEqual(dez.slice(0, 4), ['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06']);
  assert.ok(dez.includes('2026-12-25')); // Natal: 2x2 trabalha
  assert.equal(C.isScaleWorkDay(j, '2026-12-03', st), false); // folga
  assert.equal(C.isScaleWorkDay(j, '2026-11-27', st), true); // ciclo vale antes da âncora
  assert.equal(C.isScaleWorkDay(j, '2026-11-29', st), false);
  assert.deepEqual(C.nextScaleWorkDays(j, '2026-12-23', 4, st), ['2026-12-25', '2026-12-26', '2026-12-29', '2026-12-30']);
  // sem âncora: não inventa dias
  assert.equal(C.scaleWorkDays({ sched: j.sched, scale: { type: '2x2' } }, '2026-12', st).length, 0);
  // divisor automático do 2x2: 11h trabalhadas × 3,5 dias/semana × 5
  assert.equal(C.cltDivisor(j), 193);
  assert.equal(C.cltDivisor({ ...j, sched: { ...j.sched, brk: 0 } }), 210);
});

test('escala 5x2: dias marcados, sem feriados; emprego antigo sem scale = 5x2', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const j = { sched: { start: '08:00', end: '17:00', brk: 60, days: [1, 2, 3, 4, 5] } };
  assert.equal(C.scaleOf(j).type, '5x2');
  assert.equal(C.scaleWorkDays(j, '2026-12', st).length, 22); // dias úteis de dez/2026
  assert.equal(C.isScaleWorkDay(j, '2026-12-25', st), false); // feriado
  assert.equal(C.isScaleWorkDay(j, '2026-12-26', st), false); // sábado
  const sab = { sched: { ...j.sched, days: [1, 2, 3, 4, 5, 6] }, scale: { type: '5x2' } }; // 6x1 também funciona
  assert.ok(C.scaleWorkDays(sab, '2026-12', st).length > 22);
});

test('CLT: adicional noturno entra no holerite (2x2 noturno) e respeita o toggle', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const j = { salary: 300000, sched: { start: '19:00', end: '07:00', brk: 60, days: [1, 2, 3, 4, 5] }, scale: { type: '2x2', anchor: '2026-12-01' } };
  const p = C.payroll(j, {}, '2026-12', st);
  assert.equal(p.night.days, 16);
  assert.equal(p.night.minutesPerShift, 420);
  assert.ok(Math.abs(p.night.paidHours - 117.333) < 0.01); // intervalo descontado proporcionalmente
  assert.equal(p.night.value, 36477);
  assert.equal(p.gross, 300000 + 36477);
  assert.equal(p.inss, C.calcInss(p.gross)); // entra na base
  assert.ok(p.proventos.some(x => x.name.startsWith('Adicional noturno')));
  // desligado: volta ao salário puro
  assert.equal(C.payroll({ ...j, night: false }, {}, '2026-12', st).gross, 300000);
  // turno diurno: nada de adicional
  const dia = { ...j, sched: { start: '07:00', end: '19:00', brk: 60, days: [1, 2, 3, 4, 5] } };
  assert.equal(C.payroll(dia, {}, '2026-12', st).night.value, 0);
  // faltas reduzem os dias noturnos
  assert.equal(C.payroll(j, { faltas: 2 }, '2026-12', st).night.days, 14);
  // 13º inclui a média do adicional noturno do ano
  const t = C.thirteenth(j, 2026, st);
  assert.ok(t.nightAvg > 0 && t.gross === 300000 + t.nightAvg);
});

test('rescisão sem justa causa: aviso proporcional, multa 40% e avos com projeção', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const j = { salary: 300000, admission: '2023-03-10', sched: { start: '08:00', end: '17:00', brk: 60, days: [1, 2, 3, 4, 5] } };
  const r = C.rescission(j, { scenario: 'sem-justa-causa', exitDate: '2026-12-23', notice: 'indenizado' }, st);
  assert.equal(r.years, 3);
  assert.equal(r.noticeDays, 39); // 30 + 3×3 anos
  assert.equal(r.noticePay, 390000);
  assert.equal(r.saldo, 230000); // 23 dias
  assert.equal(r.avos13, 12); // projeção do aviso fecha o ano
  assert.equal(r.decimo, 300000);
  assert.equal(r.avosFerias, 11); // desde 10/03/2026 até 31/01/2027 projetado
  assert.equal(r.terco, Math.round(r.feriasProp / 3));
  assert.equal(r.multaPct, 0.4);
  assert.equal(r.multa, Math.round(r.fgtsBalance * 0.4));
  assert.equal(r.fgtsWithdraw, r.fgtsBalance + r.multa);
  assert.equal(r.total, r.companyPays + r.fgtsWithdraw);
  assert.equal(r.seguroDesemprego, true);
  // aviso trabalhado: sem pagamento de aviso nem projeção
  const t = C.rescission(j, { scenario: 'sem-justa-causa', exitDate: '2026-12-23', notice: 'trabalhado' }, st);
  assert.equal(t.noticePay, 0); assert.equal(t.projectionDays, 0);
  assert.ok(t.companyPays < r.companyPays);
});

test('rescisão pedido de demissão: sem multa/saque, com e sem desconto do aviso', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const j = { salary: 300000, admission: '2023-03-10', sched: { start: '08:00', end: '17:00', brk: 60, days: [1, 2, 3, 4, 5] } };
  const base = { scenario: 'pedido', exitDate: '2026-12-23' };
  const cumpriu = C.rescission(j, { ...base, notice: 'trabalhado' }, st);
  assert.equal(cumpriu.multa, 0);
  assert.equal(cumpriu.fgtsWithdraw, 0);
  assert.equal(cumpriu.noticeDiscount, 0);
  assert.equal(cumpriu.seguroDesemprego, false);
  assert.equal(cumpriu.total, cumpriu.companyPays);
  const naoCumpriu = C.rescission(j, { ...base, notice: 'nao-cumprido', deductNotice: true }, st);
  assert.equal(naoCumpriu.noticeDiscount, 300000); // teto de 30 dias
  assert.equal(naoCumpriu.companyPays, cumpriu.companyPays - 300000);
  const dispensado = C.rescission(j, { ...base, notice: 'nao-cumprido', deductNotice: false }, st);
  assert.equal(dispensado.noticeDiscount, 0);
  assert.equal(dispensado.companyPays, cumpriu.companyPays);
});

test('rescisão acordo: metade do aviso, multa 20% e saque de 80%', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const j = { salary: 300000, admission: '2023-03-10', sched: { start: '08:00', end: '17:00', brk: 60, days: [1, 2, 3, 4, 5] } };
  const r = C.rescission(j, { scenario: 'acordo', exitDate: '2026-12-23', notice: 'indenizado' }, st);
  assert.equal(r.noticeDays, 39);
  assert.equal(r.noticePay, 195000); // metade de 39 dias
  assert.equal(r.projectionDays, 39); // projeção integral (premissa documentada)
  assert.equal(r.multaPct, 0.2);
  assert.equal(r.fgtsWithdraw, Math.round(r.fgtsBalance * 0.8) + r.multa);
  assert.equal(r.seguroDesemprego, false);
});

test('rescisão: férias vencidas + proporcionais com 1/3 e admissão recente', () => {
  const st = { carnival: false, corpus: false, extra: [] };
  const j = { salary: 300000, admission: '2024-06-15', sched: { start: '08:00', end: '17:00', brk: 60, days: [1, 2, 3, 4, 5] } };
  const r = C.rescission(j, { scenario: 'pedido', exitDate: '2026-09-20', notice: 'trabalhado', vacationPeriods: 1 }, st);
  assert.equal(r.feriasVenc, 300000);
  assert.equal(r.avosFerias, 3); // 15/06 → 20/09: 3 avos (último trecho com 6 dias não conta)
  assert.equal(r.feriasProp, 75000);
  assert.equal(r.terco, Math.round((300000 + 75000) / 3));
  // admissão recente (< 1 ano): aviso de 30 dias, avos parciais
  const novo = { ...j, admission: '2026-10-01' };
  const r2 = C.rescission(novo, { scenario: 'sem-justa-causa', exitDate: '2026-12-23', notice: 'indenizado' }, st);
  assert.equal(r2.years, 0);
  assert.equal(r2.noticeDays, 30);
  assert.equal(r2.avos13, 3); // out, nov, dez (projeção não passa de 12)
  assert.ok(r2.fgtsBalance > 0 && r2.fgtsBalance < 300000);
  // sem admissão: não inventa FGTS
  const r3 = C.rescission({ ...j, admission: '' }, { scenario: 'pedido', exitDate: '2026-12-23', notice: 'trabalhado' }, st);
  assert.equal(r3.fgtsUnknown, true);
  assert.equal(r3.fgtsPrior, 0);
});
