// Local demonstration controls for the standalone review concepts.
const icons = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6 6-6-6 6-6"/>',
  diagonal: '<path d="M6 18 18 6M8 6h10v10"/>',
  folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  grid: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 10h16M10 10v9"/>',
  deck: '<rect x="3" y="4" width="18" height="13" rx="1"/><path d="M12 17v4m-4 0h8M7 13l3-3 3 2 4-4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 14v5h16v-5"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  dots: '<path d="M5 12h.1m6.9 0h.1m6.9 0h.1" stroke-width="3"/>',
  link: '<path d="m10 13 4-4m-6 6-1 1a3.2 3.2 0 0 1-4.5-4.5l4-4A3.2 3.2 0 0 1 11 7m2 10a3.2 3.2 0 0 0 4.5 0l4-4a3.2 3.2 0 0 0-4.5-4.5l-1 1"/>',
  chart: '<path d="M4 4v16h16M8 16v-4m4 4V8m4 8v-6"/>',
  undo: '<path d="M9 6 4 11l5 5m-5-5h10a5 5 0 0 1 5 5v2"/>',
  redo: '<path d="m15 6 5 5-5 5m5-5H10a5 5 0 0 0-5 5v2"/>',
  panel: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M15 5v14"/>',
  book: '<path d="M4 5h6a2 2 0 0 1 2 2v13a3 3 0 0 0-3-2H4zm16 0h-6a2 2 0 0 0-2 2v13a3 3 0 0 1 3-2h5z"/>',
  download: '<path d="M12 4v12m-4-4 4 4 4-4M4 17v3h16v-3"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

