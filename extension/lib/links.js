/*
 * Job Finder: related titles and job-board search links.
 * Builds plain search URLs only. It never fetches or reads the results.
 */
(function (root) {
  'use strict';

  // Groups of titles that people commonly search for together. Lowercase.
  const GROUPS = [
    ['software engineer', 'software developer', 'full stack developer', 'backend engineer', 'application developer'],
    ['frontend developer', 'front end engineer', 'web developer', 'ui developer', 'javascript developer'],
    ['data analyst', 'business intelligence analyst', 'reporting analyst', 'business analyst', 'analytics specialist'],
    ['data scientist', 'machine learning engineer', 'data engineer', 'quantitative analyst'],
    ['devops engineer', 'site reliability engineer', 'cloud engineer', 'platform engineer', 'systems engineer'],
    ['it support specialist', 'help desk technician', 'desktop support technician', 'it technician', 'service desk analyst'],
    ['network engineer', 'network administrator', 'systems administrator', 'infrastructure engineer'],
    ['cybersecurity analyst', 'information security analyst', 'security engineer', 'soc analyst'],
    ['qa engineer', 'software tester', 'quality assurance analyst', 'test automation engineer'],
    ['product manager', 'product owner', 'technical product manager', 'associate product manager'],
    ['project manager', 'program manager', 'project coordinator', 'delivery manager', 'scrum master'],
    ['ux designer', 'product designer', 'ui designer', 'user researcher', 'interaction designer'],
    ['graphic designer', 'visual designer', 'brand designer', 'production artist', 'creative designer'],
    ['marketing manager', 'digital marketing specialist', 'marketing coordinator', 'growth marketer', 'brand manager'],
    ['content writer', 'copywriter', 'content strategist', 'technical writer', 'communications specialist'],
    ['social media manager', 'social media coordinator', 'community manager', 'content creator'],
    ['sales representative', 'account executive', 'sales associate', 'business development representative', 'inside sales representative'],
    ['account manager', 'customer success manager', 'client relationship manager', 'key account manager'],
    ['customer service representative', 'customer support specialist', 'call center representative', 'client services associate', 'support agent'],
    ['administrative assistant', 'office assistant', 'executive assistant', 'receptionist', 'office coordinator'],
    ['office manager', 'operations coordinator', 'office administrator', 'facilities coordinator'],
    ['operations manager', 'operations supervisor', 'general manager', 'plant manager', 'site manager'],
    ['accountant', 'staff accountant', 'bookkeeper', 'accounting specialist', 'accounts payable specialist'],
    ['financial analyst', 'fp&a analyst', 'budget analyst', 'finance associate'],
    ['human resources generalist', 'hr coordinator', 'hr specialist', 'people operations specialist', 'recruiter'],
    ['recruiter', 'talent acquisition specialist', 'technical recruiter', 'sourcer', 'recruiting coordinator'],
    ['registered nurse', 'rn', 'staff nurse', 'clinical nurse', 'charge nurse'],
    ['medical assistant', 'patient care technician', 'clinical assistant', 'phlebotomist', 'cna'],
    ['pharmacy technician', 'pharmacy assistant', 'pharmacy clerk'],
    ['teacher', 'elementary teacher', 'substitute teacher', 'instructor', 'tutor'],
    ['teaching assistant', 'paraprofessional', 'classroom aide', 'instructional aide'],
    ['warehouse associate', 'warehouse worker', 'material handler', 'order picker', 'shipping and receiving clerk'],
    ['forklift operator', 'warehouse associate', 'material handler', 'equipment operator'],
    ['truck driver', 'cdl driver', 'delivery driver', 'route driver', 'local driver'],
    ['delivery driver', 'courier', 'route driver', 'van driver'],
    ['machine operator', 'production associate', 'manufacturing technician', 'assembler', 'cnc operator'],
    ['maintenance technician', 'maintenance mechanic', 'industrial maintenance technician', 'facilities technician'],
    ['electrician', 'electrical technician', 'apprentice electrician', 'journeyman electrician'],
    ['mechanic', 'automotive technician', 'diesel mechanic', 'service technician', 'fleet mechanic'],
    ['hvac technician', 'hvac installer', 'refrigeration technician', 'service technician'],
    ['quality inspector', 'quality technician', 'quality control inspector', 'quality assurance technician'],
    ['cashier', 'retail associate', 'sales associate', 'store associate', 'customer service associate'],
    ['store manager', 'assistant store manager', 'retail manager', 'shift supervisor', 'department manager'],
    ['line cook', 'prep cook', 'cook', 'kitchen staff', 'sous chef'],
    ['server', 'bartender', 'host', 'food runner', 'barista'],
    ['security officer', 'security guard', 'loss prevention officer', 'patrol officer'],
    ['paralegal', 'legal assistant', 'legal secretary', 'litigation assistant'],
    ['civil engineer', 'project engineer', 'structural engineer', 'design engineer'],
    ['mechanical engineer', 'design engineer', 'manufacturing engineer', 'product engineer'],
    ['electrical engineer', 'controls engineer', 'hardware engineer', 'electronics engineer'],
    ['supply chain analyst', 'logistics coordinator', 'procurement specialist', 'buyer', 'inventory analyst'],
    ['social worker', 'case manager', 'counselor', 'mental health technician'],
  ];

  const LEVEL_RE = /\b(senior|sr\.?|junior|jr\.?|lead|principal|staff|entry[- ]level|mid[- ]level|head of|chief|i{1,3}|iv|v|[1-5])\b\.?/gi;

  function normalizeTitle(title) {
    return String(title || '')
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/\s[-–—|,/]\s.*$/, '')
      .replace(/\b(remote|hybrid|on-?site|full[- ]time|part[- ]time|contract|temporary|temp|w2|1099)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function coreTitle(title) {
    return normalizeTitle(title).replace(LEVEL_RE, ' ').replace(/\s+/g, ' ').trim();
  }

  function relatedTitles(title, max) {
    max = max || 5;
    const core = coreTitle(title).toLowerCase();
    const self = normalizeTitle(title).toLowerCase();
    if (!core) return [];
    const scored = [];
    GROUPS.forEach((g) => {
      g.forEach((t, i) => {
        let s = 0;
        if (core === t) s = 100 - i;
        else if (core.includes(t)) s = 60 + t.length / 10;
        else if (t.includes(core) && core.length > 3) s = 40;
        if (s) scored.push({ g, s });
      });
    });
    scored.sort((a, b) => b.s - a.s);
    const out = [];
    for (const { g } of scored) {
      for (const t of g) {
        if (t !== core && t !== self && !out.includes(t) && t.length > 2) out.push(t);
        if (out.length >= max) break;
      }
      if (out.length >= max) break;
    }
    return out.map(titleCase);
  }

  function titleCase(s) {
    const keep = { rn: 'RN', cna: 'CNA', cdl: 'CDL', qa: 'QA', ui: 'UI', ux: 'UX', it: 'IT', hr: 'HR', hvac: 'HVAC', cnc: 'CNC', soc: 'SOC', 'fp&a': 'FP&A', and: 'and', of: 'of' };
    return s.split(' ').map((w) => keep[w] || w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  const enc = encodeURIComponent;
  const plus = (s) => enc(s).replace(/%20/g, '+');
  const slug = (s) => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /*
   * Each board: build(query) -> URL string.
   * query = { title, location, remote, posted: 'any' | '24h' | '7d' }
   * supports lists which filters the board's own URL can express; others are left out, never faked.
   */
  const BOARDS = [
    {
      id: 'linkedin', name: 'LinkedIn Jobs', supports: ['remote', 'posted'],
      build: (q) => {
        const p = new URLSearchParams({ keywords: q.title });
        if (q.location && !/^remote$/i.test(q.location)) p.set('location', q.location);
        if (q.remote) p.set('f_WT', '2');
        if (q.posted === '24h') p.set('f_TPR', 'r86400');
        if (q.posted === '7d') p.set('f_TPR', 'r604800');
        return 'https://www.linkedin.com/jobs/search/?' + p.toString();
      },
    },
    {
      id: 'indeed', name: 'Indeed', supports: ['remote', 'posted'],
      build: (q) => {
        const p = new URLSearchParams({ q: q.title, l: q.remote ? 'Remote' : (q.location || '') });
        if (q.posted === '24h') p.set('fromage', '1');
        if (q.posted === '7d') p.set('fromage', '7');
        return 'https://www.indeed.com/jobs?' + p.toString();
      },
    },
    {
      id: 'google', name: 'Google Jobs search', supports: ['remote'],
      build: (q) => {
        const terms = [q.title, 'jobs', q.remote ? 'remote' : (q.location ? 'near ' + q.location : '')].filter(Boolean).join(' ');
        return 'https://www.google.com/search?q=' + plus(terms) + '&ibp=htl;jobs';
      },
    },
    {
      id: 'ziprecruiter', name: 'ZipRecruiter', supports: ['remote', 'posted'],
      build: (q) => {
        const p = new URLSearchParams({ search: q.title, location: q.remote ? 'Remote' : (q.location || '') });
        if (q.remote) p.set('refine_by_location_type', 'only_remote');
        if (q.posted === '24h') p.set('days', '1');
        if (q.posted === '7d') p.set('days', '5');
        return 'https://www.ziprecruiter.com/jobs-search?' + p.toString();
      },
    },
    {
      id: 'glassdoor', name: 'Glassdoor', supports: ['remote', 'posted'],
      build: (q) => {
        const p = new URLSearchParams({ 'sc.keyword': q.title });
        if (q.remote) { p.set('locKeyword', 'Remote'); p.set('remoteWorkType', '1'); }
        else if (q.location) p.set('locKeyword', q.location);
        if (q.posted === '24h') p.set('fromAge', '1');
        if (q.posted === '7d') p.set('fromAge', '7');
        return 'https://www.glassdoor.com/Job/jobs.htm?' + p.toString();
      },
    },
    {
      id: 'usajobs', name: 'USAJOBS (US federal)', supports: [],
      build: (q) => {
        const p = new URLSearchParams({ k: q.title });
        if (q.location && !q.remote && !/^remote$/i.test(q.location)) p.set('l', q.location);
        return 'https://www.usajobs.gov/Search/Results?' + p.toString();
      },
    },
    {
      id: 'wellfound', name: 'Wellfound (startups)', supports: ['remote'],
      build: (q) => 'https://wellfound.com/role/' + (q.remote ? 'r/' : '') + slug(coreTitle(q.title) || q.title),
    },
    {
      id: 'weworkremotely', name: 'We Work Remotely', supports: [], remoteOnly: true,
      build: (q) => 'https://weworkremotely.com/remote-jobs/search?term=' + plus(coreTitle(q.title) || q.title),
    },
    {
      id: 'remoteok', name: 'Remote OK', supports: [], remoteOnly: true,
      build: (q) => 'https://remoteok.com/remote-' + slug(coreTitle(q.title) || q.title) + '-jobs',
    },
    {
      id: 'remotive', name: 'Remotive', supports: [], remoteOnly: true,
      build: (q) => 'https://remotive.com/remote-jobs?query=' + enc(coreTitle(q.title) || q.title),
    },
  ];

  const DEFAULT_BOARDS = ['linkedin', 'indeed', 'google', 'ziprecruiter', 'glassdoor'];

  function buildLinks(opts) {
    const titles = [opts.title].concat(opts.related || []).map((t) => String(t || '').trim()).filter(Boolean);
    const boards = BOARDS.filter((b) => (opts.boards || DEFAULT_BOARDS).includes(b.id));
    const links = [];
    titles.forEach((title, ti) => {
      boards.forEach((b) => {
        const q = { title: ti === 0 ? normalizeTitle(title) || title : title, location: opts.location || '', remote: !!opts.remote, posted: opts.posted || 'any' };
        const notes = [];
        if (q.remote && !b.supports.includes('remote') && !b.remoteOnly) notes.push('remote filter not supported');
        if (q.posted !== 'any' && !b.supports.includes('posted')) notes.push('date filter not supported');
        links.push({ board: b.id, boardName: b.name, title: q.title, url: b.build(q), primary: ti === 0, notes });
      });
    });
    return links;
  }

  const api = { GROUPS, BOARDS, DEFAULT_BOARDS, normalizeTitle, coreTitle, relatedTitles, buildLinks, slug };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JobFinderLinks = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
