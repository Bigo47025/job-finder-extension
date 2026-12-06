/*
 * Job Finder saved jobs and exports.
 * The CSV uses the same columns as the free Job Application Tracker's spreadsheet export,
 * and the .json file opens directly in that tracker (bigo47025.github.io/job-application-tracker).
 */
(function (root) {
  'use strict';
  const STAGES = [
    { id: 'wishlist', label: 'Wishlist' },
    { id: 'applied', label: 'Applied' },
    { id: 'interview', label: 'Interview' },
    { id: 'offer', label: 'Offer' },
    { id: 'rejected', label: 'Rejected' },
  ];
  const STATUSES = STAGES.map((s) => s.label);
  const CSV_COLUMNS = ['company', 'role', 'stage', 'priority', 'location', 'link', 'salaryMin', 'salaryMax', 'salaryPeriod', 'added', 'applied', 'interview', 'decision', 'followUp', 'contacts', 'notes'];

  const cell = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep spreadsheets from running formulas
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const stageOf = (label) => (STAGES.find((s) => s.label === label) || STAGES[0]);
  const day = (iso) => String(iso || '').slice(0, 10);

  function toTrackerJob(j) {
    const stage = stageOf(j.status).id;
    const added = day(j.savedAt);
    const notes = [j.notes, j.source ? 'Saved with Job Finder from: ' + j.source : ''].filter(Boolean).join('\n');
    return {
      company: j.company || '', role: j.title || '', stage, priority: 2, location: j.location || '', link: j.url || '',
      salaryMin: '', salaryMax: '', salaryPeriod: 'year', added, applied: stage === 'applied' ? day(j.updatedAt) || added : '',
      interview: '', decision: '', followUp: '', notes, contacts: [], history: [{ stage, date: added }],
    };
  }

  function toCsv(jobs) {
    const rows = [CSV_COLUMNS.join(',')];
    jobs.forEach((j) => {
      const t = toTrackerJob(j);
      rows.push(CSV_COLUMNS.map((c) => (c === 'stage' ? stageOf(j.status).label : c === 'contacts' ? '' : t[c])).map(cell).join(','));
    });
    return rows.join('\r\n') + '\r\n';
  }

  function toTrackerFile(jobs) {
    return { v: 1, jobs: jobs.map((j, i) => Object.assign({ id: 'jf' + i.toString(36) + Math.random().toString(36).slice(2, 7) }, toTrackerJob(j))) };
  }

  function makeSaved(job, now) {
    const d = now ? new Date(now) : new Date();
    return {
      id: 'j' + d.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
      title: job.title || '', company: job.company || '', location: job.location || '', remote: !!job.remote,
      url: job.url || '', source: job.boardName || job.sourceLabel || 'Job posting', status: 'Wishlist', notes: '', savedAt: d.toISOString(),
    };
  }

  const api = { CSV_COLUMNS, STATUSES, toCsv, toTrackerFile, toTrackerJob, makeSaved };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JobFinderSaved = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
