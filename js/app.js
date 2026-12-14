// Screens and navigation.
{
  const $ = s => document.querySelector(s);
  const view = $('#view'), sheet = $('#sheet');
  const t = EI.t;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = () => EI.state;
  const byId = id => S().words.find(w => w.id === id);
  const cat = id => S().categories.find(c => c.id === id);

  let route = { name: 'home' };   // home | cat | practice | done | terms
  let session = null;             // current practice round
  let search = '';
  let confirmDel = null;          // id of the thing waiting for a second "delete" tap

  // ---------- helpers ----------
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toast.tm); toast.tm = setTimeout(() => { el.hidden = true; }, 1800);
  }
  function applyStaticTexts() {
    document.documentElement.lang = S().settings.lang;
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    $('#open-settings').setAttribute('aria-label', t('settings'));
    $('#tab-vocab').classList.toggle('on', route.name !== 'terms');
    $('#tab-terms').classList.toggle('on', route.name === 'terms');
  }
  function go(r) { route = r; confirmDel = null; render(); window.scrollTo(0, 0); }
  function counts(words) {
    const c = { new: 0, learning: 0, learned: 0 };
    words.forEach(w => { c[EI.status(w)]++; });
    return c;
  }
  function bar(c, total) {
    if (!total) return '<div class="bar"></div>';
    const pct = n => (n / total * 100).toFixed(1) + '%';
    return `<div class="bar"><i class="l" style="width:${pct(c.learned)}"></i><i class="m" style="width:${pct(c.learning)}"></i></div>`;
  }

  // ---------- screens ----------
  function render() {
    applyStaticTexts();
    if (route.name === 'cat' && !cat(route.id)) route = { name: 'home' };
    if (route.name === 'home') view.innerHTML = homeView();
    else if (route.name === 'cat') view.innerHTML = catView(route.id);
    else if (route.name === 'practice') view.innerHTML = practiceView();
    else if (route.name === 'done') view.innerHTML = doneView();
    else if (route.name === 'terms') view.innerHTML = termsView();
    const s = $('#word-search'); if (s && route.focusSearch) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
    const first = view.querySelector('[data-autofocus]'); if (first && route.name === 'practice') first.focus({ preventScroll: true });
  }

  function homeView() {
    const words = S().words, cats = S().categories;
    const due = words.filter(w => (w.translation || w.paraphrase) && EI.isDue(w)).length;
    const c = counts(words);
    if (!cats.length) {
      return `<h1>${esc(t('tabVocab'))}</h1>
      <section class="empty">
        <h2>${esc(t('noCatsTitle'))}</h2>
        <p class="muted">${esc(t('noCatsText'))}</p>
        <button class="btn primary big" data-act="new-cat">${esc(t('newCategory'))}</button>
      </section>`;
    }
    const hard = words.filter(w => w.p && w.p.wrong > 0)
      .sort((a, b) => (b.p.wrong - b.p.right * 0.5) - (a.p.wrong - a.p.right * 0.5)).slice(0, 6);
    return `
    <div class="hero">
      <div class="due">
        <div><div class="n">${due}</div><div>${esc(t('dueToday'))}</div></div>
        ${words.length
          ? `<button class="btn big" data-act="start" data-cat="">${esc(t('startRound'))}</button>
             ${due ? '' : `<p class="small">${esc(t('nothingDue'))}</p>`}`
          : `<p>${esc(t('noWordsAtAll'))}</p>`}
      </div>
      <div class="figs">
        <div class="fig"><b>${EI.streak()}</b><span>${esc(t('streak'))}</span></div>
        <div class="fig"><b>${words.length}</b><span>${esc(t('words'))}</span></div>
        <div class="fig"><b>${c.learned}</b><span>${esc(t('learned'))}</span></div>
        <div class="fig"><b>${c.learning}</b><span>${esc(t('learning'))}</span></div>
      </div>
    </div>
    <section>
      <div class="row spread"><h2>${esc(t('categories'))}</h2>
        <button class="btn" data-act="new-cat">+ ${esc(t('newCategory'))}</button></div>
      <div class="list">
        ${cats.map(k => {
          const ws = words.filter(w => w.catId === k.id), cc = counts(ws);
          const d = ws.filter(EI.isDue).length;
          return `<button class="item" data-act="open-cat" data-id="${esc(k.id)}">
            <div class="grow"><div class="row spread"><h3>${esc(k.name)}</h3>
              <span class="chip">${ws.length} ${esc(t('words'))}${d ? ' · ' + d + ' ' + esc(t('dueToday').toLowerCase()) : ''}</span></div>
              ${bar(cc, ws.length)}
              <div class="legend"><span><i style="background:var(--good)"></i>${cc.learned} ${esc(t('learned'))}</span>
              <span><i style="background:var(--mid)"></i>${cc.learning} ${esc(t('learning'))}</span>
              <span><i style="background:var(--line)"></i>${cc.new} ${esc(t('newW'))}</span></div>
            </div></button>`;
        }).join('')}
      </div>
    </section>
    ${hard.length ? `<section><h2>${esc(t('hardest'))}</h2>
      <div class="hard">${hard.map(w => `<div><b>${esc(w.word)}</b> <span class="muted">${esc(w.translation)}</span></div>
        <div class="muted small">${esc(t('wrongTimes', { n: w.p.wrong }))}</div>`).join('')}</div></section>` : ''}
    <p class="muted small" style="margin-top:28px">${esc(EI.cloud.ready ? t('storageNote') : t('storageLocal'))}</p>`;
  }

  function catView(id) {
    const k = cat(id);
    const all = S().words.filter(w => w.catId === id);
    const q = search.trim().toLowerCase();
    const ws = q ? all.filter(w => [w.word, w.translation, w.paraphrase].join(' ').toLowerCase().includes(q)) : all;
    ws.sort((a, b) => a.word.localeCompare(b.word));
    return `
    <button class="btn ghost" data-act="home">← ${esc(t('back'))}</button>
    <div class="row spread" style="margin-top:8px">
      <h1>${esc(k.name)}</h1>
      <button class="btn" data-act="edit-cat" data-id="${esc(k.id)}">${esc(t('rename'))}</button>
    </div>
    <p class="muted">${all.length} ${esc(t('words'))}</p>
    <div class="row" style="margin-top:18px">
      <button class="btn primary big" data-act="new-word" data-cat="${esc(k.id)}">+ ${esc(t('addWord'))}</button>
      ${all.length ? `<button class="btn big" data-act="start" data-cat="${esc(k.id)}">${esc(t('practiseCat'))}</button>` : ''}
    </div>
    ${all.length ? `<div style="margin-top:20px"><input type="search" id="word-search" placeholder="${esc(t('search'))}" value="${esc(search)}" aria-label="${esc(t('search'))}"></div>` : ''}
    <div class="list">
      ${all.length ? ws.map(w => `<button class="item word-row" data-act="edit-word" data-id="${esc(w.id)}">
        <div class="grow"><div class="w">${esc(w.word)}</div>
          <div class="sub">${esc(w.translation || '')}${w.translation && w.paraphrase ? ' · ' : ''}${w.paraphrase ? '<i>' + esc(w.paraphrase) + '</i>' : ''}</div></div>
        <span class="chip">${esc(t(EI.status(w) === 'new' ? 'newW' : EI.status(w)))}</span>
      </button>`).join('') : `<div class="empty"><p class="muted">${esc(t('noWords'))}</p></div>`}
    </div>`;
  }

  function termsView() {
    return `<h1>${esc(t('tabTerms'))}</h1>
    <section class="empty"><h2>${esc(t('termsSoon'))}</h2><p class="muted">${esc(t('termsSoonText'))}</p>
    <button class="btn" data-act="home">${esc(t('tabVocab'))}</button></section>`;
  }

  // ---------- practice ----------
  function startRound(catId) {
    const queue = EI.buildRound(catId || null);
    if (!queue.length) { toast(t('noWordsAtAll')); return; }
    session = { catId, queue, i: 0, first: queue.length, firstOk: 0, card: null };
    prepareCard();
    go({ name: 'practice' });
  }
  function prepareCard() {
    const item = session.queue[session.i];
    const w = byId(item.id);
    if (!w) { session.queue.splice(session.i, 1); if (session.i < session.queue.length) prepareCard(); return; }
    session.card = {
      w, repeat: item.repeat, dir: EI.nextDir(w),
      needTr: !!w.translation, needPa: !!w.paraphrase,
      tr: '', pa: '', showTr: false, showPa: false,
      checked: false, trRes: null, paRes: null, grading: false, aiError: null, aiMissing: false, error: '',
    };
  }

  function practiceView() {
    if (!session || !session.card) return homeView();
    const c = session.card, w = c.w;
    const n = session.queue.length, i = session.i + 1;
    const rev = c.needTr && c.dir === 1;
    const shown = rev ? w.translation : w.word;
    const dirLabel = c.needTr ? (rev ? t('dirDeEn') : t('dirEnDe')) : '';
    const trSolution = rev ? w.word : w.translation;
    const dis = c.checked ? 'disabled' : '';
    let html = `
    <div class="row spread"><span class="muted small">${esc(t('cardOf', { i, n }))}${c.repeat ? ' · ' + esc(t('repeat')) : ''}</span>
      <button class="btn ghost" data-act="end-round">${esc(t('endRound'))}</button></div>
    <div class="prog"><i style="width:${(session.i / n * 100).toFixed(1)}%"></i></div>
    <div class="card">
      ${dirLabel ? `<div class="dir">${esc(dirLabel)}</div>` : ''}
      <div class="prompt">${esc(shown)}</div>`;
    if (c.needTr) {
      html += `<div class="ask">
        <label for="ans-tr">${esc(rev ? t('askTrEn') : t('askTrDe'))}</label>
        <input type="text" id="ans-tr" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(c.tr)}" ${dis || (c.showTr ? 'disabled' : '')} ${!c.checked ? 'data-autofocus' : ''}>
        ${c.showTr && !c.checked ? `<div class="reveal">${esc(trSolution)}</div>` : ''}
        ${!c.checked && !c.showTr ? `<button class="btn ghost" data-act="show-tr">${esc(t('showAnswer'))}</button>` : ''}
      </div>`;
    }
    if (c.needPa) {
      html += `<div class="ask">
        <label for="ans-pa">${esc(rev ? t('askPaRev') : t('askPa'))}</label>
        <textarea id="ans-pa" ${dis || (c.showPa ? 'disabled' : '')} ${!c.needTr && !c.checked ? 'data-autofocus' : ''}>${esc(c.pa)}</textarea>
        ${c.showPa && !c.checked ? `<div class="reveal">${esc(w.paraphrase)}</div>` : ''}
        ${!c.checked && !c.showPa ? `<button class="btn ghost" data-act="show-pa">${esc(t('showAnswer'))}</button>` : ''}
      </div>`;
    }
    if (c.error) html += `<p class="err">${esc(c.error)}</p>`;

    if (c.checked) {
      if (c.needTr) {
        const r = c.trRes;
        const cls = r === 'exact' || r === 'typo' ? 'ok' : 'no';
        const label = r === 'exact' ? t('correct') : r === 'typo' ? t('typoOk') : c.showTr ? t('revealed') : t('wrong');
        html += `<div class="res ${cls}"><h3><span class="tag">${esc(label)}</span></h3>
          <dl>${!c.showTr ? `<div><dt>${esc(t('yourAnswer'))}</dt><dd>${esc(c.tr)}</dd></div>` : ''}
          <div><dt>${esc(t('solution'))}</dt><dd>${esc(trSolution)}</dd></div></dl></div>`;
      }
      if (c.needPa) html += paResultHtml(c);
      if (w.example && !c.grading) html += `<p class="example">${esc(w.example)}</p>`;
    }
    html += `<div class="actions">`;
    if (!c.checked) html += `<button class="btn primary big" data-act="check">${esc(t('check'))}</button>`;
    else if (!c.grading && !(c.aiMissing && c.paRes == null)) {
      const last = session.i + 1 >= session.queue.length;
      html += `<button class="btn primary big" data-act="next" data-autofocus>${esc(last ? t('finish') : t('next'))}</button>`;
    }
    html += `</div></div>`;
    return html;
  }

  function paResultHtml(c) {
    const w = c.w;
    if (c.showPa) {
      return `<div class="res no"><h3><span class="tag">${esc(t('revealed'))}</span></h3>
        <dl><div><dt>${esc(t('solution'))}</dt><dd>${esc(w.paraphrase)}</dd></div></dl></div>`;
    }
    if (c.grading) return `<div class="think"><span class="dot"></span>${esc(t('grading'))}</div>`;
    if (c.aiMissing) {
      if (c.paRes == null) {
        return `<div class="res part"><p>${esc(t('aiNone'))}</p>
          <dl><div><dt>${esc(t('solution'))}</dt><dd>${esc(w.paraphrase)}</dd></div></dl>
          ${c.aiError ? `<p class="err">${esc(c.aiError)}</p>` : ''}
          <div class="actions"><button class="btn" data-act="self" data-ok="1">${esc(t('selfRight'))}</button>
          <button class="btn" data-act="self" data-ok="0">${esc(t('selfWrong'))}</button>
          ${c.aiError ? `<button class="btn ghost" data-act="retry-ai">${esc(t('retry'))}</button>` : ''}</div></div>`;
      }
      const ok = c.paRes.verdict === 'correct';
      return `<div class="res ${ok ? 'ok' : 'no'}"><h3><span class="tag">${esc(ok ? t('correct') : t('wrong'))}</span></h3>
        <dl><div><dt>${esc(t('solution'))}</dt><dd>${esc(w.paraphrase)}</dd></div></dl></div>`;
    }
    const r = c.paRes;
    const cls = r.verdict === 'correct' ? 'ok' : r.verdict === 'partly' ? 'part' : 'no';
    const label = r.verdict === 'correct' ? t('correct') : r.verdict === 'partly' ? t('partly') : t('wrong');
    return `<div class="res ${cls}"><h3><span class="score">${r.score}/10</span><span class="tag">${esc(label)}</span></h3>
      <dl>
        ${r.good ? `<div><dt>${esc(t('aiGood'))}</dt><dd>${esc(r.good)}</dd></div>` : ''}
        ${r.missing ? `<div><dt>${esc(t('aiMissing'))}</dt><dd>${esc(r.missing)}</dd></div>` : ''}
        ${r.model ? `<div><dt>${esc(t('aiModel'))}</dt><dd>${esc(r.model)}</dd></div>` : ''}
        <div><dt>${esc(t('solution'))}</dt><dd>${esc(w.paraphrase)}</dd></div>
      </dl></div>`;
  }

  function readInputs() {
    const c = session.card;
    const a = $('#ans-tr'), b = $('#ans-pa');
    if (a && !a.disabled) c.tr = a.value;
    if (b && !b.disabled) c.pa = b.value;
  }

  async function check() {
    const c = session.card;
    readInputs();
    if ((c.needTr && !c.showTr && !c.tr.trim()) || (c.needPa && !c.showPa && !c.pa.trim())) {
      c.error = t('needAll'); render(); return;
    }
    c.error = '';
    c.checked = true;
    if (c.needTr) c.trRes = c.showTr ? false : EI.checkTranslation(c.tr, c.dir === 1 ? c.w.word : c.w.translation);
    if (c.needPa && !c.showPa) await gradePa();
    else finishCard();
  }

  async function gradePa() {
    const c = session.card;
    c.grading = true; c.aiError = null; render();
    try {
      c.paRes = await EI.ai.grade({ kind: 'vocab', item: c.w.word, reference: c.w.paraphrase, answer: c.pa });
      c.aiMissing = false;
    } catch (e) {
      c.aiMissing = true;
      c.paRes = null;
      if (e && e.code !== 'unavailable') c.aiError = t('aiErr', { msg: (e && (e.message || e.code)) || '?' });
    }
    c.grading = false;
    if (session && session.card === c) {
      if (c.paRes) finishCard(); else render();
    }
  }

  // Decide right/wrong for the whole card, update learning progress, then show results.
  function finishCard() {
    const c = session.card;
    const trOk = !c.needTr || c.trRes === 'exact' || c.trRes === 'typo';
    const paOk = !c.needPa || (!c.showPa && c.paRes && c.paRes.verdict === 'correct');
    const ok = trOk && paOk;
    if (!c.recorded) {
      c.recorded = true;
      if (!c.repeat) {
        EI.record(c.w, ok);
        if (ok) session.firstOk++;
        if (c.w.translation) EI.flipDir(c.w);
      }
      if (!ok) session.queue.push({ id: c.w.id, repeat: true });
      EI.save();
    }
    render();
  }

  function next() {
    session.i++;
    if (session.i >= session.queue.length) { go({ name: 'done' }); return; }
    prepareCard();
    render();
    window.scrollTo(0, 0);
  }

  function doneView() {
    const s = session || { first: 0, firstOk: 0, catId: '' };
    return `<div class="empty" style="padding:44px 24px">
      <h1>${esc(t('roundDone'))}</h1>
      <p class="muted">${esc(t('roundSummary', { ok: s.firstOk, n: s.first }))}</p>
      <div class="row" style="justify-content:center">
        <button class="btn primary big" data-act="start" data-cat="${esc(s.catId || '')}">${esc(t('again'))}</button>
        <button class="btn big" data-act="home">${esc(t('home'))}</button>
      </div></div>`;
  }

  // ---------- sheets (dialogs) ----------
  function openSheet(html) {
    sheet.innerHTML = `<div class="box" role="dialog" aria-modal="true">${html}</div>`;
    sheet.hidden = false;
    const f = sheet.querySelector('input,textarea,select'); if (f) f.focus();
  }
  function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; confirmDel = null; }

  function catSheet(id) {
    const k = id ? cat(id) : null;
    openSheet(`<form id="cat-form" data-id="${esc(id || '')}">
      <h2>${esc(k ? t('rename') : t('newCategory'))}</h2>
      <div class="field"><label for="cat-name">${esc(t('catName'))}</label>
        <input type="text" id="cat-name" value="${esc(k ? k.name : '')}" required maxlength="80"></div>
      <div class="actions">
        <button class="btn primary" type="submit">${esc(t('save'))}</button>
        <button class="btn" type="button" data-act="close">${esc(t('cancel'))}</button>
        ${k ? `<button class="btn danger" type="button" data-act="del-cat" data-id="${esc(k.id)}" style="margin-inline-start:auto">${esc(confirmDel === k.id ? t('reallyDelete') : t('del'))}</button>` : ''}
      </div></form>`);
  }

  function wordSheet(id, catId) {
    const w = id ? byId(id) : null;
    const cid = w ? w.catId : catId;
    openSheet(`<form id="word-form" data-id="${esc(id || '')}">
      <h2>${esc(w ? t('editWord') : t('addWord'))}</h2>
      <div class="field"><label for="f-word">${esc(t('fWord'))} <span class="hint">· ${esc(t('fWordHint'))}</span></label>
        <input type="text" id="f-word" value="${esc(w ? w.word : '')}" autocapitalize="off" maxlength="200"></div>
      <div class="field"><label for="f-trans">${esc(t('fTrans'))}</label>
        <input type="text" id="f-trans" value="${esc(w ? w.translation : '')}" maxlength="300">
        <div class="hint">${esc(t('fTransHint'))}</div></div>
      <div class="field"><label for="f-para">${esc(t('fPara'))}</label>
        <textarea id="f-para" maxlength="2000">${esc(w ? w.paraphrase : '')}</textarea>
        <div class="hint">${esc(t('fParaHint'))}</div></div>
      <div class="field"><label for="f-ex">${esc(t('fEx'))}</label>
        <input type="text" id="f-ex" value="${esc(w ? w.example : '')}" maxlength="500">
        <div class="hint">${esc(t('fExHint'))}</div></div>
      <div class="field"><label for="f-cat">${esc(t('fCat'))}</label>
        <select id="f-cat">${S().categories.map(k => `<option value="${esc(k.id)}" ${k.id === cid ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></div>
      <p class="err" id="word-err" hidden></p>
      <div class="actions">
        <button class="btn primary" type="submit">${esc(t('save'))}</button>
        <button class="btn" type="button" data-act="close">${esc(t('cancel'))}</button>
        ${w ? `<button class="btn danger" type="button" data-act="del-word" data-id="${esc(w.id)}" style="margin-inline-start:auto">${esc(confirmDel === w.id ? t('reallyDelete') : t('del'))}</button>` : ''}
      </div></form>`);
  }

  function settingsSheet() {
    const st = S().settings;
    openSheet(`<h2>${esc(t('settings'))}</h2>
      <div class="field"><label>${esc(t('uiLang'))}</label>
        <div class="seg">${[['de', 'Deutsch'], ['en', 'English']].map(([v, l]) =>
          `<button type="button" class="${st.lang === v ? 'on' : ''}" data-act="set-lang" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="field"><label>${esc(t('roundSize'))}</label>
        <div class="seg">${[10, 20, 30, 50].map(v =>
          `<button type="button" class="${Number(st.roundSize) === v ? 'on' : ''}" data-act="set-size" data-v="${v}">${v}</button>`).join('')}</div></div>
      <p class="muted small">${esc(EI.cloud.ready ? t('storageNote') : t('storageLocal'))}</p>
      <div class="actions"><button class="btn primary" data-act="close">${esc(t('close'))}</button></div>`);
  }

  // ---------- events ----------
  function onAct(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, id = b.dataset.id;
    switch (a) {
      case 'home': session = null; go({ name: 'home' }); break;
      case 'new-cat': catSheet(null); break;
      case 'edit-cat': catSheet(id); break;
      case 'open-cat': search = ''; go({ name: 'cat', id }); break;
      case 'new-word': wordSheet(null, b.dataset.cat); break;
      case 'edit-word': wordSheet(id); break;
      case 'close': closeSheet(); break;
      case 'start': startRound(b.dataset.cat); break;
      case 'end-round': session = null; go(route.from || { name: 'home' }); break;
      case 'show-tr': readInputs(); session.card.showTr = true; render(); break;
      case 'show-pa': readInputs(); session.card.showPa = true; render(); break;
      case 'check': check(); break;
      case 'next': next(); break;
      case 'retry-ai': gradePa(); break;
      case 'self': session.card.paRes = { verdict: b.dataset.ok === '1' ? 'correct' : 'wrong' }; finishCard(); break;
      case 'set-lang': S().settings.lang = b.dataset.v; EI.save(); settingsSheet(); render(); break;
      case 'set-size': S().settings.roundSize = Number(b.dataset.v); EI.save(); settingsSheet(); break;
      case 'del-cat':
        if (confirmDel !== id) { confirmDel = id; b.textContent = t('reallyDelete'); return; }
        S().categories = S().categories.filter(k => k.id !== id);
        S().words = S().words.filter(w => w.catId !== id);
        EI.save(); closeSheet(); toast(t('deleted')); go({ name: 'home' }); break;
      case 'del-word':
        if (confirmDel !== id) { confirmDel = id; b.textContent = t('reallyDelete'); return; }
        S().words = S().words.filter(w => w.id !== id);
        EI.save(); closeSheet(); toast(t('deleted')); render(); break;
    }
  }
  view.addEventListener('click', onAct);
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); else onAct(e); });
  $('#go-home').addEventListener('click', () => { session = null; go({ name: 'home' }); });
  $('#tab-vocab').addEventListener('click', () => { session = null; go({ name: 'home' }); });
  $('#tab-terms').addEventListener('click', () => { session = null; go({ name: 'terms' }); });
  $('#open-settings').addEventListener('click', settingsSheet);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !sheet.hidden) closeSheet();
    // Enter in the translation field = check / next
    if (e.key === 'Enter' && route.name === 'practice' && e.target.id === 'ans-tr') {
      e.preventDefault();
      if (!session.card.checked) check();
    }
  });
  view.addEventListener('input', e => {
    if (e.target.id === 'word-search') { search = e.target.value; route.focusSearch = true; render(); route.focusSearch = false; }
  });

  sheet.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'cat-form') {
      const name = $('#cat-name').value.trim();
      if (!name) return;
      if (f.dataset.id) cat(f.dataset.id).name = name;
      else { const k = { id: EI.uid(), name, created: Date.now() }; S().categories.push(k); route = { name: 'cat', id: k.id }; }
      EI.save(); closeSheet(); toast(t('saved')); render();
    }
    if (f.id === 'word-form') {
      const v = id => $(id).value.trim();
      const data = { word: v('#f-word'), translation: v('#f-trans'), paraphrase: v('#f-para'), example: v('#f-ex'), catId: $('#f-cat').value };
      const err = $('#word-err');
      if (!data.word) { err.textContent = t('errWord'); err.hidden = false; return; }
      if (!data.translation && !data.paraphrase) { err.textContent = t('errOne'); err.hidden = false; return; }
      if (f.dataset.id) Object.assign(byId(f.dataset.id), data);
      else S().words.push(Object.assign({ id: EI.uid(), created: Date.now() }, data));
      EI.save(); toast(t('saved'));
      if (f.dataset.id) { closeSheet(); render(); }
      else { render(); wordSheet(null, data.catId); } // ready for the next word
    }
  });

  render();
  EI.initCloud(() => { if (route.name !== 'practice') render(); });
}
