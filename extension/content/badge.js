/* Job Finder optional page badge. Runs only on sites the user granted in Settings. */
(function () {
  'use strict';
  if (window.__jobFinderBadge) return;
  window.__jobFinderBadge = true;
  const ext = globalThis.browser || globalThis.chrome;
  let host = null, lastUrl = '', dismissed = false, job = null;

  function render() {
    if (dismissed || !job || !job.isJob) { if (host) host.remove(); host = null; return; }
    if (!host) {
      host = document.createElement('div');
      host.id = 'job-finder-badge-host';
      const root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = `<style>
        :host{all:initial}
        .b{position:fixed;right:16px;bottom:16px;z-index:2147483646;display:flex;align-items:center;gap:2px;
           font:600 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#0f172a;color:#fff;
           border-radius:999px;box-shadow:0 6px 20px rgba(15,23,42,.25);opacity:.92}
        .b:hover{opacity:1}
        button{all:unset;cursor:pointer;padding:9px 12px;border-radius:999px;display:flex;align-items:center;gap:7px}
        button:focus-visible{outline:2px solid #818cf8;outline-offset:2px}
        .x{padding:9px 10px 9px 4px;color:#94a3b8;font-size:15px}
        .dot{width:8px;height:8px;border-radius:50%;background:#818cf8}
      </style><div class="b" role="complementary" aria-label="Job Finder">
        <button class="o" title="Find similar jobs on other boards"><span class="dot"></span>Similar jobs</button>
        <button class="x" title="Hide on this page" aria-label="Hide">×</button></div>`;
      root.querySelector('.o').addEventListener('click', () => ext.runtime.sendMessage({ type: 'badgeOpen', job }));
      root.querySelector('.x').addEventListener('click', () => { dismissed = true; render(); });
      document.documentElement.appendChild(host);
    }
  }

  function check() {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    dismissed = false;
    job = globalThis.JobFinderExtract.extractJob(document, location.href);
    try { ext.runtime.sendMessage({ type: 'detected', job }); } catch (e) { /* extension reloaded */ }
    render();
  }

  check();
  // Single-page job sites change the address without reloading.
  setInterval(check, 1500);
})();
