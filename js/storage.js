// Saving and loading. Data always goes to the browser's storage on this device.
// When the app runs as a Claude artifact, it is also saved privately in the user's
// Claude account, so it survives across devices and browsers.
window.EI = window.EI || {};
(function () {
  const KEY = 'explain-it-v1';

  EI.today = function (offsetDays) {
    const d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  };
  EI.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  EI.defaultState = () => ({
    version: 1,
    savedAt: 0,
    settings: { lang: 'de', roundSize: 20 },
    categories: [],   // {id, name, created}
    words: [],        // {id, catId, word, translation, paraphrase, example, created, p:{box,due,seen,right,wrong,dir,last}}
    days: {},         // 'YYYY-MM-DD' -> cards answered that day (for the streak)
  });

  function normalize(s) {
    const d = EI.defaultState();
    if (!s || typeof s !== 'object') return d;
    return {
      version: 1,
      savedAt: s.savedAt || 0,
      settings: Object.assign(d.settings, s.settings || {}),
      categories: Array.isArray(s.categories) ? s.categories : [],
      words: Array.isArray(s.words) ? s.words : [],
      days: s.days && typeof s.days === 'object' ? s.days : {},
    };
  }

  function readLocal() {
    try { const raw = localStorage.getItem(KEY); return raw ? normalize(JSON.parse(raw)) : null; }
    catch (e) { return null; }
  }
  function writeLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(EI.state)); } catch (e) { /* storage unavailable */ }
  }

  EI.state = readLocal() || EI.defaultState();
  EI.cloud = { ready: false, ref: null, busy: false, again: false, timer: 0 };

  EI.save = function () {
    EI.state.savedAt = Date.now();
    writeLocal();
    if (EI.cloud.ready) {
      clearTimeout(EI.cloud.timer);
      EI.cloud.timer = setTimeout(pushCloud, 500);
    }
  };

  async function pushCloud() {
    const c = EI.cloud;
    if (c.busy) { c.again = true; return; }
    c.busy = true;
    try { await c.ref.set({ json: JSON.stringify(EI.state), savedAt: EI.state.savedAt }); }
    catch (e) { console.warn('cloud save failed', e); }
    c.busy = false;
    if (c.again) { c.again = false; pushCloud(); }
  }

  // Connect to the Claude account storage when running as an artifact.
  // onChange(state) is called if the account holds newer data than this device.
  EI.initCloud = async function (onChange) {
    if (!window.claude || typeof window.claude.use !== 'function') return;
    try {
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id();
      if (!id) return;
      const ref = db.doc('data/users/' + id + '/state');
      const snap = await Promise.race([
        ref.get(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000)),
      ]);
      if (snap.metadata && snap.metadata.fromCache) return; // not sure what is stored: don't overwrite anything
      EI.cloud.ref = ref;
      if (snap.exists) {
        let remote = null;
        try { remote = normalize(JSON.parse(snap.data().json)); } catch (e) { remote = null; }
        if (remote && remote.savedAt > EI.state.savedAt) {
          EI.state = remote;
          writeLocal();
          EI.cloud.ready = true;
          onChange && onChange();
          return;
        }
      }
      EI.cloud.ready = true;
      if (EI.state.savedAt && (!snap.exists || EI.state.savedAt > (snap.data().savedAt || 0))) pushCloud();
      onChange && onChange();
    } catch (e) {
      console.warn('cloud storage unavailable', e);
    }
  };
})();
