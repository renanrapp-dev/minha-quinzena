/* Interface do app "Diárias". Depende de Core (core.js). */
(function () {
  'use strict';
  const C = window.Core;
  const KEY = 'diarias.v1';
  const pad = C.pad;
  const money = c => C.fmtBRL(c);
  const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const DOWFULL = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MON3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const COLORS = ['#5548e6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#64748b'];
  const DT_LABEL = { wk: 'Dia de semana', sat: 'Sábado', sun: 'Domingo', hol: 'Feriado' };
  const KIND_LABEL = { fixed: 'Valor fixo', unit: 'Por unidade', discount: 'Desconto' };

  /* ---------- estado ---------- */
  let S = load();
  function load() {
    try { const r = localStorage.getItem(KEY); if (r) return C.migrate(JSON.parse(r)); } catch (e) { /* sem storage */ }
    return C.blank();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Não foi possível salvar neste navegador'); }
  }
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const comp = id => S.companies.find(c => c.id === id);
  const todayStr = () => C.today();
  const ui = { tab: 'home', cal: null, payTab: 'next', cmp: 'month', draft: null, offMode: false, lastCompany: null };

  /* ---------- utilitários de DOM ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const k in (props || {})) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'value') el.value = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const c of kids.flat(9)) { if (c == null || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(c)); }
    return el;
  }
  const ICONS = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    pay: '<rect x="2.5" y="6" width="19" height="13" rx="3"/><path d="M2.5 10.5h19"/><path d="M6.5 15.5h3"/>',
    biz: '<path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/><path d="M9 11h.01M15 11h.01"/>',
    chev: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>'
  };
  const icon = n => h('span', { html: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`, style: 'display:inline-flex' });

  let toastT;
  function toast(msg) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = h('div', { class: 'toast', role: 'status' }, msg);
    document.body.append(t);
    clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 2600);
  }

  /* folha (bottom sheet) */
  let sheetEl = null, sheetOnClose = null;
  function openSheet(title, body, onClose) {
    closeSheet(true);
    sheetOnClose = onClose || null;
    const scrim = h('div', { class: 'scrim', onclick: () => closeSheet() });
    const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'grab' }),
      h('div', { class: 'head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Fechar', onclick: () => closeSheet() }, icon('x'))),
      body);
    document.body.append(scrim, sheet);
    sheetEl = [scrim, sheet];
    return sheet;
  }
  function closeSheet(silent) {
    if (!sheetEl) return;
    sheetEl.forEach(e => e.remove()); sheetEl = null;
    const cb = sheetOnClose; sheetOnClose = null;
    if (!silent && cb) cb();
    if (!silent) render();
  }

  /* ---------- formatação ---------- */
  const fmtShort = s => { const p = C.parse(s); return `${DOW[C.dow(s)]}, ${pad(p.d)}/${pad(p.m)}`; };
  const fmtDM = s => { const p = C.parse(s); return `${pad(p.d)}/${pad(p.m)}`; };
  const fmtLong = s => { const p = C.parse(s); return `${DOWFULL[C.dow(s)]}, ${p.d} de ${MONTHS[p.m - 1]}`; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const monthKey = s => s.slice(0, 7);
  const entryTotal = C.entryTotal;

  /* controles reutilizáveis */
  function moneyInput(cents, onInput, o) {
    o = o || {};
    const inp = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: o.placeholder || '0,00', 'aria-label': o.label || 'Valor' });
    inp.value = cents ? C.fmtNum(cents) : '';
    inp.addEventListener('input', () => onInput(C.parseMoney(inp.value)));
    inp.addEventListener('focus', () => setTimeout(() => inp.select && inp.select(), 0));
    inp.addEventListener('blur', () => { const v = C.parseMoney(inp.value); inp.value = v == null ? '' : C.fmtNum(v); });
    return h('label', { class: 'money' + (o.big ? ' big' : '') }, h('span', null, 'R$'), inp);
  }
  function toggle(on, onChange, label) {
    const b = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label || 'Alternar', type: 'button' });
    b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); onChange(v); });
    return b;
  }
  function field(label, input) { return h('label', { class: 'field' }, h('span', null, label), input); }
  function twoStep(label, confirmLabel, onConfirm, cls) {
    const wrap = h('div');
    let timer;
    function reset() { wrap.replaceChildren(h('button', { class: 'btn block ' + (cls || 'danger'), type: 'button', onclick: arm }, label)); }
    function arm() {
      wrap.replaceChildren(h('button', { class: 'btn block ' + (cls || 'danger'), type: 'button', onclick: () => { clearTimeout(timer); onConfirm(); } }, confirmLabel));
      timer = setTimeout(reset, 5000);
    }
    reset();
    return wrap;
  }

  /* ---------- regras sobre lançamentos ---------- */
  function newDraft(companyId, date) {
    const d = { companyId, date, avulso: 0, note: '', payCustom: false, baseTouched: false, dateTouched: false, lines: [], open: false };
    applyCompany(d, false);
    return d;
  }
  function applyCompany(d, keep) {
    const c = comp(d.companyId); if (!c) return;
    const old = keep ? d.lines : [];
    d.lines = (c.extras || []).map(x => {
      const o = old.find(l => l.extraId === x.id);
      return { extraId: x.id, name: x.name, kind: x.kind, value: o ? o.value : x.value, qty: o ? o.qty : 0, on: o ? o.on : !!x.defaultOn };
    });
    recalc(d);
  }
  function recalc(d) {
    const c = comp(d.companyId); if (!c) return;
    if (!d.baseTouched) d.base = C.rateFor(c, d.date, S.settings);
    if (!d.payCustom) d.payDate = C.payDate(c.pay, d.date) || d.date;
  }
  function draftFromEntry(e) {
    const d = newDraft(e.companyId, e.date);
    Object.assign(d, { id: e.id, base: e.base, avulso: e.avulso || 0, note: e.note || '', payDate: e.payDate, payCustom: !!e.payCustom, baseTouched: true, dateTouched: true, open: true });
    for (const l of e.lines || []) {
      const m = d.lines.find(x => x.extraId === l.extraId);
      if (m) { m.on = true; m.value = l.value; m.qty = l.qty || 0; }
      else d.lines.push({ extraId: l.extraId || uid(), name: l.name, kind: l.kind, value: l.value, qty: l.qty || 0, on: true });
    }
    return d;
  }
  function draftLines(d) {
    return d.lines.filter(l => l.kind === 'unit' ? l.qty > 0 : l.on).map(l => ({ extraId: l.extraId, name: l.name, kind: l.kind, value: l.value || 0, qty: l.kind === 'unit' ? l.qty : 1 }));
  }
  const draftEntry = d => ({ base: d.base || 0, avulso: d.avulso || 0, lines: draftLines(d) });

  function saveDraft(d) {
    if (!comp(d.companyId)) { toast('Escolha uma empresa'); return false; }
    if (!d.date) { toast('Informe a data'); return false; }
    if (!d.payDate) { toast('Informe a data de pagamento'); return false; }
    const ent = Object.assign({ id: d.id || uid(), companyId: d.companyId, date: d.date, payDate: d.payDate, payCustom: !!d.payCustom, note: d.note || '' }, draftEntry(d));
    if (entryTotal(ent) === 0) { toast('Informe a diária ou algum valor'); return false; }
    const i = S.entries.findIndex(e => e.id === ent.id);
    if (i >= 0) S.entries[i] = ent; else S.entries.push(ent);
    delete S.offs[ent.date];
    ui.lastCompany = ent.companyId;
    save();
    toast(`${i >= 0 ? 'Atualizado' : 'Lançado'}: ${money(entryTotal(ent))}`);
    return true;
  }
  const entriesOn = date => S.entries.filter(e => e.date === date);
  const groups = () => C.groupEntries(S.entries, S.confirmed, todayStr());

  function toggleOff(date) {
    if (entriesOn(date).length) { toast('Esse dia já tem lançamento'); return false; }
    if (S.offs[date]) delete S.offs[date]; else S.offs[date] = true;
    save(); return true;
  }

  /* ---------- formulário do lançamento (usado no Início e na folha) ---------- */
  function entryForm(d, o) {
    const root = h('div', { class: 'stack' });
    let heroTotal, heroCap, dayLine, extraEls = [];
    const company = () => comp(d.companyId);

    function refresh() {
      const total = C.entryTotal(draftEntry(d));
      heroTotal.textContent = money(total);
      heroTotal.parentNode.classList.toggle('neg', total < 0);
      const c = company();
      const when = d.payDate === d.date ? 'No mesmo dia' : fmtShort(d.payDate);
      heroCap.textContent = d.payDate ? `Pagamento: ${when}` : '';
      const info = C.dayInfo(d.date, S.settings);
      dayLine.replaceChildren(
        h('span', { class: 'b' }, d.date === todayStr() ? 'Hoje' : fmtShort(d.date)),
        h('span', { class: 'pill ' + (info.type === 'hol' ? 'bad' : info.type === 'wk' ? '' : 'pri') }, info.holiday ? `Feriado · ${info.holiday}` : DT_LABEL[info.type]),
        c ? h('span', { class: 'mut sm' }, ' ') : null);
    }

    function build() {
      root.replaceChildren();
      const c = company();
      // empresa
      root.append(h('div', { class: 'chips', role: 'group', 'aria-label': 'Empresa' }, S.companies.map(x =>
        h('button', { class: 'chip', type: 'button', style: `--c:${x.color}`, 'aria-pressed': String(x.id === d.companyId), onclick: () => { if (x.id === d.companyId) return; d.companyId = x.id; applyCompany(d, false); build(); } }, h('i', { style: `background:${x.color}` }), x.name))));
      dayLine = h('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px' });
      root.append(dayLine);
      // diária
      const baseIn = moneyInput(d.base, v => { d.base = v || 0; d.baseTouched = true; refresh(); }, { big: true, label: 'Valor da diária' });
      root.append(h('div', { class: 'field' }, h('span', null, 'Diária'), baseIn));
      // extras
      extraEls = [];
      if (d.lines.length) {
        root.append(h('div', { class: 'stack', style: 'gap:8px' }, d.lines.map(l => {
          const row = h('div', { class: 'extra' });
          const sub = l.kind === 'unit' ? `${money(l.value || 0)} por unidade` : l.kind === 'discount' ? 'Desconto' : 'Valor fixo';
          row.append(h('div', { class: 'nm' }, h('b', null, l.name), h('small', null, sub)));
          if (l.kind === 'unit') {
            const q = h('b', { class: 'num' }, String(l.qty));
            const set = n => { l.qty = Math.max(0, n); q.textContent = String(l.qty); refresh(); };
            row.append(h('div', { class: 'stepper' },
              h('button', { type: 'button', 'aria-label': 'Menos', onclick: () => set(l.qty - 1) }, '−'), q,
              h('button', { type: 'button', 'aria-label': 'Mais', onclick: () => set(l.qty + 1) }, '+')));
          } else if (l.kind === 'discount') {
            const m = moneyInput(l.value, v => { l.value = v || 0; refresh(); }, { label: 'Valor do desconto' });
            m.style.display = l.on ? '' : 'none';
            row.append(m, toggle(l.on, v => { l.on = v; m.style.display = v ? '' : 'none'; refresh(); }, l.name));
          } else {
            row.append(h('b', { class: 'num sm' }, money(l.value || 0)), toggle(l.on, v => { l.on = v; refresh(); }, l.name));
          }
          return row;
        })));
      }
      // total
      heroTotal = h('div', { class: 'big num' }); heroCap = h('div', { class: 'cap' });
      root.append(h('div', { class: 'hero' }, h('div', { class: 'cap' }, 'Total do dia'), heroTotal, heroCap));
      // mais opções
      const det = h('details', { class: 'more' });
      det.open = !!d.open;
      det.addEventListener('toggle', () => { d.open = det.open; });
      det.append(h('summary', { onclick: () => { d.open = !det.open; } }, 'Mais opções', icon('chev')));
      const dateIn = h('input', { type: 'date', value: d.date, 'aria-label': 'Data' });
      dateIn.addEventListener('change', () => {
        if (!dateIn.value) return;
        d.date = dateIn.value; d.dateTouched = true; recalc(d); build();
      });
      const payIn = h('input', { type: 'date', value: d.payDate || '', 'aria-label': 'Data de pagamento' });
      payIn.addEventListener('change', () => { if (!payIn.value) return; d.payDate = payIn.value; d.payCustom = true; build(); });
      const noteIn = h('input', { type: 'text', value: d.note || '', placeholder: 'Opcional', maxlength: '120' });
      noteIn.addEventListener('input', () => { d.note = noteIn.value; });
      const inner = h('div', { class: 'in' },
        field('Data do trabalho', dateIn),
        h('div', { class: 'field' }, h('span', null, 'Valor avulso (pode ser negativo)'), moneyInput(d.avulso, v => { d.avulso = v || 0; refresh(); }, { label: 'Valor avulso' })),
        field('Data de pagamento (só deste dia)', payIn),
        d.payCustom ? h('button', { class: 'btn sm', type: 'button', onclick: () => { d.payCustom = false; recalc(d); build(); } }, 'Voltar à regra da empresa') : null,
        field('Observação', noteIn));
      det.append(inner);
      root.append(det);
      // ações
      const acts = h('div', { class: 'row', style: 'gap:10px' });
      if (o.onDelete) acts.append(h('div', { style: 'flex:1' }, twoStep('Excluir', 'Toque de novo para excluir', o.onDelete)));
      else if (o.onOff) acts.append(h('button', { class: 'btn', type: 'button', style: 'flex:1', onclick: o.onOff, id: 'offBtn' }, o.offLabel ? o.offLabel() : 'Folga'));
      acts.append(h('button', { class: 'btn pri', type: 'button', style: 'flex:2', onclick: () => o.onSave(d) }, o.saveLabel || 'Salvar'));
      root.append(acts);
      refresh();
    }
    build();
    return root;
  }

  /* ---------- INÍCIO ---------- */
  function viewHome() {
    const wrap = h('div', { class: 'view' });
    const t = todayStr(), p = C.parse(t);
    wrap.append(h('h1', null, h('small', null, `${cap(DOWFULL[C.dow(t)])}`), `${p.d} de ${MONTHS[p.m - 1]}`));
    if (!S.companies.length) {
      wrap.append(h('div', { class: 'card empty' }, h('b', null, 'Cadastre sua primeira empresa'), 'Defina o nome, a cor e o valor da diária para começar a lançar.',
        h('div', { style: 'margin-top:16px' }, h('button', { class: 'btn pri', onclick: () => { ui.tab = 'biz'; render(); setTimeout(() => openCompany(null), 50); } }, icon('plus'), 'Adicionar empresa'))));
      return wrap;
    }
    if (!ui.draft || !comp(ui.draft.companyId)) {
      ui.draft = newDraft(comp(ui.lastCompany) ? ui.lastCompany : S.companies[0].id, t);
    } else if (!ui.draft.dateTouched && ui.draft.date !== t) { ui.draft.date = t; recalc(ui.draft); }
    const off = () => !!S.offs[ui.draft.date];
    const card = h('section', { class: 'card' });
    const form = entryForm(ui.draft, {
      saveLabel: 'Salvar',
      offLabel: () => off() ? 'Desmarcar folga' : 'Folga',
      onSave: d => { if (saveDraft(d)) { const keep = d.companyId; ui.draft = null; ui.lastCompany = keep; render(); } },
      onOff: () => { if (toggleOff(ui.draft.date)) { toast(off() ? 'Folga marcada' : 'Folga desmarcada'); const b = card.querySelector('#offBtn'); if (b) b.textContent = off() ? 'Desmarcar folga' : 'Folga'; } }
    });
    card.append(form);
    wrap.append(card, summaryCard());
    return wrap;
  }

  function monthEntries(y, m) { const k = `${y}-${pad(m)}`; return S.entries.filter(e => monthKey(e.date) === k); }

  function summaryCard() {
    const t = todayStr(), p = C.parse(t);
    const gs = groups();
    const confirmar = gs.filter(g => g.status === 'confirmar');
    const agendado = gs.filter(g => g.status === 'agendado');
    const card = h('section', { class: 'card stack' });
    // próximo pagamento
    let nxt;
    if (confirmar.length) {
      const sum = confirmar.reduce((s, g) => s + g.total, 0);
      nxt = h('button', { class: 'next', onclick: () => { ui.tab = 'pay'; ui.payTab = 'next'; render(); } },
        h('div', null, h('div', { class: 'xs b', style: 'color:var(--warn)' }, 'A CONFIRMAR'), h('div', { class: 'v num' }, money(sum)), h('div', { class: 'sm mut' }, `${confirmar.length} pagamento${confirmar.length > 1 ? 's' : ''} já na data`)),
        h('span', { class: 'pill warn' }, 'Conferir'));
    } else if (agendado.length) {
      const g = agendado[0], c = comp(g.companyId);
      nxt = h('button', { class: 'next', onclick: () => { ui.tab = 'pay'; ui.payTab = 'next'; render(); } },
        h('div', null, h('div', { class: 'xs b mut' }, 'PRÓXIMO PAGAMENTO'), h('div', { class: 'v num' }, money(g.total)), h('div', { class: 'sm mut' }, `${fmtShort(g.payDate)} · ${c ? c.name : ''}`)),
        h('span', { class: 'dot', style: `background:${c ? c.color : '#999'}` }));
    } else {
      nxt = h('div', { class: 'next' }, h('div', null, h('div', { class: 'xs b mut' }, 'PRÓXIMO PAGAMENTO'), h('div', { class: 'sm mut', style: 'margin-top:4px' }, 'Nada pendente. Lance um dia para ver aqui.')));
    }
    card.append(nxt);
    // donut do mês
    const ents = monthEntries(p.y, p.m);
    const per = S.companies.map(c => ({ c, total: ents.filter(e => e.companyId === c.id).reduce((s, e) => s + entryTotal(e), 0) })).filter(x => x.total > 0);
    const total = per.reduce((s, x) => s + x.total, 0);
    const goal = S.settings.goal || 0;
    const R = 52, CIRC = 2 * Math.PI * R;
    const denom = goal > total ? goal : (total || 1);
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('viewBox', '0 0 132 132'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Total do mês: ${money(total)}`);
    const mk = (color, len, off, op) => {
      const c = document.createElementNS(svgNS, 'circle');
      c.setAttribute('cx', 66); c.setAttribute('cy', 66); c.setAttribute('r', R); c.setAttribute('stroke', color);
      c.setAttribute('stroke-dasharray', `0 ${CIRC}`); c.setAttribute('stroke-dashoffset', -off); if (op) c.setAttribute('opacity', op);
      requestAnimationFrame(() => requestAnimationFrame(() => c.setAttribute('stroke-dasharray', `${Math.max(0, len)} ${CIRC - Math.max(0, len)}`)));
      return c;
    };
    svg.append(mk('var(--line)', CIRC, 0));
    let acc = 0;
    per.forEach(x => { const len = (x.total / denom) * CIRC; svg.append(mk(x.c.color, Math.max(len - 2, 1), acc)); acc += len; });
    const ctr = h('div', { class: 'ctr' }, h('b', { class: 'num' }, money(total)), h('span', null, goal ? `${Math.round(total / goal * 100)}% da meta` : MONTHS[p.m - 1]));
    const legend = h('div', { class: 'legend' },
      per.length ? per.map(x => h('div', null, h('i', { style: `background:${x.c.color}` }), h('span', { class: 'n' }, x.c.name), h('b', { class: 'num' }, money(x.total)))) : h('div', { class: 'mut' }, 'Sem lançamentos neste mês'),
      goal ? h('div', { class: 'mut xs' }, `Meta: ${money(goal)}`) : null);
    card.append(h('div', { class: 'donutwrap' }, h('div', { class: 'donut' }, svg, ctr), legend));
    return card;
  }

  /* ---------- CALENDÁRIO ---------- */
  function viewCal() {
    const t = todayStr(), tp = C.parse(t);
    if (!ui.cal) ui.cal = { y: tp.y, m: tp.m };
    const { y, m } = ui.cal;
    const hm = C.holidays(y, S.settings);
    const wrap = h('div', { class: 'view' });
    const shift = n => { let mm = m + n, yy = y; if (mm < 1) { mm = 12; yy--; } if (mm > 12) { mm = 1; yy++; } ui.cal = { y: yy, m: mm }; render(); };
    const card = h('section', { class: 'card stack calcard' });
    card.append(h('div', { class: 'row between calhead' },
      h('button', { class: 'icon-btn', 'aria-label': 'Mês anterior', onclick: () => shift(-1) }, icon('left')),
      h('button', { class: 'b', style: 'font-size:17px;min-height:44px;padding:0 8px', 'aria-label': 'Ir para hoje', onclick: () => { ui.cal = { y: tp.y, m: tp.m }; render(); } }, `${cap(MONTHS[m - 1])} ${y}`),
      h('button', { class: 'icon-btn', 'aria-label': 'Próximo mês', onclick: () => shift(1) }, icon('right'))));
    const grid = h('div', { class: 'cal' }, DOW.map(d => h('div', { class: 'wd' }, d[0].toUpperCase())));
    const first = C.dow(C.iso(y, m, 1));
    for (let i = 0; i < first; i++) grid.append(h('div', { class: 'day out' }));
    const nd = C.dim(y, m);
    const ents = monthEntries(y, m);
    let offs = 0;
    for (let d = 1; d <= nd; d++) {
      const s = C.iso(y, m, d), es = ents.filter(e => e.date === s), isOff = !!S.offs[s];
      if (isOff) offs++;
      const tot = es.reduce((a, e) => a + entryTotal(e), 0);
      const cls = ['day', es.length ? 'has' : '', isOff ? 'off' : '', hm[s] ? 'hol' : '', s === t ? 'today' : ''].join(' ');
      const labelParts = [`${d} de ${MONTHS[m - 1]}`, hm[s] || '', es.length ? money(tot) : '', isOff ? 'folga' : ''].filter(Boolean).join(', ');
      grid.append(h('button', { class: cls, 'aria-label': labelParts, title: hm[s] || '', onclick: () => onDay(s) },
        h('span', { class: 'd num' }, String(d)),
        es.length ? h('span', { class: 'v num' }, Math.round(tot / 100).toLocaleString('pt-BR')) : null,
        isOff ? h('span', { class: 'v' }, 'folga') : null,
        es.length ? h('span', { class: 'dots' }, [...new Set(es.map(e => e.companyId))].slice(0, 3).map(id => h('i', { style: `background:${comp(id) ? comp(id).color : '#999'}` }))) : null));
    }
    card.append(grid);
    const total = ents.reduce((s, e) => s + entryTotal(e), 0);
    const worked = new Set(ents.map(e => e.date)).size;
    const stats = h('section', { class: 'card stats' },
      h('div', null, h('b', { class: 'num' }, money(total)), h('span', null, 'no mês')),
      h('div', null, h('b', { class: 'num' }, String(worked)), h('span', null, 'dias lançados')),
      h('div', null, h('b', { class: 'num' }, String(offs)), h('span', null, 'folgas')));
    const tool = h('section', { class: 'card stack' },
      ui.offMode ? h('div', { class: 'banner' }, 'Toque nos dias para marcar ou desmarcar folga.') : null,
      h('button', { class: 'btn block ' + (ui.offMode ? 'pri' : ''), onclick: () => { ui.offMode = !ui.offMode; render(); } }, ui.offMode ? 'Concluir folgas' : 'Marcar folgas em vários dias'),
      h('div', { class: 'legend-row' },
        h('span', null, h('i', { style: 'background:var(--soft);border:1px solid var(--line)' }), 'Lançado'),
        h('span', null, h('i', { style: 'background:repeating-linear-gradient(135deg,var(--fill) 0 3px,var(--line) 3px 5px)' }), 'Folga'),
        h('span', null, h('i', { style: 'background:var(--bad);border-radius:50%' }), 'Feriado')));
    wrap.append(card, stats, tool);
    return wrap;
  }

  function onDay(s) {
    if (ui.offMode) { if (toggleOff(s)) render(); return; }
    openDay(s);
  }
  function openEntry(entry, date) {
    if (!S.companies.length) { toast('Cadastre uma empresa primeiro'); return; }
    const d = entry ? draftFromEntry(entry) : newDraft(comp(ui.lastCompany) ? ui.lastCompany : S.companies[0].id, date);
    if (!entry) { d.dateTouched = true; }
    const body = entryForm(d, {
      saveLabel: entry ? 'Salvar alterações' : 'Salvar',
      onSave: dd => { if (saveDraft(dd)) closeSheet(); },
      onDelete: entry ? () => { S.entries = S.entries.filter(e => e.id !== entry.id); save(); toast('Lançamento excluído'); closeSheet(); } : null,
      onOff: entry ? null : () => { if (toggleOff(date)) { toast(S.offs[date] ? 'Folga marcada' : 'Folga desmarcada'); closeSheet(); } },
      offLabel: () => S.offs[date] ? 'Desmarcar folga' : 'Folga'
    });
    openSheet(entry ? 'Editar lançamento' : fmtLong(date), body);
  }
  function openDay(s) {
    const es = entriesOn(s);
    if (es.length === 1) return openEntry(es[0], s);
    if (!es.length && !S.offs[s]) return openEntry(null, s);
    const hm = C.holidays(C.parse(s).y, S.settings);
    const body = h('div', { class: 'stack' });
    if (hm[s]) body.append(h('span', { class: 'pill bad', style: 'align-self:flex-start' }, `Feriado · ${hm[s]}`));
    if (S.offs[s]) body.append(h('div', { class: 'card' }, h('b', null, 'Dia de folga'), h('div', { class: 'row', style: 'margin-top:12px;gap:10px' },
      h('button', { class: 'btn', style: 'flex:1', onclick: () => { toggleOff(s); closeSheet(); } }, 'Remover folga'),
      h('button', { class: 'btn pri', style: 'flex:1', onclick: () => openEntry(null, s) }, 'Lançar dia'))));
    if (es.length) {
      body.append(h('div', { class: 'card' }, es.map(e => { const c = comp(e.companyId); return h('button', { class: 'item', onclick: () => openEntry(e, s) }, h('span', { class: 'dot', style: `background:${c ? c.color : '#999'}` }), h('span', { class: 'grow' }, h('b', null, c ? c.name : '—'), h('span', { class: 'sm mut' }, `Pagamento ${fmtShort(e.payDate)}`)), h('b', { class: 'num' }, money(entryTotal(e)))); })));
      body.append(h('button', { class: 'btn block', onclick: () => openEntry(null, s) }, icon('plus'), 'Lançar outra empresa'));
    }
    openSheet(fmtLong(s), body);
  }

  /* ---------- PAGAMENTOS ---------- */
  function viewPay() {
    const wrap = h('div', { class: 'view' });
    const gs = groups();
    const t = todayStr(), tp = C.parse(t), mk = `${tp.y}-${pad(tp.m)}`;
    const receivedMonth = gs.filter(g => g.status === 'recebido' && monthKey(g.payDate) === mk).reduce((s, g) => s + g.total, 0);
    const toReceive = gs.filter(g => g.status !== 'recebido');
    const rec = toReceive.reduce((s, g) => s + g.total, 0);
    const conf = toReceive.filter(g => g.status === 'confirmar').reduce((s, g) => s + g.total, 0);
    wrap.append(h('h1', null, 'Pagamentos'));
    wrap.append(h('section', { class: 'card grid2' },
      h('div', null, h('div', { class: 'xs b mut' }, `RECEBIDO EM ${MON3[tp.m - 1].toUpperCase()}`), h('div', { class: 'num b', style: 'font-size:22px;color:var(--ok)' }, money(receivedMonth))),
      h('div', null, h('div', { class: 'xs b mut' }, 'A RECEBER'), h('div', { class: 'num b', style: 'font-size:22px' }, money(rec)), conf ? h('div', { class: 'xs', style: 'color:var(--warn);font-weight:700' }, `${money(conf)} a confirmar`) : null)));
    const tabs = [['next', 'Próximos'], ['hist', 'Histórico'], ['cmp', 'Comparar']];
    wrap.append(h('div', { class: 'seg', role: 'tablist' }, tabs.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(ui.payTab === k), onclick: () => { ui.payTab = k; render(); } }, l))));
    if (ui.payTab === 'next') {
      const list = gs.filter(g => g.status !== 'recebido').sort((a, b) => (a.status === 'confirmar' ? 0 : 1) - (b.status === 'confirmar' ? 0 : 1) || (a.payDate < b.payDate ? -1 : 1));
      wrap.append(list.length ? h('div', { class: 'stack' }, list.map(g => payCard(g))) : h('div', { class: 'card empty' }, h('b', null, 'Nada a receber'), 'Quando você lançar um dia, o pagamento aparece aqui.'));
    } else if (ui.payTab === 'hist') {
      const list = gs.filter(g => g.status === 'recebido').sort((a, b) => a.payDate < b.payDate ? 1 : -1);
      wrap.append(list.length ? h('div', { class: 'stack' }, list.map(g => payCard(g))) : h('div', { class: 'card empty' }, h('b', null, 'Sem histórico ainda'), 'Pagamentos confirmados ficam guardados aqui.'));
    } else wrap.append(compareView());
    return wrap;
  }
  function payCard(g) {
    const c = comp(g.companyId) || { name: '—', color: '#999' };
    const days = g.entries.length;
    const pill = g.status === 'recebido' ? h('span', { class: 'pill ok' }, 'Recebido') : g.status === 'confirmar' ? h('span', { class: 'pill warn' }, g.changed ? 'Valor mudou' : 'A confirmar') : h('span', { class: 'pill' }, 'Agendado');
    const card = h('div', { class: 'pay' },
      h('div', { class: 'bar', style: `background:${c.color}` }),
      h('div', { class: 'mid' },
        h('button', { style: 'text-align:left;width:100%;min-height:44px', onclick: () => openPayDetail(g.key) },
          h('div', { class: 'row between' }, h('b', null, c.name), pill),
          h('div', { class: 'row between', style: 'margin-top:4px' }, h('span', { class: 'sm mut' }, `${fmtShort(g.payDate)} · ${days} dia${days > 1 ? 's' : ''}`), h('span', { class: 'amt num' }, money(g.total)))),
        g.status === 'confirmar' ? h('div', { class: 'go' }, h('button', { class: 'btn ok block', onclick: () => confirmGroup(g) }, icon('check'), 'Caiu na conta')) : null));
    return card;
  }
  function confirmGroup(g) { S.confirmed[g.key] = g.total; save(); toast('Pagamento confirmado'); render(); }

  function openPayDetail(key) {
    const g = groups().find(x => x.key === key); if (!g) { closeSheet(); return; }
    const c = comp(g.companyId) || { name: '—', color: '#999' };
    const comp_ = C.composition(g.entries);
    const rows = [];
    rows.push(h('tr', null, h('td', null, `Diárias (${comp_.days})`), h('td', { class: 'num' }, money(comp_.base))));
    comp_.extras.forEach(x => rows.push(h('tr', null, h('td', null, x.kind === 'unit' ? `${x.name} (${x.qty} un.)` : `${x.name}${x.count > 1 ? ` (${x.count}×)` : ''}`), h('td', { class: 'num' }, money(x.total)))));
    if (comp_.avulso) rows.push(h('tr', null, h('td', null, 'Valores avulsos'), h('td', { class: 'num' }, money(comp_.avulso))));
    comp_.discounts.forEach(x => rows.push(h('tr', null, h('td', null, `${x.name}${x.count > 1 ? ` (${x.count}×)` : ''}`), h('td', { class: 'num neg' }, money(x.total)))));
    rows.push(h('tr', { class: 'tot' }, h('td', null, 'Total'), h('td', { class: 'num' }, money(comp_.total))));
    const body = h('div', { class: 'stack' },
      h('div', { class: 'row between' }, h('div', { class: 'row' }, h('span', { class: 'dot', style: `background:${c.color}` }), h('b', null, c.name)), h('span', { class: 'pill ' + (g.status === 'recebido' ? 'ok' : g.status === 'confirmar' ? 'warn' : '') }, g.status === 'recebido' ? 'Recebido' : g.status === 'confirmar' ? 'A confirmar' : 'Agendado')),
      h('div', { class: 'sm mut' }, `Pagamento em ${fmtLong(g.payDate)}`),
      h('div', { class: 'card' }, h('table', { class: 'comp' }, h('tbody', null, rows))),
      h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:6px' }, 'Dias deste pagamento'), g.entries.map(e => h('button', { class: 'item', onclick: () => openEntry(e, e.date) }, h('span', { class: 'grow' }, h('b', null, fmtShort(e.date)), e.note ? h('span', { class: 'sm mut' }, e.note) : null), h('b', { class: 'num' }, money(entryTotal(e))), icon('pen')))),
      g.status === 'recebido' ? h('button', { class: 'btn block', onclick: () => { delete S.confirmed[g.key]; save(); toast('Confirmação desfeita'); closeSheet(); } }, 'Desfazer confirmação')
        : g.status === 'confirmar' ? h('button', { class: 'btn ok block', onclick: () => { S.confirmed[g.key] = g.total; save(); toast('Pagamento confirmado'); closeSheet(); } }, icon('check'), 'Caiu na conta') : null);
    openSheet('Detalhe do pagamento', body);
  }

  function compareView() {
    const t = todayStr(), tp = C.parse(t);
    let pm = tp.m - 1, py = tp.y; if (pm < 1) { pm = 12; py--; }
    const ranges = [['month', 'Este mês'], ['prev', 'Mês passado'], ['all', 'Tudo']];
    let ents = S.entries;
    if (ui.cmp === 'month') ents = monthEntries(tp.y, tp.m); else if (ui.cmp === 'prev') ents = monthEntries(py, pm);
    const rows = S.companies.map(c => {
      const es = ents.filter(e => e.companyId === c.id);
      const total = es.reduce((s, e) => s + entryTotal(e), 0);
      const days = new Set(es.map(e => e.date)).size;
      return { c, total, days, avg: days ? Math.round(total / days) : 0 };
    }).filter(r => r.days > 0).sort((a, b) => b.total - a.total);
    const max = Math.max(1, ...rows.map(r => r.total));
    const box = h('div', { class: 'stack' });
    box.append(h('div', { class: 'seg' }, ranges.map(([k, l]) => h('button', { 'aria-selected': String(ui.cmp === k), onclick: () => { ui.cmp = k; render(); } }, l))));
    if (!rows.length) { box.append(h('div', { class: 'card empty' }, h('b', null, 'Sem dados no período'), 'Lance alguns dias para comparar as empresas.')); return box; }
    box.append(h('div', { class: 'card stack' }, rows.map(r => h('div', { class: 'stack', style: 'gap:8px' },
      h('div', { class: 'row between' }, h('div', { class: 'row' }, h('span', { class: 'dot', style: `background:${r.c.color}` }), h('b', null, r.c.name)), h('b', { class: 'num', style: 'font-size:18px' }, money(r.total))),
      h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${Math.max(3, r.total / max * 100)}%;background:${r.c.color}` })),
      h('div', { class: 'row between sm mut' }, h('span', null, `${r.days} dia${r.days > 1 ? 's' : ''}`), h('span', null, `Média por dia: `, h('b', { class: 'num', style: 'color:var(--ink)' }, money(r.avg)))),
      (r.c.goal && ui.cmp !== 'all') ? h('div', { class: 'xs mut' }, `Meta ${money(r.c.goal)} · ${Math.round(r.total / r.c.goal * 100)}%`) : null))));
    return box;
  }

  /* ---------- EMPRESAS ---------- */
  function viewBiz() {
    const wrap = h('div', { class: 'view' });
    wrap.append(h('h1', null, 'Empresas'));
    const list = h('section', { class: 'card' });
    if (!S.companies.length) list.append(h('div', { class: 'empty', style: 'padding:12px' }, h('b', null, 'Nenhuma empresa ainda'), 'Cadastre para começar a lançar.'));
    S.companies.forEach(c => list.append(h('button', { class: 'item', onclick: () => openCompany(c) },
      h('span', { class: 'dot', style: `background:${c.color}` }),
      h('span', { class: 'grow' }, h('b', null, c.name), h('span', { class: 'sm mut' }, `Semana ${money(c.rates.wk || 0)} · ${payLabel(c.pay)}`)), icon('right'))));
    list.append(h('button', { class: 'btn block', style: 'margin-top:10px', onclick: () => openCompany(null) }, icon('plus'), 'Nova empresa'));
    const goal = S.settings.goal;
    const rowBtn = (title, sub, fn) => h('button', { class: 'item', onclick: fn }, h('span', { class: 'grow' }, h('b', null, title), h('span', { class: 'sm mut' }, sub)), icon('right'));
    const more = h('section', { class: 'card' },
      rowBtn('Meta do mês', goal ? money(goal) : 'Opcional', openGoal),
      rowBtn('Feriados', 'Nacionais automáticos e extras', openHolidays),
      rowBtn('Importar lançamentos', 'Colar texto como “08/10 190 60”', openImport),
      rowBtn('Backup', 'Exportar ou importar arquivo', openBackup));
    const danger = h('section', { class: 'card stack' }, h('div', { class: 'sm mut' }, 'Apaga empresas, lançamentos, folgas e ajustes deste aparelho.'),
      twoStep('Limpar tudo', 'Sim, apagar tudo de vez', () => { S = C.blank(); ui.draft = null; ui.cal = null; save(); toast('Tudo apagado'); render(); }));
    wrap.append(list, more, danger);
    return wrap;
  }
  function payLabel(p) {
    p = p || { type: 'eod' };
    const wd = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
    switch (p.type) {
      case 'eod': return 'paga no dia';
      case 'weekly': return `semanal · ${wd[p.weekday == null ? 5 : p.weekday]}`;
      case 'biweekly': return `quinzenal · ${p.days == null ? 5 : p.days} d após`;
      case 'monthly': return `mensal · dia ${p.day || 5}`;
      case 'after': return `${p.days || 0} d após ${{ day: 'o dia', week: 'a semana', fortnight: 'a quinzena', month: 'o mês' }[p.period || 'day']}`;
      case 'manual': return 'data manual';
    }
    return '';
  }

  function openCompany(existing) {
    const c = existing ? JSON.parse(JSON.stringify(existing)) : { id: uid(), name: '', color: COLORS[S.companies.length % COLORS.length], rates: { wk: 0, sat: 0, sun: 0, hol: null }, extras: [], pay: { type: 'eod', weekday: 5, days: 5, day: 5, period: 'day' }, goal: 0 };
    c.pay = Object.assign({ weekday: 5, days: 5, day: 5, period: 'day' }, c.pay);
    const body = h('div', { class: 'stack' });
    function build() {
      body.replaceChildren();
      const nameIn = h('input', { type: 'text', value: c.name, placeholder: 'Ex.: Casa Azul', maxlength: '40' });
      nameIn.addEventListener('input', () => { c.name = nameIn.value; });
      body.append(field('Nome', nameIn));
      body.append(h('div', { class: 'field' }, h('span', null, 'Cor'), h('div', { class: 'swatches' }, COLORS.map(col => h('button', { type: 'button', 'aria-label': 'Cor ' + col, 'aria-pressed': String(c.color === col), style: `background:${col}`, onclick: () => { c.color = col; build(); } })))));
      const rate = (k, l, ph) => h('div', { class: 'field' }, h('span', null, l), moneyInput(c.rates[k], v => { c.rates[k] = v; }, { placeholder: ph || '0,00', label: l }));
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Valor da diária'),
        h('div', { class: 'grid2' }, rate('wk', 'Semana'), rate('sat', 'Sábado'), rate('sun', 'Domingo'), rate('hol', 'Feriado', 'igual ao dia')),
        h('div', { class: 'xs mut' }, 'Feriado em branco usa o valor do tipo normal do dia.')));
      // extras
      const exBox = h('div', { class: 'sub' }, h('h3', null, 'Extras e descontos'));
      c.extras.forEach((x, i) => {
        const nm = h('input', { type: 'text', value: x.name, placeholder: 'Ex.: Ajuda de custo', maxlength: '40' });
        nm.addEventListener('input', () => { x.name = nm.value; });
        const kind = h('select', { 'aria-label': 'Tipo' }, Object.keys(KIND_LABEL).map(k => h('option', { value: k, selected: x.kind === k }, KIND_LABEL[k])));
        kind.addEventListener('change', () => { x.kind = kind.value; build(); });
        exBox.append(h('div', { class: 'exrow' },
          h('div', { class: 'full' }, nm),
          kind, moneyInput(x.value, v => { x.value = v || 0; }, { label: x.kind === 'unit' ? 'Valor por unidade' : 'Valor' }),
          x.kind === 'fixed' ? h('div', { class: 'checkrow' }, toggle(x.defaultOn, v => { x.defaultOn = v; }, 'Já vem marcado'), h('span', { class: 'sm' }, 'Já vem marcado')) : h('span'),
          h('button', { class: 'btn danger sm', type: 'button', onclick: () => { c.extras.splice(i, 1); build(); } }, 'Remover')));
      });
      exBox.append(h('button', { class: 'btn sm', type: 'button', onclick: () => { c.extras.push({ id: uid(), name: '', kind: 'fixed', value: 0, defaultOn: false }); build(); } }, icon('plus'), 'Adicionar extra'));
      exBox.append(h('div', { class: 'xs mut' }, 'Valor fixo: liga/desliga por dia. Por unidade: quantidade variável (ex.: R$ 20 por pessoa). Desconto: vale, adiantamento.'));
      body.append(exBox);
      // pagamento
      const pay = c.pay;
      const typeSel = h('select', { 'aria-label': 'Regra de pagamento' }, [['eod', 'No fim do expediente'], ['weekly', 'Semanal'], ['biweekly', 'Quinzenal'], ['monthly', 'Mensal'], ['after', 'X dias após o período'], ['manual', 'Data escolhida manualmente']].map(([k, l]) => h('option', { value: k, selected: pay.type === k }, l)));
      typeSel.addEventListener('change', () => { pay.type = typeSel.value; build(); });
      const num = (key, l, min, max) => { const i = h('input', { type: 'number', inputmode: 'numeric', value: String(pay[key]), min: String(min), max: String(max) }); i.addEventListener('input', () => { const v = parseInt(i.value, 10); pay[key] = isNaN(v) ? 0 : Math.min(max, Math.max(min, v)); prev(); }); return field(l, i); };
      const sub = h('div', { class: 'stack' });
      if (pay.type === 'weekly') {
        const w = h('select', null, ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'].map((n, i) => h('option', { value: i, selected: pay.weekday === i }, n)));
        w.addEventListener('change', () => { pay.weekday = +w.value; prev(); });
        sub.append(field('Pago toda semana, na…', w), h('div', { class: 'xs mut' }, 'A semana vai de segunda a domingo; o pagamento cai no dia escolhido da semana seguinte.'));
      }
      if (pay.type === 'biweekly') sub.append(num('days', 'Dias após o fim da quinzena (dia 15 / último dia)', 0, 45));
      if (pay.type === 'monthly') sub.append(num('day', 'Dia do mês seguinte', 1, 31));
      if (pay.type === 'after') {
        const per = h('select', null, [['day', 'o dia trabalhado'], ['week', 'a semana'], ['fortnight', 'a quinzena'], ['month', 'o mês']].map(([k, l]) => h('option', { value: k, selected: pay.period === k }, l)));
        per.addEventListener('change', () => { pay.period = per.value; prev(); });
        sub.append(num('days', 'Quantos dias após', 0, 120), field('Contados a partir do fim de…', per));
      }
      if (pay.type === 'manual') sub.append(h('div', { class: 'xs mut' }, 'Em cada lançamento você escolhe a data de pagamento (por padrão, o próprio dia).'));
      const previewEl = h('div', { class: 'pill pri', style: 'align-self:flex-start' });
      function prev() { const ex = todayStr(); const d = C.payDate(pay, ex); previewEl.textContent = `Ex.: trabalhando hoje → ${d ? fmtShort(d) : 'você escolhe'}`; }
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Quando você recebe'), typeSel, sub, previewEl)); prev();
      body.append(h('div', { class: 'field' }, h('span', null, 'Meta mensal desta empresa (opcional)'), moneyInput(c.goal, v => { c.goal = v || 0; }, { label: 'Meta' })));
      const acts = h('div', { class: 'stack' }, h('button', { class: 'btn pri block', type: 'button', onclick: saveCompany }, 'Salvar empresa'));
      if (existing) {
        const n = S.entries.filter(e => e.companyId === c.id).length;
        acts.append(twoStep('Excluir empresa', `Excluir também ${n} lançamento${n === 1 ? '' : 's'}`, () => { S.entries = S.entries.filter(e => e.companyId !== c.id); S.companies = S.companies.filter(x => x.id !== c.id); ui.draft = null; save(); toast('Empresa excluída'); closeSheet(); }));
      }
      body.append(acts);
    }
    function saveCompany() {
      if (!c.name.trim()) { toast('Dê um nome à empresa'); return; }
      if (!c.rates.wk && !c.rates.sat && !c.rates.sun) { toast('Informe ao menos um valor de diária'); return; }
      c.name = c.name.trim();
      // se só alguns tipos foram preenchidos, os demais usam o valor de semana
      if (c.rates.wk) { if (!c.rates.sat) c.rates.sat = c.rates.wk; if (!c.rates.sun) c.rates.sun = c.rates.wk; }
      c.extras = c.extras.filter(x => x.name.trim()).map(x => Object.assign(x, { name: x.name.trim() }));
      const i = S.companies.findIndex(x => x.id === c.id);
      if (i >= 0) S.companies[i] = c; else S.companies.push(c);
      ui.draft = null; save(); toast('Empresa salva'); closeSheet();
    }
    build();
    openSheet(existing ? 'Editar empresa' : 'Nova empresa', body);
  }

  function openGoal() {
    let v = S.settings.goal || 0;
    openSheet('Meta do mês', h('div', { class: 'stack' },
      h('div', { class: 'sm mut' }, 'Opcional. Aparece no anel do Início para você acompanhar o que já lançou no mês.'),
      moneyInput(v, x => { v = x || 0; }, { big: true, label: 'Meta mensal' }),
      h('button', { class: 'btn pri block', onclick: () => { S.settings.goal = v; save(); toast('Meta salva'); closeSheet(); } }, 'Salvar'),
      v ? h('button', { class: 'btn block', onclick: () => { S.settings.goal = 0; save(); closeSheet(); } }, 'Remover meta') : null));
  }

  function openHolidays() {
    const body = h('div', { class: 'stack' });
    function build() {
      body.replaceChildren();
      const y = C.parse(todayStr()).y;
      body.append(h('div', { class: 'card stack' },
        h('div', { class: 'row between' }, h('div', null, h('b', null, 'Carnaval'), h('div', { class: 'xs mut' }, 'Segunda e terça')), toggle(S.settings.carnival, v => { S.settings.carnival = v; save(); build(); }, 'Carnaval')),
        h('div', { class: 'row between' }, h('div', null, h('b', null, 'Corpus Christi'), h('div', { class: 'xs mut' }, 'Ponto facultativo')), toggle(S.settings.corpus, v => { S.settings.corpus = v; save(); build(); }, 'Corpus Christi'))));
      const hm = C.holidays(y, S.settings);
      body.append(h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:6px' }, `Feriados de ${y}`), Object.keys(hm).sort().map(s => h('div', { class: 'item', style: 'min-height:44px' }, h('span', { class: 'grow' }, h('b', null, hm[s])), h('span', { class: 'sm mut num' }, fmtShort(s))))));
      // extras
      const dIn = h('input', { type: 'date', 'aria-label': 'Data do feriado' });
      const nIn = h('input', { type: 'text', placeholder: 'Nome (ex.: Aniversário da cidade)', maxlength: '40' });
      let yearly = true;
      const ex = S.settings.extra || [];
      body.append(h('div', { class: 'card stack' }, h('h3', null, 'Feriados extras'),
        ex.length ? ex.map((x, i) => h('div', { class: 'item', style: 'min-height:48px' }, h('span', { class: 'grow' }, h('b', null, x.name), h('span', { class: 'sm mut' }, x.date.length === 5 ? `${x.date.slice(3)}/${x.date.slice(0, 2)} · todo ano` : fmtShort(x.date))), h('button', { class: 'icon-btn', 'aria-label': 'Remover', onclick: () => { ex.splice(i, 1); S.settings.extra = ex; save(); build(); } }, icon('x')))) : h('div', { class: 'sm mut' }, 'Nenhum extra cadastrado.'),
        dIn, nIn,
        h('div', { class: 'checkrow' }, toggle(true, v => { yearly = v; }, 'Repetir todo ano'), h('span', { class: 'sm' }, 'Repetir todo ano')),
        h('button', { class: 'btn block', onclick: () => {
          if (!dIn.value) { toast('Escolha a data'); return; }
          const date = yearly ? dIn.value.slice(5) : dIn.value;
          S.settings.extra = [...ex, { date, name: nIn.value.trim() || 'Feriado' }]; save(); build();
        } }, icon('plus'), 'Adicionar feriado')));
    }
    build();
    openSheet('Feriados', body);
  }

  function openImport() {
    if (!S.companies.length) { toast('Cadastre uma empresa primeiro'); return; }
    let companyId = comp(ui.lastCompany) ? ui.lastCompany : S.companies[0].id;
    const ta = h('textarea', { placeholder: '08/10 190 60\n09/10 folga\n10/10 200', 'aria-label': 'Texto para importar' });
    const sel = h('select', null, S.companies.map(c => h('option', { value: c.id, selected: c.id === companyId }, c.name)));
    const prevBox = h('div'); const btnBox = h('div');
    let rows = [];
    function parse() {
      rows = C.parseImport(ta.value, { today: todayStr(), companies: S.companies, defaultCompanyId: sel.value });
      prevBox.replaceChildren();
      if (rows.length) prevBox.append(h('div', { class: 'preview' }, rows.map(r => h('div', null,
        h('span', null, r.ok ? `${fmtDM(r.date)} · ${comp(r.companyId).name}` : r.line),
        r.ok ? h('b', { class: 'num' }, r.off ? 'Folga' : money(r.base + r.avulso)) : h('span', { class: 'neg xs b' }, r.error)))));
      const n = rows.filter(r => r.ok).length;
      btnBox.replaceChildren(h('button', { class: 'btn pri block', disabled: n ? null : true, onclick: doImport }, n ? `Importar ${n} lançamento${n > 1 ? 's' : ''}` : 'Importar'));
    }
    function doImport() {
      let n = 0;
      for (const r of rows.filter(x => x.ok)) {
        const c = comp(r.companyId);
        if (r.off) { if (!entriesOn(r.date).length) S.offs[r.date] = true; n++; continue; }
        S.entries = S.entries.filter(e => !(e.companyId === r.companyId && e.date === r.date)); // substitui o mesmo dia/empresa
        const pd = C.payDate(c.pay, r.date) || r.date;
        S.entries.push({ id: uid(), companyId: r.companyId, date: r.date, base: r.base, lines: [], avulso: r.avulso, payDate: pd, payCustom: false, note: '' });
        delete S.offs[r.date]; n++;
      }
      save(); toast(`${n} importado${n > 1 ? 's' : ''}`); closeSheet();
    }
    ta.addEventListener('input', parse); sel.addEventListener('change', parse);
    openSheet('Importar lançamentos', h('div', { class: 'stack' },
      h('div', { class: 'sm mut' }, 'Uma linha por dia: data, diária e (opcional) um valor extra. Escreva “folga” para marcar folga. Se o nome de uma empresa estiver na linha, ela é usada.'),
      field('Empresa padrão', sel), ta, prevBox, btnBox));
    parse();
  }

  function openBackup() {
    const out = h('div');
    const file = h('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Arquivo de backup' });
    file.addEventListener('change', () => {
      const f = file.files && file.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const j = JSON.parse(rd.result);
          const data = C.migrate(j.data || j);
          if (!Array.isArray(data.companies) || !Array.isArray(data.entries)) throw new Error('inválido');
          out.replaceChildren(h('div', { class: 'card stack' }, h('b', null, 'Arquivo válido'), h('div', { class: 'sm mut' }, `${data.companies.length} empresa(s), ${data.entries.length} lançamento(s). Isso substitui os dados atuais.`),
            twoStep('Substituir meus dados', 'Confirmar: substituir tudo', () => { S = data; ui.draft = null; ui.cal = null; save(); toast('Backup restaurado'); closeSheet(); }, 'pri')));
        } catch (e) { out.replaceChildren(h('div', { class: 'banner', style: 'background:var(--badbg);color:var(--bad)' }, 'Arquivo inválido. Use um backup exportado por este app.')); }
      };
      rd.readAsText(f);
    });
    openSheet('Backup', h('div', { class: 'stack' },
      h('button', { class: 'btn pri block', onclick: exportBackup }, 'Exportar backup (arquivo)'),
      h('div', { class: 'hr' }),
      h('div', { class: 'sm mut' }, 'Para restaurar, escolha um arquivo exportado antes:'), file, out));
  }
  function exportBackup() {
    const blob = new Blob([JSON.stringify({ app: 'diarias', version: C.CURRENT_VERSION, exportedAt: new Date().toISOString(), data: S }, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `diarias-backup-${todayStr()}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Backup exportado');
  }

  /* ---------- navegação e render ---------- */
  const TABS = [['home', 'Início', 'home'], ['cal', 'Calendário', 'cal'], ['pay', 'Pagamentos', 'pay'], ['biz', 'Empresas', 'biz']];
  function render() {
    const main = document.getElementById('view');
    const views = { home: viewHome, cal: viewCal, pay: viewPay, biz: viewBiz };
    const keepScroll = main.dataset.tab === ui.tab ? window.scrollY : 0;
    main.dataset.tab = ui.tab;
    main.replaceChildren(views[ui.tab]());
    if (ui.tab !== 'cal') ui.offMode = false;
    window.scrollTo(0, keepScroll);
    document.querySelectorAll('nav.tabbar button').forEach(b => b.getAttribute('data-tab') === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  }
  function boot() {
    const nav = document.querySelector('nav.tabbar');
    TABS.forEach(([k, l, ic]) => nav.append(h('button', { 'data-tab': k, type: 'button', onclick: () => { if (ui.tab !== k) { ui.tab = k; closeSheet(true); render(); window.scrollTo(0, 0); } } }, icon(ic), l)));
    render();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheetEl) render(); });
  }
  window.__diarias = { get state() { return S; }, ui, render, C };
  boot();
})();
