<div align="center">

<a href="https://bigo47025.github.io/job-finder-extension/"><img src="docs/hero.png" alt="Job Finder side panel next to a job posting" width="100%"></a>

# Job Finder

**A free browser extension: on any job posting, get one-click searches for similar jobs on the big job boards.**

<a href="https://bigo47025.github.io/job-finder-extension/"><img alt="Website" src="https://img.shields.io/badge/Website-open-4f46e5?style=for-the-badge&logo=githubpages&logoColor=white"></a>
<a href="https://github.com/Bigo47025/job-finder-extension/releases/latest"><img alt="Download" src="https://img.shields.io/github/v/release/Bigo47025/job-finder-extension?style=for-the-badge&label=Download&color=4f46e5"></a>
<img alt="Chrome and Edge" src="https://img.shields.io/badge/Chrome_%26_Edge-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white">
<img alt="Firefox" src="https://img.shields.io/badge/Firefox-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white">
<a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-3fb950?style=for-the-badge"></a>

### [Website and install guide →](https://bigo47025.github.io/job-finder-extension/) · [Download →](https://github.com/Bigo47025/job-finder-extension/releases/latest)

</div>

Applying for one job? Job Finder helps you find more like it. Open a job posting, click the Job Finder button, and a side panel lists ready-made searches for the same role (and related titles) on LinkedIn Jobs, Indeed, Google's jobs search, ZipRecruiter, Glassdoor, USAJOBS, Wellfound and remote-job boards. You choose what to open and you apply yourself. It never applies, fills in forms, or reads search results.

## Features

