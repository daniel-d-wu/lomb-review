// The frozen copy has no extension. This takes its place, in memory only: the words are the ones in the locked file, every change is gone
// after a reload, and nothing is sent. Answers were kept from the real extension; what isn't there is answered with "nothing".
(() => {
  const { store, tables: T } = parent.LOMB_DATA, heard = [], copy = x => x === undefined ? x : structuredClone(x), cap = parent.LOMB_CAPTURE;
  const pick = q => q === null || q === undefined ? Object.keys(store) : typeof q === 'string' ? [q] : Array.isArray(q) ? q : Object.keys(q);
  const tellAll = changes => setTimeout(() => { for (const f of heard) f(changes, 'local'); }, 0);
  const local = {
    get: async q => { const out = {}; for (const k of pick(q)) if (Object.hasOwn(store, k)) out[k] = copy(store[k]); else if (q && typeof q === 'object' && !Array.isArray(q)) out[k] = copy(q[k]); return out; },
    set: async x => { const c = {}; for (const [k, v] of Object.entries(x)) { c[k] = { oldValue: copy(store[k]), newValue: copy(v) }; store[k] = copy(v); } tellAll(c); },
    remove: async q => { const c = {}; for (const k of pick(q)) if (Object.hasOwn(store, k)) { c[k] = { oldValue: store[k] }; delete store[k]; } tellAll(c); },
  };
  // One table per kind of question; `lost`: the parts of a question without an answer (only while the copy is made they are asked).
  const many = (table, keys) => keys.map(k => T[table][k]);
  async function known(table, items, key, ask) {
    if (cap) { const lost = items.filter(x => !Object.hasOwn(T[table], key(x))); if (lost.length) (await ask(lost)).forEach((a, i) => { T[table][key(lost[i])] = a === undefined ? null : a; }); }
    return many(table, items.map(key));
  }
  async function reports(m) {
    const map = copy(store.reports) || {}, id = m.op === 'add' ? m.report && m.report.id : m.id;
    if (!id) return { ok: false };
    const old = map[id];
    if (m.op === 'add') map[id] = Object.assign({}, m.report); else if (!old) return { ok: false };
    else if (m.op === 'remove') delete map[id]; else if (m.op === 'note') map[id].note = String(m.note || ''); else if (m.op === 'reason') map[id].reason = m.reason;
    await local.set({ reports: map });
    return { ok: true, id, report: map[id] || old, ask: false };
  }
  async function answer(m) {
    if (m.type === 'marks') { const v = m.verbs ? 'v' : 'm'; return { lines: await known('marks', m.lines, l => [m.lang, v, l.c ? 1 : 0, l.t].join('|'), async lost => (await cap(Object.assign({}, m, { lines: lost }))).lines) }; }
    if (m.type === 'bases') {
      const got = await known('bases', m.words, w => m.lang + '|' + w, async lost => { const r = await cap(Object.assign({}, m, { words: lost })); return lost.map(w => [r.bases[w] || 0, r.verbs && r.verbs[w] || 0]); });
      const bases = {}, verbs = {}; m.words.forEach((w, i) => { const x = got[i]; if (x && x[0]) bases[w] = x[0]; if (x && x[1]) verbs[w] = x[1]; }); return { bases, verbs };
    }
    if (m.type === 'patterns') return (await known('patterns', [m.id], x => x, async () => [await cap(m)]))[0] || {};
    if (m.type === 'meaningLines') return { lists: (await known('lists', m.words, x => m.lang + '|' + JSON.stringify(x), async lost => (await cap(Object.assign({}, m, { words: lost }))).lists)).map(x => x || null) };
    if (m.type === 'dict') return (await known('dict', [m], x => [x.lang, x.word, x.line, x.at].join('|'), async () => [await cap(m)]))[0] || { found: false };
    if (m.type === 'report') return reports(m);
    if (m.type === 'exams') { if (m.lang !== 'de') return { has: false, tags: [] }; const got = await known('exams', m.words, w => w, async lost => { const t = new Map((await cap(Object.assign({}, m, { words: lost }))).tags); return lost.map(w => t.get(w) || null); }); return { has: true, tags: m.words.map((w, i) => [w, got[i]]).filter(x => x[1]) }; }
    if (m.type === 'exam') return { exam: T.exams[m.word] || null };
    if (m.type === 'fillGenders' || m.type === 'fillMeanings' || m.type === 'flagAnswer') return { ok: true };
    return null;
  }
  const chrome = { runtime: { id: 'copy', lastError: undefined, sendMessage: (m, done = () => {}) => { answer(m).then(r => done(copy(r)), () => done(null)); } }, storage: { local, onChanged: { addListener: f => heard.push(f) } } };
  Object.defineProperty(window, 'chrome', { value: chrome, configurable: true });
})();
