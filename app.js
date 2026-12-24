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
  const COLORS = ['#5548e6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#64748b', '#84cc16', '#d946ef', '#92400e', '#eab308', '#2563eb'];
  const DT_LABEL = { wk: 'Dia de semana', sat: 'Sábado', sun: 'Domingo', hol: 'Feriado' };
  const KIND_LABEL = { fixed: 'Valor fixo', unit: 'Por unidade', discount: 'Desconto' };

  /* ---------- estado ---------- */
  let corruptWarn = false;
  let S = load();
  function load() {
    let r = null;
    try { r = localStorage.getItem(KEY); } catch (e) { /* sem storage */ }
    if (!r) return C.blank();
    try {
      const data = JSON.parse(r);
      if (!data || typeof data !== 'object' || !Array.isArray(data.companies) || !Array.isArray(data.entries)) throw new Error('formato inválido');
      return C.migrate(data);
    } catch (e) {
      // preserva o conteúdo bruto antes de abrir vazio, para não perder o que restou
      try { localStorage.setItem(KEY + '.corrompido', r); } catch (_) { /* ok */ }
      corruptWarn = true;
      return C.blank();
    }
  }
  const snapshot = () => JSON.stringify(S);
  /* Modo teste: ambiente zerado em memória para demonstrar o app sem tocar
     nos dados reais. Nada do teste é gravado no aparelho. */
  let testMode = false, realState = null, realTab = 'home';
  const applyMode = () => document.body.classList.toggle('test-mode', testMode);
  function save() {
    if (testMode) return; // isolamento: o teste nunca grava por cima dos dados reais
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Não foi possível salvar neste navegador'); }
  }
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const comp = id => S.companies.find(c => c.id === id);
  const activeCompanies = () => S.companies.filter(c => !c.archived);
  const archivedCompanies = () => S.companies.filter(c => c.archived);
  const todayStr = () => C.today();
  const ui = { tab: 'home', cal: null, payTab: 'next', cmp: 'month', draft: null, offMode: false, lastCompany: null, hoursMonths: 2, cltId: null, cltYm: null, cltMonthsShown: 6, selMode: false, sel: new Set() };
  function resetUi() { ui.draft = null; ui.cal = null; ui.offMode = false; ui.lastCompany = null; ui.cltId = null; ui.selMode = false; ui.sel.clear(); }
  function toggleTestMode() {
    closeSheet(true);
    resetUi();
    if (!testMode) {
      realState = S; realTab = ui.tab;
      S = C.blank(); S.settings.name = ''; S.settings.accent = realState.settings && realState.settings.accent;
      testMode = true; ui.tab = 'home';
      applyMode(); applyAccent(); render(); window.scrollTo(0, 0);
      toast('Modo teste ligado: ambiente zerado, seus dados estão guardados', { long: true });
    } else {
      S = realState; realState = null;
      testMode = false; ui.tab = realTab;
      applyMode(); applyAccent(); render(); window.scrollTo(0, 0);
      toast('Modo teste desligado: seus dados voltaram');
    }
  }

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
    moon: '<path d="M20.5 14.2A8.5 8.5 0 119.8 3.5a7 7 0 0010.7 10.7z"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    pay: '<rect x="2.5" y="6" width="19" height="13" rx="3"/><path d="M2.5 10.5h19"/><path d="M6.5 15.5h3"/>',
    biz: '<path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/><path d="M9 11h.01M15 11h.01"/>',
    chev: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', repeat: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M4 4l16 16"/><path d="M9.9 6.2A9.6 9.6 0 0112 6c6 0 9.5 6 9.5 6a17.6 17.6 0 01-3.3 3.7M6.6 7.4A16.9 16.9 0 002.5 12S6 18 12 18c1.2 0 2.3-.2 3.3-.6"/>',
    share: '<path d="M12 3v13"/><path d="M7.5 7.5L12 3l4.5 4.5"/><path d="M5 13v7a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 20v-7"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>', work: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/>', moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>'
  };
  const icon = n => h('span', { html: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`, style: 'display:inline-flex' });

  const initials = nm => (nm || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const mono = (nm, color, cls) => h('span', { class: 'mono ' + (cls || 'sm'), style: `--c:${color || '#999'}`, 'aria-hidden': 'true' }, initials(nm));
  const dhead = (nm, color, right) => h('div', { class: 'dhead', style: `--c:${color || '#999'}` }, h('div', { class: 'row' }, mono(nm, color, 'md'), h('b', { style: 'font-size:17px' }, nm)), right);

  let toastT;
  function toast(msg, opts) {
    opts = opts || {};
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const okMsg = /^(Lançado|Atualizado|Pagamento confirmado|Benefício confirmado|Empresa salva|Ordem salva|Confirmação desfeita|Lançamento excluído|Desfeito)/.test(msg);
    if (okMsg && navigator.vibrate) { try { navigator.vibrate(12); } catch (_) { /* ok */ } }
    const t = h('div', { class: 'toast', role: 'status' }, okMsg ? h('span', { class: 'tk' }, icon('check')) : null, h('span', { class: 'tmsg' }, msg));
    if (opts.undo) {
      const snap = opts.undo;
      t.append(h('button', { class: 'tundo', type: 'button', onclick: () => {
        S = C.migrate(JSON.parse(snap)); ui.draft = null; save(); applyMode(); render(); toast('Desfeito');
      } }, 'Desfazer'));
    }
    document.body.append(t);
    clearTimeout(toastT); toastT = setTimeout(() => t.remove(), opts.undo ? 6000 : (opts.long ? 6000 : 2600));
  }


  /* Reordenar segurando e arrastando (toque longo). Funciona em grade (chips) e em lista. */
  function sortable(box, onDone) {
    let st = null;
    const items = () => [...box.children].filter(e => e.dataset && e.dataset.id);
    const clear = () => { if (!st) return; clearTimeout(st.timer); st = null; };
    const place = (el, x, y) => {
      el.style.transform = '';
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${x - (r.left + r.width / 2)}px, ${y - (r.top + r.height / 2)}px) scale(1.04)`;
    };
    box.addEventListener('contextmenu', e => { if (e.target.closest('[data-id]')) e.preventDefault(); });
    box.addEventListener('touchmove', e => { if (st && st.on && e.cancelable) e.preventDefault(); }, { passive: false });
    box.addEventListener('pointerdown', e => {
      const el = e.target.closest('[data-id]'); if (!el || el.parentNode !== box || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (items().length < 2) return;
      st = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false };
      st.timer = setTimeout(() => {
        if (!st) return; st.on = true;
        try { box.setPointerCapture(st.id); } catch (_) { /* ok */ }
        el.classList.add('dragging'); box.classList.add('sorting');
        if (navigator.vibrate) try { navigator.vibrate(18); } catch (_) { /* ok */ }
        place(el, st.x0, st.y0);
      }, 380);
    });
    box.addEventListener('pointermove', e => {
      if (!st || e.pointerId !== st.id) return;
      if (!st.on) { if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 9) clear(); return; }
      const el = st.el; el.style.transform = '';
      const others = items().filter(x => x !== el);
      const hit = others.find(o => { const r = o.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
      if (hit) {
        const all = items(); const after = all.indexOf(hit) > all.indexOf(el);
        box.insertBefore(el, after ? hit.nextSibling : hit);
      }
      place(el, e.clientX, e.clientY);
    });
    const end = e => {
      if (!st || e.pointerId !== st.id) return;
      const was = st.on, el = st.el; clear();
      if (!was) return;
      el.classList.remove('dragging'); box.classList.remove('sorting'); el.style.transform = '';
      try { box.releasePointerCapture(e.pointerId); } catch (_) { /* ok */ }
      const swallow = ev => { ev.stopPropagation(); ev.preventDefault(); };
      box.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => box.removeEventListener('click', swallow, true), 400);
      if (e.type !== 'pointercancel') onDone(items().map(x => x.dataset.id));
    };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  }
  function reorderCompanies(ids) {
    const pos = new Map(ids.map((id, i) => [id, i]));
    const before = S.companies.map(c => c.id).join();
    S.companies.sort((a, b) => pos.get(a.id) - pos.get(b.id));
    if (S.companies.map(c => c.id).join() !== before) { save(); toast('Ordem salva'); }
    render();
  }

  /* folha (bottom sheet) */
  let sheetEl = null, sheetOnClose = null, sheetPushed = false, suppressPop = false;
  function openSheet(title, body, onClose) {
    closeSheet(true, false, true);
    sheetOnClose = onClose || null;
    const scrim = h('div', { class: 'scrim', onclick: () => closeSheet() });
    const grab = h('div', { class: 'grab' });
    const head = h('div', { class: 'head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Fechar', onclick: () => closeSheet() }, icon('x')));
    const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, grab, head, body);
    // arrastar para baixo pelo puxador/cabeçalho fecha a folha
    let dragY = null;
    const dragStart = e => { if (e.target.closest('button')) return; dragY = e.clientY; sheet.style.transition = 'none'; };
    const dragMove = e => {
      if (dragY == null) return;
      const dy = Math.max(0, e.clientY - dragY);
      sheet.style.transform = `translate(-50%, ${dy}px)`;
      scrim.style.opacity = String(Math.max(0.25, 1 - dy / 320));
    };
    const dragEnd = e => {
      if (dragY == null) return;
      const dy = e.clientY - dragY; dragY = null;
      sheet.style.transition = ''; sheet.style.transform = ''; scrim.style.opacity = '';
      if (dy > 90) closeSheet();
    };
    [grab, head].forEach(el => {
      el.addEventListener('pointerdown', dragStart);
      el.addEventListener('pointermove', dragMove);
      el.addEventListener('pointerup', dragEnd);
      el.addEventListener('pointercancel', dragEnd);
    });
    document.body.append(scrim, sheet);
    sheetEl = [scrim, sheet];
    if (!sheetPushed) {
      try { history.pushState({ diariasSheet: 1 }, ''); sheetPushed = true; } catch (_) { /* file:// etc. */ }
    }
    return sheet;
  }
  function closeSheet(silent, fromPop, keepHistory) {
    if (!sheetEl) return;
    sheetEl.forEach(e => e.remove()); sheetEl = null;
    const cb = sheetOnClose; sheetOnClose = null;
    if (sheetPushed && !fromPop && !keepHistory) {
      sheetPushed = false; suppressPop = true;
      try { history.back(); } catch (_) { suppressPop = false; }
    }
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
    const d = { companyId, date, avulso: 0, note: '', payCustom: false, baseTouched: false, dateTouched: false, lines: [], open: false, timeTouched: false, start: '', end: '', brk: 0 };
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
    if (!d.payCustom) d.payDate = C.payDate(c.pay, d.date, S.settings) || d.date;
    if (!d.timeTouched) { const sc = c.sched || {}; d.start = sc.start || ''; d.end = sc.end || ''; d.brk = sc.brk || 0; }
  }
  function draftFromEntry(e) {
    const d = newDraft(e.companyId, e.date);
    Object.assign(d, { id: e.id, base: e.base, avulso: e.avulso || 0, note: e.note || '', payDate: e.payDate, payCustom: !!e.payCustom, baseTouched: true, dateTouched: true, open: true, timeTouched: true, start: e.start || '', end: e.end || '', brk: e.brk || 0 });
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
  const draftEntry = d => ({ base: d.base || 0, avulso: d.avulso || 0, lines: draftLines(d), start: d.start || '', end: d.end || '', brk: d.brk || 0 });
  const entryMins = e => C.workedMinutes(e.start, e.end, e.brk);
  const sumMins = es => es.reduce((a, e) => a + (entryMins(e) || 0), 0);
  const timeLabel = e => entryMins(e) == null ? '' : `${e.start}–${e.end}${e.brk ? ` · interv. ${e.brk} min` : ''}`;

  function saveDraft(d) {
    if (!comp(d.companyId)) { toast('Escolha uma empresa'); return false; }
    if (!d.date) { toast('Informe a data'); return false; }
    if (!d.payDate) { toast('Informe a data de pagamento'); return false; }
    const ent = Object.assign({ id: d.id || uid(), companyId: d.companyId, date: d.date, payDate: d.payDate, payCustom: !!d.payCustom, note: d.note || '' }, draftEntry(d));
    if (entryTotal(ent) === 0) { toast('Informe a diária ou algum valor'); return false; }
    const snap = snapshot();
    const i = S.entries.findIndex(e => e.id === ent.id);
    if (i >= 0) S.entries[i] = ent; else S.entries.push(ent);
    delete S.offs[ent.date];
    ui.lastCompany = ent.companyId;
    save(); const tc = document.querySelector('.card.tinted'); if (tc) { tc.classList.remove('saved'); void tc.offsetWidth; tc.classList.add('saved'); }
    toast(`${i >= 0 ? 'Atualizado' : 'Lançado'}: ${money(entryTotal(ent))}`, { undo: snap });
    return true;
  }
  const entriesOn = date => S.entries.filter(e => e.date === date);
  const groups = () => {
    const g = C.groupEntries(S.entries, S.confirmed, todayStr());
    const cg = (S.clt || []).flatMap(j => C.cltGroups(C.cltPayments(j, S.cltMonths, todayStr(), S.settings), S.confirmed, todayStr()));
    return g.concat(cg).sort((a, b) => a.payDate < b.payDate ? -1 : a.payDate > b.payDate ? 1 : 0);
  };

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
      const mins = C.workedMinutes(d.start, d.end, d.brk);
      heroCap.textContent = (mins != null ? `${C.fmtHours(mins)} trabalhadas · ` : '') + (d.payDate ? `Pagamento: ${when}` : '');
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
      const chipCos = S.companies.filter(x => !x.archived || x.id === d.companyId);
      const chipBox = h('div', { class: 'chips payfilter' + (chipCos.length > 4 ? ' scroll' : ' fit'), role: 'group', 'aria-label': 'Empresa. Segure e arraste para mudar a ordem' }, chipCos.map(x =>
        h('button', { class: 'chip', type: 'button', 'data-id': x.id, style: `--c:${x.color}`, 'aria-pressed': String(x.id === d.companyId), title: x.name, onclick: () => { if (x.id === d.companyId) return; d.companyId = x.id; d.dupOk = false; applyCompany(d, false); build(); } }, h('i', { style: `background:${x.color}` }), h('span', { class: 'cn' }, x.name))));
      sortable(chipBox, reorderCompanies); root.append(chipBox);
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
      if (root.parentElement) root.parentElement.style.setProperty('--c', c.color);
      root.append(h('div', { class: 'hero', style: `background:linear-gradient(135deg,color-mix(in srgb,${c.color} 78%,#0b1020),color-mix(in srgb,${c.color} 38%,#0b1020))` }, h('div', { class: 'cap' }, 'Total do dia'), heroTotal, heroCap));
      // mais opções
      const det = h('details', { class: 'more' });
      det.open = !!d.open;
      det.addEventListener('toggle', () => { d.open = det.open; });
      det.append(h('summary', { onclick: () => { d.open = !det.open; } }, 'Mais opções', icon('chev')));
      const dateIn = h('input', { type: 'date', value: d.date, 'aria-label': 'Data' });
      dateIn.addEventListener('change', () => {
        if (!dateIn.value) return;
        d.date = dateIn.value; d.dateTouched = true; d.dupOk = false; recalc(d); build();
      });
      const payIn = h('input', { type: 'date', value: d.payDate || '', 'aria-label': 'Data de pagamento' });
      payIn.addEventListener('change', () => { if (!payIn.value) return; d.payDate = payIn.value; d.payCustom = true; build(); });
      const hoursPill = h('span', { class: 'pill pri', style: 'align-self:flex-start' });
      const updHours = () => { const m = C.workedMinutes(d.start, d.end, d.brk); hoursPill.textContent = m == null ? 'Sem horário neste dia' : `${C.fmtHours(m)} trabalhadas`; refresh(); };
      const stIn = h('input', { type: 'time', value: d.start || '', 'aria-label': 'Entrada' });
      const enIn = h('input', { type: 'time', value: d.end || '', 'aria-label': 'Saída' });
      const brIn = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '600', step: '5', value: String(d.brk || 0), 'aria-label': 'Intervalo em minutos' });
      stIn.addEventListener('change', () => { d.start = stIn.value; d.timeTouched = true; updHours(); });
      enIn.addEventListener('change', () => { d.end = enIn.value; d.timeTouched = true; updHours(); });
      brIn.addEventListener('input', () => { d.brk = Math.max(0, parseInt(brIn.value, 10) || 0); d.timeTouched = true; updHours(); });
      const timeBlock = h('div', { class: 'stack', style: 'gap:10px' },
        h('div', { class: 'grid2' }, field('Entrada', stIn), field('Saída', enIn)),
        field('Intervalo (minutos)', brIn), hoursPill);
      const noteIn = h('input', { type: 'text', value: d.note || '', placeholder: 'Opcional', maxlength: '120' });
      noteIn.addEventListener('input', () => { d.note = noteIn.value; });
      const inner = h('div', { class: 'in' },
        field('Data do trabalho', dateIn),
        timeBlock,
        h('div', { class: 'field' }, h('span', null, 'Valor avulso (pode ser negativo)'), moneyInput(d.avulso, v => { d.avulso = v || 0; refresh(); }, { label: 'Valor avulso' })),
        field('Data de pagamento (só deste dia)', payIn),
        d.payCustom ? h('button', { class: 'btn sm', type: 'button', onclick: () => { d.payCustom = false; recalc(d); build(); } }, 'Voltar à regra da empresa') : null,
        field('Observação', noteIn));
      det.append(inner);
      root.append(det);
      { const m0 = C.workedMinutes(d.start, d.end, d.brk); hoursPill.textContent = m0 == null ? 'Sem horário neste dia' : `${C.fmtHours(m0)} trabalhadas`; }
      // ações
      const acts = h('div', { class: 'row sheet-actions', style: 'gap:10px' });
      if (o.onDelete) acts.append(h('div', { style: 'flex:1' }, twoStep('Excluir', 'Toque de novo para excluir', o.onDelete)));
      else if (o.onOff) acts.append(h('button', { class: 'btn', type: 'button', style: 'flex:1', onclick: o.onOff, id: 'offBtn' }, o.offLabel ? o.offLabel() : 'Folga'));
      const saveBtn = h('button', { class: 'btn pri', type: 'button', style: 'flex:2', onclick: () => {
        const dup = S.entries.some(e => e.companyId === d.companyId && e.date === d.date && e.id !== d.id);
        if (dup && !d.dupOk) {
          d.dupOk = true;
          saveBtn.textContent = 'Lançar mesmo assim';
          toast('Você já lançou essa empresa nesse dia', { long: true });
          return;
        }
        o.onSave(d);
      } }, d.dupOk ? 'Lançar mesmo assim' : (o.saveLabel || 'Salvar'));
      acts.append(saveBtn);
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
    const mTot = monthEntries(p.y, p.m).reduce((s, e) => s + entryTotal(e), 0) + jobs().reduce((s, j) => s + ((!j.trackFrom || j.trackFrom <= C.ymOf(t)) ? Math.max(0, payrollOf(j, C.ymOf(t)).net) : 0), 0);
    const eyeBtn = h('button', { class: 'icon-btn eye-btn', 'aria-label': testMode ? 'Sair do modo teste' : 'Entrar no modo teste', 'aria-pressed': String(testMode),
      title: testMode ? 'Sair do modo teste' : 'Modo teste: ambiente zerado para demonstrar o app',
      onclick: toggleTestMode }, icon(testMode ? 'eyeoff' : 'eye'));
    wrap.append(h('div', { class: 'row between topbar' },
      h('div', { class: 'greetbox' }, h('div', { class: 'greet' }, greeting()), h('h1', null, h('small', null, `${cap(DOWFULL[C.dow(t)])}`), `${p.d} de ${MONTHS[p.m - 1]}`), h('div', { class: 'greet2' }, greetSub(t))),
      h('div', { class: 'row', style: 'gap:8px;align-items:flex-start' }, eyeBtn,
        S.companies.length ? h('button', { class: 'mpill', 'aria-label': `Total de ${MONTHS[p.m - 1]}: ${money(mTot)}. Abrir calendário`, onclick: () => { ui.tab = 'cal'; render(); } }, h('span', { class: 'xs b' }, MON3[p.m - 1].toUpperCase()), h('b', { class: 'num' }, money(mTot))) : null)));
    if (!activeCompanies().length) {
      wrap.append(h('div', { class: 'card empty' }, h('b', null, archivedCompanies().length ? 'Nenhuma empresa ativa' : 'Cadastre sua primeira empresa'), archivedCompanies().length ? 'Seu histórico continua guardado. Cadastre uma nova empresa para voltar a lançar.' : 'Defina o nome, a cor e o valor da diária para começar a lançar.',
        h('div', { style: 'margin-top:16px' }, h('button', { class: 'btn pri', onclick: () => { ui.tab = 'biz'; render(); setTimeout(() => openCompany(null), 50); } }, icon('plus'), 'Adicionar empresa'))));
      return wrap;
    }
    if (!ui.draft || !comp(ui.draft.companyId) || comp(ui.draft.companyId).archived) {
      ui.draft = newDraft(comp(ui.lastCompany) && !comp(ui.lastCompany).archived ? ui.lastCompany : activeCompanies()[0].id, t);
    } else if (!ui.draft.dateTouched && ui.draft.date !== t) { ui.draft.date = t; recalc(ui.draft); }
    const off = () => !!S.offs[ui.draft.date];
    const card = h('section', { class: 'card tinted', style: `--c:${(comp(ui.draft.companyId) || {}).color || 'var(--pri)'}` });
    const form = entryForm(ui.draft, {
      saveLabel: 'Salvar',
      offLabel: () => off() ? 'Desmarcar folga' : 'Folga',
      onSave: d => { if (saveDraft(d)) { const keep = d.companyId; ui.draft = null; ui.lastCompany = keep; render(); } },
      onOff: () => { if (toggleOff(ui.draft.date)) { toast(off() ? 'Folga marcada' : 'Folga desmarcada'); const b = card.querySelector('#offBtn'); if (b) b.textContent = off() ? 'Desmarcar folga' : 'Folga'; } }
    });
    card.append(form);
    const bk = backupBanner(), rp = repeatBar();
    if (bk) wrap.append(bk);
    wrap.append(statusCard());
    if (rp) wrap.append(rp);
    wrap.append(card, summaryCard());
    return wrap;
  }

  function greeting() {
    const hr = new Date().getHours(), g = hr < 5 ? 'Boa madrugada' : hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite';
    const n = (S.settings.name == null ? 'Renan' : S.settings.name).trim();
    return n ? `${g}, ${n}` : g;
  }
  function greetSub(t) {
    const es = entriesOn(t);
    if (S.offs[t]) return 'Hoje é folga. Descanse.';
    if (es.length) return `Hoje já lançado: ${money(es.reduce((a, e) => a + entryTotal(e), 0))}`;
    return S.entries.length ? 'Você ainda não lançou hoje.' : 'Cadastre uma empresa e lance seu primeiro dia.';
  }
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
    const cols = ['#f59e0b', '#3b82f6', '#10b981', '#ec4899', '#8d84ff', '#facc15'];
    for (let i = 0; i < 46; i++) box.append(h('i', { style: `left:${Math.random() * 100}%;background:${cols[i % cols.length]};--dx:${Math.round((Math.random() - .5) * 160)}px;--r:${Math.round(Math.random() * 720)}deg;animation-delay:${(Math.random() * .5).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.2).toFixed(2)}s` }));
    document.body.append(box); if (navigator.vibrate) try { navigator.vibrate([20, 40, 20]); } catch (_) { /* ok */ }
    setTimeout(() => box.remove(), 3600);
    toast('Meta do mês batida! Parabéns');
  }
  /* repetir último dia lançado */
  function repeatBar() {
    const t = todayStr();
    if (S.offs[t] || entriesOn(t).length) return null;
    const prev = S.entries.map(e => e.date).filter(d => d < t).sort().pop();
    if (!prev) return null;
    if (Date.parse(t + 'T00:00:00Z') - Date.parse(prev + 'T00:00:00Z') > 10 * 864e5) return null;
    const list = entriesOn(prev).filter(e => comp(e.companyId) && !comp(e.companyId).archived);
    if (!list.length) return null;
    const names = list.map(e => comp(e.companyId).name).join(' + ');
    const when = prev === C.addDays(t, -1) ? 'ontem' : fmtShort(prev);
    return h('button', { class: 'repeat', onclick: () => {
      const snap = snapshot();
      let sum = 0;
      for (const e of list) {
        const c = comp(e.companyId);
        const ne = JSON.parse(JSON.stringify(e));
        ne.id = uid(); ne.date = t;
        if (e.base === C.rateFor(c, e.date, S.settings)) ne.base = C.rateFor(c, t, S.settings);
        if (!ne.payCustom) ne.payDate = C.payDate(c.pay, t, S.settings) || t;
        S.entries.push(ne); sum += entryTotal(ne);
      }
      delete S.offs[t]; ui.draft = null; save();
      toast(`Lançado: ${money(sum)}`, { undo: snap });
      render();
    } }, icon('repeat'), h('span', null, h('b', null, `Repetir ${when}`), h('small', null, names)));
  }

  /* lembrete de backup (a cada 7 dias) */
  function backupBanner() {
    if (testMode) return null;
    const t = todayStr();
    if (!S.entries.length) return null;
    const last = S.settings.lastBackup || '';
    const dd = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
    const age = last ? dd(last, t) : null;
    if (age != null && age < 7) return null;
    const sn = S.settings.backupSnooze;
    if (sn && dd(sn, t) < 2) return null;
    const txt = age == null ? 'Você ainda não fez backup. Se o celular quebrar, os dados se perdem.' : `Faz ${age} dias que você não faz backup.`;
    return h('div', { class: 'banner backup' }, h('div', null, h('b', null, 'Salve seus dados'), h('div', { class: 'sm' }, txt)),
      h('div', { class: 'row', style: 'gap:8px;margin-top:10px' },
        h('button', { class: 'btn pri', onclick: () => { exportBackup(); render(); } }, 'Fazer backup'),
        h('button', { class: 'btn', onclick: () => { S.settings.backupSnooze = t; save(); render(); } }, 'Depois')));
  }

  function monthEntries(y, m) { const k = `${y}-${pad(m)}`; return S.entries.filter(e => monthKey(e.date) === k); }

  /* Card de status no topo da Home: a confirmar/próximo pagamento + quinzena atual */
  function statusCard() {
    const t = todayStr();
    const gs = groups().filter(g => !g.ben);
    const confirmar = gs.filter(g => g.status === 'confirmar');
    const agendado = gs.filter(g => g.status === 'agendado');
    const card = h('section', { class: 'card stack statuscard' });
    let nxt;
    if (confirmar.length) {
      const sum = confirmar.reduce((a, g) => a + g.total, 0);
      nxt = h('button', { class: 'next', onclick: () => { ui.tab = 'pay'; ui.payTab = 'next'; render(); } },
        h('div', null, h('div', { class: 'xs b', style: 'color:var(--warn)' }, 'A CONFIRMAR'), h('div', { class: 'v num' }, money(sum)), h('div', { class: 'sm mut' }, `${confirmar.length} pagamento${confirmar.length > 1 ? 's' : ''} já na data`)),
        h('span', { class: 'pill warn' }, 'Conferir'));
    } else if (agendado.length) {
      const g = agendado[0], c = anyComp(g.companyId);
      nxt = h('button', { class: 'next', onclick: () => { ui.tab = 'pay'; ui.payTab = 'next'; render(); } },
        h('div', null, h('div', { class: 'xs b mut' }, 'PRÓXIMO PAGAMENTO'), h('div', { class: 'v num' }, money(g.total)), h('div', { class: 'sm mut' }, `${fmtShort(g.payDate)} · ${g.clt ? g.label : (c ? c.name : '')}`)),
        h('span', { class: 'pright' }, h('span', { class: 'mono sm', style: `--c:${c ? c.color : '#999'}` }, g.clt ? '★' : initials(c ? c.name : '?')), h('span', { class: 'wh' }, h('i'), whenLabel(g).t)));
    } else {
      nxt = h('div', { class: 'next' }, h('div', null, h('div', { class: 'xs b mut' }, 'PRÓXIMO PAGAMENTO'), h('div', { class: 'sm mut', style: 'margin-top:4px' }, 'Nada pendente. Lance um dia para ver aqui.')));
    }
    card.append(nxt);
    // quinzena atual
    const f = C.fortnightInfo(S.entries, t, S.settings, S.offs);
    const p = C.parse(t);
    const related = gs.filter(g => g.status !== 'recebido' && !g.clt && g.entries.some(e => e.date >= f.start && e.date <= f.end))
      .sort((a, b) => a.payDate < b.payDate ? -1 : 1)[0];
    const relComp = related ? comp(related.companyId) : null;
    card.append(h('div', { class: 'quinzena' },
      h('div', { class: 'qhead' },
        h('div', { class: 'xs b mut qlabel' }, `QUINZENA ${fmtDM(f.start)} – ${fmtDM(f.end)}`),
        related ? h('span', { class: 'pill pri qpill', title: relComp ? relComp.name : '' }, `recebe ${fmtShort(related.payDate)}${relComp ? ' · ' + relComp.name : ''}`) : null),
      h('div', { class: 'qrow' },
        h('div', { class: 'qmain' }, h('div', { class: 'qtotal num' }, money(f.total)), h('div', { class: 'sm mut qsub' }, f.days ? `${f.days} dia${f.days > 1 ? 's' : ''} lançado${f.days > 1 ? 's' : ''} · média ${money(f.avg)}/dia` : 'Nada lançado nesta quinzena ainda')),
        f.days && f.remaining ? h('div', { class: 'qproj' }, h('div', { class: 'xs mut' }, 'PROJEÇÃO'), h('b', { class: 'num' }, money(f.projection)), h('div', { class: 'xs mut qproj-sub' }, `estimativa · ${f.remaining} dia${f.remaining > 1 ? 's' : ''} útil${f.remaining > 1 ? 'eis' : ''} restante${f.remaining > 1 ? 's' : ''}`)) : null)));
    return card;
  }

  function summaryCard() {
    const t = todayStr(), p = C.parse(t);
    const card = h('section', { class: 'card stack' });
    // donut do mês
    const ents = monthEntries(p.y, p.m);
    const per = S.companies.map(c => { const es = ents.filter(e => e.companyId === c.id); return { c, total: es.reduce((s, e) => s + entryTotal(e), 0), days: new Set(es.map(e => e.date)).size }; }).filter(x => x.total > 0);
    jobs().forEach(j => { if (!j.trackFrom || j.trackFrom <= C.ymOf(t)) { const n = payrollOf(j, C.ymOf(t)).net; if (n > 0) per.push({ c: { name: j.name + ' (CLT)', color: j.color }, total: n, days: null }); } });
    const total = per.reduce((s, x) => s + x.total, 0);
    const goal = S.settings.goal || 0;
    const R = 70, CIRC = 2 * Math.PI * R;
    const denom = total || 1;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('viewBox', '0 0 180 180'); svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', `Gráfico do mês: total ${money(total)}. Toque numa fatia para destacar a empresa.`);
    const mk = (color, len, off, cls) => {
      const c = document.createElementNS(svgNS, 'circle');
      c.setAttribute('cx', 90); c.setAttribute('cy', 90); c.setAttribute('r', R); c.setAttribute('stroke', color);
      if (cls) c.setAttribute('class', cls);
      c.setAttribute('stroke-dasharray', `0 ${CIRC}`); c.setAttribute('stroke-dashoffset', -off);
      requestAnimationFrame(() => requestAnimationFrame(() => c.setAttribute('stroke-dasharray', `${Math.max(0, len)} ${CIRC - Math.max(0, len)}`)));
      return c;
    };
    svg.append(mk('var(--line)', CIRC, 0, 'track'));
    let acc = 0;
    const slices = [], hits = [];
    per.forEach(x => {
      const len = (x.total / denom) * CIRC;
      const el = mk(x.c.color, Math.max(len - 3, 2), acc, 'slice');
      el.dataset.name = x.c.name;
      // área de toque invisível e bem mais grossa que a fatia: fácil de acertar com o dedo
      const hit = mk('transparent', Math.max(len, 14), acc, 'hit');
      hit.dataset.name = x.c.name;
      acc += len;
      svg.append(el, hit); slices.push(el); hits.push(hit);
    });
    const ctr = h('button', { class: 'ctr', type: 'button', 'aria-label': 'Voltar ao total do mês', onclick: () => { if (sel) select(sel); } });
    const ctrDefault = () => ctr.replaceChildren(
      h('span', { class: 'ctrcap' }, MONTHS[p.m - 1]),
      h('b', { class: 'num' }, money(total)),
      h('span', null, goal ? `${Math.round(total / goal * 100)}% da meta` : 'total do mês'));
    ctrDefault();
    const detail = h('div', { class: 'donutdetail', role: 'status' },
      per.length > 1 ? 'Toque numa fatia do círculo ou num nome abaixo' : per.length ? `${per[0].c.name} · ${money(per[0].total)} neste mês` : 'Sem lançamentos neste mês');
    let sel = null;
    const lgBtns = [];
    function select(x) {
      sel = sel === x ? null : x;
      slices.forEach((el, i) => {
        const on = !sel || per[i] === sel;
        el.style.opacity = on ? '1' : '.18';
        el.style.strokeWidth = sel && per[i] === sel ? '38' : '27';
        el.style.filter = sel && per[i] === sel ? `drop-shadow(0 6px 14px ${per[i].c.color}66)` : '';
      });
      lgBtns.forEach((bb, i) => { bb.classList.toggle('sel', !!sel && per[i] === sel); bb.setAttribute('aria-pressed', String(!!sel && per[i] === sel)); });
      if (sel) {
        const pct = total ? Math.round(sel.total / total * 100) : 0;
        const avg = sel.days ? Math.round(sel.total / sel.days) : null;
        ctr.replaceChildren(
          h('span', { class: 'ctrcap', style: `color:${sel.c.color}` }, sel.c.name),
          h('b', { class: 'num' }, money(sel.total)),
          h('span', null, `${pct}% do mês`));
        detail.replaceChildren(
          h('b', null, sel.c.name),
          h('span', null, sel.days ? ` · ${sel.days} dia${sel.days > 1 ? 's' : ''} trabalhado${sel.days > 1 ? 's' : ''} · média de ${money(avg)} por dia` : ' · salário do mês'),
          h('span', { class: 'mut' }, ' · toque de novo para voltar'));
      } else {
        ctrDefault();
        detail.textContent = per.length > 1 ? 'Toque numa fatia do círculo ou num nome abaixo' : detail.textContent;
      }
    }
    hits.forEach((el, i) => el.addEventListener('click', () => select(per[i])));
    slices.forEach((el, i) => el.addEventListener('click', () => select(per[i])));
    const legend = h('div', { class: 'legend' },
      per.length ? per.map(x => {
        const bb = h('button', { class: 'lg', type: 'button', 'aria-pressed': 'false', 'aria-label': `${x.c.name}: ${money(x.total)} no mês. Toque para destacar no gráfico`, onclick: () => select(x) },
          h('i', { class: 'lgdot', style: `background:${x.c.color}` }),
          h('span', { class: 'lgn' }, x.c.name),
          h('span', { class: 'lgpct num' }, `${total ? Math.round(x.total / total * 100) : 0}%`),
          h('b', { class: 'num' }, money(x.total)));
        lgBtns.push(bb); return bb;
      }) : h('div', { class: 'mut' }, 'Sem lançamentos neste mês'));
    if (goal && total >= goal && S.settings.goalHit !== C.ymOf(t)) { S.settings.goalHit = C.ymOf(t); save(); setTimeout(confetti, 350); }
    if (goal) {
      const pct = Math.round(total / goal * 100), left = goal - total;
      const dim = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate(), dleft = dim - p.d;
      card.append(h('div', { class: 'goalbar' },
        h('div', { class: 'row between' }, h('b', null, 'Meta do mês'), pct >= 100 ? h('span', { class: 'pill ok goalok' }, icon('check'), 'Meta batida') : h('span', { class: 'num b' }, `${pct}%`)),
        h('div', { class: 'gtrack', role: 'progressbar', 'aria-valuenow': Math.min(pct, 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { style: `width:${Math.min(100, pct)}%` })),
        h('div', { class: 'xs mut' }, (() => {
          if (left <= 0) return `Meta batida! ${money(-left)} acima`;
          const mdays = new Set(ents.map(e => e.date)).size;
          const mavg = mdays ? ents.reduce((a, e) => a + entryTotal(e), 0) / mdays : 0;
          const need = mavg > 0 ? Math.ceil(left / mavg) : 0;
          return `Faltam ${money(left)}${need ? ` ≈ ${need} dia${need > 1 ? 's' : ''} de trabalho no seu ritmo` : ''} · ${dleft ? `${dleft} dia${dleft > 1 ? 's' : ''} até o fim do mês` : 'último dia do mês'}`;
        })())));
    }
    card.append(h('div', { class: 'donutwrap' }, h('div', { class: 'donut' }, svg, ctr), detail, legend));
    return card;
  }

  /* ---------- CALENDÁRIO ---------- */
  function viewCal() {
    const t = todayStr(), tp = C.parse(t);
    if (!ui.cal) ui.cal = { y: tp.y, m: tp.m };
    const { y, m } = ui.cal;
    const hm = C.holidays(y, S.settings);
    const wrap = h('div', { class: 'view' + (ui.calDir ? ' slide-' + ui.calDir : '') }); ui.calDir = null;
    const shift = n => { ui.calDir = n > 0 ? 'next' : 'prev'; let mm = m + n, yy = y; if (mm < 1) { mm = 12; yy--; } if (mm > 12) { mm = 1; yy++; } ui.cal = { y: yy, m: mm }; render(); };
    const card = h('section', { class: 'card stack calcard' });
    card.append(h('div', { class: 'row between calhead' },
      h('button', { class: 'icon-btn', 'aria-label': 'Mês anterior', onclick: () => shift(-1) }, icon('left')),
      h('button', { class: 'b', style: 'font-size:17px;min-height:44px;padding:0 8px', 'aria-label': 'Escolher mês', onclick: () => openMonthPicker(y) }, h('span', { class: 'mtitle' }, `${cap(MONTHS[m - 1])} ${y}`, h('small', { class: 'num' }, money(S.entries.filter(e => e.date.startsWith(`${y}-${pad(m)}`)).reduce((s, e) => s + entryTotal(e), 0)))) ),
      h('button', { class: 'icon-btn', 'aria-label': 'Próximo mês', onclick: () => shift(1) }, icon('right'))));
    const entsAll = monthEntries(y, m);
    const cosCal = S.companies.filter(c => entsAll.some(e => e.companyId === c.id));
    if (ui.calFilter && !cosCal.some(c => c.id === ui.calFilter)) ui.calFilter = null;
    if (cosCal.length > 1) {
      card.append(h('div', { class: 'chips payfilter' + (cosCal.length > 4 ? ' scroll' : ' fit'), role: 'group', 'aria-label': 'Destacar empresa no calendário' },
        cosCal.map(c => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(ui.calFilter === c.id),
          'aria-label': ui.calFilter === c.id ? `${c.name} destacada. Toque de novo para mostrar todas` : `Destacar ${c.name}`,
          onclick: () => { ui.calFilter = ui.calFilter === c.id ? null : c.id; render(); } },
          h('i', { style: `background:${c.color}` }), h('span', { class: 'cn' }, c.name)))));
    }
    if (y !== tp.y || m !== tp.m) {
      card.append(h('button', { class: 'btn block', type: 'button', onclick: () => { ui.cal = { y: tp.y, m: tp.m }; render(); } }, 'Voltar para hoje'));
    }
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
      const ids = [...new Set(es.map(e => e.companyId))], cols = ids.map(id => (comp(id) ? comp(id).color : '#999'));
      const n = cols.length;
      const edge = n ? (n === 1 ? `linear-gradient(${cols[0]},${cols[0]})` : `linear-gradient(90deg, ${cols.map((c, k) => `${c} ${(k * 100 / n).toFixed(1)}% ${((k + 1) * 100 / n).toFixed(1)}%`).join(', ')})`) : '';
      const tint = c => `color-mix(in srgb, ${c} 10%, var(--soft))`;
      const fill = n === 1 ? `linear-gradient(${tint(cols[0])},${tint(cols[0])})` : n ? `linear-gradient(90deg, ${cols.map((c, k) => `${tint(c)} ${(k * 100 / n).toFixed(1)}% ${((k + 1) * 100 / n).toFixed(1)}%`).join(', ')})` : '';
      const ring = n && !isOff ? `${fill} padding-box, ${edge} border-box` : '';
      const glow = '';
      const dimmed = (ui.calFilter && !ids.includes(ui.calFilter)) ||
        (ui.calHighlight === 'worked' && !es.length) ||
        (ui.calHighlight === 'off' && !isOff);
      const cls = ['day', es.length ? 'has ring' : '', isOff ? 'off' : '', hm[s] ? 'hol' : '', s === t ? 'today' : '', dimmed ? 'dimmed' : ''].join(' ');
      const labelParts = [`${d} de ${MONTHS[m - 1]}`, hm[s] || '', es.length ? money(tot) : '', es.length ? ids.map(id => comp(id) ? comp(id).name : '').filter(Boolean).join(' e ') : '', isOff ? 'folga' : ''].filter(Boolean).join(', ');
      const dayBtn = h('button', { class: cls, 'aria-label': labelParts, title: hm[s] || '', style: ring ? `background:${ring};box-shadow:${glow}` : null, onclick: () => { if (Date.now() - (ui.justLong || 0) < 400) return; onDay(s); } },
        h('span', { class: 'd num' }, String(d)),
        es.length ? h('span', { class: 'v num' }, Math.round(tot / 100).toLocaleString('pt-BR')) : null,
        isOff ? h('span', { class: 'v offi' }, icon('moon')) : null);
      // segurar o dia marca/desmarca folga rapidinho
      let lpT = null;
      dayBtn.addEventListener('pointerdown', () => { lpT = setTimeout(() => {
        ui.justLong = Date.now();
        if (navigator.vibrate) try { navigator.vibrate(18); } catch (_) { /* ok */ }
        if (toggleOff(s)) { toast(S.offs[s] ? 'Folga marcada' : 'Folga desmarcada'); render(); }
      }, 500); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => dayBtn.addEventListener(n, () => clearTimeout(lpT)));
      dayBtn.addEventListener('contextmenu', e => e.preventDefault());
      grid.append(dayBtn);
    }
    let sx = 0, sy = 0, st0 = 0;
    grid.addEventListener('touchstart', e => { const t0 = e.touches[0]; sx = t0.clientX; sy = t0.clientY; st0 = Date.now(); }, { passive: true });
    grid.addEventListener('touchend', e => { const t0 = e.changedTouches[0], dx = t0.clientX - sx, dy = t0.clientY - sy; if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - st0 < 700) shift(dx < 0 ? 1 : -1); }, { passive: true });
    card.append(grid);
    const fEnts = ui.calFilter ? ents.filter(e => e.companyId === ui.calFilter) : ents;
    const total = fEnts.reduce((s, e) => s + entryTotal(e), 0);
    const worked = new Set(fEnts.map(e => e.date)).size;
    const statBtn = (val, label, fn, pressed) => h('button', { class: 'statbtn' + (pressed ? ' sel' : ''), type: 'button', 'aria-pressed': String(!!pressed), onclick: fn },
      h('b', { class: 'num' }, val), h('span', null, label));
    const stats = h('section', { class: 'card stats' },
      statBtn(money(total), ui.calFilter ? 'da empresa no mês' : 'no mês · ver pagamentos', () => { ui.tab = 'pay'; render(); window.scrollTo(0, 0); }),
      statBtn(String(worked), 'dias lançados', () => { ui.calHighlight = ui.calHighlight === 'worked' ? null : 'worked'; render(); }, ui.calHighlight === 'worked'),
      statBtn(String(offs), 'folgas', () => { ui.calHighlight = ui.calHighlight === 'off' ? null : 'off'; render(); }, ui.calHighlight === 'off'));
    const tool = h('section', { class: 'card stack' },
      ui.offMode ? h('div', { class: 'banner' }, 'Toque nos dias para marcar ou desmarcar folga.') : null,
      h('button', { class: 'btn block ' + (ui.offMode ? 'pri' : ''), onclick: () => { ui.offMode = !ui.offMode; render(); } }, ui.offMode ? 'Concluir folgas' : 'Marcar folgas em vários dias'),
      (() => { const cs = S.companies.filter(c => ents.some(e => e.companyId === c.id)); return cs.length > 1 ? h('div', { class: 'legend-row cos' }, cs.map(c => h('span', null, h('i', { style: `background:${c.color}` }), c.name))) : null; })(),
      h('div', { class: 'legend-row' },
        h('span', null, h('i', { style: 'background:var(--soft);border:1px solid var(--line)' }), 'Lançado'),
        h('span', null, h('i', { style: 'background:var(--fill);border:1.5px dashed var(--mut)' }), 'Folga'),
        h('span', null, h('i', { style: 'background:var(--bad);border-radius:50%' }), 'Feriado')));
    // média e melhor dia do mês (respeitando o filtro)
    let extra = null;
    if (fEnts.length) {
      const byDay = {};
      fEnts.forEach(e => { byDay[e.date] = (byDay[e.date] || 0) + entryTotal(e); });
      const daysArr = Object.entries(byDay).sort((a, b) => b[1] - a[1]);
      const avg = Math.round(total / daysArr.length);
      extra = h('section', { class: 'card row between', style: 'align-items:center' },
        h('div', null, h('div', { class: 'mut', style: 'font-size:12px;font-weight:700' }, 'Média por dia trabalhado'),
          h('b', { class: 'num', style: 'font-size:17px' }, money(avg))),
        h('button', { class: 'statbtn', type: 'button', style: 'text-align:right', onclick: () => onDay(daysArr[0][0]) },
          h('span', { class: 'mut', style: 'font-size:12px;font-weight:700;display:block' }, 'Melhor dia · toque para ver'),
          h('b', { class: 'num', style: 'font-size:17px' }, `${fmtDM(daysArr[0][0])} · ${money(daysArr[0][1])}`)));
    }
    // períodos de pagamento conforme a regra de cada empresa
    let periodsCard = null;
    {
      const src = ui.calFilter ? ents.filter(e => e.companyId === ui.calFilter) : ents;
      const groups = {};
      src.forEach(e => {
        const k = e.companyId + '|' + (e.payDate || 'manual');
        (groups[k] = groups[k] || []).push(e);
      });
      const rows = Object.values(groups).map(es => {
        const c = comp(es[0].companyId);
        const dates = es.map(e => e.date).sort();
        const tot = es.reduce((a, e) => a + entryTotal(e), 0);
        const key = es[0].companyId + '|' + es[0].payDate;
        const paid = es[0].payDate && S.confirmed && S.confirmed[key] === tot;
        return { c, from: dates[0], to: dates[dates.length - 1], pay: es[0].payDate, tot, n: new Set(dates).size, paid };
      }).sort((a, b) => (a.pay || '9999') < (b.pay || '9999') ? -1 : 1);
      if (rows.length) {
        periodsCard = h('section', { class: 'card stack' },
          h('h3', { style: 'margin:0' }, 'Períodos de pagamento'),
          rows.map(r => h('button', { class: 'periodrow', type: 'button',
            onclick: () => { ui.payFilter = r.c ? r.c.id : null; ui.tab = 'pay'; render(); window.scrollTo(0, 0); } },
            h('i', { style: `background:${r.c ? r.c.color : '#999'}` }),
            h('span', { class: 'pr-main' },
              h('b', null, r.c ? r.c.name : 'Empresa'),
              h('small', null, `${fmtDM(r.from)} a ${fmtDM(r.to)} · ${r.n} dia${r.n > 1 ? 's' : ''} · ${r.pay ? 'recebe ' + fmtDM(r.pay) : 'data a definir'}${r.paid ? ' · recebido ✓' : ''}`)),
            h('b', { class: 'num' }, money(r.tot)))));
      }
    }
    wrap.append(card, stats, extra, periodsCard, tool);
    return wrap;
  }

  function openMonthPicker(year) {
    let y = year;
    const body = h('div', { class: 'stack' });
    const draw = () => {
      body.replaceChildren(
        h('div', { class: 'row between' },
          h('button', { class: 'icon-btn', 'aria-label': 'Ano anterior', onclick: () => { y--; draw(); } }, icon('left')),
          h('b', { style: 'font-size:17px' }, String(y)),
          h('button', { class: 'icon-btn', 'aria-label': 'Próximo ano', onclick: () => { y++; draw(); } }, icon('right'))),
        h('div', { class: 'monthgrid' }, MONTHS.map((nm, i) => {
          const tot = S.entries.filter(e => e.date.startsWith(`${y}-${pad(i + 1)}`)).reduce((sum, e) => sum + entryTotal(e), 0);
          const cur = ui.cal && ui.cal.y === y && ui.cal.m === i + 1;
          return h('button', { class: 'monthcell' + (cur ? ' sel' : ''), type: 'button',
            onclick: () => { ui.cal = { y, m: i + 1 }; closeSheet(true); render(); } },
            h('b', null, cap(nm.slice(0, 3))),
            h('span', { class: 'num' }, tot ? money(tot) : '—'));
        })));
    };
    draw();
    openSheet('Escolher mês', body);
  }

  function onDay(s) {
    if (ui.offMode) { if (toggleOff(s)) render(); return; }
    openDay(s);
  }
  function afterEntryChange(date) {
    render();
    if (ui.tab === 'cal' && (entriesOn(date).length || S.offs[date])) openDay(date); else closeSheet(true);
  }
  function openEntry(entry, date) {
    if (!entry && !activeCompanies().length) { toast('Cadastre uma empresa primeiro'); return; }
    let cid = comp(ui.lastCompany) && !comp(ui.lastCompany).archived ? ui.lastCompany : (activeCompanies()[0] || {}).id;
    if (!entry) { const used = new Set(entriesOn(date).map(e => e.companyId)); const free = activeCompanies().find(c => !used.has(c.id)); if (free) cid = free.id; }
    const d = entry ? draftFromEntry(entry) : newDraft(cid, date);
    if (!entry) { d.dateTouched = true; }
    const body = entryForm(d, {
      saveLabel: entry ? 'Salvar alterações' : 'Salvar',
      onSave: dd => { if (saveDraft(dd)) afterEntryChange(dd.date); },
      onDelete: entry ? () => { const snap = snapshot(); S.entries = S.entries.filter(e => e.id !== entry.id); save(); toast('Lançamento excluído', { undo: snap }); afterEntryChange(entry.date); } : null,
      onOff: entry ? null : () => { if (toggleOff(date)) { toast(S.offs[date] ? 'Folga marcada' : 'Folga desmarcada'); closeSheet(); } },
      offLabel: () => S.offs[date] ? 'Desmarcar folga' : 'Folga'
    });
    openSheet(entry ? 'Editar lançamento' : fmtLong(date), body);
  }
  function openDay(s) {
    const es = entriesOn(s);
    if (!es.length && !S.offs[s]) return openEntry(null, s);
    const hm = C.holidays(C.parse(s).y, S.settings);
    const body = h('div', { class: 'stack' });
    if (hm[s]) body.append(h('span', { class: 'pill bad', style: 'align-self:flex-start' }, `Feriado · ${hm[s]}`));
    if (S.offs[s]) body.append(h('div', { class: 'card' }, h('b', null, 'Dia de folga'), h('div', { class: 'row', style: 'margin-top:12px;gap:10px' },
      h('button', { class: 'btn', style: 'flex:1', onclick: () => { toggleOff(s); closeSheet(); } }, 'Remover folga'),
      h('button', { class: 'btn pri', style: 'flex:1', onclick: () => openEntry(null, s) }, 'Lançar dia'))));
    if (es.length) {
      const tot = es.reduce((a, e) => a + entryTotal(e), 0), mins = sumMins(es);
      const gs = groups();
      const ln = (label, val, neg) => h('div', { class: 'row between sm' }, h('span', { class: 'mut' }, label), h('span', { class: 'num', style: neg ? 'color:var(--bad)' : null }, neg ? `− ${money(Math.abs(val))}` : money(val)));
      es.forEach(e => {
        const c = comp(e.companyId), g = gs.find(x => x.entries && x.entries.some(y => y.id === e.id));
        const mn = entryMins(e);
        body.append(h('div', { class: 'card stack', style: 'gap:8px' },
          h('div', { class: 'dhead', style: `--c:${c ? c.color : '#999'}` }, h('div', { class: 'row' }, mono(c ? c.name : '—', c ? c.color : '#999', 'md'), h('b', { style: 'font-size:17px' }, c ? c.name : '—')), h('b', { class: 'num', style: 'font-size:19px' }, money(entryTotal(e)))),
          h('div', { class: 'stack', style: 'gap:4px' },
            ln('Diária', e.base || 0),
            (e.lines || []).map(l => { const v = C.lineAmount ? C.lineAmount(l) : 0; const q = l.kind === 'unit' ? ` · ${l.qty || 0} × ${money(l.value || 0)}` : ''; return ln(`${l.name}${q}`, v, l.kind === 'discount'); }),
            e.avulso ? ln('Avulso', e.avulso) : null),
          (timeLabel(e) || mn != null) ? h('div', { class: 'sm mut' }, [timeLabel(e), mn != null ? C.fmtHours(mn) + ' trabalhadas' : ''].filter(Boolean).join(' · ')) : null,
          e.note ? h('div', { class: 'sm mut' }, `Obs.: ${e.note}`) : null,
          h('div', { class: 'row between' }, h('span', { class: 'sm mut' }, `Pagamento ${fmtShort(e.payDate)}`), statusPill(g)),
          h('button', { class: 'btn block', onclick: () => openEntry(e, s) }, icon('pen'), 'Editar')));
      });
      if (es.length > 1) body.append(h('div', { class: 'row between', style: 'padding:2px 4px' }, h('b', null, `Total do dia (${es.length} empresas)`, mins ? ` · ${C.fmtHours(mins)}` : ''), h('b', { class: 'num', style: 'font-size:18px' }, money(tot))));
      body.append(h('button', { class: 'btn pri block', onclick: () => openEntry(null, s) }, icon('plus'), 'Lançar outra empresa neste dia'));
    }
    openSheet(fmtLong(s), body);
  }

  /* ---------- PAGAMENTOS ---------- */
  function viewPay() {
    const wrap = h('div', { class: 'view' });
    const gs = groups();
    const t = todayStr(), tp = C.parse(t), mk = `${tp.y}-${pad(tp.m)}`;
    const cashG = gs.filter(g => !g.ben), benG = gs.filter(g => g.ben);
    const receivedMonth = cashG.filter(g => g.status === 'recebido' && monthKey(paidDay(g)) === mk).reduce((s, g) => s + receivedOf(g), 0);
    const toReceive = cashG.filter(g => g.status !== 'recebido');
    const rec = toReceive.reduce((s, g) => s + g.total, 0);
    const conf = toReceive.filter(g => g.status === 'confirmar').reduce((s, g) => s + g.total, 0);
    const benRecMonth = benG.filter(g => g.status === 'recebido' && monthKey(paidDay(g)) === mk).reduce((s, g) => s + receivedOf(g), 0);
    const benPend = benG.filter(g => g.status !== 'recebido').reduce((s, g) => s + g.total, 0);
    wrap.append(h('h1', null, 'Pagamentos'));
    wrap.append(h('section', { class: 'card stack' }, h('div', { class: 'grid2' },
      h('div', null, h('div', { class: 'xs b mut' }, `RECEBIDO EM ${MON3[tp.m - 1].toUpperCase()}`), h('div', { class: 'num b', style: 'font-size:22px;color:var(--ok)' }, money(receivedMonth))),
      h('div', null, h('div', { class: 'xs b mut' }, 'A RECEBER'), h('div', { class: 'num b', style: 'font-size:22px' }, money(rec)), conf ? h('div', { class: 'xs', style: 'color:var(--warn);font-weight:700' }, `${money(conf)} a confirmar`) : null)),
      benG.length ? h('div', { class: 'row between sm mut', style: 'border-top:1px solid var(--line);padding-top:10px' }, h('span', null, 'Benefícios (fora dos totais)'), h('span', null, `${money(benRecMonth)} recebido · `, h('b', { class: 'num', style: 'color:var(--ink)' }, money(benPend)), ' a receber')) : null,
      (() => {
        const future = toReceive.filter(g => g.status === 'agendado').sort((a, b) => a.payDate < b.payDate ? -1 : 1);
        const in7 = future.filter(g => g.payDate <= C.addDays(t, 7)).reduce((sum, g) => sum + g.total, 0);
        if (!future.length) return null;
        const nx = future[0], nc = anyComp(nx.companyId);
        return h('div', { class: 'row between sm', style: 'border-top:1px solid var(--line);padding-top:10px' },
          h('span', { class: 'mut' }, `Próximo: ${fmtShort(nx.payDate)}${nc ? ' · ' + nc.name : ''}`),
          h('b', { class: 'num' }, money(nx.total)),
          in7 > nx.total ? h('span', { class: 'mut' }, `· ${money(in7)} em 7 dias`) : null);
      })()));
    const tabs = [['next', 'Próximos'], ['hist', 'Histórico'], ['hours', 'Horas'], ['cmp', 'Comparar']];
    wrap.append(h('div', { class: 'seg', role: 'tablist' }, tabs.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(ui.payTab === k), onclick: () => { ui.payTab = k; ui.selMode = false; ui.sel.clear(); render(); } }, l))));
    if (ui.payTab === 'next' || ui.payTab === 'hist') {
      const base = ui.payTab === 'next'
        ? gs.filter(g => g.status !== 'recebido').sort((a, b) => (a.status === 'confirmar' ? 0 : 1) - (b.status === 'confirmar' ? 0 : 1) || (a.payDate < b.payDate ? -1 : 1))
        : gs.filter(g => g.status === 'recebido').sort((a, b) => paidDay(a) < paidDay(b) ? 1 : -1);
      // filtro por empresa (só aparece se houver mais de uma na lista)
      const cos = [...new Map(base.map(g => [g.companyId, anyComp(g.companyId)]).filter(([, c]) => c)).entries()];
      if (ui.payFilter && !cos.some(([id]) => id === ui.payFilter)) ui.payFilter = null;
      if (cos.length > 1) {
        // só as empresas, numa linha só (rola de lado se forem muitas);
        // tocar na selecionada de novo limpa o filtro e volta a mostrar todas
        const chip = (id, label, color) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(ui.payFilter === id),
          'aria-label': ui.payFilter === id ? `${label} selecionada. Toque de novo para mostrar todas` : `Mostrar só ${label}`,
          onclick: () => { ui.payFilter = ui.payFilter === id ? null : id; ui.selMode = false; ui.sel.clear(); render(); } },
          h('i', { style: `background:${color}` }), h('span', { class: 'cn' }, label));
        wrap.append(h('div', { class: 'chips payfilter' + (cos.length > 4 ? ' scroll' : ' fit'), role: 'group', 'aria-label': 'Filtrar por empresa' },
          cos.map(([id, c]) => chip(id, c.name, c.color))));
      }
      const list = ui.payFilter ? base.filter(g => g.companyId === ui.payFilter) : base;
      { const sb = selBar(list); if (sb) wrap.append(sb); }
      if (!list.length) {
        wrap.append(ui.payTab === 'next'
          ? h('div', { class: 'card empty' }, h('b', null, 'Nada a receber'), 'Quando você lançar um dia, o pagamento aparece aqui.')
          : h('div', { class: 'card empty' }, h('b', null, 'Sem histórico ainda'), 'Pagamentos confirmados ficam guardados aqui.'));
      } else if (ui.payTab === 'next') {
        // agrupado por urgência, com subtotal de cada grupo
        const week = C.addDays(t, 7);
        const groupsDef = [
          ['A confirmar', list.filter(g => g.status === 'confirmar')],
          ['Nos próximos 7 dias', list.filter(g => g.status === 'agendado' && g.payDate <= week)],
          ['Depois', list.filter(g => g.status === 'agendado' && g.payDate > week)]
        ].filter(([, gs2]) => gs2.length);
        groupsDef.forEach(([label, gs2]) => {
          wrap.append(h('div', { class: 'paygroup' },
            h('div', { class: 'row between paygroup-head' }, h('b', null, label),
              h('span', { class: 'num b mut' }, money(gs2.reduce((sum, g) => sum + g.total, 0)))),
            h('div', { class: 'stack' }, gs2.map(g => payCard(g)))));
        });
      } else {
        // histórico agrupado por mês do recebimento; meses antigos recolhidos
        const byMonth = new Map();
        list.forEach(g => { const k = monthKey(paidDay(g)); if (!byMonth.has(k)) byMonth.set(k, []); byMonth.get(k).push(g); });
        [...byMonth.entries()].forEach(([k, gs2], idx) => {
          const [yy, mm] = k.split('-').map(Number);
          const subtotal = gs2.reduce((sum, g) => sum + receivedOf(g), 0);
          const head = h('div', { class: 'row between paygroup-head' },
            h('b', null, `${cap(MONTHS[mm - 1])} ${yy}`),
            h('span', { class: 'num b mut' }, money(subtotal)));
          if (idx === 0) wrap.append(h('div', { class: 'paygroup' }, head, h('div', { class: 'stack' }, gs2.map(g => payCard(g)))));
          else wrap.append(h('details', { class: 'paygroup histmonth' },
            h('summary', null, head),
            h('div', { class: 'stack', style: 'margin-top:10px' }, gs2.map(g => payCard(g)))));
        });
      }
      { const st = selTotal(list); if (st) wrap.append(st); }
    } else if (ui.payTab === 'hours') wrap.append(hoursView());
    else wrap.append(compareView());
    return wrap;
  }
  function hoursView() {
    const box = h('div', { class: 'stack' });
    const withH = S.entries.filter(e => entryMins(e) != null);
    if (!withH.length) {
      box.append(h('div', { class: 'card empty' }, h('b', null, 'Sem horas registradas'), 'Defina o horário de trabalho no cadastro da empresa e ele entra sozinho em cada lançamento. Dá para ajustar o horário de um dia em “Mais opções”.'));
      return box;
    }
    const months = [...new Set(withH.map(e => monthKey(e.date)))].sort().reverse();
    const shown = months.slice(0, ui.hoursMonths);
    shown.forEach(mk => {
      const es = withH.filter(e => monthKey(e.date) === mk);
      const [yy, mm] = mk.split('-').map(Number);
      const dates = [...new Set(es.map(e => e.date))].sort().reverse();
      const byC = S.companies.map(c => ({ c, m: sumMins(es.filter(e => e.companyId === c.id)) })).filter(x => x.m > 0);
      const tm = byC.reduce((a, x) => a + x.m, 0) || 1;
      const dayList = [...new Set(es.map(e => e.date))].sort(), maxD = Math.max(1, ...dayList.map(d => sumMins(es.filter(e => e.date === d))));
      const chart = h('div', { class: 'hchart' },
        h('div', { class: 'vbars', 'aria-hidden': 'true' }, dayList.map(d => h('div', { class: 'vcol', title: `${fmtShort(d)} · ${C.fmtHours(sumMins(es.filter(e => e.date === d)))}` },
          byC.map(x => { const mm2 = sumMins(es.filter(e => e.date === d && e.companyId === x.c.id)); return mm2 ? h('i', { style: `height:${Math.max(3, mm2 / maxD * 100)}%;background:${x.c.color}` }) : null; })))),
        h('div', { class: 'stackbar' }, byC.map(x => h('span', { style: `width:${x.m / tm * 100}%;background:${x.c.color}` }))),
        h('div', { class: 'legend-row' }, byC.map(x => h('span', null, h('i', { style: `background:${x.c.color}` }), `${x.c.name} · ${C.fmtHours(x.m)}`))));
      box.append(h('section', { class: 'card stack' },
        h('div', { class: 'row between' }, h('h2', null, `${cap(MONTHS[mm - 1])} ${yy}`), h('span', { class: 'pill pri' }, `${C.fmtHours(sumMins(es))} · ${dates.length} dia${dates.length > 1 ? 's' : ''}`)),
        chart,
        dates.map(date => {
          const de = es.filter(e => e.date === date);
          return h('div', { style: 'display:flex;flex-direction:column' },
            h('div', { class: 'row between', style: 'padding-top:6px' }, h('b', null, fmtShort(date)), h('b', { class: 'num', style: 'font-size:17px' }, C.fmtHours(sumMins(de)))),
            de.map(e => { const c = comp(e.companyId); return h('button', { class: 'item', style: 'min-height:48px', onclick: () => openEntry(e, e.date) },
              h('span', { class: 'dot', style: `background:${c ? c.color : '#999'}` }),
              h('span', { class: 'grow' }, h('b', null, c ? c.name : '—'), h('span', { class: 'sm mut' }, timeLabel(e))),
              h('span', { class: 'num b' }, C.fmtHours(entryMins(e)))); }));
        })));
    });
    if (months.length > shown.length) box.append(h('button', { class: 'btn block', onclick: () => { ui.hoursMonths += 2; render(); } }, 'Ver meses anteriores'));
    return box;
  }
  /* Somar pagamentos escolhidos: botão "Somar" liga o modo de seleção; a barra fixa mostra a soma */
  function selBar(list) {
    if (!list.length || ui.selMode) return null;
    return h('div', { class: 'xs mut', style: 'padding:0 4px' }, 'Dica: segure um pagamento para somar vários.');
  }
  function exitSel() { ui.selMode = false; ui.sel.clear(); render(); }
  function togglePick(key) { if (ui.sel.has(key)) ui.sel.delete(key); else ui.sel.add(key); if (!ui.sel.size) ui.selMode = false; render(); }
  /* toque longo em um cartão liga a seleção e já marca esse cartão */
  function longPress(el, key) {
    let t = null, x0 = 0, y0 = 0;
    const stop = () => { clearTimeout(t); t = null; };
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      x0 = e.clientX; y0 = e.clientY; stop();
      t = setTimeout(() => {
        t = null; ui.justLong = Date.now();
        if (navigator.vibrate) try { navigator.vibrate(18); } catch (_) { /* ok */ }
        if (!ui.selMode) { ui.selMode = true; ui.sel.clear(); ui.sel.add(key); } else togglePick(key);
        render();
      }, 450);
    });
    el.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) stop(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => el.addEventListener(n, stop));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  function selTotal(list) {
    if (!ui.selMode) return null;
    const keys = new Set(list.map(g => g.key)); [...ui.sel].forEach(k => { if (!keys.has(k)) ui.sel.delete(k); });
    const chosen = list.filter(g => ui.sel.has(g.key)), tot = chosen.reduce((a, g) => a + (g.status === 'recebido' ? receivedOf(g) : g.total), 0);
    const all = list.every(g => ui.sel.has(g.key));
    return h('div', { class: 'selbar', role: 'status', 'aria-live': 'polite' },
      h('div', { class: 'grow' }, h('div', { class: 'xs b', style: 'opacity:.85' }, `${chosen.length} selecionado${chosen.length === 1 ? '' : 's'}`), h('div', { class: 'num b', style: 'font-size:20px;line-height:1.1' }, money(tot))),
      h('button', { class: 'btn sm', onclick: () => { if (all) ui.sel.clear(); else list.forEach(g => ui.sel.add(g.key)); if (!ui.sel.size) ui.selMode = false; render(); } }, all ? 'Nenhum' : 'Todos'),
      h('button', { class: 'btn sm', 'aria-label': 'Sair da seleção', style: 'min-width:44px;padding:0', onclick: exitSel }, '✕'));
  }
  /* texto curto de quanto falta para a data do pagamento */
  function whenLabel(g) {
    if (g.status === 'recebido') return { t: 'Recebido', k: 'ok' };
    const a = C.parse(todayStr()), b = C.parse(g.payDate);
    const n = Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 864e5);
    if (g.status === 'confirmar') return { t: g.changed ? 'Valor mudou' : (n === 0 ? 'Hoje · confirme' : n < 0 ? `Venceu há ${-n} dia${n === -1 ? '' : 's'}` : 'Confirmar'), k: 'warn' };
    return { t: n === 1 ? 'Amanhã' : `Em ${n} dias`, k: '' };
  }
  function inMapaKeys() {
    try {
      const raw = localStorage.getItem('mapa-dividas-v1'); if (!raw) return new Set();
      const m = JSON.parse(raw);
      return new Set((m.tx || []).filter(t => t.dv && t.dv.startsWith('diarias:')).map(t => t.dv.slice(8)));
    } catch (e) { return new Set(); }
  }
  function payCard(g) {
    const c = anyComp(g.companyId) || { name: '—', color: '#999' };
    const days = g.entries.length, w = whenLabel(g);
    const picked = ui.selMode && ui.sel.has(g.key);
    const card = h('div', { class: 'pay pay2' + (picked ? ' picked' : '') + (g.status === 'recebido' ? ' done' : ''), style: `--c:${c.color}` },
      ui.selMode ? h('span', { class: 'chk', 'aria-hidden': 'true' }, picked ? icon('check') : null) : null,
      h('div', { class: 'mid' },
        h('button', { role: ui.selMode ? 'checkbox' : null, 'aria-checked': ui.selMode ? String(picked) : null, class: 'pbtn', onclick: () => { if (Date.now() - (ui.justLong || 0) < 350) return; if (ui.selMode) togglePick(g.key); else if (g.clt) openCltPayDetail(g); else openPayDetail(g.key); } },
          h('span', { class: 'mono', 'aria-hidden': 'true' }, g.ben ? '★' : initials(c.name)),
          h('span', { class: 'pinfo' },
            h('b', { class: 'pname' }, c.name),
            h('span', { class: 'sm mut' }, g.clt ? `${g.ben ? 'Benefício · ' : ''}${g.label} · ${fmtDM(g.payDate)}` : `${fmtShort(g.payDate)} · ${days} dia${days > 1 ? 's' : ''}`),
            !g.clt && inMapaKeys().has(g.key) ? h('span', { class: 'pill ok', style: 'align-self:flex-start' }, '✓ no Mapa das Dívidas') : null,
            g.status === 'recebido' && receivedOf(g) !== g.total
              ? h('span', { class: 'xs b', style: `color:${receivedOf(g) < g.total ? 'var(--warn)' : 'var(--ok)'}` },
                  receivedOf(g) < g.total ? `faltou ${money(g.total - receivedOf(g))} de ${money(g.total)}` : `sobrou ${money(receivedOf(g) - g.total)} sobre ${money(g.total)}`)
              : null),
          h('span', { class: 'pright' },
            h('span', { class: 'amt num' }, money(g.status === 'recebido' ? receivedOf(g) : g.total)),
            h('span', { class: 'wh ' + w.k }, h('i'), w.t))),
        g.status === 'confirmar' && !ui.selMode ? h('div', { class: 'go' }, h('button', { class: 'btn ok block', onclick: () => confirmGroup(g) }, icon('check'), g.ben ? 'Foi creditado' : 'Caiu na conta')) : null));
    longPress(card, g.key);
    return card;
  }
  /* marca como recebido (valor real pode ser parcial/a menor); se pagou antes da data, guarda o dia */
  function markPaid(g, amount) {
    S.confirmed[g.key] = g.total;
    S.received = S.received || {};
    S.received[g.key] = amount == null ? g.total : amount;
    S.paidOn = S.paidOn || {};
    if (g.payDate > todayStr()) S.paidOn[g.key] = todayStr(); else delete S.paidOn[g.key];
  }
  function unmarkPaid(g) { delete S.confirmed[g.key]; if (S.received) delete S.received[g.key]; if (S.paidOn) delete S.paidOn[g.key]; }
  const receivedOf = g => (S.received && S.received[g.key] != null) ? S.received[g.key] : g.total;
  const paidDay = g => (S.paidOn && S.paidOn[g.key]) || g.payDate;
  function payActions(g) {
    if (g.status === 'recebido') {
      const rec = receivedOf(g), diff = rec - g.total;
      return h('div', { class: 'stack' },
        h('div', { class: 'sm mut' }, `Recebido: ${money(rec)}${diff ? (diff < 0 ? ` · faltou ${money(-diff)} do esperado (${money(g.total)})` : ` · sobrou ${money(diff)} sobre o esperado (${money(g.total)})`) : ''}`),
        S.paidOn && S.paidOn[g.key] ? h('div', { class: 'sm mut' }, `Recebido antes da data, em ${fmtLong(S.paidOn[g.key])}.`) : null,
        h('button', { class: 'btn block', onclick: () => { unmarkPaid(g); save(); toast('Confirmação desfeita'); closeSheet(); } }, 'Desfazer confirmação'));
    }
    const early = g.status === 'agendado';
    let amount = g.total;
    return h('div', { class: 'stack' },
      early ? h('div', { class: 'xs mut' }, 'A empresa pagou antes da data? Marque como recebido: o pagamento sai de "A receber" e vai para o histórico.') : null,
      h('div', { class: 'field' }, h('span', null, 'Recebi quanto (ajuste se veio a menor)'), moneyInput(g.total, v => { amount = v == null ? 0 : v; }, { label: 'Valor recebido' })),
      h('button', { class: 'btn ok block', onclick: () => { const snap = snapshot(); markPaid(g, amount); save(); toast(g.ben ? 'Benefício confirmado' : 'Pagamento confirmado', { undo: snap }); closeSheet(); } }, icon('check'), g.ben ? 'Foi creditado' : (early ? 'Já recebi (antes da data)' : 'Caiu na conta')));
  }
  function confirmGroup(g) { const snap = snapshot(); markPaid(g); save(); toast(g.ben ? 'Benefício confirmado' : 'Pagamento confirmado', { undo: snap }); render(); }

  /* compartilhar a conferência do pagamento (texto pronto p/ WhatsApp etc.) */
  async function shareOrCopy(text, title) {
    if (navigator.share) {
      try { await navigator.share({ title, text }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); toast('Conferência copiada'); return; } catch (_) { /* tenta o plano B */ }
    const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text;
    document.body.append(ta); ta.select();
    try { document.execCommand('copy'); toast('Conferência copiada'); } catch (_) { toast('Não consegui copiar neste navegador'); }
    ta.remove();
  }
  function sharePaymentText(g) {
    const c = anyComp(g.companyId) || { name: '—' };
    const lines = [`Conferência de pagamento — ${c.name}`];
    if (g.clt) {
      lines.push(g.label || 'Pagamento CLT');
    } else {
      const es = [...g.entries].sort((a, b) => a.date < b.date ? -1 : 1);
      if (es.length) lines.push(`Período: ${fmtDM(es[0].date)} a ${fmtDM(es[es.length - 1].date)} (${es.length} dia${es.length > 1 ? 's' : ''})`);
      es.forEach(e => {
        const parts = [`${fmtDM(e.date)} (${DOW[C.dow(e.date)]}) — ${money(entryTotal(e))}`];
        (e.lines || []).forEach(l => parts.push(`  ${l.kind === 'discount' ? '−' : '+'} ${l.name}${l.kind === 'unit' ? ` (${l.qty} × ${money(l.value)})` : ''}: ${money(Math.abs(C.lineAmount(l)))}`));
        if (e.avulso) parts.push(`  ${e.avulso < 0 ? '−' : '+'} avulso: ${money(Math.abs(e.avulso))}`);
        lines.push(...parts);
      });
      const comp_ = C.composition(g.entries);
      lines.push(`Diárias: ${money(comp_.base)}`);
      comp_.extras.forEach(x => lines.push(`${x.name}: ${money(x.total)}`));
      comp_.discounts.forEach(x => lines.push(`${x.name}: − ${money(Math.abs(x.total))}`));
      if (comp_.avulso) lines.push(`Avulsos: ${money(comp_.avulso)}`);
    }
    lines.push(`Total esperado: ${money(g.total)}`);
    lines.push(`Data do pagamento: ${fmtDM(g.payDate)}/${g.payDate.slice(0, 4)}`);
    if (g.status === 'recebido') {
      const rec = receivedOf(g);
      lines.push(`Recebido: ${money(rec)}${rec !== g.total ? (rec < g.total ? ` (faltou ${money(g.total - rec)})` : ` (sobrou ${money(rec - g.total)})`) : ''}`);
    }
    return lines.join('\n');
  }
  const shareBtn = g => h('button', { class: 'btn block', onclick: () => shareOrCopy(sharePaymentText(g), 'Conferência de pagamento') }, icon('share'), 'Compartilhar conferência');

  function openPayDetail(key) {
    const g = groups().find(x => x.key === key); if (!g) { closeSheet(); return; }
    if (g.clt) return openCltPayDetail(g);
    const c = comp(g.companyId) || { name: '—', color: '#999' };
    const comp_ = C.composition(g.entries);
    const rows = [];
    rows.push(h('tr', null, h('td', null, `Diárias (${comp_.days})`), h('td', { class: 'num' }, money(comp_.base))));
    comp_.extras.forEach(x => rows.push(h('tr', null, h('td', null, x.kind === 'unit' ? `${x.name} (${x.qty} un.)` : `${x.name}${x.count > 1 ? ` (${x.count}×)` : ''}`), h('td', { class: 'num' }, money(x.total)))));
    if (comp_.avulso) rows.push(h('tr', null, h('td', null, 'Valores avulsos'), h('td', { class: 'num' }, money(comp_.avulso))));
    comp_.discounts.forEach(x => rows.push(h('tr', null, h('td', null, `${x.name}${x.count > 1 ? ` (${x.count}×)` : ''}`), h('td', { class: 'num neg' }, money(x.total)))));
    rows.push(h('tr', { class: 'tot' }, h('td', null, 'Total'), h('td', { class: 'num' }, money(comp_.total))));
    const body = h('div', { class: 'stack' },
      dhead(c.name, c.color, h('span', { class: 'pill ' + (g.status === 'recebido' ? 'ok' : g.status === 'confirmar' ? 'warn' : '') }, g.status === 'recebido' ? 'Recebido' : g.status === 'confirmar' ? 'A confirmar' : 'Agendado')),
      h('div', { class: 'sm mut' }, `Pagamento em ${fmtLong(g.payDate)}`),
      payActions(g),
      shareBtn(g),
      h('div', { class: 'card' }, h('table', { class: 'comp' }, h('tbody', null, rows))),
      h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:6px' }, 'Dias deste pagamento'), g.entries.map(e => h('button', { class: 'item', onclick: () => openEntry(e, e.date) }, h('span', { class: 'grow' }, h('b', null, fmtShort(e.date)), (timeLabel(e) || e.note) ? h('span', { class: 'sm mut' }, [timeLabel(e) ? `${timeLabel(e)} · ${C.fmtHours(entryMins(e))}` : '', e.note].filter(Boolean).join(' · ')) : null), h('b', { class: 'num' }, money(entryTotal(e))), icon('pen')))));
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
      const mins = sumMins(es);
      return { c, total, days, mins, avg: days ? Math.round(total / days) : 0 };
    }).filter(r => r.days > 0).sort((a, b) => b.total - a.total);
    const max = Math.max(1, ...rows.map(r => r.total));
    const box = h('div', { class: 'stack' });
    box.append(h('div', { class: 'seg' }, ranges.map(([k, l]) => h('button', { 'aria-selected': String(ui.cmp === k), onclick: () => { ui.cmp = k; render(); } }, l))));
    const cur = curYm();
    const cltRows = jobs().map(j => {
      let ms = [];
      if (ui.cmp === 'month') ms = [cur]; else if (ui.cmp === 'prev') ms = [C.addMonth(cur, -1)]; else for (let ym = j.trackFrom || cur; ym <= cur; ym = C.addMonth(ym, 1)) ms.push(ym);
      ms = ms.filter(ym => !j.trackFrom || ym >= j.trackFrom);
      const ps = ms.map(ym => payrollOf(j, ym));
      const benMonth = (j.benefits || []).filter(b => b.name && b.value > 0).reduce((a, b) => a + b.value, 0);
      return { j, months: ms.length, ben: benMonth * ms.length, net: ps.reduce((a, p) => a + p.net, 0), gross: ps.reduce((a, p) => a + p.gross, 0), ded: ps.reduce((a, p) => a + p.totalDed, 0), days: ps.reduce((a, p) => a + p.businessDays, 0) };
    }).filter(r => r.months > 0);
    const dTot = rows.reduce((a, r) => a + r.total, 0), cTot = cltRows.reduce((a, r) => a + r.net, 0);
    if (cltRows.length) box.append(h('section', { class: 'card stats' },
      h('div', null, h('b', { class: 'num' }, money(dTot)), h('span', null, 'Diárias')),
      h('div', null, h('b', { class: 'num' }, money(cTot)), h('span', null, 'CLT (líquido)')),
      h('div', null, h('b', { class: 'num', style: 'color:var(--ok)' }, money(dTot + cTot)), h('span', null, 'Total'))));
    if (!rows.length && !cltRows.length) { box.append(h('div', { class: 'card empty' }, h('b', null, 'Sem dados no período'), 'Lance alguns dias para comparar as empresas.')); return box; }
    if (rows.length > 1) box.append(h('section', { class: 'card stack' }, h('b', null, 'Participação no total'),
      h('div', { class: 'stackbar tall' }, rows.map(r => h('span', { style: `width:${r.total / (dTot || 1) * 100}%;background:${r.c.color}` }))),
      h('div', { class: 'legend-row' }, rows.map(r => h('span', null, h('i', { style: `background:${r.c.color}` }), `${r.c.name} ${Math.round(r.total / (dTot || 1) * 100)}%`)))));
    if (rows.length) box.append(h('div', { class: 'card stack' }, rows.map(r => h('div', { class: 'stack', style: 'gap:8px' },
      h('div', { class: 'row between' }, h('div', { class: 'row' }, h('span', { class: 'dot', style: `background:${r.c.color}` }), h('b', null, r.c.name)), h('b', { class: 'num', style: 'font-size:18px' }, money(r.total))),
      h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${Math.max(3, r.total / max * 100)}%;background:${r.c.color}` })),
      h('div', { class: 'row between sm mut' }, h('span', null, `${r.days} dia${r.days > 1 ? 's' : ''}`), h('span', null, `Média por dia: `, h('b', { class: 'num', style: 'color:var(--ink)' }, money(r.avg)))),
      r.mins ? h('div', { class: 'row between sm mut' }, h('span', null, `${C.fmtHours(r.mins)} trabalhadas`), h('span', null, 'Por hora: ', h('b', { class: 'num', style: 'color:var(--ink)' }, money(Math.round(r.total / (r.mins / 60)))))) : null,
      (r.c.goal && ui.cmp !== 'all') ? h('div', { class: 'xs mut' }, `Meta ${money(r.c.goal)} · ${Math.round(r.total / r.c.goal * 100)}%`) : null))));
    if (cltRows.length) box.append(h('div', { class: 'card stack' }, h('h3', null, 'CLT · líquido dos holerites'), cltRows.map(r => h('div', { class: 'stack', style: 'gap:8px' },
      h('div', { class: 'row between' }, h('div', { class: 'row' }, h('span', { class: 'dot', style: `background:${r.j.color}` }), h('b', null, r.j.name)), h('b', { class: 'num', style: 'font-size:18px' }, money(r.net))),
      h('div', { class: 'row between sm mut' }, h('span', null, `Bruto ${money(r.gross)}`), h('span', null, `Descontos ${money(r.ded)}`)),
      h('div', { class: 'row between sm mut' }, h('span', null, `${r.days} dias úteis`), h('span', null, 'Média por dia útil: ', h('b', { class: 'num', style: 'color:var(--ink)' }, money(r.days ? Math.round(r.net / r.days) : 0)))),
      r.ben ? h('div', { class: 'row between sm mut' }, h('span', null, 'Benefícios (fora do líquido)'), h('b', { class: 'num', style: 'color:var(--ink)' }, money(r.ben))) : null))));
    return box;
  }

  /* ---------- EMPRESAS ---------- */
  function viewBiz() {
    const wrap = h('div', { class: 'view' });
    wrap.append(h('h1', null, 'Empresas e ajustes'));
    const list = h('section', { class: 'card' });
    if (!activeCompanies().length) list.append(h('div', { class: 'empty', style: 'padding:12px' }, h('b', null, archivedCompanies().length ? 'Nenhuma empresa ativa' : 'Nenhuma empresa ainda'), archivedCompanies().length ? 'As arquivadas ficam guardadas abaixo, com todo o histórico.' : 'Cadastre para começar a lançar.'));
    const rows = h('div', { class: 'sortlist' });
    activeCompanies().forEach(c => rows.append(h('button', { class: 'item bizcard', 'data-id': c.id, style: `--c:${c.color}`, onclick: () => openCompany(c) },
      mono(c.name, c.color, 'md'),
      h('span', { class: 'grow' }, h('b', { class: 'pname' }, c.name),
        h('span', { class: 'chips2' },
          h('span', { class: 'mini' }, `${money(c.rates.wk || 0)} / dia`),
          h('span', { class: 'mini' }, payShort(c.pay) + adjustSuffix(c.pay)),
          c.sched && c.sched.start && c.sched.end ? h('span', { class: 'mini' }, `${c.sched.start}–${c.sched.end}`) : null)), icon('right'))));
    if (activeCompanies().length) { sortable(rows, reorderCompanies); list.append(rows); if (activeCompanies().length > 1) list.append(h('div', { class: 'xs mut', style: 'padding:8px 4px 0' }, 'Segure e arraste uma empresa para mudar a ordem.')); }
    list.append(h('button', { class: 'btn block', style: 'margin-top:10px', onclick: () => openCompany(null) }, icon('plus'), 'Nova empresa'));
    if (archivedCompanies().length) {
      const det = h('details', { class: 'archived-box' },
        h('summary', null, `Empresas arquivadas (${archivedCompanies().length})`),
        h('div', { class: 'xs mut', style: 'padding:6px 2px' }, 'Fora da lista de lançamento, mas com todo o histórico preservado no calendário, nos pagamentos e nos totais.'));
      archivedCompanies().forEach(c => {
        const n = S.entries.filter(e => e.companyId === c.id).length;
        det.append(h('div', { class: 'item bizcard archived', style: `--c:${c.color}` },
          mono(c.name, c.color, 'md'),
          h('span', { class: 'grow' }, h('b', { class: 'pname' }, c.name),
            h('span', { class: 'sm mut' }, `${n} lançamento${n === 1 ? '' : 's'} no histórico`)),
          h('button', { class: 'btn', type: 'button', onclick: () => { const snap = snapshot(); c.archived = false; delete c.archivedAt; save(); toast('Empresa restaurada', { undo: snap }); render(); } }, 'Restaurar')));
      });
      list.append(det);
    }
    const goal = S.settings.goal;
    const rowBtn = (title, sub, fn) => h('button', { class: 'item', onclick: fn }, h('span', { class: 'grow' }, h('b', null, title), h('span', { class: 'sm mut' }, sub)), icon('right'));
    const more = h('section', { class: 'card' },
      jobs().length
        ? rowBtn('Emprego CLT', 'Ver holerite, benefícios e 13º', () => { ui.tab = 'clt'; render(); window.scrollTo(0, 0); })
        : rowBtn('Emprego CLT', 'Cadastrar salário, INSS, IRRF e 13º', () => openCltJob(null)),
      rowBtn('Aparência', 'Cor do app e seu nome', openLook),
      rowBtn('Meta do mês', goal ? money(goal) : 'Opcional', openGoal),
      rowBtn('Feriados', 'Nacionais automáticos e extras', openHolidays),
      rowBtn('Importar lançamentos', 'Colar texto como “08/10 190 60”', openImport),
      rowBtn('Backup', 'Exportar ou importar arquivo', openBackup),
      h('a', { class: 'item', href: '../mapa-das-dividas/', style: 'text-decoration:none;color:inherit' },
        h('span', { class: 'grow' }, h('b', null, 'Mapa das Dívidas'), h('span', { class: 'sm mut' }, 'Seus pagamentos daqui aparecem lá para importar como receita')), icon('right')));
    const danger = h('section', { class: 'card stack' }, h('div', { class: 'sm mut' }, 'Apaga empresas, lançamentos, folgas e ajustes deste aparelho.'),
      twoStep('Limpar tudo', 'Sim, apagar tudo de vez', () => { S = C.blank(); ui.draft = null; ui.cal = null; save(); toast('Tudo apagado'); render(); }));
    wrap.append(list, more, danger);
    return wrap;
  }
  function payShort(p) {
    p = p || { type: 'eod' };
    if (p.type === 'weekly') { const wd = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']; return `paga ${wd[p.weekday == null ? 5 : p.weekday]}${p.when === 'same' ? ', mesma sem.' : ''}`; }
    return payLabel(p);
  }
  function payLabel(p) {
    p = p || { type: 'eod' };
    const wd = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
    switch (p.type) {
      case 'eod': return 'paga no dia';
      case 'weekly': return `semanal · ${wd[p.weekday == null ? 5 : p.weekday]}${p.when === 'same' ? ' (mesma semana)' : ''}`;
      case 'biweekly': return `quinzenal · ${p.days == null ? 5 : p.days} d após`;
      case 'monthly': return `mensal · dia ${p.day || 5}`;
      case 'after': return `${p.days || 0} d após ${{ day: 'o dia', week: 'a semana', fortnight: 'a quinzena', month: 'o mês' }[p.period || 'day']}`;
      case 'periods': return (p.periods || []).map(x => `${x.from}–${x.to >= 31 ? 'fim' : x.to} → dia ${x.day}`).join(' · ');
      case 'manual': return 'data manual';
    }
    return '';
  }
  const adjustSuffix = p => p && p.adjust === 'prev' ? ' · antecipa p/ dia útil' : p && p.adjust === 'next' ? ' · próximo dia útil' : '';

  function openCompany(existing) {
    const c = existing ? JSON.parse(JSON.stringify(existing)) : { id: uid(), name: '', color: COLORS[S.companies.length % COLORS.length], rates: { wk: 0, sat: 0, sun: 0, hol: null }, extras: [], pay: { type: 'eod', weekday: 5, days: 5, day: 5, period: 'day' }, goal: 0 };
    c.pay = Object.assign({ weekday: 5, days: 5, day: 5, period: 'day', when: 'next', adjust: 'none' }, c.pay);
    c.sched = Object.assign({ start: '', end: '', brk: 0 }, c.sched);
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
      // horário de trabalho
      const sIn = h('input', { type: 'time', value: c.sched.start, 'aria-label': 'Entrada' });
      const eIn = h('input', { type: 'time', value: c.sched.end, 'aria-label': 'Saída' });
      const bIn = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '600', step: '5', value: String(c.sched.brk || 0), 'aria-label': 'Intervalo em minutos' });
      const hp = h('span', { class: 'pill pri', style: 'align-self:flex-start' });
      const updH = () => { const m = C.workedMinutes(c.sched.start, c.sched.end, c.sched.brk); hp.textContent = m == null ? 'Sem horário definido' : `${C.fmtHours(m)} por dia`; };
      sIn.addEventListener('change', () => { c.sched.start = sIn.value; updH(); });
      eIn.addEventListener('change', () => { c.sched.end = eIn.value; updH(); });
      bIn.addEventListener('input', () => { c.sched.brk = Math.max(0, parseInt(bIn.value, 10) || 0); updH(); });
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Horário de trabalho'),
        h('div', { class: 'grid2' }, field('Entrada', sIn), field('Saída', eIn)),
        field('Intervalo (minutos)', bIn), hp,
        h('div', { class: 'xs mut' }, 'Opcional. Vira o horário padrão de cada lançamento dessa empresa e alimenta o histórico de horas. Dá para ajustar em cada dia.'))); updH();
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
      const typeSel = h('select', { 'aria-label': 'Regra de pagamento' }, [['eod', 'No fim do expediente'], ['weekly', 'Semanal'], ['biweekly', 'Quinzenal'], ['monthly', 'Mensal'], ['periods', 'Períodos com dia fixo'], ['after', 'X dias após o período'], ['manual', 'Data escolhida manualmente']].map(([k, l]) => h('option', { value: k, selected: pay.type === k }, l)));
      typeSel.addEventListener('change', () => { pay.type = typeSel.value; if (pay.type === 'periods' && !pay.periods) pay.periods = C.defaultPeriods(); build(); });
      const num = (key, l, min, max) => { const i = h('input', { type: 'number', inputmode: 'numeric', value: String(pay[key]), min: String(min), max: String(max) }); i.addEventListener('input', () => { const v = parseInt(i.value, 10); pay[key] = isNaN(v) ? 0 : Math.min(max, Math.max(min, v)); prev(); }); return field(l, i); };
      const sub = h('div', { class: 'stack' });
      if (pay.type === 'weekly') {
        const w = h('select', null, ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'].map((n, i) => h('option', { value: i, selected: pay.weekday === i }, n)));
        w.addEventListener('change', () => { pay.weekday = +w.value; prev(); });
        const wh = h('select', { 'aria-label': 'Semana do pagamento' }, [['next', 'Na semana seguinte'], ['same', 'Na mesma semana']].map(([k, l]) => h('option', { value: k, selected: pay.when === k }, l)));
        wh.addEventListener('change', () => { pay.when = wh.value; prev(); });
        sub.append(field('Pago toda semana, na…', w), field('Em qual semana cai?', wh), h('div', { class: 'xs mut' }, 'A semana vai de segunda a domingo. Ex.: trabalha de segunda a sexta e recebe no sábado da mesma semana → escolha sábado + "Na mesma semana". Se o dia já tiver passado (ex.: trabalhou no domingo), cai na semana seguinte.'));
      }
      if (pay.type === 'biweekly') sub.append(num('days', 'Dias após o fim da quinzena (dia 15 / último dia)', 0, 45));
      if (pay.type === 'monthly') sub.append(num('day', 'Dia do mês seguinte', 1, 31));
      if (pay.type === 'after') {
        const per = h('select', null, [['day', 'o dia trabalhado'], ['week', 'a semana'], ['fortnight', 'a quinzena'], ['month', 'o mês']].map(([k, l]) => h('option', { value: k, selected: pay.period === k }, l)));
        per.addEventListener('change', () => { pay.period = per.value; prev(); });
        sub.append(num('days', 'Quantos dias após', 0, 120), field('Contados a partir do fim de…', per));
      }
      if (pay.type === 'periods') {
        const pers = pay.periods || (pay.periods = C.defaultPeriods());
        const n = (obj, key, min, max, label) => { const i = h('input', { type: 'number', inputmode: 'numeric', value: String(obj[key]), min: String(min), max: String(max), 'aria-label': label }); i.addEventListener('input', () => { const v = parseInt(i.value, 10); obj[key] = isNaN(v) ? min : Math.min(max, Math.max(min, v)); prev(); }); return i; };
        pers.forEach((x, idx) => {
          const mo = h('select', { 'aria-label': 'Mês do pagamento' }, [['same', 'Mesmo mês'], ['next', 'Mês seguinte']].map(([k, l]) => h('option', { value: k, selected: x.month === k }, l)));
          mo.addEventListener('change', () => { x.month = mo.value; prev(); });
          sub.append(h('div', { class: 'exrow' },
            h('div', { class: 'full b sm' }, `Período ${idx + 1}`),
            field('Trabalhou do dia', n(x, 'from', 1, 31, 'Dia inicial')),
            field('Até o dia', n(x, 'to', 1, 31, 'Dia final')),
            field('Pago no dia', n(x, 'day', 1, 31, 'Dia do pagamento')),
            field('No mês', mo),
            pers.length > 1 ? h('button', { class: 'btn danger sm full', type: 'button', onclick: () => { pers.splice(idx, 1); build(); } }, 'Remover período') : null));
        });
        sub.append(h('button', { class: 'btn sm', type: 'button', onclick: () => { const last = pers[pers.length - 1]; pers.push({ from: Math.min(31, (last ? last.to : 0) + 1), to: 31, day: 10, month: 'next' }); build(); } }, icon('plus'), 'Adicionar período'),
          h('div', { class: 'xs mut' }, 'Ex.: trabalhou de 1 a 15, pago dia 20 do mesmo mês; de 16 a 31, pago dia 6 do mês seguinte. Use 31 em “Até o dia” para valer até o fim do mês.'));
      }
      if (pay.type === 'manual') sub.append(h('div', { class: 'xs mut' }, 'Em cada lançamento você escolhe a data de pagamento (por padrão, o próprio dia).'));
      const previewEl = h('div', { class: 'pill pri', style: 'align-self:flex-start' });
      function prev() {
        if (pay.type === 'periods') {
          const t = C.parse(todayStr());
          previewEl.textContent = (pay.periods || []).map(x => { const d = C.payDate(pay, C.iso(t.y, t.m, Math.min(Math.max(x.from, 1), C.dim(t.y, t.m))), S.settings); return `dia ${x.from} → ${d ? fmtDM(d) : '?'}`; }).join('  ·  ');
          previewEl.textContent = 'Ex. neste mês: ' + previewEl.textContent;
          return;
        }
        const ex = todayStr(); const d = C.payDate(pay, ex, S.settings); previewEl.textContent = `Ex.: trabalhando hoje → ${d ? fmtShort(d) : 'você escolhe'}`;
      }
      const presetRow = !existing ? h('div', { class: 'presets' },
        [['Quinzena · 1–15 → dia 20 · 16–fim → dia 6', () => { pay.type = 'periods'; pay.periods = C.defaultPeriods(); }],
         ['Semanal no sábado', () => { pay.type = 'weekly'; pay.weekday = 6; pay.when = 'same'; }],
         ['Paga no dia', () => { pay.type = 'eod'; }]].map(([label, apply]) =>
          h('button', { class: 'preset', type: 'button', onclick: () => { apply(); build(); } }, label))) : null;
      const adjustSel = ['biweekly', 'monthly', 'after', 'periods'].includes(pay.type)
        ? field('Se cair em fim de semana ou feriado', (() => {
            const sel = h('select', { 'aria-label': 'Ajuste para dia útil' },
              [['none', 'Manter a data'], ['prev', 'Antecipar para o dia útil anterior'], ['next', 'Passar para o próximo dia útil']]
                .map(([k, l]) => h('option', { value: k, selected: (pay.adjust || 'none') === k }, l)));
            sel.addEventListener('change', () => { pay.adjust = sel.value; prev(); });
            return sel;
          })())
        : null;
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Quando você recebe'), presetRow, typeSel, sub, adjustSel, previewEl)); prev();
      body.append(h('div', { class: 'field' }, h('span', null, 'Meta mensal desta empresa (opcional)'), moneyInput(c.goal, v => { c.goal = v || 0; }, { label: 'Meta' })));
      const acts = h('div', { class: 'stack sheet-actions' }, h('button', { class: 'btn pri block', type: 'button', onclick: saveCompany }, 'Salvar empresa'));
      if (existing) {
        const n = S.entries.filter(e => e.companyId === c.id).length;
        if (existing.archived) {
          acts.append(h('button', { class: 'btn block', type: 'button', onclick: () => { const snap = snapshot(); const real = comp(c.id); real.archived = false; delete real.archivedAt; save(); toast('Empresa restaurada', { undo: snap }); closeSheet(); } }, 'Restaurar empresa'));
          acts.append(h('div', { class: 'sm mut' }, 'Excluir de vez apaga também todo o histórico dela.'));
          acts.append(twoStep('Excluir de vez', `Apagar também ${n} lançamento${n === 1 ? '' : 's'} do histórico`, () => { const snap = snapshot(); S.entries = S.entries.filter(e => e.companyId !== c.id); S.companies = S.companies.filter(x => x.id !== c.id); ui.draft = null; save(); toast('Empresa e histórico excluídos', { undo: snap }); closeSheet(); }));
        } else if (n > 0) {
          acts.append(h('div', { class: 'sm mut' }, `Arquivar tira a empresa da lista de lançamento, mas mantém os ${n} lançamento${n === 1 ? '' : 's'} no calendário, nos pagamentos e nos totais, com nome e cor.`));
          acts.append(twoStep('Arquivar empresa', 'Arquivar e manter o histórico', () => { const snap = snapshot(); const real = comp(c.id); real.archived = true; real.archivedAt = todayStr(); if (ui.lastCompany === c.id) ui.lastCompany = null; ui.draft = null; save(); toast('Empresa arquivada — histórico preservado', { undo: snap }); closeSheet(); }, ''));
        } else {
          acts.append(twoStep('Excluir empresa', 'Excluir empresa sem lançamentos', () => { const snap = snapshot(); S.companies = S.companies.filter(x => x.id !== c.id); ui.draft = null; save(); toast('Empresa excluída', { undo: snap }); closeSheet(); }));
        }
      }
      body.append(acts);
    }
    function saveCompany() {
      if (!c.name.trim()) { toast('Dê um nome à empresa'); return; }
      if (!c.rates.wk && !c.rates.sat && !c.rates.sun) { toast('Informe ao menos um valor de diária'); return; }
      if (c.pay.type === 'periods') {
        const gaps = C.periodGaps(c.pay.periods);
        if (gaps.length) { toast(`Os períodos não cobrem o dia ${gaps[0]}${gaps.length > 1 ? ' e outros' : ''}`); return; }
        if (c.pay.periods.some(x => x.from > x.to)) { toast('Em um período, o dia inicial passa do final'); return; }
      }
      if (!!c.sched.start !== !!c.sched.end) { toast('Informe a entrada e a saída (ou deixe as duas vazias)'); return; }
      c.name = c.name.trim();
      // se só alguns tipos foram preenchidos, os demais usam o valor de semana
      if (c.rates.wk) { if (!c.rates.sat) c.rates.sat = c.rates.wk; if (!c.rates.sun) c.rates.sun = c.rates.wk; }
      c.extras = c.extras.filter(x => x.name.trim()).map(x => Object.assign(x, { name: x.name.trim() }));
      const i = S.companies.findIndex(x => x.id === c.id);
      let moved = 0;
      if (i >= 0 && JSON.stringify(S.companies[i].pay) !== JSON.stringify(c.pay)) {
        // regra de pagamento mudou: acerta as datas dos lançamentos que seguem a regra e ainda não foram confirmados
        S.entries.forEach(e => {
          if (e.companyId !== c.id || e.payCustom || S.confirmed[`${e.companyId}|${e.payDate}`] != null) return;
          const nd = C.payDate(c.pay, e.date, S.settings);
          if (nd && nd !== e.payDate) { e.payDate = nd; moved++; }
        });
      }
      if (i >= 0) S.companies[i] = c; else S.companies.push(c);
      ui.draft = null; save(); toast(moved ? `Empresa salva · ${moved} pagamento${moved > 1 ? 's' : ''} com data atualizada` : 'Empresa salva'); closeSheet();
    }
    build();
    openSheet(existing ? 'Editar empresa' : 'Nova empresa', body);
  }

  const ACCENTS = [
    ['roxo', 'Roxo', null],
    ['azul', 'Azul', ['#1d6fe0', '#e3efff', '#6aa9ff', '#17325c', '#0a1224']],
    ['verde', 'Verde', ['#0c8f64', '#dcf6ec', '#34d7a3', '#10382f', '#06201a']],
    ['rosa', 'Rosa', ['#d6336c', '#ffe3ee', '#ff7aa8', '#4a1b30', '#2a0a16']],
    ['laranja', 'Laranja', ['#d9730d', '#ffecd2', '#ffa94d', '#46290d', '#231203']]
  ];
  function applyAccent() {
    let el = document.getElementById('accentcss');
    const a = ACCENTS.find(x => x[0] === S.settings.accent);
    if (!a || !a[2]) { if (el) el.remove(); return; }
    const [l, ls, d, ds, di] = a[2];
    if (!el) { el = document.createElement('style'); el.id = 'accentcss'; document.head.append(el); }
    el.textContent = `:root{--pri:${l};--soft:${ls}}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--pri:${d};--soft:${ds};--pri-ink:${di}}}:root[data-theme="dark"]{--pri:${d};--soft:${ds};--pri-ink:${di}}`;
  }
  function openLook() {
    let nm = S.settings.name == null ? 'Renan' : S.settings.name;
    const sw = h('div', { class: 'accents' });
    const draw = () => sw.replaceChildren(...ACCENTS.map(([k, l, v]) => h('button', { class: 'acc', type: 'button', 'aria-pressed': String((S.settings.accent || 'roxo') === k), 'aria-label': l, onclick: () => { S.settings.accent = k; save(); applyAccent(); draw(); } },
      h('i', { style: `background:${v ? v[0] : '#5548e6'}` }), l)));
    draw();
    const inp = h('input', { type: 'text', value: nm, maxlength: '20', placeholder: 'Seu nome', 'aria-label': 'Seu nome' });
    inp.addEventListener('input', () => { nm = inp.value; });
    openSheet('Aparência', h('div', { class: 'stack' },
      h('div', { class: 'field' }, h('span', null, 'Cor do app'), sw),
      h('div', { class: 'field' }, h('span', null, 'Seu nome (aparece na saudação)'), inp),
      h('button', { class: 'btn pri block', onclick: () => { S.settings.name = nm.trim(); save(); toast('Atualizado'); closeSheet(); render(); } }, 'Salvar')));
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
    if (!activeCompanies().length) { toast('Cadastre uma empresa primeiro'); return; }
    let companyId = comp(ui.lastCompany) && !comp(ui.lastCompany).archived ? ui.lastCompany : activeCompanies()[0].id;
    const ta = h('textarea', { placeholder: '08/10 190 60\n09/10 folga\n10/10 200', 'aria-label': 'Texto para importar' });
    const sel = h('select', null, activeCompanies().map(c => h('option', { value: c.id, selected: c.id === companyId }, c.name)));
    const prevBox = h('div'); const btnBox = h('div');
    let rows = [];
    function parse() {
      rows = C.parseImport(ta.value, { today: todayStr(), companies: activeCompanies(), defaultCompanyId: sel.value });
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
        const pd = C.payDate(c.pay, r.date, S.settings) || r.date;
        S.entries.push({ id: uid(), companyId: r.companyId, date: r.date, base: r.base, lines: [], avulso: r.avulso, payDate: pd, payCustom: false, note: '', start: (c.sched && c.sched.start) || '', end: (c.sched && c.sched.end) || '', brk: (c.sched && c.sched.brk) || 0 });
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
    if (testMode) { toast('Backup fica desligado no modo teste, para não misturar com seus dados reais', { long: true }); return; }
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
      h('button', { class: 'btn pri block', onclick: exportBackup }, 'Exportar / compartilhar backup'),
      h('div', { class: 'hr' }),
      h('div', { class: 'sm mut' }, 'Para restaurar, escolha um arquivo exportado antes:'), file, out));
  }
  async function exportBackup() {
    if (testMode) { toast('Backup fica desligado no modo teste, para não misturar com seus dados reais', { long: true }); return; }
    const name = `diarias-backup-${todayStr()}.json`;
    const blob = new Blob([JSON.stringify({ app: 'diarias', version: C.CURRENT_VERSION, exportedAt: new Date().toISOString(), data: S }, null, 2)], { type: 'application/json' });
    const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'application/json' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Backup do Diárias' });
        S.settings.lastBackup = todayStr(); save(); toast('Backup compartilhado');
        return;
      } catch (e) { if (e && e.name === 'AbortError') return; /* senão, baixa o arquivo */ }
    }
    S.settings.lastBackup = todayStr(); save();
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Backup exportado');
  }

  /* ---------- CLT ---------- */
  const jobs = () => S.clt || (S.clt = []);
  const job = id => jobs().find(j => j.id === id);
  const anyComp = id => comp(id) || job(id);
  const curYm = () => C.ymOf(todayStr());
  const adjOf = (jid, ym) => (S.cltMonths || {})[jid + '|' + ym] || {};
  const payrollOf = (j, ym) => C.payroll(j, adjOf(j.id, ym), ym, S.settings);
  const ymLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${cap(MONTHS[m - 1])} ${y}`; };
  const STATUS = { recebido: ['ok', 'Recebido'], confirmar: ['warn', 'A confirmar'], agendado: ['', 'Agendado'] };
  const statusPill = g => g ? h('span', { class: 'pill ' + STATUS[g.status][0] }, g.changed && g.status === 'confirmar' ? 'Valor mudou' : STATUS[g.status][1]) : null;
  const numVal = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };
  const fmtHoursDec = x => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'h';
  /* resumo legível da escala: "5x2 · trabalha seg–sex · folga sáb e dom" / "2x2 (12h) · próximo trabalho sex, 25/12" */
  function scaleSummary(j) {
    const scale = C.scaleOf(j), sc = j.sched || {};
    const horario = sc.start && sc.end ? ` · ${sc.start}–${sc.end}` : '';
    if (scale.type === '2x2') {
      const next = C.nextScaleWorkDays(j, todayStr(), 1, S.settings)[0];
      return `Escala 2x2 (12h)${horario}` + (next ? ` · ${next === todayStr() ? 'trabalha hoje' : 'próximo trabalho ' + fmtShort(next)}` : ' · defina o 1º dia do ciclo');
    }
    const work = [1, 2, 3, 4, 5, 6, 0].filter(d => (sc.days || []).includes(d));
    const off = [1, 2, 3, 4, 5, 6, 0].filter(d => !(sc.days || []).includes(d));
    const names = ds => ds.map(d => DOW[d]).join(', ');
    return `Escala ${work.length}x${off.length}${horario}` + (work.length ? ` · trabalha ${names(work)}` : '') + (off.length ? ` · folga ${names(off)}` : '');
  }

  function holeriteTable(p) {
    const rows = [];
    rows.push(h('tr', null, h('td', { colspan: 2, class: 'xs b mut' }, 'PROVENTOS')));
    p.proventos.forEach(x => rows.push(h('tr', null, h('td', null, x.name), h('td', { class: 'num' + (x.value < 0 ? ' neg' : '') }, money(x.value)))));
    rows.push(h('tr', null, h('td', { class: 'b' }, 'Total bruto'), h('td', { class: 'num b' }, money(p.gross))));
    rows.push(h('tr', null, h('td', { colspan: 2, class: 'xs b mut' }, 'DESCONTOS')));
    p.deductions.forEach(x => rows.push(h('tr', null, h('td', null, x.name), h('td', { class: 'num neg' }, '− ' + money(x.value)))));
    rows.push(h('tr', null, h('td', { class: 'b' }, 'Total de descontos'), h('td', { class: 'num b neg' }, '− ' + money(p.totalDed))));
    rows.push(h('tr', { class: 'tot' }, h('td', null, p.usedReal ? 'Líquido (informado)' : 'Líquido'), h('td', { class: 'num' }, money(p.net))));
    if (p.advance) {
      rows.push(h('tr', null, h('td', null, 'Adiantamento já pago'), h('td', { class: 'num neg' }, '− ' + money(p.advance))));
      rows.push(h('tr', null, h('td', { class: 'b' }, 'Saldo do salário'), h('td', { class: 'num b' }, money(p.salaryPay))));
    }
    rows.push(h('tr', null, h('td', { class: 'xs mut' }, 'FGTS depositado pela empresa (8%)'), h('td', { class: 'num xs mut' }, money(p.fgts))));
    return h('table', { class: 'comp' }, h('tbody', null, rows));
  }

  function viewClt() {
    const wrap = h('div', { class: 'view' });
    wrap.append(h('h1', null, 'CLT'));
    const curYear = C.parse(todayStr()).y;
    if (curYear !== C.TAX.year) wrap.append(h('div', { class: 'banner', style: 'background:var(--warnbg);color:var(--warn)' },
      h('b', null, `Tabelas de ${C.TAX.year}`),
      h('div', { class: 'sm' }, `As tabelas de INSS e IRRF do app são de ${C.TAX.year} e podem estar desatualizadas em ${curYear}. Confira o holerite e use o “líquido real” se divergir.`)));
    if (!jobs().length) {
      wrap.append(h('div', { class: 'card empty' }, h('b', null, 'Cadastre seu emprego CLT'),
        'Informe salário, horário e regras de pagamento. O app calcula INSS, IRRF, FGTS, 13º e as datas de pagamento, e junta tudo com as suas diárias.',
        h('div', { style: 'margin-top:16px' }, h('button', { class: 'btn pri', onclick: () => openCltJob(null) }, icon('plus'), 'Cadastrar emprego CLT'))));
      return wrap;
    }
    const j = job(ui.cltId) || jobs()[0]; ui.cltId = j.id;
    const cur = curYm();
    let ym = ui.cltYm && ui.cltYm <= cur ? ui.cltYm : cur; ui.cltYm = ym;
    const p = payrollOf(j, ym);
    if (jobs().length > 1) wrap.append(h('div', { class: 'chips payfilter' + (jobs().length > 4 ? ' scroll' : ' fit') }, jobs().map(x => h('button', { class: 'chip', type: 'button', style: `--c:${x.color}`, title: x.name, 'aria-pressed': String(x.id === j.id), onclick: () => { ui.cltId = x.id; render(); } }, h('i', { style: `background:${x.color}` }), h('span', { class: 'cn' }, x.name)))));
    const all = groups();
    const gAdv = all.find(g => g.key === `clt:${j.id}:${ym}:adv`), gSal = all.find(g => g.key === `clt:${j.id}:${ym}:sal`);
    const payRow = (g, label, date, val) => h('button', { class: 'item', disabled: g ? null : true, onclick: () => g && openCltPayDetail(g) },
      h('span', { class: 'grow' }, h('b', null, label), h('span', { class: 'sm mut' }, fmtShort(date))), h('span', { class: 'rcol' }, h('b', { class: 'num' }, money(val)), statusPill(g)));
    const card1 = h('section', { class: 'card stack' },
      h('div', { class: 'row between' },
        h('button', { class: 'icon-btn', 'aria-label': 'Mês anterior', onclick: () => { ui.cltYm = C.addMonth(ym, -1); render(); } }, icon('left')),
        h('b', { style: 'font-size:17px' }, ymLabel(ym)),
        h('button', { class: 'icon-btn', 'aria-label': 'Próximo mês', disabled: ym >= cur ? true : null, style: ym >= cur ? 'opacity:.35' : null, onclick: () => { ui.cltYm = C.addMonth(ym, 1); render(); } }, icon('right'))),
      h('div', { class: 'hero', style: `background:linear-gradient(135deg,color-mix(in srgb,${j.color} 80%,#0b1020),color-mix(in srgb,${j.color} 40%,#0b1020))` }, h('div', { class: 'cap' }, p.usedReal ? 'Líquido (informado do holerite)' : 'Líquido estimado do mês'), h('div', { class: 'big num' }, money(p.net)),
        p.gross > 0 ? h('div', { class: 'keep' }, h('span', { class: 'kbar' }, h('span', { style: `width:${Math.max(0, Math.min(100, Math.round(p.net / p.gross * 100)))}%` })), h('span', { class: 'kt' }, `Fica com ${Math.max(0, Math.min(100, Math.round(p.net / p.gross * 100)))}% do bruto`)) : null,
        h('div', { class: 'grid2', style: 'margin-top:10px' },
          h('div', null, h('div', { class: 'cap' }, 'Bruto'), h('b', { class: 'num' }, money(p.gross))),
          h('div', null, h('div', { class: 'cap' }, 'Descontos'), h('b', { class: 'num' }, money(p.totalDed))))),
      p.advance ? payRow(gAdv, 'Adiantamento', C.cltAdvanceDate(j, ym, S.settings), p.advance) : null,
      payRow(gSal, 'Salário', C.cltSalaryDate(j, ym, S.settings), p.salaryPay),
      h('div', { class: 'sub' },
        h('div', { class: 'sm b' }, scaleSummary(j)),
        h('div', { class: 'xs mut' }, `${p.scaleDays} dia${p.scaleDays === 1 ? '' : 's'} de trabalho em ${MONTHS[+ym.slice(5) - 1]} pela escala` +
          (p.night && p.night.value > 0 ? ` · adicional noturno estimado ${money(p.night.value)} (${fmtHoursDec(p.night.paidHours)} pagas)` : ''))),
      benefitsBlock(j, ym, all));
    const adj = adjOf(j.id, ym);
    const hasAdj = adj.he50 || adj.he100 || adj.faltas || (adj.extras || []).length || adj.realNet != null;
    const card2 = h('section', { class: 'card stack' },
      h('div', { class: 'row between' }, h('h2', null, 'Holerite de ' + MONTHS[+ym.slice(5) - 1]), hasAdj ? h('span', { class: 'pill pri' }, 'Ajustado') : null),
      holeriteTable(p),
      h('div', { class: 'xs mut' }, `Estimativa com as tabelas de ${C.TAX.year}. Horas extras não incluem DSR.` +
        (p.night && p.night.value > 0 ? ' Adicional noturno: 20% sobre as horas entre 22h e 5h, com hora reduzida de 52min30s e intervalo descontado proporcionalmente.' : '') +
        ' Se o valor do seu holerite for diferente, informe o líquido real em “Ajustar este mês”.'),
      h('button', { class: 'btn block', onclick: () => openCltMonth(j, ym) }, icon('pen'), 'Ajustar este mês (horas extras, faltas, líquido real)'));
    const y = C.parse(todayStr()).y, t13 = C.thirteenth(j, y, S.settings), fg = fgtsTotal(j);
    const row = (title, sub, fn) => h('button', { class: 'item', onclick: fn }, h('span', { class: 'grow' }, h('b', null, title), h('span', { class: 'sm mut' }, sub)), icon('right'));
    const card3 = h('section', { class: 'card' },
      row(`13º salário ${y}`, t13.avos ? `${t13.avos}/12 · bruto ${money(t13.gross)}` : 'Sem direito neste ano', () => openCltThirteenth(j, y)),
      h('div', { class: 'item' }, h('span', { class: 'grow' }, h('b', null, 'FGTS acumulado (estimado)'), h('span', { class: 'sm mut' }, `8% ao mês desde ${j.admission ? fmtDM(j.admission) + '/' + j.admission.slice(0, 4) : ymLabel(j.trackFrom || cur)}`)), h('b', { class: 'num' }, money(fg))),
      row('Dados do emprego', `${j.name} · ${money(j.salary)}`, () => openCltJob(j)),
      row('Novo emprego CLT', 'Adicionar outra empresa', () => openCltJob(null)));
    const rescRow = h('button', { class: 'resc-link', onclick: () => openRescission(j) },
      h('span', { class: 'grow' }, h('b', null, 'Simular rescisão'),
        h('span', { class: 'sm mut' }, 'Se pedir demissão ou for desligado, quanto daria (estimativa)')),
      icon('right'));
    wrap.append(card1, card2, cltMonthsCard(j, ym, all), card3, rescRow);
    return wrap;
  }
  /* Holerites mês a mês (trackFrom → mês atual) + projeção dos próximos 3 meses */
  function cltMonthsCard(j, ym, all) {
    const cur = curYm(), from = j.trackFrom || cur;
    const months = [];
    for (let m = from; m <= cur; m = C.addMonth(m, 1)) months.push(m);
    months.reverse();
    const shown = months.slice(0, ui.cltMonthsShown || 6);
    const card = h('section', { class: 'card stack' },
      h('div', { class: 'row between' }, h('h2', null, 'Holerites mês a mês'),
        h('span', { class: 'xs mut' }, `${months.length} ${months.length === 1 ? 'mês' : 'meses'}`)));
    shown.forEach(m => {
      const p = payrollOf(j, m);
      const g = all.find(x => x.key === `clt:${j.id}:${m}:sal`);
      card.append(h('button', { class: 'item month-row' + (m === ym ? ' sel' : ''), onclick: () => { ui.cltYm = m; render(); window.scrollTo(0, 0); } },
        h('span', { class: 'grow' }, h('b', null, ymLabel(m)),
          h('span', { class: 'sm mut' }, p.usedReal ? 'líquido informado' : 'líquido estimado')),
        h('span', { class: 'rcol' }, h('b', { class: 'num' }, money(p.net)), statusPill(g))));
    });
    if (months.length > shown.length) card.append(h('button', { class: 'btn block', onclick: () => { ui.cltMonthsShown = (ui.cltMonthsShown || 6) + 6; render(); } }, 'Ver meses anteriores'));
    // projeção: próximos 3 meses mantendo salário/escala/adicional (só estimativa)
    card.append(h('div', { class: 'proj-head' }, h('span', { class: 'xs b mut' }, 'PROJEÇÃO · PRÓXIMOS 3 MESES'),
      h('span', { class: 'xs mut' }, 'estimativa, sem ajustes')));
    for (let i = 1; i <= 3; i++) {
      const m = C.addMonth(cur, i);
      const p = C.payroll(j, {}, m, S.settings);
      card.append(h('div', { class: 'item proj-row' },
        h('span', { class: 'grow' }, h('b', null, ymLabel(m)),
          h('span', { class: 'sm mut' }, `bruto ${money(p.gross)} · descontos ${money(p.totalDed)}`)),
        h('b', { class: 'num' }, money(p.net))));
    }
    return card;
  }

  /* Simulador de rescisão (discreto): estimativa para planejamento */
  function openRescission(j) {
    const st = {
      scenario: 'sem-justa-causa', exitDate: todayStr(),
      admission: j.admission || '', notice: 'indenizado',
      deductNotice: true, vacationPeriods: 0
    };
    const body = h('div', { class: 'stack' });
    function build() {
      body.replaceChildren();
      const sel = (key, opts, label, after) => {
        const el = h('select', { 'aria-label': label }, opts.map(([k, l]) => h('option', { value: k, selected: st[key] === k }, l)));
        el.addEventListener('change', () => { st[key] = el.value; if (after) after(); build(); });
        return el;
      };
      const dateIn = (key, label) => {
        const el = h('input', { type: 'date', value: st[key] || '', 'aria-label': label });
        el.addEventListener('change', () => { st[key] = el.value; build(); });
        return field(label, el);
      };
      body.append(h('div', { class: 'sm mut' }, `${j.name} · salário ${money(j.salary)}. Estimativa para planejamento — o cálculo oficial é o da empresa.`));
      body.append(field('Cenário', sel('scenario', [
        ['sem-justa-causa', 'Demissão sem justa causa'],
        ['pedido', 'Pedido de demissão'],
        ['acordo', 'Acordo (demissão consensual)']
      ], 'Cenário', () => { st.notice = st.scenario === 'pedido' ? 'trabalhado' : 'indenizado'; })));
      body.append(h('div', { class: 'grid2' }, dateIn('exitDate', 'Data de saída'), dateIn('admission', 'Admissão')));
      if (!j.admission) body.append(h('div', { class: 'xs mut' }, 'A admissão não está no cadastro; informe aqui só para a simulação (não altera o cadastro).'));
      if (st.scenario === 'pedido') {
        body.append(field('Aviso prévio', sel('notice', [
          ['trabalhado', 'Vou cumprir o aviso'],
          ['dispensado', 'Empresa dispensou o cumprimento'],
          ['nao-cumprido', 'Não vou cumprir o aviso']
        ], 'Aviso prévio')));
        if (st.notice === 'nao-cumprido') body.append(h('div', { class: 'row between' },
          h('div', null, h('b', null, 'Descontar o aviso'), h('div', { class: 'xs mut' }, 'A empresa pode descontar até 30 dias')),
          toggle(st.deductNotice, v => { st.deductNotice = v; build(); }, 'Descontar o aviso')));
      } else {
        body.append(field('Aviso prévio', sel('notice', [
          ['indenizado', 'Indenizado (empresa paga sem trabalhar)'],
          ['trabalhado', 'Trabalhado (cumpre o aviso)']
        ], 'Aviso prévio')));
      }
      const vac = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '5', value: String(st.vacationPeriods), 'aria-label': 'Férias vencidas' });
      vac.addEventListener('input', () => { st.vacationPeriods = Math.max(0, Math.min(5, parseInt(vac.value, 10) || 0)); build(); });
      body.append(field('Férias vencidas não tiradas (períodos)', vac));
      if (!st.admission) {
        body.append(h('div', { class: 'banner' }, 'Informe a data de admissão para calcular tempo de casa, férias, 13º e FGTS.'));
        return;
      }
      const r = C.rescission(j, st, S.settings);
      const rows = r.lines.map(l => h('tr', null, h('td', null, l.label),
        h('td', { class: 'num' + (l.value < 0 ? ' neg' : '') }, l.value < 0 ? '− ' + money(-l.value) : money(l.value))));
      rows.push(h('tr', { class: 'tot' }, h('td', null, 'A empresa paga'), h('td', { class: 'num' }, money(r.companyPays))));
      body.append(h('div', { class: 'card' }, h('table', { class: 'comp' }, h('tbody', null, rows))));
      const fgRows = [
        h('tr', null, h('td', null, 'Saldo do FGTS (estimado)'), h('td', { class: 'num' }, money(r.fgtsBalance))),
        r.multa ? h('tr', null, h('td', null, `Multa de ${Math.round(r.multaPct * 100)}%`), h('td', { class: 'num' }, money(r.multa))) : null,
        h('tr', { class: 'tot' }, h('td', null, r.scenario === 'pedido' ? 'FGTS para sacar agora' : 'FGTS para sacar'),
          h('td', { class: 'num' }, money(r.fgtsWithdraw)))
      ].filter(Boolean);
      body.append(h('div', { class: 'card' }, h('h3', { style: 'margin-bottom:6px' }, 'FGTS'),
        h('table', { class: 'comp' }, h('tbody', null, fgRows)),
        h('div', { class: 'xs mut', style: 'margin-top:8px' },
          r.scenario === 'pedido' ? 'No pedido de demissão não há multa e o saldo não pode ser sacado agora (fica na conta do FGTS).'
            : r.scenario === 'acordo' ? 'No acordo: multa de 20% e saque de até 80% dos depósitos.'
            : 'Na demissão sem justa causa: multa de 40% e saque do saldo total.')));
      body.append(h('div', { class: 'hero', style: `background:linear-gradient(135deg,color-mix(in srgb,${j.color} 80%,#0b1020),color-mix(in srgb,${j.color} 40%,#0b1020))` },
        h('div', { class: 'cap' }, 'Na mão, no total (estimado)'),
        h('div', { class: 'big num' }, money(r.total)),
        h('div', { class: 'cap' }, `${money(r.companyPays)} da empresa + ${money(r.fgtsWithdraw)} do FGTS`)));
      if (r.seguroDesemprego) body.append(h('div', { class: 'sm mut' }, 'Sem justa causa, também pode haver seguro-desemprego, conforme tempo de trabalho e regras do governo (não incluído no total).'));
      body.append(h('div', { class: 'xs mut' },
        `Premissas: remuneração de ${money(r.remuneration)} (salário + adicionais${r.nightAvg ? ' + média do adicional noturno ' + money(r.nightAvg) : ''}); ` +
        `aviso de ${r.noticeDays} dias pelo tempo de casa (${r.years} ano${r.years === 1 ? '' : 's'}); aviso indenizado isento de INSS/IRRF e projeta o contrato para 13º e férias; ` +
        'férias + 1/3 sem descontos; saldo do FGTS estimado com o salário atual desde a admissão — o saldo real pode diferir.'));
    }
    build();
    openSheet('Simular rescisão', body);
  }

  /* Benefícios do mês: valor, data de crédito e situação; ficam fora do líquido */
  function benefitsBlock(j, ym, all) {
    const bs = (j.benefits || []).filter(b => b.name && b.value > 0);
    if (!bs.length) {
      return h('button', { class: 'item', onclick: () => openCltJob(j) }, h('span', { class: 'grow' }, h('b', null, 'Benefícios'), h('span', { class: 'sm mut' }, 'Cadastre vale-alimentação, refeição etc.')), icon('right'));
    }
    const total = bs.reduce((a, b) => a + b.value, 0);
    return h('div', { class: 'sub' },
      h('div', { class: 'row between' }, h('h3', null, 'Benefícios do mês'), h('b', { class: 'num' }, money(total))),
      h('div', { class: 'xs mut' }, 'Crédito em cartão ou conta, fora do líquido do holerite e dos totais.'),
      bs.map(b => {
        const g = all.find(x => x.key === `clt:${j.id}:${ym}:ben:${b.id}`);
        return h('button', { class: 'item', style: 'min-height:52px', disabled: g ? null : true, onclick: () => g && openCltPayDetail(g) },
          h('span', { class: 'grow' }, h('b', null, b.name), h('span', { class: 'sm mut' }, `Cai ${fmtShort(C.benefitDate(b, ym, S.settings))}`)), h('span', { class: 'rcol' }, h('b', { class: 'num' }, money(b.value)), statusPill(g)));
      }));
  }
  function fgtsTotal(j) {
    const cur = curYm(); let tot = 0, n = 0;
    for (let ym = j.admission ? j.admission.slice(0, 7) : (j.trackFrom || cur); ym <= cur && n < 700; ym = C.addMonth(ym, 1), n++) tot += payrollOf(j, ym).fgts;
    return tot;
  }

  function openCltMonth(j, ym) {
    const a = JSON.parse(JSON.stringify(adjOf(j.id, ym)));
    a.extras = a.extras || [];
    const prev = h('div', { class: 'pill pri', style: 'align-self:flex-start' });
    const upd = () => { prev.textContent = `Líquido calculado: ${money(C.payroll(j, Object.assign({}, a, { realNet: null }), ym, S.settings).netComputed)}`; };
    const body = h('div', { class: 'stack' });
    function build() {
      body.replaceChildren();
      const n = (key, label, step) => { const i = h('input', { type: 'text', inputmode: 'decimal', value: a[key] ? String(a[key]).replace('.', ',') : '', placeholder: '0', 'aria-label': label }); i.addEventListener('input', () => { a[key] = numVal(i.value); upd(); }); return field(label, i); };
      body.append(h('div', { class: 'sub' }, h('h3', null, ymLabel(ym)), h('div', { class: 'grid2' }, n('he50', 'Horas extras 50% (h)'), n('he100', 'Horas extras 100% (h)')), n('faltas', 'Faltas (dias)')));
      const ex = h('div', { class: 'sub' }, h('h3', null, 'Outros valores do mês'), h('div', { class: 'xs mut' }, 'Positivo = provento (ex.: bônus, comissão). Negativo = desconto (ex.: multa, adiantamento extra).'));
      a.extras.forEach((x, i) => {
        const nm = h('input', { type: 'text', value: x.name || '', placeholder: 'Nome', maxlength: '40' }); nm.addEventListener('input', () => { x.name = nm.value; });
        ex.append(h('div', { class: 'exrow' }, h('div', { class: 'full' }, nm), moneyInput(x.value, v => { x.value = v || 0; upd(); }, { label: 'Valor (pode ser negativo)' }),
          h('button', { class: 'btn danger sm', type: 'button', onclick: () => { a.extras.splice(i, 1); build(); } }, 'Remover')));
      });
      ex.append(h('button', { class: 'btn sm', type: 'button', onclick: () => { a.extras.push({ name: '', value: 0 }); build(); } }, icon('plus'), 'Adicionar valor'));
      body.append(ex, prev);
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Conferir com o holerite'), h('div', { class: 'xs mut' }, 'Se o líquido do holerite real for diferente da estimativa, informe aqui. O app passa a usar o seu valor.'),
        h('div', { class: 'field' }, h('span', null, 'Líquido real (opcional)'), moneyInput(a.realNet, v => { a.realNet = v; }, { label: 'Líquido real' }))));
      body.append(h('button', { class: 'btn pri block', onclick: () => {
        const clean = { he50: a.he50 || 0, he100: a.he100 || 0, faltas: a.faltas || 0, extras: a.extras.filter(x => x.value), realNet: a.realNet == null || a.realNet === 0 ? null : a.realNet };
        const empty = !clean.he50 && !clean.he100 && !clean.faltas && !clean.extras.length && clean.realNet == null;
        if (empty) delete S.cltMonths[j.id + '|' + ym]; else S.cltMonths[j.id + '|' + ym] = clean;
        save(); toast('Mês ajustado'); closeSheet();
      } }, 'Salvar'));
      if (Object.keys(adjOf(j.id, ym)).length) body.append(h('button', { class: 'btn block', onclick: () => { delete S.cltMonths[j.id + '|' + ym]; save(); toast('Ajustes removidos'); closeSheet(); } }, 'Remover ajustes do mês'));
      upd();
    }
    build();
    openSheet('Ajustar ' + ymLabel(ym), body);
  }

  function openCltThirteenth(j, year) {
    const t = C.thirteenth(j, year, S.settings), all = groups();
    const g1 = all.find(g => g.key === `clt:${j.id}:${year}:13a`), g2 = all.find(g => g.key === `clt:${j.id}:${year}:13b`);
    const line = (label, date, val, g) => h('div', { class: 'item' }, h('span', { class: 'grow' }, h('b', null, label), h('span', { class: 'sm mut' }, fmtShort(date))), h('b', { class: 'num' }, money(val)), statusPill(g));
    openSheet(`13º salário ${year}`, h('div', { class: 'stack' },
      h('div', { class: 'card' }, h('table', { class: 'comp' }, h('tbody', null,
        h('tr', null, h('td', null, `Bruto (${t.avos}/12 avos)`), h('td', { class: 'num' }, money(t.gross))),
        t.nightAvg ? h('tr', null, h('td', { class: 'xs mut' }, 'inclui média do adicional noturno'), h('td', { class: 'num xs mut' }, money(t.nightAvg))) : null,
        h('tr', null, h('td', null, 'INSS'), h('td', { class: 'num neg' }, '− ' + money(t.inss))),
        h('tr', null, h('td', null, 'IRRF'), h('td', { class: 'num neg' }, '− ' + money(t.irrf))),
        h('tr', { class: 'tot' }, h('td', null, 'Líquido total'), h('td', { class: 'num' }, money(t.p1 + t.p2)))))),
      h('div', { class: 'card' }, line('1ª parcela (sem descontos)', t.p1Date, t.p1, g1), line('2ª parcela (com INSS e IRRF)', t.p2Date, t.p2, g2)),
      h('div', { class: 'xs mut' }, 'A 1ª parcela é metade do bruto, sem descontos. INSS e IRRF do 13º incidem sobre o valor cheio e saem na 2ª parcela. Os pagamentos aparecem em Pagamentos a partir de 1º de novembro.')));
  }

  function openCltPayDetail(g) {
    const j = job(g.jobId); if (!j) { closeSheet(); return; }
    const body = h('div', { class: 'stack' });
    body.append(dhead(j.name, j.color, statusPill(g)));
    body.append(h('div', null, h('div', { class: 'sm mut' }, g.label), h('div', { class: 'num b', style: 'font-size:28px' }, money(g.total)), h('div', { class: 'sm mut' }, `Pagamento em ${fmtLong(g.payDate)}`)));
    if (g.ben) {
      body.append(h('div', { class: 'card stack' }, h('div', { class: 'sm' }, `${g.benName} de ${ymLabel(g.ym)}, crédito em ${fmtLong(g.payDate)}.`), h('div', { class: 'xs mut' }, 'Benefício não entra no líquido do holerite nem nos totais de recebido e a receber. Para mudar valor ou data, edite o emprego.'),
        h('button', { class: 'btn block', onclick: () => { closeSheet(true); openCltJob(j); } }, icon('pen'), 'Editar benefícios')));
    } else if (g.ym) {
      const p = payrollOf(j, g.ym);
      body.append(h('div', { class: 'card' }, holeriteTable(p)));
      body.append(h('button', { class: 'btn block', onclick: () => { ui.cltId = j.id; ui.cltYm = g.ym; ui.tab = 'clt'; closeSheet(true); render(); window.scrollTo(0, 0); } }, 'Abrir mês na aba CLT'));
    } else openCltThirteenthInline(body, j, g.year);
    body.append(payActions(g), shareBtn(g));
    openSheet(g.ben ? 'Detalhe do benefício' : 'Detalhe do pagamento', body);
  }
  function openCltThirteenthInline(body, j, year) {
    const t = C.thirteenth(j, year, S.settings);
    body.append(h('div', { class: 'card' }, h('table', { class: 'comp' }, h('tbody', null,
      h('tr', null, h('td', null, `13º bruto (${t.avos}/12)`), h('td', { class: 'num' }, money(t.gross))),
      t.nightAvg ? h('tr', null, h('td', { class: 'xs mut' }, 'inclui média do adicional noturno'), h('td', { class: 'num xs mut' }, money(t.nightAvg))) : null,
      h('tr', null, h('td', null, '1ª parcela'), h('td', { class: 'num' }, money(t.p1))),
      h('tr', null, h('td', null, 'INSS'), h('td', { class: 'num neg' }, '− ' + money(t.inss))),
      h('tr', null, h('td', null, 'IRRF'), h('td', { class: 'num neg' }, '− ' + money(t.irrf))),
      h('tr', { class: 'tot' }, h('td', null, '2ª parcela'), h('td', { class: 'num' }, money(t.p2)))))));
  }

  function openCltJob(existing) {
    const def = { id: uid(), name: '', color: COLORS[(S.companies.length + jobs().length) % COLORS.length], salary: 0, dependents: 0, admission: '', trackFrom: curYm(),
      sched: { start: '08:00', end: '17:00', brk: 60, days: [1, 2, 3, 4, 5] }, divisor: 0, payRule: { type: 'util', n: 5, day: 5, adjust: 'prev' },
      advance: { on: false, day: 20, pct: 40, adjust: 'prev' }, d13: { p1: { m: 11, d: 30 }, p2: { m: 12, d: 20 } }, adicionais: [], benefits: [], vt: { on: false, cap: 0 }, health: 0, outros: [],
      scale: { type: '5x2', anchor: '' }, night: true };
    const j = Object.assign(def, existing ? JSON.parse(JSON.stringify(existing)) : {});
    j.sched = Object.assign({ start: '', end: '', brk: 0, days: [] }, j.sched); j.payRule = Object.assign({ n: 5, day: 5, adjust: 'prev' }, j.payRule);
    j.advance = Object.assign({ day: 20, pct: 40, adjust: 'prev' }, j.advance); j.d13 = Object.assign({ p1: { m: 11, d: 30 }, p2: { m: 12, d: 20 } }, j.d13);
    j.vt = Object.assign({ on: false, cap: 0 }, j.vt);
    j.scale = Object.assign({ type: '5x2', anchor: '' }, j.scale); // emprego antigo sem escala = 5x2
    if (j.night == null) j.night = true;
    const body = h('div', { class: 'stack' });
    const numIn = (obj, key, min, max, label, step) => { const i = h('input', { type: 'number', inputmode: 'numeric', min: String(min), max: String(max), step: step || '1', value: String(obj[key] == null ? '' : obj[key]), 'aria-label': label }); i.addEventListener('input', () => { const v = parseFloat(i.value); obj[key] = isNaN(v) ? min : Math.min(max, Math.max(min, v)); }); return i; };
    const sel = (obj, key, opts, label, after) => { const s = h('select', { 'aria-label': label }, opts.map(([k, l]) => h('option', { value: k, selected: String(obj[key]) === String(k) }, l))); s.addEventListener('change', () => { obj[key] = isNaN(+s.value) || s.value === '' ? s.value : +s.value; if (after) after(); }); return s; };
    const ADJ = [['prev', 'Antecipar p/ dia útil anterior'], ['next', 'Passar p/ próximo dia útil'], ['none', 'Manter o dia']];
    function build() {
      body.replaceChildren();
      const nameIn = h('input', { type: 'text', value: j.name, placeholder: 'Ex.: Empresa Alfa', maxlength: '40' }); nameIn.addEventListener('input', () => { j.name = nameIn.value; });
      body.append(field('Nome da empresa', nameIn));
      body.append(h('div', { class: 'field' }, h('span', null, 'Cor'), h('div', { class: 'swatches' }, COLORS.map(col => h('button', { type: 'button', 'aria-label': 'Cor ' + col, 'aria-pressed': String(j.color === col), style: `background:${col}`, onclick: () => { j.color = col; build(); } })))));
      body.append(h('div', { class: 'field' }, h('span', null, 'Salário bruto mensal'), moneyInput(j.salary, v => { j.salary = v || 0; }, { big: true, label: 'Salário bruto' })));
      const adm = h('input', { type: 'date', value: j.admission || '', 'aria-label': 'Data de admissão' }); adm.addEventListener('change', () => { j.admission = adm.value; });
      const trk = h('input', { type: 'month', value: j.trackFrom || '', 'aria-label': 'Acompanhar a partir de' }); trk.addEventListener('change', () => { if (trk.value) j.trackFrom = trk.value; });
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Contrato'),
        h('div', { class: 'grid2' }, field('Dependentes (IR)', numIn(j, 'dependents', 0, 20, 'Dependentes')), field('Admissão (opcional)', adm)),
        field('Acompanhar a partir de (mês)', trk),
        h('div', { class: 'xs mut' }, 'A admissão serve para o 13º proporcional e o FGTS. O app só gera pagamentos a partir do mês escolhido em “Acompanhar a partir de”.')));
      // escala + horário
      const sIn = h('input', { type: 'time', value: j.sched.start, 'aria-label': 'Entrada' }); sIn.addEventListener('change', () => { j.sched.start = sIn.value; build(); });
      const eIn = h('input', { type: 'time', value: j.sched.end, 'aria-label': 'Saída' }); eIn.addEventListener('change', () => { j.sched.end = eIn.value; build(); });
      const brkIn = numIn(j.sched, 'brk', 0, 600, 'Intervalo', '5'); brkIn.addEventListener('change', build);
      const is2x2 = j.scale.type === '2x2';
      const wm = C.workedMinutes(j.sched.start, j.sched.end, j.sched.brk);
      const perWeek = is2x2 ? 3.5 : j.sched.days.length;
      const scaleBox = h('div', { class: 'stack' });
      if (is2x2) {
        const anchorIn = h('input', { type: 'date', value: j.scale.anchor || '', 'aria-label': 'Primeiro dia de trabalho do ciclo' });
        anchorIn.addEventListener('change', () => { j.scale.anchor = anchorIn.value; build(); });
        const next = C.nextScaleWorkDays(j, todayStr(), 4, S.settings);
        scaleBox.append(
          field('Primeiro dia de trabalho do ciclo', anchorIn),
          h('div', { class: 'xs mut' }, 'Você trabalha 2 dias, folga 2 dias, em turno de 12h. Informe um dia em que você trabalhou (o 1º dos dois) e o app monta o ciclo daí para frente e para trás — inclusive em feriados e fins de semana.'),
          j.scale.anchor && next.length
            ? h('span', { class: 'pill pri', style: 'align-self:flex-start;white-space:normal' }, 'Próximos trabalhos: ' + next.map(fmtShort).join(' · '))
            : h('div', { class: 'xs', style: 'color:var(--warn);font-weight:700' }, 'Falta o 1º dia do ciclo para o app saber seus dias de trabalho e folga.'));
      } else {
        const days = h('div', { class: 'days7', role: 'group', 'aria-label': 'Dias de trabalho' }, ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((l, i) => h('button', { type: 'button', 'aria-label': DOWFULL[i], 'aria-pressed': String(j.sched.days.includes(i)), onclick: () => { const k = j.sched.days.indexOf(i); if (k >= 0) j.sched.days.splice(k, 1); else j.sched.days.push(i); build(); } }, l)));
        scaleBox.append(
          h('div', { class: 'field' }, h('span', null, 'Dias que você trabalha (os outros são folga)'), days),
          h('div', { class: 'sm b' }, scaleSummary(j)),
          j.sched.days.length !== 5 ? h('div', { class: 'xs mut' }, `Você marcou ${j.sched.days.length} dia${j.sched.days.length === 1 ? '' : 's'} de trabalho. Sem problema se a sua escala for outra (ex.: 6x1) — o app usa os dias marcados e pula os feriados.`) : null);
      }
      // adicional noturno automático a partir do horário
      const sumAdPrev = (j.adicionais || []).filter(a => a.name).reduce((acc, a) => acc + (a.kind === 'pct' ? Math.round(j.salary * (a.value || 0) / 100) : Math.round(a.value || 0)), 0);
      const hourlyPrev = (j.salary + sumAdPrev) / C.cltDivisor(j);
      const nightPrev = C.nightInfo(j, curYm(), S.settings, hourlyPrev);
      const nightRaw = C.nightMinutes(j.sched.start, j.sched.end);
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Escala e horário de trabalho'),
        field('Escala', sel(j.scale, 'type', [['5x2', '5x2 — dias da semana que eu escolher'], ['2x2', '2x2 — trabalha 2 dias, folga 2 (12h)']], 'Escala', build)),
        h('div', { class: 'grid2' }, field('Entrada', sIn), field('Saída', eIn)), field('Intervalo (minutos)', brkIn),
        scaleBox,
        h('span', { class: 'pill pri', style: 'align-self:flex-start;white-space:normal' }, wm == null ? 'Defina entrada e saída' : `${C.fmtHours(wm)} por dia · ${C.fmtHours(Math.round(wm * perWeek))} por semana em média`),
        h('div', { class: 'row between' }, h('div', null, h('b', null, 'Paga adicional noturno'), h('div', { class: 'xs mut' }, 'Calculado pelo horário: 20% sobre as horas entre 22h e 5h, hora reduzida de 52min30s, intervalo descontado proporcionalmente. Desligue se já lança manualmente.')), toggle(j.night, v => { j.night = v; build(); }, 'Paga adicional noturno')),
        nightRaw > 0
          ? h('div', { class: 'sm' }, j.night
              ? `Seu turno tem ${C.fmtHours(nightRaw)} noturnas por dia (${fmtHoursDec(nightPrev.paidHoursPerShift)} pagas). Neste mês: ≈ ${fmtHoursDec(nightPrev.paidHours)} · ${money(nightPrev.value)} de adicional.`
              : `Seu turno tem ${C.fmtHours(nightRaw)} noturnas por dia, mas o cálculo automático está desligado.`)
          : h('div', { class: 'xs mut' }, 'Seu horário não tem horas entre 22h e 5h, então não há adicional noturno.'),
        field('Divisor de horas do mês (opcional)', h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '300', placeholder: `Automático: ${C.cltDivisor(Object.assign({}, j, { divisor: 0 }))}`, value: j.divisor ? String(j.divisor) : '', 'aria-label': 'Divisor', oninput: e => { j.divisor = parseInt(e.target.value, 10) || 0; } }))));
      // pagamento
      const rule = j.payRule;
      const ruleBox = h('div', { class: 'stack' });
      if (rule.type === 'util') ruleBox.append(field('Qual dia útil do mês seguinte?', numIn(rule, 'n', 1, 23, 'Dia útil')));
      else ruleBox.append(h('div', { class: 'grid2' }, field('Dia do mês seguinte', numIn(rule, 'day', 1, 31, 'Dia')), field('Se cair em fim de semana', sel(rule, 'adjust', ADJ, 'Ajuste'))));
      const p1 = j.d13.p1, p2 = j.d13.p2;
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Pagamento do salário'),
        sel(rule, 'type', [['util', 'Nº dia útil do mês seguinte'], ['dia', 'Dia fixo do mês seguinte']], 'Regra', build), ruleBox,
        h('div', { class: 'row between' }, h('b', null, 'Adiantamento (vale)'), toggle(j.advance.on, v => { j.advance.on = v; build(); }, 'Adiantamento')),
        j.advance.on ? h('div', { class: 'stack' }, h('div', { class: 'grid2' }, field('Dia do mês', numIn(j.advance, 'day', 1, 31, 'Dia do adiantamento')), field('% do salário', numIn(j.advance, 'pct', 1, 100, 'Percentual'))), field('Se cair em fim de semana', sel(j.advance, 'adjust', ADJ, 'Ajuste do adiantamento'))) : null,
        h('div', { class: 'xs mut' }, 'Adiantamento é pago na competência, sem descontos, e abatido do salário. 13º: 1ª parcela e 2ª parcela nas datas abaixo (caindo em fim de semana, antecipa).'),
        h('div', { class: 'grid2' }, field('13º 1ª parcela: dia', numIn(p1, 'd', 1, 31, 'Dia 1ª parcela')), field('mês (1–12)', numIn(p1, 'm', 1, 12, 'Mês 1ª parcela'))),
        h('div', { class: 'grid2' }, field('13º 2ª parcela: dia', numIn(p2, 'd', 1, 31, 'Dia 2ª parcela')), field('mês (1–12)', numIn(p2, 'm', 1, 12, 'Mês 2ª parcela')))));
      // listas
      const listEditor = (title, hint, arr, make, rowFn, addLabel) => {
        const box = h('div', { class: 'sub' }, h('h3', null, title), hint ? h('div', { class: 'xs mut' }, hint) : null);
        arr.forEach((x, i) => box.append(rowFn(x, i)));
        box.append(h('button', { class: 'btn sm', type: 'button', onclick: () => { arr.push(make()); build(); } }, icon('plus'), addLabel));
        return box;
      };
      const kindRow = (x, i, arr, kinds) => {
        const nm = h('input', { type: 'text', value: x.name, placeholder: 'Nome', maxlength: '40' }); nm.addEventListener('input', () => { x.name = nm.value; });
        const valBox = h('div');
        const fill = () => { valBox.replaceChildren(x.kind === 'pct' ? (() => { const n = h('input', { type: 'text', inputmode: 'decimal', value: x.value ? String(x.value).replace('.', ',') : '', placeholder: '% do salário', 'aria-label': 'Percentual' }); n.addEventListener('input', () => { x.value = numVal(n.value); }); return n; })() : moneyInput(x.value, v => { x.value = v || 0; }, { label: 'Valor' })); };
        const k = sel(x, 'kind', kinds, 'Tipo', fill); fill();
        return h('div', { class: 'exrow' }, h('div', { class: 'full' }, nm), k, valBox, h('button', { class: 'btn danger sm full', type: 'button', onclick: () => { arr.splice(i, 1); build(); } }, 'Remover'));
      };
      body.append(listEditor('Adicionais no salário', 'Ex.: periculosidade 30%, insalubridade, gratificação. Entram na base de INSS, IRRF, FGTS e 13º.', j.adicionais, () => ({ id: uid(), name: '', kind: 'pct', value: 0 }), (x, i) => kindRow(x, i, j.adicionais, [['pct', '% do salário'], ['fixed', 'Valor fixo']]), 'Adicionar adicional'));
      const vtCap = h('div', { class: 'field' }, h('span', null, 'Custo real do VT no mês (opcional; limita o desconto)'), moneyInput(j.vt.cap, v => { j.vt.cap = v || 0; }, { label: 'Custo do VT' }));
      body.append(h('div', { class: 'sub' }, h('h3', null, 'Descontos'),
        h('div', { class: 'row between' }, h('div', null, h('b', null, 'Vale-transporte'), h('div', { class: 'xs mut' }, 'Desconta até 6% do salário base')), toggle(j.vt.on, v => { j.vt.on = v; build(); }, 'Vale-transporte')),
        j.vt.on ? vtCap : null,
        h('div', { class: 'field' }, h('span', null, 'Plano de saúde / odontológico (por mês)'), moneyInput(j.health, v => { j.health = v || 0; }, { label: 'Plano de saúde' }))));
      body.append(listEditor('Outros descontos', 'Ex.: coparticipação, seguro de vida, mensalidade sindical, consignado.', j.outros, () => ({ id: uid(), name: '', kind: 'fixed', value: 0 }), (x, i) => kindRow(x, i, j.outros, [['fixed', 'Valor fixo'], ['pct', '% do salário']]), 'Adicionar desconto'));
      body.append(listEditor('Benefícios', 'Vale-alimentação, vale-refeição etc. Não entram no líquido nem nos totais, mas aparecem em Pagamentos na data de crédito.', j.benefits, () => ({ id: uid(), name: '', value: 0, rule: { type: 'util', n: 1, day: 1, adjust: 'prev', when: 'same' } }), (x, i) => {
        x.rule = Object.assign({ type: 'util', n: 1, day: 1, adjust: 'prev', when: 'same' }, x.rule);
        const nm = h('input', { type: 'text', value: x.name, placeholder: 'Nome', maxlength: '40' }); nm.addEventListener('input', () => { x.name = nm.value; });
        const r = x.rule;
        return h('div', { class: 'exrow' }, h('div', { class: 'full' }, nm), h('div', { class: 'full' }, moneyInput(x.value, v => { x.value = v || 0; }, { label: 'Valor mensal' })),
          sel(r, 'when', [['same', 'Mesmo mês'], ['prev', 'Mês anterior']], 'Mês do crédito'),
          sel(r, 'type', [['util', 'Nº dia útil'], ['dia', 'Dia fixo']], 'Tipo de data', build),
          r.type === 'util' ? field('Qual dia útil?', numIn(r, 'n', 1, 23, 'Dia útil')) : field('Dia do mês', numIn(r, 'day', 1, 31, 'Dia')),
          r.type === 'dia' ? sel(r, 'adjust', [['prev', 'Antecipar'], ['next', 'Adiar'], ['none', 'Manter']], 'Fim de semana') : null,
          h('button', { class: 'btn danger sm full', type: 'button', onclick: () => { j.benefits.splice(i, 1); build(); } }, 'Remover'));
      }, 'Adicionar benefício'));
      const acts = h('div', { class: 'stack sheet-actions' }, h('button', { class: 'btn pri block', type: 'button', onclick: saveJob }, 'Salvar emprego'));
      if (existing) acts.append(twoStep('Excluir emprego', 'Excluir emprego e ajustes dos meses', () => {
        S.clt = S.clt.filter(x => x.id !== j.id);
        Object.keys(S.cltMonths).forEach(k => { if (k.startsWith(j.id + '|')) delete S.cltMonths[k]; });
        Object.keys(S.confirmed).forEach(k => { if (k.startsWith(`clt:${j.id}:`)) delete S.confirmed[k]; });
        ui.cltId = null; save(); toast('Emprego excluído'); closeSheet();
      }));
      body.append(acts);
    }
    function saveJob() {
      if (!j.name.trim()) { toast('Dê um nome à empresa'); return; }
      if (!j.salary) { toast('Informe o salário bruto'); return; }
      if (!/^\d{4}-\d{2}$/.test(j.trackFrom || '')) { toast('Escolha o mês de início do acompanhamento'); return; }
      if (!!j.sched.start !== !!j.sched.end) { toast('Informe a entrada e a saída (ou deixe as duas vazias)'); return; }
      if (j.scale.type === '2x2' && !j.scale.anchor) { toast('Informe o primeiro dia de trabalho do ciclo 2x2'); return; }
      if (j.scale.type !== '2x2' && !j.sched.days.length) { toast('Marque pelo menos um dia de trabalho na escala'); return; }
      j.name = j.name.trim();
      j.adicionais = j.adicionais.filter(x => x.name.trim()); j.outros = j.outros.filter(x => x.name.trim()); j.benefits = j.benefits.filter(x => x.name.trim());
      const i = S.clt.findIndex(x => x.id === j.id);
      if (i >= 0) S.clt[i] = j; else S.clt.push(j);
      ui.cltId = j.id; ui.cltYm = null; save(); toast('Emprego salvo'); closeSheet();
    }
    build();
    openSheet(existing ? 'Editar emprego CLT' : 'Novo emprego CLT', body);
  }

  /* ---------- navegação e render ---------- */
  const TABS = [['home', 'Início', 'home'], ['cal', 'Calendário', 'cal'], ['pay', 'Pagamentos', 'pay'], ['clt', 'CLT', 'work'], ['biz', 'Ajustes', 'gear']];
  const tabsNow = () => TABS.filter(([k]) => k !== 'clt' || jobs().length > 0);
  function buildNav() {
    const nav = document.querySelector('nav.tabbar');
    if (!nav) return;
    const tabs = tabsNow();
    nav.style.gridTemplateColumns = `repeat(${tabs.length},1fr)`;
    const pending = groups().filter(g => g.status === 'confirmar').length;
    nav.replaceChildren(...tabs.map(([k, l, ic]) => h('button', { 'data-tab': k, type: 'button',
      'aria-label': k === 'pay' && pending ? `Pagamentos, ${pending} a confirmar` : l,
      onclick: () => { if (ui.tab !== k) { ui.tab = k; ui.selMode = false; ui.sel.clear(); closeSheet(true); render(); window.scrollTo(0, 0); } } },
      h('span', { class: 'nav-ic' }, icon(ic), k === 'pay' && pending ? h('span', { class: 'badge', 'aria-hidden': 'true' }, String(pending)) : null), l)));
    nav.querySelectorAll('button').forEach(b => b.getAttribute('data-tab') === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  }
  function countUp(root) {
    if (navigator.webdriver || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.querySelectorAll('.mpill b, .ctr b, .stats b.num, .next .v, .mtitle small').forEach(el => {
      const m = /^R\$\s*([\d.]+),(\d\d)$/.exec(el.textContent.trim()); if (!m) return;
      const end = Number(m[1].replace(/\./g, '')) * 100 + Number(m[2]), txt = el.textContent, t0 = performance.now();
      const step = now => { const k = Math.min(1, (now - t0) / 600), e = 1 - Math.pow(1 - k, 3); el.textContent = k >= 1 ? txt : money(Math.round(end * e)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function render() {
    if (ui.tab === 'clt' && !jobs().length) ui.tab = 'biz';
    applyMode();
    buildNav();
    const main = document.getElementById('view');
    const views = { home: viewHome, cal: viewCal, pay: viewPay, clt: viewClt, biz: viewBiz };
    const keepScroll = main.dataset.tab === ui.tab ? window.scrollY : 0;
    const changed = main.dataset.tab && main.dataset.tab !== ui.tab, order = TABS.map(x => x[0]);
    const dirCls = changed ? (order.indexOf(ui.tab) > order.indexOf(main.dataset.tab) ? 'tab-fwd' : 'tab-back') : '';
    main.dataset.tab = ui.tab;
    main.replaceChildren(views[ui.tab]());
    if (testMode) main.prepend(h('div', { class: 'testbanner', role: 'status' },
      h('span', null, h('b', null, 'MODO TESTE'), ' — ambiente zerado, seus dados estão guardados'),
      h('button', { class: 'btn', type: 'button', onclick: toggleTestMode }, 'Sair')));
    if (ui.tab !== 'cal') ui.offMode = false;
    window.scrollTo(0, keepScroll);
    if (dirCls && main.firstChild) main.firstChild.classList.add(dirCls);
    if (changed) countUp(main);
    const artIcon = { home: 'home', cal: 'cal', pay: 'pay', clt: 'work', biz: 'biz' }[ui.tab];
    main.querySelectorAll('.empty:not(.hasart)').forEach(el => { el.classList.add('hasart'); el.prepend(h('div', { class: 'art', 'aria-hidden': 'true' }, icon(artIcon))); });
  }
  function boot() {
    try {
      const tab = new URLSearchParams(location.search).get('tab');
      if (['home', 'cal', 'pay', 'biz'].includes(tab)) ui.tab = tab;
      else if (tab === 'clt') ui.tab = jobs().length ? 'clt' : 'biz';
    } catch (_) { /* sem URL */ }
    applyAccent(); applyMode(); render();
    if (corruptWarn) setTimeout(() => toast('Os dados salvos estavam corrompidos. Guardei uma cópia do conteúdo original e o app abriu vazio — restaure um backup se tiver.', { long: true }), 400);
    window.addEventListener('popstate', () => {
      if (suppressPop) { suppressPop = false; return; }
      if (sheetEl) { sheetPushed = false; closeSheet(false, true); }
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheetEl) render(); });
  }
  window.__diarias = { get state() { return S; }, get testMode() { return testMode; }, ui, render, C, toggleTestMode };
  boot();
})();
