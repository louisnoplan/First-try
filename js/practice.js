// Practice logic: answer checking with typo tolerance, spaced repetition, building rounds.
window.EI = window.EI || {};
(function () {
  // Days until a card comes back, by box. Box 0 = new or just got wrong.
  const INTERVALS = [0, 1, 3, 7, 14, 30, 60];
  const LEARNED_BOX = 3;

  EI.progress = function (w) {
    if (!w.p) w.p = { box: 0, due: EI.today(), seen: 0, right: 0, wrong: 0, dir: 0, last: null };
    return w.p;
  };
  EI.status = function (w) {
    const p = EI.progress(w);
    if (!p.seen) return 'new';
    return p.box >= LEARNED_BOX ? 'learned' : 'learning';
  };
  EI.isDue = w => EI.progress(w).due <= EI.today();

  // Record the first answer of a card in a round.
  EI.record = function (w, ok) {
    const p = EI.progress(w);
    p.seen++;
    p.last = EI.today();
    if (ok) { p.right++; p.box = Math.min(p.box + 1, INTERVALS.length - 1); }
    else { p.wrong++; p.box = 0; }
    p.due = EI.today(INTERVALS[p.box] || 1);
    if (!ok) p.due = EI.today(1); // wrong: back tomorrow (and again at the end of this round)
    const day = EI.today();
    EI.state.days[day] = (EI.state.days[day] || 0) + 1;
  };

  EI.streak = function () {
    let n = 0;
    // A streak still counts if today has no practice yet but yesterday had.
    let i = EI.state.days[EI.today()] ? 0 : -1;
    while (EI.state.days[EI.today(i)]) { n++; i--; }
    return n;
  };

  // ---------- answer checking ----------
  const STRIP = /^(der|die|das|den|dem|des|ein|eine|einen|einer|the|a|an|to)\s+/;
  function clean(s) {
    return String(s || '').toLowerCase()
      .replace(/\(.*?\)/g, ' ')            // "(etw.)" style notes don't count
      .replace(/[.,;:!?"'“”„‘’`´]/g, ' ')
      .replace(/\s+/g, ' ').trim()
      .replace(STRIP, '').trim();
  }
  function lev(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }
  const allowed = len => (len <= 4 ? 0 : len <= 8 ? 1 : 2);

  EI.options = s => String(s || '').split(/[,;\/]/).map(x => x.trim()).filter(Boolean);

  // Returns 'exact' | 'typo' | false
  EI.checkTranslation = function (answer, solutionField) {
    const a = clean(answer);
    if (!a) return false;
    let best = false;
    for (const opt of EI.options(solutionField)) {
      const o = clean(opt);
      if (!o) continue;
      if (a === o) return 'exact';
      const umlaut = x => x.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
      if (umlaut(a) === umlaut(o)) return 'exact';
      if (lev(umlaut(a), umlaut(o)) <= allowed(o.length)) best = 'typo';
    }
    return best;
  };

  // ---------- rounds ----------
  EI.buildRound = function (catId) {
    const pool = EI.state.words.filter(w => (!catId || w.catId === catId) && (w.translation || w.paraphrase));
    const due = pool.filter(EI.isDue).sort((a, b) => (EI.progress(a).due < EI.progress(b).due ? -1 : 1));
    const rest = pool.filter(w => !EI.isDue(w))
      .sort((a, b) => (EI.progress(a).due < EI.progress(b).due ? -1 : 1));
    const size = Math.max(1, Number(EI.state.settings.roundSize) || 20);
    const pick = due.concat(rest).slice(0, size);
    // shuffle so the order is not predictable
    for (let i = pick.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pick[i], pick[j]] = [pick[j], pick[i]]; }
    return pick.map(w => ({ id: w.id, repeat: false }));
  };

  // Which direction to ask this time (alternates per word). 0 = EN→DE, 1 = DE→EN
  EI.nextDir = function (w) {
    if (!w.translation) return 0;
    const p = EI.progress(w);
    return p.dir || 0;
  };
  EI.flipDir = function (w) {
    const p = EI.progress(w);
    p.dir = p.dir ? 0 : 1;
  };
})();