for (const element of document.querySelectorAll('[data-icon], [data-brand]')) {
  element.setAttribute('aria-hidden', 'true');
  if (element.hasAttribute('data-brand')) {
    element.innerHTML = '<svg viewBox="0 0 32 32" fill="none"><rect x="1" y="1" width="30" height="30" rx="5" fill="currentColor"/><path d="M8 9h15l-4 4H8V9Zm0 7h11l-4 4H8v-4Zm0 7h7l-3 3H8v-3Z" fill="#eef6eb"/><path d="M23 17v6h-6" stroke="#a9d5bb" stroke-width="1.5"/></svg>';
  } else if (icons[element.dataset.icon]) {
    element.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${icons[element.dataset.icon]}</svg>`;
  }
}

const regions = [['North', 48], ['East', 62], ['South', 71], ['West', 84]];
const chart = `<div class="slide-meta"><span>QUARTERLY REVIEW</span><span>Q4 / 02</span></div>
  <div class="slide-main">
    <div><h3>Regional performance</h3><p>West leads the quarter.</p><p class="metric">84</p></div>
    <div class="slide-chart" role="img" aria-label="Regional results: North 48, East 62, South 71, West 84.">
      ${regions.map(([name, value]) => `<div class="bar" style="--bar:${value}%"><b>${value}</b><span>${name}</span></div>`).join('')}
    </div>
  </div>
  <div class="slide-foot"><span>SOURCE / Q4-REGIONAL-SALES.XLSX</span><span>REGIONS!B2:B5</span></div>`;

for (const sample of document.querySelectorAll('[data-chart]')) sample.innerHTML = chart;

const search = document.querySelector('#search-projects');
const filter = document.querySelector('#filter-projects');
function filterProjects() {
  let count = 0;
  for (const row of document.querySelectorAll('[data-project-row]')) {
    row.hidden = !row.textContent.toLowerCase().includes(search.value.trim().toLowerCase()) ||
      Boolean(filter.value && row.dataset.status !== filter.value);
    if (!row.hidden) count++;
  }
  document.querySelector('#project-count').textContent = `${count} ${count === 1 ? 'project' : 'projects'}`;
}
search?.addEventListener('input', filterProjects);
filter?.addEventListener('change', filterProjects);

function mark(button, selector) {
  for (const candidate of document.querySelectorAll(selector)) {
    candidate.setAttribute('aria-pressed', candidate === button ? 'true' : 'false');
  }
}

function projectMode(mode) {
  const button = document.querySelector(`[data-mobile-mode="${mode}"]`);
  if (!button) return;
  mark(button, '[data-mobile-mode]');
  document.querySelector('.project-grid').dataset.mode = mode;
}

for (const button of document.querySelectorAll('[data-mobile-mode]')) {
  button.addEventListener('click', () => projectMode(button.dataset.mobileMode));
}

function showEvidence(view) {
  for (const block of document.querySelectorAll('[data-evidence-view]')) block.hidden = block.dataset.evidenceView !== view;
  const button = document.querySelector(`[data-evidence-tab="${view}"]`);
  mark(button, '[data-evidence-tab]');
}

for (const button of document.querySelectorAll('[data-evidence-tab]')) {
  button.addEventListener('click', () => showEvidence(button.dataset.evidenceTab));
}

for (const button of document.querySelectorAll('[data-source]')) {
  button.addEventListener('click', () => {
    mark(button, '[data-source]');
    const { filename, type, info, state, view } = button.dataset;
    document.querySelector('#ev-filename').textContent = filename;
    document.querySelector('#ev-type').textContent = type;
    document.querySelector('#ev-info').textContent = info;
    document.querySelector('#ev-state').textContent = state;
    document.querySelector('#ev-state').className = `chip ${state === 'Processed' ? 'good' : state === 'Processing' ? 'warn' : 'critical'}`;
    for (const tab of document.querySelectorAll('[data-evidence-tab]')) {
      tab.hidden = !['details', view].includes(tab.dataset.evidenceTab) &&
        !(state === 'Processed' && tab.dataset.evidenceTab === 'sources');
    }
    showEvidence(view);
    projectMode('preview');
  });
}

for (const button of document.querySelectorAll('[data-project-tab]')) {
  button.addEventListener('click', () => {
    const showPlan = button.dataset.projectTab === 'plan';
    mark(document.querySelector(`.project-tabs [data-project-tab="${button.dataset.projectTab}"]`), '.project-tabs [data-project-tab]');
    document.querySelector('#project-sources').hidden = showPlan;
    document.querySelector('#project-plan').hidden = !showPlan;
  });
}

const slides = [
  ['Quarterly review', 'Finance & Operations / Q4'], ['Regional performance', 'West leads the quarter.'],
  ['Regional detail', 'North 48 · East 62 · South 71 · West 84'], ['What to carry into Q1', 'Use a consistent regional reporting template.'],
  ['Untitled slide', ''],
];

function selectSlide(number) {
  const selected = document.querySelector(`[data-slide="${number}"]`);
  if (!selected) return;
  mark(selected, '[data-slide]');
  document.querySelector('#stage-slide').innerHTML = number === 2 ? chart : number === 5 ? '' : `<div class="slide-meta"><span>QUARTERLY REVIEW</span><span>Q4 / 0${number}</span></div>
    <div class="slide-simple"><h3>${slides[number - 1][0]}</h3><p>${slides[number - 1][1]}</p></div>
    <div class="slide-foot"><span>QUARTERLY REVIEW</span><span>SLIDE ${number}</span></div>`;
  document.querySelector('#slide-position').textContent = `Slide ${number} of ${slides.length}`;
  document.querySelector('#stage-caption').textContent = `${String(number).padStart(2, '0')} / ${slides[number - 1][0]}`;
  document.querySelector('#inspector-selection').textContent = number === 2 ? 'Regional sales chart' : slides[number - 1][0];
}

for (const button of document.querySelectorAll('[data-slide], [data-view-slide]')) {
  button.addEventListener('click', () => {
    selectSlide(Number(button.dataset.slide || button.dataset.viewSlide));
    if (button.hasAttribute('data-view-slide')) document.querySelector('#stage-slide').focus();
  });
}

function showQuality(show) {
  const button = document.querySelector('#quality-toggle');
  if (!button) return;
  button.setAttribute('aria-pressed', String(show));
  document.querySelector('#edit-inspector').hidden = show;
  document.querySelector('#quality-inspector').hidden = !show;
}

document.querySelector('#quality-toggle')?.addEventListener('click', (event) => {
  showQuality(event.currentTarget.getAttribute('aria-pressed') !== 'true');
});
document.querySelector('#quality-close')?.addEventListener('click', () => {
  showQuality(false);
  document.querySelector('#quality-toggle').focus();
});
function reviewFromHash() {
  showQuality(location.hash === '#quality');
}
reviewFromHash();
window.addEventListener('hashchange', reviewFromHash);

for (const button of document.querySelectorAll('[data-edit-tab]')) {
  button.addEventListener('click', () => {
    mark(button, '[data-edit-tab]');
    for (const view of document.querySelectorAll('[data-edit-view]')) view.hidden = view.dataset.editView !== button.dataset.editTab;
  });
}

function filterQuality() {
  const severity = document.querySelector('#severity-filter').value;
  const category = document.querySelector('#category-filter').value;
  let visible = 0;
  for (const finding of document.querySelectorAll('.finding')) {
    finding.hidden = Boolean((severity && finding.dataset.severity !== severity) ||
      (category && finding.dataset.category !== category));
    if (!finding.hidden) visible++;
  }
  document.querySelector('#quality-empty').hidden = visible > 0;
}
document.querySelector('#severity-filter')?.addEventListener('change', filterQuality);
document.querySelector('#category-filter')?.addEventListener('change', filterQuality);
