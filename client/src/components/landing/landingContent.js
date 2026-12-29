export const sections = [
  ['How it works', '#how-it-works'],
  ['Features', '#features'],
  ['Examples', '#examples'],
  ['FAQ', '#faq'],
];

export const formats = [
  ['PDF', 'Reports & research', 'Reports'],
  ['DOCX', 'Documents & briefs', 'Documents'],
  ['XLSX', 'Spreadsheets & models', 'Sheets'],
  ['CSV', 'Structured data', 'Data tables'],
  ['PPTX', 'Existing decks', 'Slide decks'],
  ['TXT', 'Notes & transcripts', 'Plain text'],
  ['Images', 'PNG, JPG, JPEG, WebP'],
];

export const workflow = [
  { id: 'upload', start: 0, title: 'Upload your files', description: 'Add reports, data and photos.' },
  { id: 'understand', start: 6.4, title: 'AI analyzes your content', description: 'Check the outline and sources.' },
  { id: 'create', start: 17.5, title: 'Make it yours', description: 'Edit slide titles, layouts and charts.' },
  { id: 'export', start: 28.4, title: 'Export and present', description: 'Download an editable .pptx file.' },
];

export const examples = [
  { title: 'Quarterly sales review', type: 'Business', kind: 'Chart', tone: 'ice', lines: ['Revenue by region', 'West led the four regions in Q2.'], values: [48, 62, 71, 84], labels: ['North', 'East', 'South', 'West'] },
  { title: 'Market entry brief', type: 'Strategy', kind: 'Comparison', tone: 'sand', lines: ['Compare two markets', 'Demand, readiness and channel fit.'], values: [61, 85], labels: ['Market A', 'Market B'] },
  { title: 'Research findings', type: 'Research', kind: 'Table', tone: 'mist', lines: ['Evidence matrix', 'Organize observations by cohort.'] },
  { title: 'New-hire onboarding', type: 'Training', kind: 'Timeline', tone: 'stone', lines: ['The first 30 days', 'Get oriented, shadow, then deliver.'] },
  { title: 'The next funding round', type: 'Pitch deck', kind: 'Title', tone: 'ice', lines: ['Build for the next stage', 'An investor briefing.'] },
  { title: 'Campaign performance', type: 'Marketing', kind: 'Chart', tone: 'sand', lines: ['Results by channel', 'Compare the four core channels.'], values: [70, 45, 55, 87], labels: ['Email', 'Search', 'Social', 'Web'] },
  { title: 'Product launch plan', type: 'Planning', kind: 'Timeline', tone: 'mist', lines: ['Ready for release', 'Three milestones to launch.'] },
  { title: 'Operations scorecard', type: 'Report', kind: 'Summary', tone: 'stone', lines: ['This month at a glance', 'What changed and what needs attention.'] },
];
