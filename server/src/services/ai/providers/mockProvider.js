import ApiError from '../../../utils/ApiError.js';

/**
 * Deterministic mock provider — the system's ONLY test double, positioned
 * exactly at the provider boundary. Selected with `AI_PROVIDER=mock`
 * (the smoke suite uses it; it is never a default).
 *
 * It behaves like a real provider (same `complete({ system, user })`
 * contract, same JSON-in-string response) but derives its output from the
 * prompt it receives: it cites only references present in the CITATIONS
 * catalog / source lines, so the verification layer exercises its real
 * path. Failure modes are steered by control tokens embedded in the brief:
 *
 *   mock:provider-error  every call fails at the transport level
 *   mock:empty           every call returns an empty string
 *   mock:malformed       every call returns non-JSON garbage
 *   mock:schema-error    every call returns JSON that violates the schema
 *   mock:fake-ref        cite a reference that does not exist in the source
 *   mock:fail-once       the first call per schema fails, later calls work
 */
const failOnceSeen = new Set();

function tokensIn(text) {
  const tokens = new Set();
  for (const match of String(text).matchAll(/mock:[a-z-]+/g)) tokens.add(match[0]);
  return tokens;
}

function lineValue(text, label) {
  const line = String(text)
    .split(/\r?\n/)
    .find((candidate) => candidate.trim().startsWith(label));
  if (!line) return '';
  return line.slice(line.indexOf(label) + label.length).trim();
}

/** First JSON array/object on a line after the marker line. */
function jsonLineAfter(text, marker) {
  const lines = String(text).split(/\r?\n/);
  const start = lines.findIndex((line) => line.includes(marker));
  if (start === -1) return null;
  for (let index = start + 1; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return null;
      }
    }
  }
  return null;
}

function sourceLines(text) {
  const raw = String(text);
  const start = raw.indexOf('--- BEGIN SOURCE ---');
  const end = raw.indexOf('--- END SOURCE ---');
  if (start === -1 || end === -1 || end <= start) return [];
  return raw
    .slice(start + '--- BEGIN SOURCE ---'.length, end)
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
}

/** `[fileId::refKey] text` → { fileId, refKey, text } (null when no ref). */
function parseSourceLine(line) {
  const match = line.match(/^\[([0-9a-f]{24})::([^\]]+)\]\s*(.*)$/);
  if (!match) return null;
  return { fileId: match[1], refKey: match[2], text: match[3] };
}

function cleanStatement(text) {
  const cleaned = String(text)
    .replace(/^\((?:heading \d|bullet|text)\)\s*/, '')
    .trim();
  const bounded = cleaned.slice(0, 300);
  return bounded || 'Content from the source material.';
}

