/* Job Finder panel: side panel (Chrome/Edge), sidebar (Firefox) or popup. */
'use strict';
(function () {
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode') || 'panel';
  const L = globalThis.JobFinderLinks, S = globalThis.JobFinderSaved;
  const real = globalThis.browser || globalThis.chrome;
  const isExt = !!(real && real.storage && real.storage.local && real.runtime && real.runtime.id);
  const ext = isExt ? real : demoApi();
  const $ = (id) => document.getElementById(id);
  const SOURCE_LABEL = {
    'json-ld': 'job posting data', greenhouse: 'Greenhouse page', lever: 'Lever page', workday: 'Workday page', ashby: 'Ashby page',
    smartrecruiters: 'SmartRecruiters page', icims: 'iCIMS page', indeed: 'Indeed job page', linkedin: 'LinkedIn job page', 'page-title': 'page title',
  };

  if (mode === 'popup') document.body.classList.add('popup');

  const state = {
    tabId: params.get('tab') ? Number(params.get('tab')) : null,
    job: null, related: [], selected: new Set(), custom: [],
    settings: { boards: L.DEFAULT_BOARDS.slice(), openLimit: 5 },
    saved: [], links: [],
  };

  /* ---------- storage ---------- */
  async function loadLocal() {
    const got = await ext.storage.local.get(['settings', 'saved']);
    if (got.settings) Object.assign(state.settings, got.settings);
    state.saved = Array.isArray(got.saved) ? got.saved : [];
  }
  const saveSettings = () => ext.storage.local.set({ settings: state.settings });
  const saveSaved = () => ext.storage.local.set({ saved: state.saved });

  async function currentTabId() {
    if (state.tabId != null) return state.tabId;
    const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
    return tab ? tab.id : null;
  }

  async function loadDetection() {
    const id = await currentTabId();
    if (id == null) return;
    const k = 'tab:' + id;
    const got = await ext.storage.session.get(k);
    applyJob(got[k] || null, id);
  }

  function applyJob(job, tabId) {
    state.job = job;
    const st = $('status');
    st.className = 'status';
    if (!job) {
      st.textContent = 'Click “Scan this page” on a job posting, or type a job title below.';
      st.classList.add('show', 'info');
    } else if (job.error) {
      st.textContent = job.error;
      st.classList.add('show', 'warn');
    } else if (!job.isJob) {
      st.textContent = 'This page doesn’t look like a job posting. You can still type a job title to search.';
      st.classList.add('show', 'warn');
    }
    $('rescan').textContent = job ? 'Scan this page again' : 'Scan this page';
    if (job && job.title) {
      $('title').value = job.title;
      $('company').value = job.company || '';
      $('location').value = job.location && !/^remote$/i.test(job.location) ? job.location : (job.location || '');
      $('remote').checked = !!job.remote;
    }
    const m = $('detectMeta');
    m.textContent = '';
    if (job && job.isJob) {
      const pill = document.createElement('span');
      pill.className = 'pill';
      pill.textContent = 'Detected';
      m.append(pill, 'from the ' + (SOURCE_LABEL[job.source] || job.source) + (job.confidence < 0.8 ? ' (double-check the title)' : ''));
    }
    state.tabId = tabId != null ? tabId : state.tabId;
    refreshRelated(true);
  }

  /* ---------- related titles ---------- */
  function refreshRelated(reset) {
    const title = $('title').value.trim();
    state.related = L.relatedTitles(title, 5);
    if (reset) { state.selected = new Set(state.related.slice(0, 2)); }
    else { state.selected = new Set([...state.selected].filter((t) => state.related.includes(t) || state.custom.includes(t))); }
    renderRelated();
    renderLinks();
  }

  function renderRelated() {
    const box = $('related');
    box.textContent = '';
    const all = state.related.concat(state.custom.filter((c) => !state.related.includes(c)));
    if (!all.length) {
      const p = document.createElement('span');
      p.className = 'hint';
      p.textContent = 'No related titles for this one yet. Add your own below.';
      box.append(p);
    }
    all.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = t;
      b.setAttribute('aria-pressed', String(state.selected.has(t)));
      b.addEventListener('click', () => {
        state.selected.has(t) ? state.selected.delete(t) : state.selected.add(t);
        renderRelated(); renderLinks();
      });
      box.append(b);
    });
  }

  /* ---------- boards and links ---------- */
  function renderBoards() {
    const box = $('boards');
    box.textContent = '';
    L.BOARDS.forEach((b) => {
      const lab = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = state.settings.boards.includes(b.id);
      cb.addEventListener('change', () => {
        state.settings.boards = L.BOARDS.map((x) => x.id).filter((id) => (id === b.id ? cb.checked : state.settings.boards.includes(id)));
        saveSettings(); renderLinks();
      });
      lab.append(cb, ' ' + b.name);
      box.append(lab);
    });
    $('boardCount').textContent = state.settings.boards.length;
  }

  function posted() { return document.querySelector('input[name="posted"]:checked').value; }

  function renderLinks() {
    const title = $('title').value.trim();
    const box = $('links');
    box.textContent = '';
    $('boardCount').textContent = state.settings.boards.length;
    const limit = Math.max(1, Math.min(10, Number(state.settings.openLimit) || 5));
    $('openAll').textContent = 'Open top ' + limit + ' in new tabs';
    if (!title) {
      state.links = [];
      $('openAll').disabled = true;
      const e = document.createElement('div');
      e.className = 'empty';
      e.textContent = 'Type a job title to see searches on other job boards.';
      box.append(e);
      return;
    }
    $('openAll').disabled = false;
    const related = [...state.selected];
    state.links = L.buildLinks({ title, location: $('location').value.trim(), remote: $('remote').checked, posted: posted(), related, boards: state.settings.boards });
    const groups = new Map();
    state.links.forEach((l) => { if (!groups.has(l.title)) groups.set(l.title, []); groups.get(l.title).push(l); });
    groups.forEach((links, t) => {
      const g = document.createElement('div');
      g.className = 'group';
      const h = document.createElement('h3');
      h.textContent = t + ' ';
      const sm = document.createElement('small');
      sm.textContent = links[0].primary ? '(this job)' : '(related)';
      h.append(sm);
      g.append(h);
      links.forEach((l) => {
        const a = document.createElement('a');
        a.className = 'link';
        a.href = l.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const left = document.createElement('span');
        const b = document.createElement('b');
        b.textContent = l.boardName;
        left.append(b);
        if (l.notes.length) { const n = document.createElement('small'); n.textContent = ' · ' + l.notes.join(', '); left.append(n); }
        const go = document.createElement('span');
        go.className = 'go';
        go.textContent = '↗';
        go.setAttribute('aria-hidden', 'true');
        a.append(left, go);
        g.append(a);
      });
      box.append(g);
    });
  }

  /* ---------- saved jobs ---------- */
  function renderSaved() {
    $('savedCount').textContent = state.saved.length;
    const box = $('savedList');
    box.textContent = '';
    if (!state.saved.length) {
      const e = document.createElement('div');
      e.className = 'empty';
      e.textContent = 'No saved jobs yet. Use “Save this job” on a posting.';
      box.append(e);
      return;
    }
    state.saved.forEach((j) => {
      const c = document.createElement('div');
      c.className = 'saved';
      const h = document.createElement('h4');
      h.textContent = j.title || 'Untitled job';
      const sub = document.createElement('div');
      sub.className = 'sub';
      sub.textContent = [j.company, j.location, 'saved ' + (j.savedAt || '').slice(0, 10)].filter(Boolean).join(' · ');
      const row = document.createElement('div');
      row.className = 'row';
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', 'Status');
      S.STATUSES.forEach((s) => { const o = document.createElement('option'); o.value = o.textContent = s; sel.append(o); });
      sel.value = S.STATUSES.includes(j.status) ? j.status : 'Wishlist';
      sel.addEventListener('change', () => { j.status = sel.value; j.updatedAt = new Date().toISOString(); saveSaved(); });
      row.append(sel);
      if (/^https?:/.test(j.url)) {
        const a = document.createElement('a');
        a.href = j.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Open posting ↗';
        row.append(a);
      }
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'btn ghost danger'; del.textContent = 'Remove';
      del.style.marginLeft = 'auto';
      del.addEventListener('click', () => { state.saved = state.saved.filter((x) => x.id !== j.id); saveSaved(); renderSaved(); });
      row.append(del);
      const notes = document.createElement('textarea');
      notes.placeholder = 'Notes'; notes.value = j.notes || ''; notes.setAttribute('aria-label', 'Notes');
      notes.addEventListener('change', () => { j.notes = notes.value; saveSaved(); });
      c.append(h, sub, row, notes);
      box.append(c);
    });
  }

  function saveCurrent() {
    const title = $('title').value.trim();
    if (!title) return flash('Type a job title first.');
    const job = state.job || {};
    const url = job.url || '';
    if (url && state.saved.some((s) => s.url === url && s.title === title)) return flash('Already saved.');
    const s = S.makeSaved({ title, company: $('company').value.trim(), location: $('remote').checked && !$('location').value.trim() ? 'Remote' : $('location').value.trim(), url, remote: $('remote').checked, sourceLabel: job.isJob ? (SOURCE_LABEL[job.source] || 'Job posting') : 'Manual' });
    state.saved.unshift(s);
    saveSaved(); renderSaved();
    flash('Saved. Find it under “Saved”.');
  }

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const stamp = () => new Date().toISOString().slice(0, 10);
  function exportCsv() {
    if (!state.saved.length) return;
    download('saved-jobs-' + stamp() + '.csv', '\ufeff' + S.toCsv(state.saved), 'text/csv;charset=utf-8');
  }
  function exportTracker() {
    if (!state.saved.length) return;
    download('job-finder-for-tracker-' + stamp() + '.json', JSON.stringify(S.toTrackerFile(state.saved), null, 2), 'application/json');
  }

  let flashTimer;
  function flash(msg) {
    const b = $('saveJob');
    const old = '☆ Save this job';
    b.textContent = msg;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { b.textContent = old; }, 1800);
  }

  /* ---------- settings ---------- */
  const JOB_SITES = ['*://*.greenhouse.io/*', '*://jobs.lever.co/*', '*://*.myworkdayjobs.com/*', '*://jobs.ashbyhq.com/*', '*://jobs.smartrecruiters.com/*', '*://*.icims.com/*', '*://*.indeed.com/*', '*://www.linkedin.com/jobs/*'];

  async function initSettings() {
    $('openLimit').value = state.settings.openLimit;
    $('openLimit').addEventListener('change', () => {
      state.settings.openLimit = Math.max(1, Math.min(10, Math.round(Number($('openLimit').value) || 5)));
      $('openLimit').value = state.settings.openLimit;
      saveSettings(); renderLinks();
    });
    const auto = $('autoBadge');
    if (!ext.permissions) { auto.disabled = true; return; }
    auto.checked = await ext.permissions.contains({ origins: JOB_SITES }).catch(() => false);
    auto.addEventListener('change', async () => {
      try {
        // request()/remove() must be called straight from the click.
        auto.checked = auto.checked ? await ext.permissions.request({ origins: JOB_SITES }) : !(await ext.permissions.remove({ origins: JOB_SITES }));
      } catch (e) { auto.checked = false; }
    });
  }

  /* ---------- wiring ---------- */
  function showTab(name) {
    document.querySelectorAll('[role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    document.querySelectorAll('.tab').forEach((s) => { s.hidden = s.id !== 'tab-' + name; });
  }

  async function rescan() {
    const id = await currentTabId();
    if (id == null) return;
    $('rescan').disabled = true;
    try { const res = await ext.runtime.sendMessage({ type: 'scan', tabId: id }); if (res) applyJob(res, id); }
    finally { $('rescan').disabled = false; }
  }

  async function openAll() {
    const limit = Math.max(1, Math.min(10, Number(state.settings.openLimit) || 5));
    const urls = state.links.slice(0, limit).map((l) => l.url);
    if (!urls.length) return;
    await ext.runtime.sendMessage({ type: 'openTabs', urls });
  }

  async function init() {
    await loadLocal();
    document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
    let t;
    $('title').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => refreshRelated(false), 250); });
    ['location', 'company'].forEach((id) => $(id).addEventListener('input', renderLinks));
    $('remote').addEventListener('change', renderLinks);
    document.querySelectorAll('input[name="posted"]').forEach((r) => r.addEventListener('change', renderLinks));
    $('addTitleForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('addTitle').value.trim();
      if (v && !state.custom.includes(v)) { state.custom.push(v); state.selected.add(v); }
      $('addTitle').value = '';
      renderRelated(); renderLinks();
    });
    $('rescan').addEventListener('click', rescan);
    $('saveJob').addEventListener('click', saveCurrent);
    $('openAll').addEventListener('click', openAll);
    $('exportCsv').addEventListener('click', exportCsv);
    $('exportTracker').addEventListener('click', exportTracker);
    $('clearSaved').addEventListener('click', () => {
      if (!state.saved.length || !confirm('Remove all ' + state.saved.length + ' saved jobs?')) return;
      state.saved = []; saveSaved(); renderSaved();
    });
    renderBoards(); renderSaved(); await initSettings();
    await loadDetection();
    if (ext.storage.onChanged) {
      ext.storage.onChanged.addListener((changes, area) => {
        if (area === 'session' && state.tabId != null && changes['tab:' + state.tabId]) applyJob(changes['tab:' + state.tabId].newValue || null, state.tabId);
      });
    }
    if (ext.tabs.onActivated && !params.get('tab')) {
      ext.tabs.onActivated.addListener(() => { state.tabId = null; state.custom = []; loadDetection(); });
    }
    document.documentElement.dataset.ready = '1';
  }

  /* ---------- demo mode (the live preview on the project website) ---------- */
  function demoApi() {
    const mem = { session: { 'tab:1': { isJob: true, source: 'json-ld', confidence: 0.95, title: 'Senior Data Analyst', company: 'Northwind Outfitters', location: 'Denver, CO', remote: false, url: 'https://example.com/jobs/1234' } } };
    const local = {
      get: async (keys) => { const out = {}; [].concat(keys).forEach((k) => { const v = localStorage.getItem('jf-demo-' + k); if (v) out[k] = JSON.parse(v); }); return out; },
      set: async (obj) => { Object.entries(obj).forEach(([k, v]) => localStorage.setItem('jf-demo-' + k, JSON.stringify(v))); },
    };
    return {
      storage: { local, session: { get: async (k) => ({ [k]: mem.session[k] }) } },
      tabs: { query: async () => [{ id: 1 }] },
      runtime: { sendMessage: async (m) => { if (m.type === 'openTabs') m.urls.forEach((u) => window.open(u, '_blank', 'noopener')); if (m.type === 'scan') return mem.session['tab:1']; } },
    };
  }

  init();
})();
