const iconPaths = {
  plus: 'M12 5v14M5 12h14',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  slides: 'M3 5h18v12H3zM8 21h8M12 17v4',
  source: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6',
  search: 'M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM15 15l5 5',
  upload: 'M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4',
  list: 'M5 6h14M5 12h14M5 18h14',
  more: 'M5 12h1m5 0h1m5 0h1',
  bell: 'M6 10a6 6 0 1 1 12 0v4l2 3H4l2-3zm4 10a2 2 0 0 0 4 0',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  filter: 'M4 7h16M7 12h10m-7 5h4',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v5m0-8h.01',
  layers: 'm4 9 8-5 8 5-8 5zm0 4 8 5 8-5m-16 4 8 5 8-5',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l3 3',
};
const icon = (name) => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[name]}"/></svg>`;
const fix = (value) => String(value).replace(/[&<>"']/g, (letter) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[letter]);
const text = (value) => fix(value);
const stage = document.querySelector('#stage');
const panel = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const themeSelect = document.querySelector('#preview-theme');
const screenSelect = document.querySelector('#preview-layout');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const screens = ['studio', 'atelier', 'adaptive', 'home', 'auth', 'editor', 'components', 'recovery', 'compare'];
const modes = ['system', 'light', 'dark'];

const decks = [
  { id: 'cinematic', title: 'Meet Halo', theme: 'Cinematic', status: 'Ready', date: 'Dec 22', slides: 6 },
  { id: 'dispatch', title: 'After the loading dock', theme: 'Dispatch', status: 'In review', date: 'Dec 20', slides: 6 },
  { id: 'atelier', title: 'Material in motion', theme: 'Atelier', status: 'Ready', date: 'Dec 18', slides: 6 },
  { id: 'boardroom', title: 'Capacity without a second hub', theme: 'Boardroom', status: 'Draft', date: 'Dec 16', slides: 6 },
  { id: 'research-folio', title: 'Shade and summer heat', theme: 'Research Folio', status: 'In review', date: 'Dec 14', slides: 7 },
  { id: 'studio-pop', title: 'Good noise', theme: 'Studio Pop', status: 'Draft', date: 'Dec 12', slides: 6 },
];
const cover = (id, slide = 1) => `./assets/${id}-${slide}.webp`;
const variants = {
  studio: ['Signal Studio', 'Start from files or continue a presentation.'],
  atelier: ['Presentation Atelier', 'Browse by slide cover.'],
  adaptive: ['Adaptive Workspace', 'Find and resume work in a compact list.'],
};
const editorPanels = {
  Design: ['Theme: Cinematic', 'Layout: existing slide layout', 'Slide colors: unchanged'],
  Quality: ['Check text contrast', 'Review source coverage', 'Inspect slide density'],
  Critique: ['Review the narrative', 'Check title specificity', 'Read the supporting evidence'],
  Images: ['Browse source pictures', 'Review active image crop', 'Keep original picture colors'],
  History: ['Current revision', 'Saved versions', 'Compare revisions'],
};
const state = { screen: '', area: 'overview', query: '', filter: 'All statuses', sort: 'Recent', view: '', preview: 'sample', notifications: [], files: [], auth: 'login', slide: 1, editorPanel: 'Design', zoom: 'fit' };
let showToast;

function announce(message) {
  clearTimeout(showToast);
  toast.textContent = message;
  showToast = setTimeout(() => { toast.textContent = ''; }, 4600);
}

function button(label, action, { style = '', glyph = '', title = '', data = '' } = {}) {
  return `<button class="button ${style}" type="button" data-action="${action}" ${data}${title ? ` aria-label="${text(title)}"` : ''}>${glyph ? icon(glyph) : ''}${label}</button>`;
}

function primary(label, action, glyph = 'plus') {
  return button(`${label}<span class="action-arrow">${icon('arrow')}</span>`, action, { style: 'primary action', glyph });
}

function iconButton(label, action, glyph, data = '') {
  return `<span class="tooltip">${button('', action, { style: 'icon-only ghost', glyph, title: label, data })}<span aria-hidden="true">${label}</span></span>`;
}

function statusLabel(status) {
  const tone = { Ready: 'ready', 'In review': 'review', Failed: 'failed', Processing: 'info' }[status] || '';
  return `<span class="status ${tone}">${status}</span>`;
}

function deskShell(content) {
  const nav = [['overview', 'grid', 'Overview'], ['presentations', 'slides', 'Presentations'], ['sources', 'source', 'Sources']];
  return `<div class="studio ${state.screen}">
    <aside class="rail"><div class="rail-brand"><span class="brand-tile"><span class="review-mark" aria-hidden="true"></span></span><span>SlideForge<small>Presentation studio</small></span></div>
      <nav aria-label="Studio navigation">${nav.map(([key, glyph, label]) => button(`<span class="nav-label">${label}</span>`, 'area', {
        glyph, title: label, data: `data-value="${key}" ${state.area === key ? 'aria-current="page"' : ''}`,
      })).join('')}</nav>
      <div class="rail-end"><span class="avatar" aria-hidden="true">AR</span><div><strong>Alex Riley</strong><small>Sample workspace</small></div></div>
    </aside>
    <div class="desk">
      <header class="desk-bar"><p><span>Workspace</span><span class="crumb-separator" aria-hidden="true">/</span><strong>${nav.find(([key]) => key === state.area)[2]}</strong></p>
        <div class="bar-actions">
          ${iconButton('Preview notifications', 'notifications', 'bell')}
          <details class="mini-pop">
            <summary class="button account-toggle" aria-label="AR, sample account"><span class="avatar">AR</span></summary>
            <div class="popover"><p class="meta">Alex Riley, sample profile</p>
              ${button('Appearance', 'appearance', { style: 'ghost' })}
              ${button('Profile preview', 'profile', { style: 'ghost' })}
            </div>
          </details>
        </div>
      </header>
      <div class="desk-content">${content}</div>
    </div>
  </div>`;
}

function feature() {
  const slide = state.screen === 'atelier' ? decks[2] : decks[0];
  if (state.screen === 'studio') {
    return `<div class="studio-start">
      <section class="start-panel" aria-labelledby="start-title">
        <div class="start-copy"><h2 id="start-title">Start a presentation</h2>
          <p>Turn documents, spreadsheets and images into editable slides.</p></div>
        <div class="start-drop" data-drop-zone>
          <span class="drop-symbol" aria-hidden="true">${icon('source')}${icon('upload')}</span>
          <div><strong>Drop source files here</strong><p>Or choose files from your device</p></div>
          ${button('Browse files', 'browse', { glyph: 'upload' })}
        </div>
        <div class="start-bottom">${primary('New presentation', 'create')}<p class="meta">Start without files if you’re still collecting them.</p></div>
      </section>
      <section class="resume-panel" aria-labelledby="resume-title">
        <div class="resume-header"><h2 id="resume-title">Continue working</h2>${icon('clock')}</div>
        <button class="work-cover resume-cover" type="button" data-action="go-editor" aria-label="Continue editing Meet Halo">
          <img src="${cover('cinematic')}" width="768" height="432" fetchpriority="high" alt="">
        </button>
        <div class="resume-caption"><div><h3>${slide.title}</h3><p class="meta">Cinematic, ${slide.slides} slides</p></div>
          ${button('Open editor', 'go-editor', { style: 'resume-action', glyph: 'arrow' })}
        </div>
      </section>
    </div>`;
  }
  if (state.screen === 'atelier') {
    return `<section class="atelier-feature" aria-label="Featured sample deck"><div><span class="serial">Featured in the gallery</span>
      <h2 class="panel-title">${slide.title}</h2><p class="quiet">${slide.theme}, ${slide.slides} slides</p>
      <div class="button-row">${button('View sample deck', 'open-deck', { glyph: 'arrow', data: `data-value="${slide.id}"` })}${button('Explore themes', 'themes', { style: 'ghost' })}</div>
       </div><div class="lead-art"><img src="${cover(slide.id)}" width="768" height="432" fetchpriority="high" alt="${slide.title} presentation cover"></div></section>`;
  }
  return `<div class="adaptive-tools"><span class="serial">Working files &amp; editable presentations</span>
    <div class="button-row">${primary('New presentation', 'create')}${button('Add sources', 'upload', { glyph: 'upload' })}</div></div>`;
}

function filters() {
  const view = state.view || (state.screen === 'adaptive' ? 'list' : 'grid');
  return `<div class="filter-bar">
    <label class="control search">${icon('search')}<input type="search" id="deck-search" aria-label="Search presentations" aria-keyshortcuts="Alt+S" placeholder="Search presentations" value="${text(state.query)}"><kbd aria-hidden="true">Alt S</kbd></label>
    <label class="select-control">${icon('filter')}<select class="control" id="deck-filter" aria-label="Presentation status">${['All statuses', 'Ready', 'In review', 'Draft'].map((key) => `<option ${state.filter === key ? 'selected' : ''}>${key}</option>`).join('')}</select></label>
    <select class="control" id="deck-sort" aria-label="Sort presentations"><option value="Recent" ${state.sort === 'Recent' ? 'selected' : ''}>Most recent</option><option value="Name" ${state.sort === 'Name' ? 'selected' : ''}>Name A–Z</option></select>
    <div class="view-controls" role="group" aria-label="Gallery layout">
      ${iconButton('Grid view', 'view-grid', 'grid', `aria-pressed="${view === 'grid'}"`)}
      ${iconButton('List view', 'view-list', 'list', `aria-pressed="${view === 'list'}"`)}
    </div>
  </div>`;
}

function workItem(deck) {
  return `<article class="work">
    <button type="button" class="work-cover" aria-label="Preview ${deck.title}" data-action="open-deck" data-value="${deck.id}">
      <img src="${cover(deck.id)}" width="768" height="432" decoding="async" loading="${decks.indexOf(deck) > 2 ? 'lazy' : 'eager'}" alt="">
    </button>
    <div class="work-caption">
      <div class="work-text"><h3 class="work-title">${deck.title}</h3>
        <p class="meta">${deck.theme}, ${deck.slides} slides</p><div class="work-details">${statusLabel(deck.status)} <time class="meta" datetime="2026-12-${deck.date.slice(-2)}">${deck.date}</time></div>
      </div>
      <details class="row-menu">
        <summary class="button ghost icon-only" aria-label="Actions for ${deck.title}">${icon('more')}</summary>
        <div class="popover">${button('View slide cover', 'open-deck', { style: 'ghost', data: `data-value="${deck.id}"` })}${button('View details', 'deck-info', { style: 'ghost', data: `data-value="${deck.id}"` })}</div>
      </details>
    </div>
  </article>`;
}

function deckResults() {
  const node = document.querySelector('#deck-results');
  if (!node) return;
  const search = state.query.trim().toLowerCase();
  const matches = decks.filter((deck) => `${deck.title} ${deck.theme}`.toLowerCase().includes(search)
    && (state.filter === 'All statuses' || deck.status === state.filter));
  if (state.sort === 'Name') matches.sort((a, b) => a.title.localeCompare(b.title));
  const view = state.view || (state.screen === 'adaptive' ? 'list' : 'grid');
  const status = document.querySelector('#result-count');
  status.textContent = '';
  node.setAttribute('aria-busy', String(state.preview === 'loading'));
  if (state.preview === 'loading') {
    status.textContent = 'Loading preview';
    node.innerHTML = `<div class="skeleton ${view === 'grid' ? 'cover-grid' : 'list'}" aria-hidden="true">${Array.from({ length: 3 }, () => '<article class="work"><div class="work-cover"></div><div class="dialog-stack"><span class="stub"></span><span class="stub"></span></div></article>').join('')}</div>`;
  } else if (state.preview === 'error') {
    node.innerHTML = `<div class="error-box" role="alert"><h3>Could not load presentations</h3><p>Sample error. Your library has not changed.</p>${button('Try again', 'reset-results')}</div>`;
  } else if (state.preview === 'empty' || !matches.length) {
    const noDecks = state.preview === 'empty';
    status.textContent = 'No presentations shown';
    node.innerHTML = `<div class="empty"><h3>${noDecks ? 'No presentations yet' : 'No matches'}</h3>
      <p class="quiet">${noDecks ? 'Create a deck from your source files.' : 'Try another name, theme or status.'}</p>
      ${button(noDecks ? 'New presentation' : 'Clear filters', noDecks ? 'create' : 'reset-results', { style: noDecks ? 'primary' : '' })}</div>`;
  } else {
    status.textContent = `${matches.length} sample ${matches.length === 1 ? 'presentation' : 'presentations'}`;
    node.innerHTML = `<div class="${view === 'grid' ? 'cover-grid' : 'list'}">${matches.map(workItem).join('')}</div>`;
  }
}

function uploadForm() {
  return `<div class="inline-upload">
    <div class="upload" data-drop-zone>${icon('upload')}<strong>Drop source files here</strong><p>PDF, DOCX, XLSX, CSV, PPTX, TXT, PNG, JPG and WebP</p>
      <input type="file" hidden id="file-picker" accept=".pdf,.docx,.xlsx,.csv,.pptx,.txt,.png,.jpg,.jpeg,.webp" multiple>
      ${button('Choose files', 'choose-files')}
      <small class="quiet">Only file names and sizes are shown. No files are uploaded.</small>
    </div><div data-source-files aria-live="polite"></div></div>`;
}

function showFiles() {
  const container = (panel.open ? panel : stage).querySelector('[data-source-files]');
  if (!container) return;
  container.innerHTML = state.files.length ? state.files.map(({ name, kb }, index) => `<div class="file-row">
    <span><strong>${text(name)}</strong><br><small class="quiet">${kb} KB · selected locally</small></span>
    ${button('Remove', 'remove-file', { style: 'ghost', title: `Remove ${name}`, data: `data-value="${index}"` })}</div>`).join('')
    : '<p class="meta">No files selected.</p>';
}

function dashboard() {
  const [name, explanation] = variants[state.screen];
  const overview = state.area === 'overview';
  const heading = overview ? (state.screen === 'studio' ? 'Your studio' : state.screen === 'atelier' ? 'The gallery' : 'Presentations') : state.area === 'sources' ? 'Source files' : 'Presentations';
  if (state.area === 'sources') {
    return `<div class="spec-note"><strong>${name}</strong><span>Demo controls · local interaction only</span></div>${deskShell(`<header class="intro"><div><h1 class="display">${heading}</h1><p class="quiet">Select files to preview the upload control.</p></div></header>${uploadForm()}`)}`;
  }
  return `<div class="spec-note"><strong>${name}</strong><span>${explanation} Demo controls · fictional sample decks.</span></div>
  ${deskShell(`<header class="intro"><div><h1 class="display">${heading}</h1><p class="quiet">${state.screen === 'studio' && overview ? 'Create a presentation or pick up where you left off.' : state.screen === 'atelier' && overview ? 'Explore presentations by cover and theme.' : 'Find, sort and open your work.'}</p></div>
    ${state.screen !== 'adaptive' && !(state.screen === 'studio' && overview) ? primary('New presentation', 'create') : ''}</header>
    ${overview ? feature() : ''}
    <section class="desk-section" aria-labelledby="library-title"><div class="section-head">
      <div><h2 id="library-title">${overview ? 'Your presentations' : 'All presentations'}</h2><p class="meta" role="status" id="result-count"></p></div>${filters()}
      </div><div id="deck-results"></div></section>`)}`;
}

function homepage() {
  return `<section class="standalone">
    <div class="home-tools"><h1 class="panel-title">Original homepage in white</h1><div class="button-row">
      <a class="button ghost" href="http://127.0.0.1:5192/" target="_blank" rel="noopener">Original in new tab</a>
       <a class="button primary" href="/" target="_blank" rel="noopener">Open white homepage ${icon('arrow')}</a></div></div>
     <iframe class="home-frame" src="/#landing-main" title="SlideForge white homepage, interactive design preview" loading="lazy"></iframe>
  </section>`;
}

function authPage() {
  const register = state.auth === 'register';
  return `<div class="spec-note"><strong>Authentication</strong><span>Visual only · no credentials are sent</span></div>
    <div class="auth-layout">
    <aside class="auth-specimen"><span class="rail-brand"><span class="review-mark" aria-hidden="true"></span>SlideForge</span>
        <h2>${register ? 'Your work, ready to present.' : 'Pick up where the story left off.'}</h2>
        <figure class="auth-proof"><img src="${cover('atelier')}" width="768" height="432" alt="Material in motion sample presentation cover"><figcaption><strong>Material in motion</strong><span class="meta">Sample presentation</span></figcaption></figure></aside>
      <div class="auth-panel"><div class="auth-inner">
        <nav class="auth-switch" aria-label="Authentication previews">
          ${button('Sign in', 'auth-login', { style: 'ghost', data: `aria-pressed="${!register}"` })}${button('Registration', 'auth-register', { style: 'ghost', data: `aria-pressed="${register}"` })}
        </nav>
        <h1>${register ? 'Create your account' : 'Sign in to SlideForge'}</h1>
        <p class="quiet">${register ? 'Start turning files into presentations.' : 'Sign in to continue to your workspace.'}</p>
        ${button('<img src="./assets/google-g.png" alt="">Continue with Google', 'demo-auth', { style: 'google' })}
        <div class="or" aria-hidden="true">or</div>
        <form class="auth-form" data-form="auth">
          ${register ? '<label>Name<input class="text-field" placeholder="Alex Riley" maxlength="60"></label>' : ''}
          <label>Email<input class="text-field" type="email" placeholder="studio@example.test" autocomplete="off"></label>
          <label>Password<span class="field-action"><input class="text-field" id="preview-password" type="password" placeholder="Demo only" autocomplete="off">${button('Show', 'show-password', { style: 'ghost', data: 'aria-controls="preview-password"' })}</span></label>
          <button class="button primary" type="submit">${register ? 'Create account' : 'Sign in'}</button>
        </form><p class="demo-note">Visual review. Please don’t enter a real password.</p>
      </div></div>
    </div>`;
}

function editorPage() {
  const slide = state.slide;
  return `<div class="spec-note"><strong>Presentation editor</strong><span>Editor chrome only · sample slide content retains its own theme</span></div>
    <header class="editor-bar"><div><h1 class="editor-title">Meet Halo</h1><p class="meta">Cinematic, sample presentation</p></div>
      <div class="button-row">${statusLabel('Ready')}${button('Export', 'export', { style: 'primary', glyph: 'arrow' })}</div></header>
    <div class="editor-layout">
      <aside class="editor-slides" aria-label="Slide navigation"><p class="meta">Slides</p>${[1, 2, 3].map((n) => `<button type="button" aria-label="Show slide ${n}" aria-pressed="${n === slide}" data-action="slide" data-value="${n}"><img class="fake-cover" src="${cover('cinematic', n)}" width="768" height="432" alt=""><span class="serial">Slide ${n}</span></button>`).join('')}</aside>
      <section class="editor-canvas" data-zoom="${state.zoom}" aria-label="Slide canvas"><img src="${cover('cinematic', slide)}" width="768" height="432" alt="Meet Halo, sample slide ${slide}"></section>
      <aside class="editor-properties"><div class="button-row" aria-label="Editor inspector">
        ${Object.keys(editorPanels).map((name) => button(name, 'editor-panel', { style: 'ghost', data: `data-value="${name}" aria-pressed="${state.editorPanel === name}"` })).join('')}</div>
        <h2>${state.editorPanel}</h2><ul>${editorPanels[state.editorPanel].map((line) => `<li>${line}</li>`).join('')}</ul>
        <p class="meta">Inspector layout preview. No edits or analysis are saved.</p>
      </aside>
    </div><footer class="editor-foot"><span>Slide ${slide} of 3 previewed. Content and layout unchanged.</span>
      <select id="editor-zoom" class="control" aria-label="Slide zoom">
        ${[['fit', 'Fit to canvas'], ['medium', '80% of canvas'], ['small', '60% of canvas']].map(([value, label]) =>
          `<option value="${value}" ${value === state.zoom ? 'selected' : ''}>${label}</option>`).join('')}
      </select>
    </footer>`;
}

function componentsPage() {
  return `<section class="standalone"><header><h1 class="display">The component set</h1><p class="quiet">Ink, paper and silver for the interface. Color earns its place in statuses, brand assets and slide artwork.</p></header>
    <div class="showcase-grid">
      ${['light', 'dark'].map((mode) => `<article class="showcase" data-sample-theme="${mode}"><h2>${mode === 'light' ? 'Light' : 'Dark'}</h2>
        <div class="swatches" aria-label="${mode} sample tokens"><span class="sw-page" title="Page"></span><span class="sw-surface" title="Surface"></span><span class="sw-border" title="Border"></span><span class="sw-ink" title="Foreground"></span></div>
        <div class="button-row">${button('Primary', 'sample', { style: 'primary' })}${button('Secondary', 'sample')}${button('Ghost', 'sample', { style: 'ghost' })}</div></article>`).join('')}
      <article class="showcase"><h2>Actions &amp; overlays</h2><div class="button-row">${button('Open dialog', 'sample-dialog', { style: 'primary' })}${button('Destructive', 'sample-destructive', { style: 'danger' })}${iconButton('Information', 'sample', 'info')}<button type="button" class="button" disabled>Disabled</button></div>
        <div class="button-row"><button class="button" type="button" aria-busy="true" aria-disabled="true"><span class="spinner" aria-hidden="true"></span> Loading</button>
          <details class="mini-pop"><summary class="button">Popover</summary><div class="popover">${button('Dismiss', 'sample', { style: 'ghost' })}</div></details></div></article>
      <article class="showcase"><h2>Fields &amp; feedback</h2><label>Presentation title<input class="text-field" placeholder="Quarterly review"></label>
        <div class="button-row"><label><input type="checkbox"> Select for review</label><label><input type="checkbox" role="switch"> Show covers</label><select class="control" aria-label="Sample sort"><option>Most recent</option><option>Name</option></select></div>
        <p class="demo-note">Sample progress</p><progress value="62" max="100" aria-label="Sample progress"></progress>
        <div class="button-row">${['Ready', 'In review', 'Failed', 'Processing'].map(statusLabel).join('')}</div></article>
      <article class="showcase"><h2>Upload</h2>${uploadForm()}</article>
      <article class="showcase"><h2>Collection states</h2><p class="quiet">Preview loading, empty and error states in any dashboard concept.</p>
        <div class="button-row">${['loading', 'empty', 'error'].map((caseName) => button(`Show ${caseName} state`, 'dashboard-state', { data: `data-value="${caseName}"` })).join('')}</div></article>
    </div></section>`;
}

function comparison() {
  const views = [
    ['home-before', 'Homepage before', 'Violet rim, highlights and CTA.'],
    ['home-after', 'Homepage proposed', 'The original homepage on white, with black actions and silver artwork.'],
    ['dashboard-before', 'Workspace before', 'Project register and a text-only recent list.'],
    ['dashboard-after', 'Signal Studio proposed', 'A place to start, a presentation to resume, and the library below.'],
  ];
  return `<div class="spec-note"><strong>Before &amp; after</strong><span>Same homepage content · dashboard uses fictional review data</span></div>
    <section class="standalone"><header><h1 class="display">What changes</h1><p class="quiet">Compare the current working interface with the proposed design.</p></header><div class="compare-grid">
      ${views.map(([asset, label, note]) => `<figure class="compare-card"><a href="./assets/${asset}.webp" target="_blank" rel="noopener"><img src="./assets/${asset}.webp" width="960" height="600" alt="${label}"></a><figcaption><strong>${label}</strong><span class="meta">${note}</span></figcaption></figure>`).join('')}
      </div></section>`;
}

function recoveryPage() {
  return `<div class="spec-note"><strong>404 preview</strong><span>Example of a missing route</span></div>
    <section class="standalone recovery"><span class="serial">404</span><h1 class="display">This slide is missing</h1>
      <p class="quiet">The page may have moved, or the link may be out of date.</p>
      <div class="button-row"><a class="button primary" href="#studio">${icon('grid')}Back to workspace</a><a class="button" href="#home">Homepage</a></div></section>`;
}

function updateScreen() {
  const key = location.hash.slice(1);
  const screen = key === 'register' ? 'auth' : screens.includes(key) ? key : 'studio';
  if (state.screen !== screen) {
    state.screen = screen;
    state.area = 'overview';
    state.view = '';
  }
  for (const link of document.querySelectorAll('[data-screen]')) {
    if (link.dataset.screen === screen) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  stage.innerHTML = variants[screen] ? dashboard() : ({ home: homepage, auth: authPage, editor: editorPage, components: componentsPage, recovery: recoveryPage, compare: comparison })[screen]();
  deckResults();
  showFiles();
}

function setTheme(mode) {
  themeSelect.value = modes.includes(mode) ? mode : 'system';
  document.documentElement.dataset.theme = themeSelect.value;
  document.documentElement.dataset.resolvedTheme = themeSelect.value === 'system'
    ? (systemDark.matches ? 'dark' : 'light') : themeSelect.value;
  try { localStorage.setItem('slideforge-white-review-theme', themeSelect.value); } catch { /* Review still works without storage. */ }
}

function showDialog(title, content) {
  document.querySelector('#dialog-title').textContent = title;
  document.querySelector('#dialog-content').innerHTML = content;
  if (!panel.open) panel.showModal();
  showFiles();
}

function openDeck(id, details) {
  const deck = decks.find((item) => item.id === id);
  if (!deck) return;
  showDialog(deck.title, `<div class="dialog-stack"><img src="${cover(id)}" width="768" height="432" alt="${deck.title} original slide cover">
    <p>${statusLabel(deck.status)} <span class="meta">${deck.theme} · ${deck.slides} slides${details ? ` · Sample revision ${deck.date}` : ''}</span></p>
    ${id === 'cinematic' ? `<div class="button-row">${button('Open editor preview', 'go-editor', { glyph: 'arrow' })}</div>` : ''}</div>`);
}

function selectFiles(files) {
  const valid = Array.from(files).filter((file) => /\.(pdf|docx|xlsx|csv|pptx|txt|png|jpe?g|webp)$/i.test(file.name));
  state.files.push(...valid.map((file) => ({ name: file.name, kb: Math.max(1, Math.round(file.size / 1024)) })));
  showFiles();
  if (valid.length) state.notifications.push(`${valid.length} ${valid.length === 1 ? 'file' : 'files'} selected locally.`);
  announce(valid.length === files.length ? 'Files selected for this preview.' : 'Unsupported file type skipped.');
}

const actions = {
  area: (key) => { state.area = key; updateScreen(); stage.querySelector(`[data-action="area"][data-value="${key}"]`)?.focus(); },
  'view-grid': () => setView('grid'),
  'view-list': () => setView('list'),
  'open-deck': (id) => openDeck(id, false),
  'deck-info': (id) => openDeck(id, true),
  'go-editor': () => { if (panel.open) panel.close(); location.hash = 'editor'; },
  'reset-results': () => {
    const focus = document.querySelector('#deck-search');
    state.query = ''; state.filter = 'All statuses'; state.preview = 'sample';
    if (focus) focus.value = '';
    const filter = document.querySelector('#deck-filter');
    if (filter) filter.value = 'All statuses';
    deckResults();
    focus?.focus();
  },
  create: () => showDialog('New presentation', `<form data-form="create">
    <p class="quiet">Try the proposed starting point. A demo draft never reaches SlideForge.</p>
    <label for="demo-title">Presentation name</label><input class="text-field" id="demo-title" required maxlength="80" placeholder="Name this draft" autofocus>
    <div class="button-row">${button('Cancel', 'close-dialog', { style: 'ghost' })}<button type="submit" class="button primary">Preview creation</button></div></form>`),
  upload: () => showDialog('Add source files', uploadForm()),
  browse: () => {
    showDialog('Add source files', uploadForm());
    panel.querySelector('#file-picker').click();
  },
  'choose-files': () => (panel.open ? panel : stage).querySelector('#file-picker')?.click(),
  'remove-file': (index) => { state.files.splice(Number(index), 1); showFiles(); },
  notifications: () => showDialog('Activity', `<div class="dialog-stack">${state.notifications.length
    ? state.notifications.map((event) => `<p>${text(event)}</p>`).join('') : '<p class="quiet">No preview activity yet.</p>'}</div>`),
  appearance: () => showDialog('Appearance', `<div class="button-row">${modes.map((mode) => button(mode[0].toUpperCase() + mode.slice(1), 'apply-theme', { data: `data-value="${mode}" aria-pressed="${mode === themeSelect.value}"` })).join('')}</div>`),
  'apply-theme': (mode) => { setTheme(mode); panel.close(); },
  profile: () => showDialog('Profile preview', '<p>Alex Riley · Sample account</p><p class="quiet">Profile changes and sign-out are unavailable in this review.</p>'),
  themes: () => showDialog('Sample themes', `<div class="cover-grid">${decks.map((deck) => `<figure class="compare-card"><img class="fake-cover" src="${cover(deck.id)}" width="768" height="432" alt="${deck.title}"><figcaption>${deck.theme}</figcaption></figure>`).join('')}</div>`),
  'auth-login': () => selectAuth('login'),
  'auth-register': () => selectAuth('register'),
  'demo-auth': () => announce('Visual preview only. No authentication request was made.'),
  'show-password': (_, target) => {
    const input = document.querySelector('#preview-password');
    input.type = input.type === 'password' ? 'text' : 'password';
    target.textContent = input.type === 'password' ? 'Show' : 'Hide';
  },
  slide: (value) => {
    state.slide = Number(value); updateScreen();
    stage.querySelector(`[data-action="slide"][data-value="${value}"]`)?.focus();
  },
  'editor-panel': (name) => {
    state.editorPanel = name; updateScreen();
    stage.querySelector(`[data-action="editor-panel"][data-value="${name}"]`)?.focus();
  },
  export: () => showDialog('Export PowerPoint', '<p class="quiet">This shows the export dialog’s proposed appearance. No file is generated or downloaded.</p>'),
  sample: () => announce('Demo interaction completed.'),
  'sample-dialog': () => showDialog('Review draft', '<p class="quiet">A descriptive title, keyboard focus and a single task per dialog.</p>'),
  'sample-destructive': () => showDialog('Delete sample draft?', '<p class="quiet">This is only a confirmation preview. No presentation will be deleted.</p>'),
  'dashboard-state': (caseName) => { state.preview = caseName; location.hash = 'studio'; },
  'close-dialog': () => panel.close(),
};

function setView(view) {
  state.view = view;
  for (const key of ['grid', 'list']) document.querySelector(`[data-action="view-${key}"]`).setAttribute('aria-pressed', String(key === view));
  deckResults();
}

function selectAuth(mode) {
  state.auth = mode; updateScreen();
  stage.querySelector(`[data-action="auth-${mode}"]`)?.focus();
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('button[data-action]');
  for (const menu of document.querySelectorAll('details[open]')) {
    if (!menu.contains(event.target)) menu.open = false;
  }
  if (target) actions[target.dataset.action]?.(target.dataset.value, target);
});
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 's' && event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey && !panel.open
    && !event.target.closest('input, select, textarea, [contenteditable="true"]')) {
    const search = document.querySelector('#deck-search');
    if (search) { event.preventDefault(); search.focus(); }
  }
  if (event.key !== 'Escape' || panel.open) return;
  const menu = event.target.closest('details[open]');
  if (menu) { menu.open = false; menu.querySelector('summary').focus(); }
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  if (event.target.dataset.form === 'auth') {
    event.target.reset();
    actions['demo-auth']();
  } else if (event.target.dataset.form === 'create') {
    state.notifications.push('A sample draft was previewed.');
    panel.close();
    announce('Sample draft previewed. Nothing was saved.');
  }
});
document.addEventListener('input', (event) => {
  if (event.target.id === 'deck-search') { state.query = event.target.value; deckResults(); }
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'deck-filter') { state.filter = event.target.value; deckResults(); }
  if (event.target.id === 'deck-sort') { state.sort = event.target.value; deckResults(); }
  if (event.target.id === 'editor-zoom') { state.zoom = event.target.value; document.querySelector('.editor-canvas').dataset.zoom = state.zoom; }
  if (event.target.id === 'file-picker') { selectFiles(event.target.files); event.target.value = ''; }
});
for (const type of ['dragover', 'dragleave', 'drop']) {
  document.addEventListener(type, (event) => {
    const zone = event.target.closest('[data-drop-zone]');
    if (!zone) return;
    event.preventDefault();
    zone.toggleAttribute('data-dragging', type === 'dragover');
    if (type === 'drop') {
      if (!zone.classList.contains('upload')) actions.upload();
      selectFiles(event.dataTransfer.files);
    }
  });
}
document.querySelector('.dialog-close').addEventListener('click', () => panel.close());
panel.addEventListener('close', () => {
  if (!panel.open) document.querySelector('#dialog-content').replaceChildren();
});
themeSelect.addEventListener('change', () => setTheme(themeSelect.value));
systemDark.addEventListener('change', () => {
  if (themeSelect.value === 'system') setTheme('system');
});
screenSelect.addEventListener('change', () => { document.documentElement.dataset.width = screenSelect.value; });
window.addEventListener('hashchange', () => {
  if (location.hash === '#register') state.auth = 'register';
  if (location.hash === '#auth') state.auth = 'login';
  updateScreen();
  document.querySelector('#review-stage').focus({ preventScroll: true });
});
setTheme(document.documentElement.dataset.theme);
if (location.hash === '#register') state.auth = 'register';
updateScreen();