function clampInt(value, min, max, fallback) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function dedupeRefs(references) {
  const seen = new Set();
  const output = [];
  for (const reference of references) {
    if (!reference?.fileId || !reference?.refKey) continue;
    const key = `${reference.fileId}::${reference.refKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    output.push({ fileId: reference.fileId, refKey: reference.refKey });
  }
  return output;
}

// --- Analysis --------------------------------------------------------------

function buildAnalysis(user, tokens) {
  const catalog = jsonLineAfter(user, 'CITATIONS (JSON)') || [];
  const objective =
    lineValue(user, 'Objective:') || 'General presentation of the supplied material.';
  const parsed = sourceLines(user)
    .map(parseSourceLine)
    .filter((line) => line && !/^IMAGE "[^"]*" \(no readable text\)$/.test(line.text));

  const fileIds = [
    ...new Set([...catalog.map((entry) => entry.fileId), ...parsed.map((line) => line.fileId)]),
  ];

  // Up to three cited statements per file — spread across every file so a
  // multi-file plan ends up citing every source, not just the first.
  const perFile = new Map();
  for (const line of parsed) {
    const list = perFile.get(line.fileId) || [];
    if (list.length < 3) {
      list.push(line);
      perFile.set(line.fileId, list);
    }
  }

  const facts = [];
  for (const lines of perFile.values()) {
    for (const line of lines) {
      facts.push({
        statement: cleanStatement(line.text),
        importance: line.text.startsWith('(heading') ? 'high' : 'medium',
        sourceReferences: [{ fileId: line.fileId, refKey: line.refKey }],
      });
    }
  }

  if (tokens.has('mock:fake-ref') && fileIds[0]) {
    facts.push({
      statement: 'A claim whose origin does not exist in the source documents.',
      importance: 'low',
      sourceReferences: [{ fileId: fileIds[0], refKey: 'pdf:p999' }],
    });
  }

  const metrics = [];
  for (const line of parsed) {
    if (metrics.length >= 5) break;
    const match = line.text.match(/-?\d[\d,.]*\s*%?/);
    if (!match) continue;
    metrics.push({
      label: `Observed figure ${metrics.length + 1}`,
      value: match[0].trim(),
      unit: '',
      context: cleanStatement(line.text).slice(0, 150),
      importance: 'medium',
      sourceReferences: [{ fileId: line.fileId, refKey: line.refKey }],
    });
  }

  const headings = parsed.filter((line) => line.text.startsWith('(heading'));
  const sections = headings.slice(0, 6).map((line) => ({
    title: cleanStatement(line.text).slice(0, 200),
    summary: `Section of the source material: ${cleanStatement(line.text).slice(0, 200)}`,
    sourceReferences: [{ fileId: line.fileId, refKey: line.refKey }],
  }));

  const tables = sourceLines(user)
    .map((line) => ({ line, parsed: parseSourceLine(line) }))
    .filter(({ line, parsed }) => parsed && / TABLE "/.test(line))
    .slice(0, 5)
    .map(({ parsed }) => ({
      name: (parsed.text.match(/ TABLE "([^"]*)"/) || [])[1] || 'Table',
      description: 'Tabular data extracted from the source document.',
      potentialUse: 'Support a data slide with exact figures.',
      sourceReferences: [{ fileId: parsed.fileId, refKey: parsed.refKey }],
    }));

  const charts = metrics.length
    ? [
        {
          title: 'Observed figures',
          chartType: 'bar',
          rationale: 'Compare the numeric values recorded in the source material.',
          sourceReferences: metrics[0].sourceReferences,
        },
      ]
    : [];

  const conclusions = parsed.slice(-2).map((line) => ({
    statement: cleanStatement(line.text),
    importance: 'medium',
    sourceReferences: [{ fileId: line.fileId, refKey: line.refKey }],
  }));

  const crossFileRelationships =
    fileIds.length >= 2
      ? [
          {
            description:
              'The supplied files cover related material and should be read together when building the deck.',
            fileIds: fileIds.slice(0, 10),
            sourceReferences: fileIds.slice(0, 2)
              .map((fileId) => {
                const line = parsed.find((entry) => entry.fileId === fileId);
                const entry = line || catalog.find((cite) => cite.fileId === fileId);
                return entry ? { fileId, refKey: entry.refKey } : null;
              })
              .filter(Boolean),
          },
        ]
      : [];

  return {
    purpose: `Extract the key content of the supplied documents for: ${objective}`.slice(0, 900),
    topics: headings.map((line) => cleanStatement(line.text).slice(0, 150)).slice(0, 10),
    sections,
    facts,
    metrics,
    comparisons: [],
    trends: [],
    entities: [],
    conclusions,
    uncertainties: [],
    tables,
    charts,
    quotes: [],
    crossFileRelationships,
  };
}

// --- Planning --------------------------------------------------------------

function buildPlan(user, tokens) {
  const title = (lineValue(user, 'Presentation title:') || 'Presentation').slice(0, 200);
  const objective = lineValue(user, 'Objective:');
  const audience = lineValue(user, 'Audience:');
  const slideCount = clampInt(lineValue(user, 'Target slide count:'), 3, 30, 10);
  const analysis = jsonLineAfter(user, '--- BEGIN ANALYSIS (JSON) ---') || {};
  const available = jsonLineAfter(user, 'Available citations (JSON)') || [];

  const facts = analysis.facts || [];
  const metrics = analysis.metrics || [];
  const conclusions = analysis.conclusions || [];
  const tables = analysis.tables || [];
  const charts = analysis.charts || [];
  const comparisons = analysis.comparisons || [];

  const refsOf = (claim) => claim?.sourceReferences || [];
  const refsForClaims = (claims, max = 4) =>
    dedupeRefs(claims.filter(Boolean).flatMap(refsOf)).slice(0, max);

  const slides = [];

  slides.push({
    slideNumber: 1,
    type: 'title',
    title,
    subtitle: (audience ? `For ${audience}` : objective).slice(0, 300),
    keyPoints: [],
    bodyContent: '',
    visualRecommendation: 'Clean opening slide with the presentation title and objective.',
    chartRecommendation: null,
    tableRecommendation: null,
    sourceReferences: [],
    speakerNotes: `Open the deck${audience ? ` for ${audience}` : ''} and state the objective: ${objective || 'see title'}`.slice(0, 4000),
  });

  const middleCount = Math.max(1, slideCount - 2);
  let executiveSummaryPlaced = false;

  for (let index = 0; index < middleCount; index += 1) {
    let type;
    if (index === 0 && slideCount >= 6) type = 'agenda';
    else if (!executiveSummaryPlaced && conclusions.length && index <= 1) {
      type = 'executive-summary';
      executiveSummaryPlaced = true;
    } else if (charts.length && index % 4 === 2) type = 'chart';
    else if (tables.length && index % 4 === 3) type = 'table';
    else if (comparisons.length && index % 5 === 4) type = 'comparison';
    else if (metrics.length && index % 3 === 1) type = 'metric';
    else type = 'text';

    const chosenFacts = [];
    if (facts.length > 0) {
      for (let offset = 0; offset < 3; offset += 1) {
        chosenFacts.push(facts[(index * 3 + offset) % facts.length]);
      }
    }

    let keyPoints;
    let sourceReferences;
    let titleText;
    let visualRecommendation = 'Standard content slide with bullet points.';
    let chartRecommendation = null;
    let tableRecommendation = null;

    if (type === 'agenda') {
      keyPoints = chosenFacts.map((fact) => fact.statement).slice(0, 5);
      if (keyPoints.length === 0) keyPoints = ['Overview of the presentation'];
      sourceReferences = refsForClaims(chosenFacts);
      titleText = 'Agenda';
      visualRecommendation = 'Numbered agenda list of the sections to come.';
    } else if (type === 'executive-summary') {
      keyPoints = (conclusions.length ? conclusions : chosenFacts)
        .map((claim) => claim.statement)
        .slice(0, 4);
      sourceReferences = refsForClaims(conclusions.length ? conclusions : chosenFacts);
      titleText = 'Executive summary';
      visualRecommendation = 'Summary slide with the most important takeaways.';
    } else if (type === 'chart') {
      const chart = charts[index % charts.length];
      keyPoints = chosenFacts.map((fact) => fact.statement).slice(0, 3);
      if (keyPoints.length === 0) keyPoints = ['Figures drawn from the source material'];
      sourceReferences = refsForClaims([...chosenFacts, { sourceReferences: chart.sourceReferences }]);
      titleText = chart.title;
      chartRecommendation = { chartType: chart.chartType, description: chart.rationale };
      visualRecommendation = `Chart slide (${chart.chartType}) driven by the cited figures.`;
    } else if (type === 'table') {
      const table = tables[index % tables.length];
      keyPoints = chosenFacts.map((fact) => fact.statement).slice(0, 3);
      if (keyPoints.length === 0) keyPoints = ['Tabular data from the source material'];
      sourceReferences = refsForClaims([...chosenFacts, { sourceReferences: table.sourceReferences }]);
      titleText = table.name || 'Table';
      tableRecommendation = { description: table.description, columns: [] };
      visualRecommendation = 'Table slide rendering the cited tabular data.';
    } else if (type === 'comparison') {
      const comparison = comparisons[index % comparisons.length];
      keyPoints = [comparison.subject, comparison.description].slice(0, 3);
      sourceReferences = refsForClaims([comparison]);
      titleText = comparison.subject;
      visualRecommendation = 'Two-column comparison slide.';
    } else if (type === 'metric') {
      const metric = metrics[index % metrics.length];
      keyPoints = chosenFacts.map((fact) => fact.statement).slice(0, 3);
      if (keyPoints.length === 0) keyPoints = [`${metric.label}: ${metric.value}`];
      sourceReferences = refsForClaims([...chosenFacts, { sourceReferences: metric.sourceReferences }]);
      titleText = metric.label;
      visualRecommendation = 'Large-number metric slide with the cited value.';
    } else {
      keyPoints = chosenFacts.map((fact) => fact.statement).slice(0, 4);
      if (keyPoints.length === 0) keyPoints = ['Key point drawn from the source material'];
      sourceReferences = refsForClaims(chosenFacts);
      titleText = (chosenFacts[0]?.statement || title).slice(0, 80);
      visualRecommendation = 'Content slide with cited bullet points.';
    }

    slides.push({
      slideNumber: 0, // renumbered below
      type,
      title: titleText,
      subtitle: '',
      keyPoints,
      bodyContent: '',
      visualRecommendation,
      chartRecommendation,
      tableRecommendation,
      sourceReferences,
      speakerNotes: `Talk through: ${keyPoints.slice(0, 2).join('; ')}`.slice(0, 4000),
    });
  }

  const closingClaims = conclusions.length ? conclusions : chosenFallback(facts);
  slides.push({
    slideNumber: 0,
    type: 'conclusion',
    title: 'Conclusion',
    subtitle: '',
    keyPoints: closingClaims.map((claim) => claim.statement).slice(0, 4),
    bodyContent: '',
    visualRecommendation: 'Closing slide restating the conclusion and next steps.',
    chartRecommendation: null,
    tableRecommendation: null,
    sourceReferences: refsForClaims(closingClaims),
    speakerNotes: 'Wrap up with the conclusion and open the floor for questions.'.slice(0, 4000),
  });

  if (tokens.has('mock:fake-ref') && available[0]) {
    slides[1].sourceReferences.push({
      fileId: available[0].fileId,
      refKey: 'pdf:p999',
    });
  }

  // Coverage: a real planner represents every supplied source at least once.
  // The mock mirrors that so multi-file plans deterministically cite each
  // analyzed file (the citations themselves still pass the real verifier).
  const claimLists = [
    'sections',
    'facts',
    'metrics',
    'comparisons',
    'trends',
    'entities',
    'conclusions',
    'tables',
    'charts',
    'quotes',
  ];
  const firstRefByFile = new Map();
  for (const listName of claimLists) {
    for (const claim of analysis[listName] || []) {
      for (const reference of claim.sourceReferences || []) {
        if (reference?.fileId && reference?.refKey && !firstRefByFile.has(reference.fileId)) {
          firstRefByFile.set(reference.fileId, reference);
        }
      }
    }
  }
  const citedFiles = new Set(slides.flatMap((slide) => slide.sourceReferences).map((ref) => ref.fileId));
  for (const [fileId, reference] of firstRefByFile) {
    if (citedFiles.has(fileId)) continue;
    slides[1].sourceReferences.push({ fileId, refKey: reference.refKey });
  }

  slides.forEach((slide, index) => {
    slide.slideNumber = index + 1;
  });

  return {
    title,
    subtitle: (audience ? `For ${audience}` : '').slice(0, 300),
    objective,
    audience,
    estimatedSlideCount: slides.length,
    themeHints: ['source-cited claims', 'clear structure'],
    slides,
  };
}

function chosenFallback(facts) {
  if (facts.length > 0) return facts.slice(-2);
  return [{ statement: 'Conclusion drawn from the source material.', sourceReferences: [] }];
}

function critiqueFixture(user) {
  const { scopes, slides } = JSON.parse(user.split('\n')[0]);
  const slide = slides.find(({ evidence }) => Object.keys(evidence).some((id) => /-(points|body)$/.test(id)));
  const opening = slides[0];
  const findings = [];
  if (scopes.includes('presentation') && slides.length > 1 && Object.keys(opening.evidence).length) {
    findings.push({
      category: 'narrative', topic: 'context', severity: 'info', scope: 'presentation', slideNumber: null,
      title: 'Clarify the presentation’s framing', explanation: 'The opening could make the purpose of the sequence easier to follow.',
      suggestion: 'State what the presentation will help the reader understand before introducing the details.',
      confidence: 'limited', evidenceIds: [Object.keys(opening.evidence)[0]], sourceIds: [],
    });
  }
  if (scopes.includes('slide') && slide) {
    findings.push({
      category: 'clarity', topic: 'weak-message', severity: 'warning', scope: 'slide', slideNumber: slide.slideNumber,
      title: 'Bring the takeaway forward', explanation: 'The key points could be easier to scan with the main takeaway identified first.',
      suggestion: 'Identify the primary takeaway before presenting the supporting detail.',
      confidence: 'moderate', evidenceIds: [Object.keys(slide.evidence).find((id) => /-(points|body)$/.test(id))], sourceIds: [],
    });
  }
  return JSON.stringify({ findings });
}

// --- Provider --------------------------------------------------------------

function designThemeFixture(user) {
  const { brief, themes } = JSON.parse(user.split('\n')[0]);
  const context = [brief.supplied.subject, brief.supplied.objective, brief.supplied.audience, brief.observed.title].join(' ');
  const categories = [
    [/quarterly|financial|variance|budget/i, 'data-intelligence', 'report'],
    [/research|methodology|academic|field survey/i, 'research-folio', 'inform'],
    [/startup|fundrais|investor/i, 'venture', 'persuade'],
    [/catalogue|craft|artisan|luxury/i, 'atelier', 'showcase'],
    [/architecture|api|technical/i, 'obsidian-systems', 'teach'],
    [/campaign|marketing/i, 'campaign-signal', 'persuade'],
    [/portfolio|creative/i, 'studio-pop', 'showcase'],
    [/launch|premiere/i, 'cinematic', 'showcase'],
    [/editorial/i, 'dispatch', 'inform'],
    [/typograph|modular/i, 'swiss-grid', 'teach'],
  ];
  const [, preferred, purpose] = categories.find(([pattern]) => pattern.test(context)) ?? [null, 'boardroom', 'decide'];
  const theme = themes.some(({ id }) => id === preferred) ? preferred : null;
  return JSON.stringify({ version: 1, theme, purpose: brief.supplied.purpose ?? purpose, reason: theme ? 'purpose' : 'abstain' });
}

function designSlidesFixture(user) {
  const { slides, prior } = JSON.parse(user.split('\n')[0]);
  let rhythm = prior;
  const choices = slides.map((slide) => {
    const [first] = slide.options;
    const alternate = first && !slide.consistency && first.rhythm === rhythm && slide.options.find((option) =>
      option.rhythm !== rhythm && option.visual === first.visual && Boolean(option.picture) === Boolean(first.picture) && !option.continuation);
    const choice = alternate || first;
    rhythm = choice?.rhythm ?? slide.currentRhythm;
    return { slide: slide.id, candidate: choice?.id ?? null, reason: !choice ? 'abstain' : choice.continuation ? 'continuation'
      : choice.picture ? 'imagery' : choice.visual ? 'evidence' : alternate ? 'rhythm' : 'fit' };
  });
  return JSON.stringify({ version: 1, choices });
}

export default {
  id: 'mock',
  defaultModel: 'mock-1',

  create() {
    return {
      id: 'mock',
      model: 'mock-1',

      async complete({ system, user }) {
        const schema = (String(system).match(/^# schema: ([\w-]+)/m) || [])[1] || 'unknown';
        // Critique data does not activate the planning fixture's failure tokens.
        if (schema === 'presentation-critique') return critiqueFixture(user);
        if (schema === 'presentation-design-theme') return designThemeFixture(user);
        if (schema === 'presentation-design-slides') return designSlidesFixture(user);
        if (schema === 'headline-refinement') {
          const { options, slideNumber } = JSON.parse(user.split('\n')[0]);
          return JSON.stringify(options.length
            ? { kind: 'replace-slide-title', slideNumber, optionId: options[0].optionId, reason: 'state-topic' }
            : { kind: 'no-change' });
        }
        const tokens = tokensIn(`${system}\n${user}`);

        if (tokens.has('mock:provider-error')) {
          throw ApiError.serviceUnavailable('The AI provider could not be reached.');
        }
        if (tokens.has('mock:empty')) return '';

        if (tokens.has('mock:fail-once') && !failOnceSeen.has(schema)) {
          failOnceSeen.add(schema);
          return '{ this response is deliberately not valid JSON';
        }
        if (tokens.has('mock:malformed')) {
          return 'Sorry, I cannot produce JSON right now.';
        }
        if (tokens.has('mock:schema-error')) {
          return JSON.stringify({ title: 'Missing every required planning field' });
        }
        if (schema === 'slide-revision') {
          const { current, instruction } = JSON.parse(user.split('\n')[0]);
          return JSON.stringify({
            ...current,
            title: `${current.title.slice(0, 288)} · Revised`,
            keyPoints: current.keyPoints.slice(0, /concise|short/i.test(instruction) ? 2 : 4),
          });
        }

        const output =
          schema === 'document-analysis'
            ? buildAnalysis(user, tokens)
            : buildPlan(user, tokens);
        return JSON.stringify(output);
      },
    };
  },
};