| Area | What it does |
| --- | --- |
| **Spots the job** | Reads the page you are on (only when you click) for the title, company, location and a remote flag. Uses schema.org `JobPosting` data first, then layouts of common hiring systems (**Greenhouse, Lever, Workday, Ashby, SmartRecruiters, iCIMS**) and job boards (**Indeed, LinkedIn**), then the page title as a fallback. |
| **Related titles** | A built-in map of 50+ job families suggests related searches ("Data Analyst" also tries "Business Intelligence Analyst" and "Reporting Analyst"). Toggle them, or add your own. Seniority words and tags like "(Remote)" are cleaned out of the search. |
| **Search links** | One link per board per title, with **remote-only** and **posted in the last 24 hours / 7 days** filters where the board's own search supports them. Where a board can't filter, the link says so instead of pretending. |
| **Open top N** | Opens the first few searches in background tabs. You set the limit (1 to 10). |
| **Saved jobs** | Save postings, set a status (Wishlist, Applied, Interview, Offer, Rejected), add notes. Export a **CSV with the same columns as the free [Job Application Tracker](https://bigo47025.github.io/job-application-tracker/)**, or a **tracker file** that tracker opens directly. |
| **Panel everywhere** | Chrome and Edge side panel, Firefox sidebar, and a popup fallback for other browsers. Light and dark mode. |
| **Optional page button** | Off by default. Turn it on in Settings and a small "Similar jobs" button appears on common job sites; your browser asks permission for just those sites first. |

## Screenshots

All screenshots are real captures of the extension running in Chrome on a **made-up** job posting.

| Side panel | Saved jobs | Settings |
| :---: | :---: | :---: |
| <img src="docs/screenshots/panel.png" width="260" alt="Side panel with detected job, related titles, filters and board links"> | <img src="docs/screenshots/saved.png" width="260" alt="Saved jobs with statuses, notes and export buttons"> | <img src="docs/screenshots/settings.png" width="260" alt="Settings with open limit, optional page button and privacy note"> |

<p align="center"><img src="docs/screenshots/badge.png" width="720" alt="Optional Similar jobs button in the corner of a job posting"></p>

## Install

It is not in the browser stores yet, so install it from the [latest release](https://github.com/Bigo47025/job-finder-extension/releases/latest). There is a [sample job posting](https://bigo47025.github.io/job-finder-extension/demo-job.html) to try it on.

**Chrome or Edge**
1. Download `job-finder-chrome-v1.0.0.zip` and unzip it into a folder you will keep (or clone this repo and use the `extension/` folder).
2. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped folder.
4. Pin **Job Finder** from the puzzle-piece menu, open a job posting, and click it.

**Firefox** (version 142 or newer)
1. Download `job-finder-firefox-v1.0.0.zip`.
2. Open `about:debugging#/runtime/this-firefox` and click **Load Temporary Add-on…**.
3. Choose the zip. Firefox removes temporary add-ons on restart, so repeat after a restart until it is listed on Firefox Add-ons.

## Privacy

No data leaves your browser. There is no server, no account, no analytics and no remote code. The extension reads a page only when you click its button (`activeTab`), keeps the current tab's job details in session storage, and keeps saved jobs and settings in local extension storage. Full policy: **[privacy policy](https://bigo47025.github.io/job-finder-extension/privacy.html)**.

| Permission | Why |
| --- | --- |
| `activeTab`, `scripting` | Read the job details from the tab you clicked the button on, at that moment only |
| `storage` | Settings and saved jobs, on your device |
| `sidePanel` (Chrome/Edge) | Show the panel beside the page |
| Optional site access | Only if you turn on the page button: Greenhouse, Lever, Workday, Ashby, SmartRecruiters, iCIMS, Indeed and LinkedIn job pages |

## How it works

```js
// extension/content/extract.js: structured data first, then known layouts, then the page title
const hit = fromJsonLd(doc) || fromAts(doc, url) || fromMeta(doc, url);
```

```js
// extension/lib/links.js: a board only gets the filters its own URL supports
{ id: 'linkedin', name: 'LinkedIn Jobs', supports: ['remote', 'posted'],
  build: (q) => { /* keywords, location, f_WT=2 for remote, f_TPR=r86400 / r604800 */ } }
```

Clicking the toolbar button opens the panel (inside the click, as browsers require), injects the extractor into that one tab with `chrome.scripting`, and stores the result for the panel. The panel builds plain search URLs. Nothing is fetched.

## Tech

Plain JavaScript, Manifest V3, no frameworks and no runtime dependencies. One source folder builds both browser packages; Firefox gets `background.scripts`, `sidebar_action` and `browser_specific_settings` (including `data_collection_permissions: none`) merged in by `scripts/build.cjs`.

## Run locally

```bash
npm install            # dev tools only: jsdom, web-ext, puppeteer-core, archiver
npm test               # 20 unit tests: extractors on 12 fixture pages, links, exports
npm run build          # build-chrome/, build-firefox/ and release/*.zip
npm run lint           # web-ext lint (Firefox package: 0 errors)
npm run test:e2e       # loads the extension in Chrome and checks detection, badge, panel links and saving
npm run test:firefox   # the same checks in real Firefox, plus the sidebar and toolbar badge (21 checks)
```

The e2e tests need Chrome (set `CHROME_PATH` if it is not at `/usr/bin/google-chrome`) and, for the Firefox run, a recent Firefox (tested on 153 ESR; set `FIREFOX_PATH`). Run `npm run build` first. They use a test copy of the build with access to the local test server only.

## Project structure

```
job-finder-extension/
├── assets/
│   ├── css/
│   │   ├── base.css
│   │   └── site.css
│   └── img/
│       ├── icon-128.png
│       └── icon.svg
├── docs/  # README images
│   ├── screenshots/  (4 files)
│   ├── hero-plain.png
│   ├── hero.png
│   └── social-preview.png
├── extension/  # the extension (load this folder unpacked in Chrome or Edge)
│   ├── background/
│   │   └── background.js  # toolbar click, scanning, panel, optional site access
│   ├── content/
│   │   ├── badge.js  # optional on-page Similar jobs button
│   │   └── extract.js  # job page detector (JSON-LD, ATS layouts, page title)
│   ├── icons/  (5 files)
│   ├── lib/
│   │   ├── links.js  # related-titles map and job-board search URLs
│   │   └── saved.js  # saved jobs, CSV and tracker export
│   ├── panel/  # side panel / sidebar / popup UI
│   │   ├── panel.css
│   │   ├── panel.html
│   │   └── panel.js
│   ├── manifest.firefox.json  # Firefox overrides merged in by the build
│   └── manifest.json  # Chrome/Edge manifest (Manifest V3)
├── scripts/
│   ├── build.cjs  # builds build-chrome/, build-firefox/ and release zips
│   └── screenshots.cjs  # captures the README screenshots
├── tests/
│   ├── e2e/
│   │   ├── extension.e2e.cjs  # loads the extension in Chrome and checks it
│   │   └── firefox.e2e.cjs  # installs the Firefox build in real Firefox and checks it
│   ├── fixtures/  (13 files)  # made-up job pages for each site type
│   └── unit/
│       ├── extract.test.js  # extractor tests on the fixtures
│       └── links.test.js  # links, related titles and export tests
├── demo-job.html  # sample job posting to try the extension on
├── index.html  # project website (GitHub Pages)
├── LICENSE
├── package.json
└── privacy.html  # privacy policy
```

## Notes and limits

- Job sites change their layouts. When the site-specific readers miss, the extension falls back to the page title, and you can always edit the title and location in the panel.
- Board filter parameters are the ones each site uses in its own search URLs today; a board may change them.
- Wellfound and Remote OK search by role pages, so unusual titles may land on a broad results page.
- Not affiliated with any job board. Board names are used only to label links.
- The fixtures, sample posting and screenshots use made-up companies.

## Part of the free career toolkit

[Resume Builder](https://bigo47025.github.io/resume-builder/) · [Cover Letter Builder](https://bigo47025.github.io/cover-letter-builder/) · [Job Application Tracker](https://bigo47025.github.io/job-application-tracker/) · **Job Finder Extension** · [Job Post Decoder](https://bigo47025.github.io/job-post-decoder/) · [Interview Prep Cards](https://bigo47025.github.io/interview-prep-cards/)

## License

[MIT](LICENSE). Free to use, copy and change.
