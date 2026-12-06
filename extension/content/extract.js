/*
 * Job Finder: job page detector and extractor.
 * Pure function of (document, url). No network, no storage, no page changes.
 * Order: schema.org JobPosting JSON-LD -> known applicant-tracking-system layouts -> meta/title fallbacks.
 */
(function (root) {
  'use strict';

  const clean = (s) => (s == null ? '' : String(s))
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

  const textOf = (doc, selectors) => {
    for (const sel of [].concat(selectors)) {
      let el = null;
      try { el = doc.querySelector(sel); } catch (e) { el = null; }
      if (el) {
        const t = clean(el.getAttribute && el.getAttribute('content') && el.tagName === 'META' ? el.getAttribute('content') : el.textContent);
        if (t) return t;
      }
    }
    return '';
  };

  const meta = (doc, name) => {
    const el = doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
    return el ? clean(el.getAttribute('content')) : '';
  };

  const REMOTE_RE = /\b(remote|work from home|wfh|telecommute|anywhere)\b/i;

  /* ---------- 1. schema.org JobPosting JSON-LD ---------- */
  function flattenLd(node, out) {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => flattenLd(n, out)); return out; }
    out.push(node);
    if (node['@graph']) flattenLd(node['@graph'], out);
    if (node.mainEntity) flattenLd(node.mainEntity, out);
    return out;
  }

  const isJobType = (t) => [].concat(t || []).some((x) => /(^|[/#:])JobPosting$/i.test(String(x)));

  function placeToString(place) {
    if (!place) return '';
    if (typeof place === 'string') return clean(place);
    const a = place.address || place;
    if (typeof a === 'string') return clean(a);
    const country = a.addressCountry && typeof a.addressCountry === 'object' ? (a.addressCountry.name || '') : (a.addressCountry || '');
    const parts = [a.addressLocality, a.addressRegion].map(clean).filter(Boolean);
    if (!parts.length && country) parts.push(clean(country));
    if (!parts.length && place.name) parts.push(clean(place.name));
    return parts.join(', ');
  }

  function fromJsonLd(doc) {
    const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
    for (const s of scripts) {
      let data;
      try { data = JSON.parse(s.textContent); } catch (e) { continue; }
      const job = flattenLd(data, []).find((n) => isJobType(n['@type']));
      if (!job) continue;
      const org = job.hiringOrganization;
      const company = clean(typeof org === 'string' ? org : org && org.name);
      const locs = [].concat(job.jobLocation || []).map(placeToString).filter(Boolean);
      const telecommute = /TELECOMMUTE/i.test(String(job.jobLocationType || ''));
      let location = locs[0] || '';
      if (!location && telecommute) location = 'Remote';
      const title = clean(job.title || job.name);
      if (!title) continue;
      return {
        source: 'json-ld',
        title,
        company,
        location,
        remote: telecommute || REMOTE_RE.test(location) || REMOTE_RE.test(title),
        confidence: 0.95,
      };
    }
    return null;
  }

  /* ---------- 2. applicant tracking systems and job boards ---------- */
  const fromTitleSep = (doc, idx) => {
    const parts = clean(doc.title).split(/\s+[-|–—]\s+/);
    return parts[idx] || '';
  };
  const slugToName = (s) => clean(String(s || '').replace(/[-_]+/g, ' ')).replace(/\b\w/g, (c) => c.toUpperCase());

  const ATS = [
    {
      id: 'greenhouse',
      test: (h) => /(^|\.)greenhouse\.io$/.test(h),
      title: ['.job__title h1', 'h1.app-title', '#header h1', 'h1.section-header', 'h1'],
      company: ['.company-name', '.job__company', 'meta[property="og:site_name"]'],
      location: ['.job__location', '.location', '#header .location'],
      companyFallback: (doc, url) => {
        const m = clean(doc.title).match(/ at (.+)$/i);
        return m ? m[1] : slugToName(url.pathname.split('/')[1]);
      },
    },
    {
      id: 'lever',
      test: (h) => /(^|\.)lever\.co$/.test(h),
      title: ['.posting-headline h2', '.posting-header h2', 'h2'],
      company: ['.main-header-logo img[alt]'],
      location: ['.posting-categories .location', '.posting-category.location', '.sort-by-time.posting-category'],
      companyFallback: (doc, url) => slugToName(url.pathname.split('/')[1]),
    },
    {
      id: 'workday',
      test: (h) => /myworkdayjobs\.com$|myworkdaysite\.com$/.test(h),
      title: ['[data-automation-id="jobPostingHeader"]', 'h2[data-automation-id]', 'h1'],
      company: [],
      location: ['[data-automation-id="locations"] dd', '[data-automation-id="locations"]'],
      companyFallback: (doc, url) => slugToName(url.hostname.split('.')[0]),
    },
    {
      id: 'ashby',
      test: (h) => /(^|\.)ashbyhq\.com$/.test(h),
      title: ['h1[class*="title"]', '.ashby-job-posting-heading', 'h1'],
      company: [],
      location: ['[class*="location"] p', '[class*="Location"] p', '[class*="location"]'],
      companyFallback: (doc, url) => slugToName(decodeURIComponent(url.pathname.split('/')[1] || '')),
    },
    {
      id: 'smartrecruiters',
      test: (h) => /(^|\.)smartrecruiters\.com$/.test(h),
      title: ['h1.job-title', '[itemprop="title"]', 'h1'],
      company: ['[itemprop="hiringOrganization"] [itemprop="name"]', '[itemprop="hiringOrganization"]'],
      location: ['spl-job-location', '[itemprop="jobLocation"]', '.job-location'],
      companyFallback: (doc, url) => slugToName(url.pathname.split('/')[1]),
    },
    {
      id: 'icims',
      test: (h) => /(^|\.)icims\.com$/.test(h),
      title: ['.iCIMS_Header h1', 'h1.iCIMS_Header', '.iCIMS_JobHeaderTitle', 'h1'],
      company: [],
      location: ['.iCIMS_JobHeaderData .iCIMS_JobHeaderField:first-child + dd', '.header.left span:not(.glyph)', '.iCIMS_JobHeaderData dd'],
      companyFallback: (doc, url) => slugToName(url.hostname.split('.')[0].replace(/^(careers|jobs)-/, '')),
    },
    {
      id: 'indeed',
      test: (h) => /(^|\.)indeed\.[a-z.]+$/.test(h),
      title: ['h1.jobsearch-JobInfoHeader-title', '[data-testid="jobsearch-JobInfoHeader-title"]', 'h1'],
      company: ['[data-testid="inlineHeader-companyName"]', '[data-company-name="true"]', '.jobsearch-CompanyInfoContainer a'],
      location: ['[data-testid="inlineHeader-companyLocation"]', '[data-testid="job-location"]', '[data-testid="jobsearch-JobInfoHeader-companyLocation"]'],
      companyFallback: (doc) => fromTitleSep(doc, 1),
    },
    {
      id: 'linkedin',
      test: (h, url) => /(^|\.)linkedin\.com$/.test(h) && /\/jobs\//.test(url.pathname),
      title: ['.job-details-jobs-unified-top-card__job-title h1', '.job-details-jobs-unified-top-card__job-title', 'h1.top-card-layout__title', 'h1.topcard__title', 'h1'],
      company: ['.job-details-jobs-unified-top-card__company-name', 'a.topcard__org-name-link', '.topcard__org-name-link'],
      location: ['.job-details-jobs-unified-top-card__primary-description-container .tvm__text', '.job-details-jobs-unified-top-card__bullet', '.topcard__flavor--bullet'],
      companyFallback: (doc) => {
        const m = clean(doc.title).match(/^(.+?) hiring /i);
        return m ? m[1] : '';
      },
    },
  ];

  function fromAts(doc, url) {
    const host = url.hostname.toLowerCase();
    const ats = ATS.find((a) => a.test(host, url));
    if (!ats) return null;
    let title = textOf(doc, ats.title);
    title = title.replace(/^job application for\s+/i, '');
    if (!title) return null;
    const company = textOf(doc, ats.company) || clean(ats.companyFallback ? ats.companyFallback(doc, url) : '');
    let location = textOf(doc, ats.location);
    location = location.replace(/^(job )?locations?:?\s*/i, '').replace(/\s*\(\d+ locations?\)/i, '').split(/\s+[·•]\s+/)[0];
    const pageText = clean((doc.body && doc.body.textContent) || '').slice(0, 20000);
    const remote = REMOTE_RE.test(location) || REMOTE_RE.test(title) || /\b(fully remote|100% remote|remote-first)\b/i.test(pageText);
    return { source: ats.id, title, company, location, remote, confidence: 0.85 };
  }

  /* ---------- 3. meta and title fallbacks ---------- */
  const JOBBY_URL = /(\/jobs?\/|\/careers?\/|\/positions?\/|\/openings?\/|\/vacanc|\/apply|jobid|job_id|requisition|\/req\/)/i;
  const JOBBY_TEXT = /\b(apply now|apply for this job|submit (your )?application|job description|responsibilities|qualifications|requirements)\b/i;
  const TITLE_WORDS = /\b(engineer|developer|manager|analyst|specialist|assistant|associate|coordinator|technician|nurse|driver|designer|representative|consultant|director|administrator|accountant|teacher|operator|clerk|cashier|supervisor|lead|intern|scientist|officer|agent|advisor|mechanic|electrician|writer|editor|recruiter|architect|planner|therapist|pharmacist|sales)\b/i;

  function fromMeta(doc, url) {
    const pageText = clean((doc.body && doc.body.textContent) || '').slice(0, 30000);
    let score = 0;
    if (JOBBY_URL.test(url.pathname + url.search)) score += 0.35;
    if (JOBBY_TEXT.test(pageText)) score += 0.25;
    const raw = meta(doc, 'og:title') || clean(doc.title);
    let title = '', company = meta(doc, 'og:site_name'), location = '';
    let m;
    if ((m = raw.match(/^job application for (.+?) at (.+)$/i))) { title = m[1]; company = m[2]; score += 0.3; }
    else if ((m = raw.match(/^(.+?) hiring (.+?) in (.+?)(\s*\|.*)?$/i))) { company = m[1]; title = m[2]; location = m[3]; score += 0.3; }
    else if ((m = raw.match(/^(.+?)\s+at\s+(.+?)(\s*[|–—-].*)?$/i)) && TITLE_WORDS.test(m[1])) { title = m[1]; company = m[2]; score += 0.2; }
    else {
      const parts = raw.split(/\s+[-|–—]\s+/).map(clean).filter(Boolean);
      title = parts[0] || '';
      if (parts.length >= 3) { company = parts[1]; location = parts[2]; }
      else if (parts.length === 2 && !company) company = parts[1];
    }
    title = title.replace(/\s*\((remote|hybrid|on-?site)\)\s*/i, (x) => { location = location || clean(x).replace(/[()]/g, ''); return ' '; }).trim();
    if (TITLE_WORDS.test(title)) score += 0.2;
    if (/indeed|linkedin|glassdoor|careers|jobs/i.test(location)) location = '';
    if (!title || title.length > 120) return null;
    const remote = REMOTE_RE.test(location) || REMOTE_RE.test(title);
    return { source: 'page-title', title, company: clean(company), location, remote, confidence: Math.min(0.8, score) };
  }

  function extractJob(doc, href) {
    let url;
    try { url = new URL(href || (doc.location && doc.location.href) || 'about:blank'); } catch (e) { url = new URL('about:blank'); }
    const hit = fromJsonLd(doc) || fromAts(doc, url) || fromMeta(doc, url);
    const base = { isJob: false, source: 'none', title: '', company: '', location: '', remote: false, confidence: 0, url: url.href, pageTitle: clean(doc.title) };
    if (!hit) return base;
    const out = Object.assign(base, hit);
    out.title = out.title.replace(/\s+/g, ' ').slice(0, 140);
    out.company = out.company.replace(/^at\s+/i, '').replace(/\s+(careers|jobs|job board)$/i, '').slice(0, 100);
    out.location = out.location.slice(0, 100);
    if (out.remote && !out.location) out.location = 'Remote';
    out.isJob = out.confidence >= 0.5;
    return out;
  }

  const api = { extractJob, clean };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JobFinderExtract = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
