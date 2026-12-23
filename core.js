/* Núcleo de regras: funções puras (datas, feriados, pagamento, extras, importação). */
(function (root) {
  'use strict';
  const CURRENT_VERSION = 2;

  /* ---------- Datas (strings 'AAAA-MM-DD', sempre em UTC para evitar fuso/horário de verão) ---------- */
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
  const toDate = s => { const p = parse(s); return new Date(Date.UTC(p.y, p.m - 1, p.d)); };
  const fromDate = dt => iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  const addDays = (s, n) => { const dt = toDate(s); dt.setUTCDate(dt.getUTCDate() + n); return fromDate(dt); };
  const dow = s => toDate(s).getUTCDay(); // 0 = domingo
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
  const today = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const validDate = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= dim(y, m);

  /* ---------- Feriados ---------- */
  function easter(y) { // algoritmo de Meeus/Jones/Butcher
    const a = y % 19, b = Math.floor(y / 100), c = y % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mo = Math.floor((h + l - 7 * m + 114) / 31);
    const da = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(y, mo, da);
  }

  const NATIONAL_FIXED = [
    [1, 1, 'Confraternização Universal'], [4, 21, 'Tiradentes'], [5, 1, 'Dia do Trabalho'],
    [9, 7, 'Independência'], [10, 12, 'Nossa Sra. Aparecida'], [11, 2, 'Finados'],
    [11, 15, 'Proclamação da República'], [11, 20, 'Consciência Negra'], [12, 25, 'Natal']
  ];

  /* Retorna { 'AAAA-MM-DD': 'Nome' } para o ano. st: { carnival, corpus, extra:[{date:'MM-DD'|'AAAA-MM-DD', name}] } */
  function holidays(y, st) {
    st = st || {};
    const map = {};
    for (const [m, d, name] of NATIONAL_FIXED) {
      if (m === 11 && d === 20 && y < 2024) continue; // feriado nacional só a partir de 2024
      map[iso(y, m, d)] = name;
    }
    const E = easter(y);
    map[addDays(E, -2)] = 'Sexta-feira Santa';
    if (st.carnival) { map[addDays(E, -48)] = 'Carnaval (segunda)'; map[addDays(E, -47)] = 'Carnaval (terça)'; }
    if (st.corpus) map[addDays(E, 60)] = 'Corpus Christi';
    for (const x of (st.extra || [])) {
      if (!x || !x.date) continue;
      if (x.date.length === 5) { const [m, d] = x.date.split('-').map(Number); if (validDate(y, m, d)) map[iso(y, m, d)] = x.name || 'Feriado'; }
      else if (x.date.slice(0, 4) === String(y)) map[x.date] = x.name || 'Feriado';
    }
    return map;
  }

  /* Tipo do dia: hol > sun > sat > wk */
  function dayInfo(s, st) {
    const p = parse(s);
    const hm = holidays(p.y, st);
    const w = dow(s);
    const natural = w === 0 ? 'sun' : w === 6 ? 'sat' : 'wk';
    if (hm[s]) return { type: 'hol', natural, holiday: hm[s] };
    return { type: natural, natural, holiday: null };
  }

  /* Valor da diária (centavos). Se o valor de feriado não foi preenchido, usa o do tipo natural do dia. */
  function rateFor(company, s, st) {
    const info = dayInfo(s, st);
    const r = company.rates || {};
    if (info.type === 'hol' && r.hol != null) return r.hol;
    return r[info.natural] || 0;
  }

  /* ---------- Dinheiro (centavos inteiros) ---------- */
  const fmtBRL = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmtNum = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function parseMoney(s) {
    if (s == null) return null;
    s = String(s).replace(/R\$|\s/g, '');
    if (!s) return null;
    let neg = false;
    if (s[0] === '-') { neg = true; s = s.slice(1); }
    if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
    let n;
    if (s.includes(',')) n = s.replace(/\./g, '').replace(',', '.');
    else {
      const parts = s.split('.');
      n = (parts.length === 2 && parts[1].length <= 2) ? s : s.replace(/\./g, '');
    }
    const v = Math.round(parseFloat(n) * 100);
    if (!isFinite(v)) return null;
    return neg ? -v : v;
  }

  /* ---------- Horas trabalhadas ---------- */
  const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;
  const toMin = t => { const m = TIME_RE.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  /* minutos entre entrada e saída (vira a meia-noite se a saída for menor), menos o intervalo; null se faltar horário */
  function workedMinutes(start, end, brk) {
    const a = toMin(start), b = toMin(end);
    if (a == null || b == null) return null;
    let d = b - a; if (d < 0) d += 1440;
    d -= (brk || 0);
    return d > 0 ? d : 0;
  }
  const fmtHours = min => { if (min == null) return '—'; const h = Math.floor(min / 60), m = min % 60; return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`; };

  /* Minutos reais do turno dentro do período noturno urbano (22h–5h).
     O turno pode virar a meia-noite. Não desconta o intervalo aqui:
     quem chama decide a premissa (ver nightInfo). */
  function nightMinutes(start, end) {
    const a = toMin(start), b = toMin(end);
    if (a == null || b == null) return 0;
    let dur = b - a; if (dur < 0) dur += 1440;
    if (!dur) return 0;
    let tot = 0;
    for (let k = -1; k <= 2; k++) {
      for (const [w0, w1] of [[0, 300], [1320, 1440]]) { // 0h–5h e 22h–24h
        const lo = Math.max(a, w0 + k * 1440), hi = Math.min(a + dur, w1 + k * 1440);
        if (hi > lo) tot += hi - lo;
      }
    }
    return tot;
  }

  /* ---------- Totais do lançamento ---------- */
  // linha: { extraId, name, kind: 'fixed'|'unit'|'discount', value, qty }
  function lineAmount(l) {
    const q = l.kind === 'unit' ? (l.qty || 0) : 1;
    const v = (l.value || 0) * q;
    return l.kind === 'discount' ? -v : v;
  }
  const entryTotal = e => (e.base || 0) + (e.lines || []).reduce((s, l) => s + lineAmount(l), 0) + (e.avulso || 0);

  /* ---------- Regra de pagamento ---------- */
  const weekEnd = s => { const w = dow(s); return w === 0 ? s : addDays(s, 7 - w); }; // semana: segunda a domingo
  const fortnightEnd = s => { const p = parse(s); return p.d <= 15 ? iso(p.y, p.m, 15) : iso(p.y, p.m, dim(p.y, p.m)); };
  const monthEnd = s => { const p = parse(s); return iso(p.y, p.m, dim(p.y, p.m)); };

  /* pay: { type:'eod'|'weekly'|'biweekly'|'monthly'|'after'|'manual', weekday, days, day, period:'day'|'week'|'fortnight'|'month' }
     Devolve a data de pagamento ou null (manual: quem lança escolhe). */
  function payDate(pay, s, st) {
    pay = pay || { type: 'eod' };
    const adj = d => {
      if (!d || !pay.adjust || pay.adjust === 'none') return d;
      if (pay.adjust === 'prev') return prevBusinessDay(d, st);
      if (pay.adjust === 'next') return nextBusinessDay(d, st);
      return d;
    };
    switch (pay.type) {
      case 'eod': return s;
      case 'weekly': {
        const w = pay.weekday == null ? 5 : pay.weekday;
        if (pay.when === 'same') { // mesma semana (segunda a domingo): se o dia já passou, vai para a semana seguinte
          const mon = addDays(weekEnd(s), -6);
          const c = addDays(mon, (w + 6) % 7);
          return c < s ? addDays(c, 7) : c;
        }
        let d = addDays(weekEnd(s), 1);
        while (dow(d) !== w) d = addDays(d, 1);
        return d;
      }
      case 'biweekly': return adj(addDays(fortnightEnd(s), pay.days == null ? 5 : pay.days));
      case 'monthly': {
        const p = parse(s);
        let y = p.y, m = p.m + 1;
        if (m > 12) { m = 1; y++; }
        const d = Math.min(pay.day || 5, dim(y, m));
        return adj(iso(y, m, d));
      }
      case 'after': {
        const end = { day: s, week: weekEnd(s), fortnight: fortnightEnd(s), month: monthEnd(s) }[pay.period || 'day'];
        return adj(addDays(end, pay.days == null ? 0 : pay.days));
      }
      case 'periods': {
        // períodos por dia do mês: { from, to (31 = fim do mês), day, month: 'same'|'next' }
        const p = parse(s);
        const per = (pay.periods || []).find(x => p.d >= x.from && p.d <= x.to);
        if (!per) return null;
        let y = p.y, m = p.m + (per.month === 'next' ? 1 : 0);
        if (m > 12) { m = 1; y++; }
        return adj(iso(y, m, Math.min(Math.max(per.day || 1, 1), dim(y, m))));
      }
      case 'manual': return null;
      default: return s;
    }
  }

  /* Dias do mês (1–31) que nenhum período cobre. */
  function periodGaps(periods) {
    const gaps = [];
    for (let d = 1; d <= 31; d++) if (!(periods || []).some(x => d >= x.from && d <= x.to)) gaps.push(d);
    return gaps;
  }
  const defaultPeriods = () => [{ from: 1, to: 15, day: 20, month: 'same' }, { from: 16, to: 31, day: 6, month: 'next' }];

  /* ---------- Grupos de pagamento (empresa + data) ---------- */
  // confirmed: { chave: totalEmCentavosNaConfirmação }. Se o total mudou depois, volta a "A confirmar".
  function groupEntries(entries, confirmed, todayStr) {
    const m = new Map();
    for (const e of entries) {
      const k = e.companyId + '|' + e.payDate;
      if (!m.has(k)) m.set(k, { key: k, companyId: e.companyId, payDate: e.payDate, entries: [] });
      m.get(k).entries.push(e);
    }
    const out = [...m.values()].map(g => {
      g.total = g.entries.reduce((s, e) => s + entryTotal(e), 0);
      const c = confirmed && confirmed[g.key];
      g.confirmed = c === g.total;
      g.changed = c != null && c !== g.total;
      g.status = g.confirmed ? 'recebido' : (g.payDate <= todayStr ? 'confirmar' : 'agendado');
      g.entries.sort((a, b) => a.date < b.date ? -1 : 1);
      return g;
    });
    out.sort((a, b) => a.payDate < b.payDate ? -1 : a.payDate > b.payDate ? 1 : 0);
    return out;
  }

  /* Composição de um conjunto de lançamentos: diárias, cada extra, descontos, avulso. */
  function composition(entries) {
    const r = { days: entries.length, base: 0, extras: [], discounts: [], avulso: 0, total: 0 };
    const idx = {};
    for (const e of entries) {
      r.base += e.base || 0;
      r.avulso += e.avulso || 0;
      for (const l of (e.lines || [])) {
        const k = l.kind + '|' + l.name;
        if (!idx[k]) { idx[k] = { name: l.name, kind: l.kind, qty: 0, count: 0, total: 0 }; (l.kind === 'discount' ? r.discounts : r.extras).push(idx[k]); }
        idx[k].count += 1;
        idx[k].qty += l.kind === 'unit' ? (l.qty || 0) : 1;
        idx[k].total += lineAmount(l); // desconto fica negativo
      }
      r.total += entryTotal(e);
    }
    return r;
  }

  /* ---------- Importação de texto ("08/10 190 60", "09/10 folga", "10/10 Casa Azul 200") ---------- */
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function parseImport(text, ctx) {
    const t = ctx.today, tp = parse(t);
    const rows = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const row = { line, ok: false };
      const dm = line.match(/(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?/);
      if (!dm) { row.error = 'Sem data (use dd/mm)'; rows.push(row); continue; }
      const d = +dm[1], m = +dm[2];
      let y = dm[3] ? +dm[3] : tp.y;
      if (dm[3] && dm[3].length === 2) y += 2000;
      if (!validDate(y, m, d)) { row.error = 'Data inválida'; rows.push(row); continue; }
      let date = iso(y, m, d);
      if (!dm[3] && date > addDays(t, 31)) date = iso(y - 1, m, d); // sem ano e muito no futuro: ano passado
      row.date = date;
      let rest = line.replace(dm[0], ' ');
      row.companyId = ctx.defaultCompanyId;
      const nr = norm(rest);
      for (const c of ctx.companies) {
        const nn = norm(c.name).trim();
        if (nn && nr.includes(nn)) { row.companyId = c.id; rest = rest.replace(new RegExp(c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' '); break; }
      }
      if (!row.companyId) { row.error = 'Empresa não encontrada'; rows.push(row); continue; }
      if (/folga/i.test(rest)) { row.off = true; row.ok = true; rows.push(row); continue; }
      const nums = (rest.replace(/R\$/gi, ' ').match(/\d+(?:[.,]\d+)*/g) || []).map(parseMoney).filter(v => v != null);
      if (!nums.length) { row.error = 'Sem valor'; rows.push(row); continue; }
      row.base = nums[0];
      row.avulso = nums.slice(1).reduce((a, b) => a + b, 0);
      row.ok = true;
      rows.push(row);
    }
    return rows;
  }

  /* Quinzena que contém `todayStr`: período, total lançado, dias, média e projeção honesta.
     Projeção = lançado + média/dia × dias úteis restantes sem lançamento (hoje conta só se ainda não lançado). */
  function fortnightInfo(entries, todayStr, st, offs) {
    const p = parse(todayStr);
    const start = p.d <= 15 ? iso(p.y, p.m, 1) : iso(p.y, p.m, 16);
    const end = p.d <= 15 ? iso(p.y, p.m, 15) : iso(p.y, p.m, dim(p.y, p.m));
    const inPeriod = (entries || []).filter(e => e.date >= start && e.date <= end);
    const total = inPeriod.reduce((a, e) => a + entryTotal(e), 0);
    const workedDates = new Set(inPeriod.map(e => e.date));
    const days = workedDates.size;
    const avg = days ? Math.round(total / days) : 0;
    let remaining = 0;
    for (let d = todayStr; d <= end; d = addDays(d, 1)) {
      if (workedDates.has(d)) continue;
      if (offs && offs[d]) continue;
      if (isBusinessDay(d, st)) remaining++;
    }
    return { start, end, total, days, avg, remaining, projection: total + avg * remaining };
  }

  /* ---------- CLT (tabelas de 2026, valores em centavos) ---------- */
  const TAX = {
    year: 2026,
    inss: [[162100, 0.075], [290284, 0.09], [435427, 0.12], [847555, 0.14]], // teto R$ 8.475,55
    irTable: [[242880, 0, 0], [282665, 0.075, 18216], [375105, 0.15, 39416], [466468, 0.225, 67549], [Infinity, 0.275, 90873]],
    dep: 18959, simplified: 60720,
    exempt: 500000, redutorMax: 735000, redutorA: 97862, redutorB: 0.133145,
    fgts: 0.08, vt: 0.06
  };
  function calcInss(gross) {
    let prev = 0, tot = 0;
    for (const [lim, r] of TAX.inss) { if (gross > prev) tot += (Math.min(gross, lim) - prev) * r; prev = lim; }
    return Math.round(tot);
  }
  function irTable(base) {
    for (const [lim, r, ded] of TAX.irTable) if (base <= lim) return Math.max(0, base * r - ded);
    return 0;
  }
  /* IRRF mensal: usa a opção mais vantajosa (deduções legais ou desconto simplificado) e o redutor da Lei 15.270/2025. */
  function calcIrrf(gross, inss, deps) {
    const b1 = gross - inss - (deps || 0) * TAX.dep, b2 = gross - TAX.simplified;
    const base = Math.max(0, Math.min(b1, b2));
    let tax = irTable(base);
    if (gross <= TAX.exempt) tax = 0;
    else if (gross <= TAX.redutorMax) tax = Math.max(0, tax - (TAX.redutorA - TAX.redutorB * gross));
    return { tax: Math.round(tax), base: Math.round(base), simplified: b2 <= b1 };
  }

  const ymOf = s => s.slice(0, 7);
  const addMonth = (ym, n) => { let [y, m] = ym.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${pad(m)}`; };
  const isBusinessDay = (s, st) => { const w = dow(s); return w !== 0 && w !== 6 && !holidays(parse(s).y, st)[s]; };
  const prevBusinessDay = (s, st) => { while (!isBusinessDay(s, st)) s = addDays(s, -1); return s; };
  const nextBusinessDay = (s, st) => { while (!isBusinessDay(s, st)) s = addDays(s, 1); return s; };
  function nthBusinessDay(y, m, n, st) {
    let d = iso(y, m, 1), c = 0;
    for (;;) { if (isBusinessDay(d, st)) { c++; if (c >= n) return d; } d = addDays(d, 1); }
  }
  function countBusinessDays(ym, st) {
    const [y, m] = ym.split('-').map(Number); let c = 0;
    for (let d = 1; d <= dim(y, m); d++) if (isBusinessDay(iso(y, m, d), st)) c++;
    return c;
  }
  function fixedDate(y, m, day, adjust, st) {
    let d = iso(y, m, Math.min(Math.max(day || 1, 1), dim(y, m)));
    if (adjust === 'prev') d = prevBusinessDay(d, st); else if (adjust === 'next') d = nextBusinessDay(d, st);
    return d;
  }
  /* Salário da competência ym é pago no mês seguinte: Nº dia útil ou dia fixo */
  function cltSalaryDate(job, ym, st) {
    const [y, m] = addMonth(ym, 1).split('-').map(Number);
    const r = job.payRule || { type: 'util', n: 5 };
    return r.type === 'dia' ? fixedDate(y, m, r.day || 5, r.adjust || 'prev', st) : nthBusinessDay(y, m, r.n || 5, st);
  }
  function cltAdvanceDate(job, ym, st) {
    const [y, m] = ym.split('-').map(Number); const a = job.advance || {};
    return fixedDate(y, m, a.day || 20, a.adjust || 'prev', st);
  }
  /* Benefício (VA/VR etc.) da competência ym: regra { type:'util'|'dia', n, day, adjust, when:'same'|'prev' } */
  function benefitDate(b, ym, st) {
    const r = Object.assign({ type: 'util', n: 1, day: 1, adjust: 'prev', when: 'same' }, b.rule || {});
    const [y, m] = (r.when === 'prev' ? addMonth(ym, -1) : ym).split('-').map(Number);
    return r.type === 'dia' ? fixedDate(y, m, r.day || 1, r.adjust || 'prev', st) : nthBusinessDay(y, m, r.n || 1, st);
  }
  /* ---------- Escala CLT (5x2 manual ou 2x2 de 12h) ---------- */
  /* job.scale = { type:'5x2'|'2x2', anchor:'AAAA-MM-DD' }.
     Emprego antigo sem scale = 5x2 com sched.days. No 2x2, anchor é o
     primeiro dia de trabalho do ciclo (trabalha anchor e anchor+1, folga +2/+3). */
  const scaleOf = job => {
    const sc = (job && job.scale) || {};
    return { type: sc.type === '2x2' ? '2x2' : '5x2', anchor: sc.anchor || '' };
  };
  const validISODate = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false; const p = parse(s); return validDate(p.y, p.m, p.d); };
  function isScaleWorkDay(job, date, st) {
    const scale = scaleOf(job);
    if (scale.type === '2x2') {
      if (!validISODate(scale.anchor)) return false;
      const r = ((diffDays(scale.anchor, date) % 4) + 4) % 4;
      return r === 0 || r === 1; // 2x2 trabalha também em feriado/fim de semana
    }
    const days = (job.sched && job.sched.days) || [];
    return days.includes(dow(date)) && !holidays(parse(date).y, st)[date];
  }
  /* Datas de trabalho da competência ym pela escala (dia em que o turno começa). */
  function scaleWorkDays(job, ym, st) {
    const [y, m] = ym.split('-').map(Number), out = [];
    for (let d = 1; d <= dim(y, m); d++) {
      const date = iso(y, m, d);
      if (job.admission && date < job.admission) continue;
      if (isScaleWorkDay(job, date, st)) out.push(date);
    }
    return out;
  }
  /* Próximos dias de trabalho a partir de `from` (inclusive). */
  function nextScaleWorkDays(job, from, count, st) {
    const out = [];
    for (let i = 0; i < 370 && out.length < (count || 4); i++) {
      const date = addDays(from, i);
      if (isScaleWorkDay(job, date, st)) out.push(date);
    }
    return out;
  }

  /* Adicional noturno urbano estimado da competência.
     Premissas: 20% sobre o valor-hora; hora noturna reduzida (52min30s
     reais = 1h paga); o intervalo é descontado proporcionalmente das
     horas noturnas (não sabemos em que horário ele cai); faltas do mês
     reduzem os dias; o turno conta no mês em que começa. */
  function nightInfo(job, ym, st, hourly, adj) {
    const sc = job.sched || {};
    const raw = nightMinutes(sc.start, sc.end);
    const dur = workedMinutes(sc.start, sc.end, 0) || 0;
    const worked = workedMinutes(sc.start, sc.end, sc.brk) || 0;
    const eff = dur > 0 ? raw * Math.min(worked, dur) / dur : 0; // intervalo proporcional
    const allDays = scaleWorkDays(job, ym, st);
    const faltas = Math.max(0, (adj && adj.faltas) || 0);
    const days = Math.max(0, allDays.length - faltas);
    const paidHours = eff / 52.5 * days;
    const on = job.night !== false && eff > 0 && days > 0;
    return {
      on, days, scaleDays: allDays.length, dates: allDays,
      minutesPerShift: raw, effectiveMinutes: Math.round(eff),
      paidHoursPerShift: eff / 52.5, paidHours,
      value: on ? Math.round(paidHours * (hourly || 0) * 0.2) : 0
    };
  }

  function cltDivisor(job) {
    if (job.divisor) return job.divisor;
    const sc = job.sched || {}, daily = workedMinutes(sc.start, sc.end, sc.brk);
    if (daily == null) return 220;
    // média semanal da escala × 5 (44 h/semana → 220; 2x2 de 12h c/ 1h de intervalo → 193)
    const perWeek = scaleOf(job).type === '2x2' ? 3.5 : (sc.days || []).length;
    return perWeek ? Math.round(daily * perWeek / 60 * 5) : 220;
  }
  const pctOrFixed = (x, base) => x.kind === 'pct' ? Math.round(base * (x.value || 0) / 100) : Math.round(x.value || 0);

  /* Holerite estimado da competência ym. adj: { he50, he100 (horas), faltas (dias), extras:[{name,value}], realNet } */
  function payroll(job, adj, ym, st) {
    adj = adj || {};
    const sal = job.salary || 0;
    const adics = (job.adicionais || []).filter(a => a.name).map(a => ({ name: a.name, value: pctOrFixed(a, sal) }));
    const sumAd = adics.reduce((a, x) => a + x.value, 0);
    const hourly = (sal + sumAd) / cltDivisor(job);
    const he50 = Math.round(hourly * 1.5 * (adj.he50 || 0)), he100 = Math.round(hourly * 2 * (adj.he100 || 0));
    const faltas = Math.round(sal / 30 * (adj.faltas || 0));
    const pos = (adj.extras || []).filter(x => x.value > 0), neg = (adj.extras || []).filter(x => x.value < 0);
    const proventos = [{ name: 'Salário base', value: sal }];
    if (faltas) proventos.push({ name: `Faltas (${adj.faltas} d)`, value: -faltas });
    adics.forEach(a => proventos.push(a));
    const night = nightInfo(job, ym, st, hourly, adj);
    if (night.value > 0) proventos.push({ name: `Adicional noturno (${night.paidHours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}h)`, value: night.value });
    if (he50) proventos.push({ name: `Horas extras 50% (${adj.he50} h)`, value: he50 });
    if (he100) proventos.push({ name: `Horas extras 100% (${adj.he100} h)`, value: he100 });
    pos.forEach(x => proventos.push({ name: x.name || 'Ajuste', value: x.value }));
    const gross = proventos.reduce((a, x) => a + x.value, 0);
    const inss = calcInss(gross);
    const ir = calcIrrf(gross, inss, job.dependents);
    const deductions = [{ name: 'INSS', value: inss }, { name: 'IRRF', value: ir.tax }];
    if (job.vt && job.vt.on) { const v = Math.round(sal * TAX.vt); deductions.push({ name: 'Vale-transporte (6%)', value: job.vt.cap > 0 ? Math.min(v, job.vt.cap) : v }); }
    if (job.health > 0) deductions.push({ name: 'Plano de saúde', value: job.health });
    (job.outros || []).filter(o => o.name).forEach(o => deductions.push({ name: o.name, value: pctOrFixed(o, sal) }));
    neg.forEach(x => deductions.push({ name: x.name || 'Ajuste', value: -x.value }));
    const totalDed = deductions.reduce((a, x) => a + x.value, 0);
    const netComputed = gross - totalDed;
    const net = adj.realNet != null ? adj.realNet : netComputed;
    const adv = job.advance && job.advance.on ? Math.min(Math.round(sal * (job.advance.pct || 0) / 100), Math.max(net, 0)) : 0;
    return { ym, proventos, gross, inss, irrf: ir.tax, irBase: ir.base, simplified: ir.simplified, deductions, totalDed, netComputed, net, usedReal: adj.realNet != null, advance: adv, salaryPay: net - adv, fgts: Math.round(gross * TAX.fgts), hourly: Math.round(hourly), divisor: cltDivisor(job), businessDays: countBusinessDays(ym, st), night, scaleDays: night.scaleDays };
  }

  /* 13º salário do ano: 1ª parcela sem descontos; 2ª com INSS e IRRF sobre o valor cheio */
  function thirteenth(job, year, st) {
    const sal = job.salary || 0;
    const sumAd = (job.adicionais || []).filter(a => a.name).reduce((a, x) => a + pctOrFixed(x, sal), 0);
    let avos = 12;
    if (job.admission) {
      const a = parse(job.admission);
      if (a.y > year) avos = 0;
      else if (a.y === year) avos = (12 - a.m + 1) - ((dim(a.y, a.m) - a.d + 1) >= 15 ? 0 : 1);
    }
    // média do adicional noturno do ano entra no 13º (soma dos meses / 12)
    const hourly13 = (sal + sumAd) / cltDivisor(job);
    let nightYear = 0;
    for (let m = 1; m <= 12; m++) nightYear += nightInfo(job, `${year}-${pad(m)}`, st, hourly13).value;
    const nightAvg = Math.round(nightYear / 12);
    const gross = Math.round((sal + sumAd) / 12 * avos) + nightAvg;
    const p1 = Math.round(gross / 2);
    const inss = calcInss(gross), ir = calcIrrf(gross, inss, job.dependents);
    const p2 = gross - inss - ir.tax - p1;
    const d = job.d13 || {};
    const a = d.p1 || { m: 11, d: 30 }, b = d.p2 || { m: 12, d: 20 };
    return { year, avos, gross, nightAvg, nightYear, p1, inss, irrf: ir.tax, p2, p1Date: fixedDate(year, a.m, a.d, 'prev', st), p2Date: fixedDate(year, b.m, b.d, 'prev', st) };
  }


  /* ---------- Rescisão (estimativa para planejamento) ----------
     Premissas: remuneração = salário + adicionais + média do adicional
     noturno dos últimos 12 meses; saldo = remuneração/30 × dias do mês;
     aviso indenizado proporcional (30 + 3/ano completo, teto 90) é isento
     de INSS/IRRF e projeta o contrato para avos de 13º e férias (no acordo,
     paga metade do aviso e a projeção conta integral); férias + 1/3 sem
     INSS/IRRF; 13º proporcional com INSS/IRRF próprios; FGTS estimado com
     o salário atual desde a admissão (depósitos reais podem diferir). */
  const addMonthsDate = (date, n) => { const p = parse(date); let y = p.y, m = p.m + n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return iso(y, m, Math.min(p.d, dim(y, m))); };
  /* avos entre start e end (inclusive): mês conta com 15+ dias no período */
  function avosBetween(start, end) {
    if (!validISODate(start) || !validISODate(end) || end < start) return 0;
    let avos = 0, cur = start;
    for (let i = 0; i < 24 && cur <= end; i++) {
      const next = addMonthsDate(cur, 1);
      const segEnd = addDays(next, -1) <= end ? addDays(next, -1) : end;
      if (diffDays(cur, segEnd) + 1 >= 15) avos++;
      cur = next;
    }
    return Math.min(avos, 12);
  }
  function rescission(job, opts, st) {
    opts = opts || {};
    const scenario = ['pedido', 'acordo'].includes(opts.scenario) ? opts.scenario : 'sem-justa-causa';
    const exit = validISODate(opts.exitDate) ? opts.exitDate : today();
    const admission = validISODate(opts.admission) ? opts.admission : (validISODate(job.admission) ? job.admission : '');
    const notice = opts.notice || (scenario === 'pedido' ? 'trabalhado' : 'indenizado');
    const sal = job.salary || 0;
    const sumAd = (job.adicionais || []).filter(a => a.name).reduce((a, x) => a + pctOrFixed(x, sal), 0);
    const hourly = (sal + sumAd) / cltDivisor(job);
    // média do adicional noturno dos últimos 12 meses (ou desde a admissão)
    const exitYm = ymOf(exit);
    let nightSum = 0, nightMonths = 0;
    for (let i = 11; i >= 0; i--) {
      const ym = addMonth(exitYm, -i);
      if (admission && ym < ymOf(admission)) continue;
      nightSum += nightInfo(job, ym, st, hourly).value; nightMonths++;
    }
    const nightAvg = nightMonths ? Math.round(nightSum / nightMonths) : 0;
    const remuneration = sal + sumAd + nightAvg;
    const perDay = remuneration / 30;
    // tempo de casa e aviso proporcional
    let years = 0;
    if (admission) while (addMonthsDate(admission, (years + 1) * 12) <= exit) years++;
    const noticeDays = Math.min(90, 30 + 3 * years);
    let noticePay = 0, noticeDiscount = 0, projectionDays = 0;
    if (scenario !== 'pedido' && notice === 'indenizado') {
      noticePay = Math.round(perDay * noticeDays * (scenario === 'acordo' ? 0.5 : 1));
      projectionDays = noticeDays;
    }
    if (scenario === 'pedido' && notice === 'nao-cumprido' && opts.deductNotice !== false) {
      noticeDiscount = Math.round(perDay * Math.min(30, noticeDays));
    }
    const projected = addDays(exit, projectionDays);
    // saldo de salário
    const ep = parse(exit);
    const saldoDays = admission && ymOf(admission) === exitYm ? Math.max(0, ep.d - parse(admission).d + 1) : Math.min(ep.d, 30);
    const saldo = Math.round(perDay * saldoDays);
    const inssSaldo = calcInss(saldo), irSaldo = calcIrrf(saldo, inssSaldo, job.dependents).tax;
    // 13º proporcional do ano da saída (com projeção do aviso)
    const yearStart = iso(ep.y, 1, 1);
    const start13 = admission && admission > yearStart ? admission : yearStart;
    const end13 = projected > iso(ep.y, 12, 31) ? iso(ep.y, 12, 31) : projected;
    const avos13 = avosBetween(start13, end13);
    const decimo = Math.round(remuneration / 12 * avos13);
    const inss13 = calcInss(decimo), ir13 = calcIrrf(decimo, inss13, job.dependents).tax;
    // férias: proporcionais desde o último aniversário + vencidas, tudo + 1/3
    let periodStart = admission || exit;
    if (admission) { let a = admission; while (addMonthsDate(a, 12) <= exit) a = addMonthsDate(a, 12); periodStart = a; }
    const avosFerias = admission ? avosBetween(periodStart, projected) : 0;
    const feriasProp = Math.round(remuneration / 12 * avosFerias);
    const vencidas = Math.max(0, Math.min(5, Math.round(opts.vacationPeriods || 0)));
    const feriasVenc = Math.round(remuneration * vencidas);
    const terco = Math.round((feriasProp + feriasVenc) / 3);
    // FGTS estimado: depósitos mensais (salário atual) até o mês anterior + verbas da rescisão
    let fgtsPrior = 0;
    if (admission) {
      let n = 0;
      for (let ym = ymOf(admission); ym < exitYm && n < 700; ym = addMonth(ym, 1), n++) fgtsPrior += payroll(job, {}, ym, st).fgts;
    }
    const fgtsRescisao = Math.round((saldo + decimo + noticePay) * TAX.fgts);
    const fgtsBalance = fgtsPrior + fgtsRescisao;
    const multaPct = scenario === 'sem-justa-causa' ? 0.4 : scenario === 'acordo' ? 0.2 : 0;
    const multa = Math.round(fgtsBalance * multaPct);
    const fgtsWithdraw = scenario === 'sem-justa-causa' ? fgtsBalance + multa
      : scenario === 'acordo' ? Math.round(fgtsBalance * 0.8) + multa : 0;
    const companyPays = saldo + noticePay + decimo + feriasProp + feriasVenc + terco
      - inssSaldo - irSaldo - inss13 - ir13 - noticeDiscount;
    const lines = [
      { label: `Saldo de salário (${saldoDays} dia${saldoDays === 1 ? '' : 's'})`, value: saldo },
      noticePay ? { label: `Aviso prévio indenizado (${noticeDays} dias${scenario === 'acordo' ? ', metade no acordo' : ''})`, value: noticePay } : null,
      { label: `13º proporcional (${avos13}/12)`, value: decimo },
      { label: `Férias proporcionais (${avosFerias}/12)`, value: feriasProp },
      feriasVenc ? { label: `Férias vencidas (${vencidas} período${vencidas > 1 ? 's' : ''})`, value: feriasVenc } : null,
      { label: 'Terço de férias (1/3)', value: terco },
      inssSaldo + inss13 ? { label: 'INSS (saldo + 13º)', value: -(inssSaldo + inss13) } : null,
      irSaldo + ir13 ? { label: 'IRRF (saldo + 13º)', value: -(irSaldo + ir13) } : null,
      noticeDiscount ? { label: 'Desconto do aviso não cumprido', value: -noticeDiscount } : null
    ].filter(Boolean);
    return {
      scenario, exit, admission, notice, remuneration, nightAvg, years, noticeDays,
      noticePay, noticeDiscount, projectionDays, projected, saldoDays, saldo,
      avos13, decimo, inssSaldo, irSaldo, inss13, ir13,
      avosFerias, feriasProp, feriasVenc, vencidas, terco,
      fgtsPrior, fgtsRescisao, fgtsBalance, fgtsUnknown: !admission, multaPct, multa,
      fgtsWithdraw, companyPays, total: companyPays + fgtsWithdraw,
      seguroDesemprego: scenario === 'sem-justa-causa', lines
    };
  }

  /* Pagamentos da CLT até o mês de hoje (sem projetar meses futuros); 13º a partir de 1º de novembro */
  function cltPayments(job, months, todayStr, st) {
    const out = [], cur = ymOf(todayStr);
    const from = job.trackFrom || cur;
    const label = ym => { const [y, m] = ym.split('-'); return `${m}/${y.slice(2)}`; };
    for (let ym = from; ym <= cur; ym = addMonth(ym, 1)) {
      const p = payroll(job, (months || {})[job.id + '|' + ym], ym, st);
      if (p.advance > 0) out.push({ key: `clt:${job.id}:${ym}:adv`, jobId: job.id, kind: 'adv', ym, label: `Adiantamento ${label(ym)}`, payDate: cltAdvanceDate(job, ym, st), total: p.advance });
      if (p.salaryPay > 0) out.push({ key: `clt:${job.id}:${ym}:sal`, jobId: job.id, kind: 'sal', ym, label: `Salário ${label(ym)}`, payDate: cltSalaryDate(job, ym, st), total: p.salaryPay });
      (job.benefits || []).filter(b => b.name && b.value > 0).forEach(b => out.push({ key: `clt:${job.id}:${ym}:ben:${b.id}`, jobId: job.id, kind: 'ben', ben: true, benId: b.id, benName: b.name, ym, label: `${b.name} ${label(ym)}`, payDate: benefitDate(b, ym, st), total: b.value }));
    }
    for (let y = parse(from + '-01').y; y <= parse(todayStr).y; y++) {
      if (todayStr < `${y}-11-01` || from > `${y}-11`) continue;
      const t = thirteenth(job, y, st);
      if (t.p1 > 0) out.push({ key: `clt:${job.id}:${y}:13a`, jobId: job.id, kind: '13a', year: y, label: `13º salário ${y} · 1ª parcela`, payDate: t.p1Date, total: t.p1 });
      if (t.p2 > 0) out.push({ key: `clt:${job.id}:${y}:13b`, jobId: job.id, kind: '13b', year: y, label: `13º salário ${y} · 2ª parcela`, payDate: t.p2Date, total: t.p2 });
    }
    return out;
  }
  function cltGroups(payments, confirmed, todayStr) {
    return payments.map(p => {
      const g = Object.assign({}, p, { clt: true, entries: [], companyId: p.jobId });
      const c = confirmed && confirmed[p.key];
      g.confirmed = c === g.total; g.changed = c != null && c !== g.total;
      g.status = g.confirmed ? 'recebido' : (g.payDate <= todayStr ? 'confirmar' : 'agendado');
      return g;
    });
  }

  /* ---------- Versão dos dados ---------- */
  function blank() {
    return { v: CURRENT_VERSION, companies: [], entries: [], offs: {}, confirmed: {}, received: {}, paidOn: {}, clt: [], cltMonths: {}, settings: { goal: 0, carnival: false, corpus: false, extra: [], hideValues: false } };
  }
  function migrate(data) {
    if (!data || typeof data !== 'object') return blank();
    const d = Object.assign(blank(), data);
    d.settings = Object.assign(blank().settings, data.settings || {});
    // v1 → v2: acrescenta o módulo CLT (vazio)
    if (!d.received || typeof d.received !== 'object') d.received = {};
    if (!d.paidOn || typeof d.paidOn !== 'object') d.paidOn = {};
    if (!Array.isArray(d.clt)) d.clt = [];
    if (!d.cltMonths || typeof d.cltMonths !== 'object') d.cltMonths = {};
    d.v = CURRENT_VERSION;
    return d;
  }

  const Core = {
    CURRENT_VERSION, pad, iso, parse, addDays, dow, dim, diffDays, today, validDate,
    easter, holidays, dayInfo, rateFor, fmtBRL, fmtNum, parseMoney, lineAmount, entryTotal, workedMinutes, fmtHours, nightMinutes,
    TAX, calcInss, calcIrrf, ymOf, addMonth, isBusinessDay, prevBusinessDay, nextBusinessDay, nthBusinessDay, countBusinessDays, cltSalaryDate, cltAdvanceDate, benefitDate, scaleOf, isScaleWorkDay, scaleWorkDays, nextScaleWorkDays, nightInfo, cltDivisor, payroll, thirteenth, rescission, avosBetween, cltPayments, cltGroups,
    weekEnd, fortnightEnd, monthEnd, payDate, periodGaps, defaultPeriods, groupEntries, composition, parseImport, fortnightInfo, blank, migrate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
