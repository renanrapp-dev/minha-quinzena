/* Núcleo de regras: funções puras (datas, feriados, pagamento, extras, importação). */
(function (root) {
  'use strict';
  const CURRENT_VERSION = 1;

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
  function payDate(pay, s) {
    pay = pay || { type: 'eod' };
    switch (pay.type) {
      case 'eod': return s;
      case 'weekly': {
        const w = pay.weekday == null ? 5 : pay.weekday;
        let d = addDays(weekEnd(s), 1);
        while (dow(d) !== w) d = addDays(d, 1);
        return d;
      }
      case 'biweekly': return addDays(fortnightEnd(s), pay.days == null ? 5 : pay.days);
      case 'monthly': {
        const p = parse(s);
        let y = p.y, m = p.m + 1;
        if (m > 12) { m = 1; y++; }
        const d = Math.min(pay.day || 5, dim(y, m));
        return iso(y, m, d);
      }
      case 'after': {
        const end = { day: s, week: weekEnd(s), fortnight: fortnightEnd(s), month: monthEnd(s) }[pay.period || 'day'];
        return addDays(end, pay.days == null ? 0 : pay.days);
      }
      case 'manual': return null;
      default: return s;
    }
  }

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

  /* ---------- Versão dos dados ---------- */
  function blank() {
    return { v: CURRENT_VERSION, companies: [], entries: [], offs: {}, confirmed: {}, settings: { goal: 0, carnival: false, corpus: false, extra: [] } };
  }
  function migrate(data) {
    if (!data || typeof data !== 'object') return blank();
    const d = Object.assign(blank(), data);
    d.settings = Object.assign(blank().settings, data.settings || {});
    // futuras migrações: while (d.v < CURRENT_VERSION) { ...; d.v++ }
    d.v = CURRENT_VERSION;
    return d;
  }

  const Core = {
    CURRENT_VERSION, pad, iso, parse, addDays, dow, dim, diffDays, today, validDate,
    easter, holidays, dayInfo, rateFor, fmtBRL, fmtNum, parseMoney, lineAmount, entryTotal,
    weekEnd, fortnightEnd, monthEnd, payDate, groupEntries, composition, parseImport, blank, migrate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
