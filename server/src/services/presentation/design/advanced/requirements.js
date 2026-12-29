const caseRoles = [
  ['context', 'challenge'],
  ['approach', 'action'],
  ['result', 'limitation'],
];

export function compositionMaterial(slide) {
  const input = slide.design.material ?? {};
  const items = [
    ...(input.blocks ?? []).map(({ id, role, label, text }) => ({
      id: `block-${id}`, role, label, value: text, field: 'design.material.blocks',
    })),
    ...(slide.keyPoints ?? []).flatMap((value, index) => value.trim() ? [{
      id: `point-${index + 1}`, value, field: 'keyPoints',
    }] : []),
  ];
  const metrics = [
    ...(slide.design.metric ? [{ id: 'metric', value: slide.design.metric, field: 'design.metric' }] : []),
    ...(input.metrics ?? []).map(({ id, ...value }) => ({ id: `metric-${id}`, value, field: 'design.material.metrics' })),
  ];
  return { ...input, items, metrics };
}

export function requirementsFor(layout, slide, material, art) {
  const { items, metrics } = material;
  const [first, second] = items;
  const roles = items.map(({ role }) => role);
  const chart = slide.chartData, table = slide.tableData;
  const conditions = {
    'short-title': [slide.title.length <= 160, 'HEADLINE_CAPACITY', 'This display frame is intended for a short headline.'],
    body: [slide.bodyContent?.trim(), 'MISSING_BODY', 'This layout needs a paragraph or quotation.'],
    regions: [items.length > 0, 'MISSING_STRUCTURE', 'This layout needs explicit supporting items.'],
    'three-regions': [items.length === 3, 'MISSING_STRUCTURE', 'Use three independent items for this spread.'],
    picture: [art.primary, 'MISSING_ASSET', 'This composition requires one approved picture.'],
    'second-picture': [art.secondary, 'MISSING_ASSET', 'The diptych requires a second approved picture.'],
    table: [table?.rows?.length, 'MISSING_LEDGER', 'This composition needs saved table rows.'],
    'case-roles': [items.length === 3 && caseRoles.every((group, n) => group.includes(roles[n])),
      'MISSING_STRUCTURE', 'Provide explicit context, approach and outcome or limitation in that order.'],
    'pair-roles': [items.length === 2 && (first?.role === 'option' && second?.role === 'option'
      || first?.role === 'before' && second?.role === 'after'),
    'MISSING_STRUCTURE', 'Provide two labeled options or an explicit before/after pair.'],
    'decision-roles': [items.length === 2 && first?.role === 'primary' && second?.role === 'alternative',
      'MISSING_STRUCTURE', 'Provide a labeled primary choice and alternative in that order.'],
    matrix: [table?.header?.length >= 3 && table.rows?.length, 'MISSING_STRUCTURE',
      'Use a criteria table with a criterion and at least two compared columns.'],
    metric: [metrics.length === 1, 'MISSING_METRIC', 'This composition takes one labeled, unit-bearing measure.'],
    'metric-group': [metrics.length >= 2 && metrics.length <= 3, 'MISSING_METRIC',
      'This composition takes two or three labeled, unit-bearing measures.'],
    chart: [chart?.categories?.length, 'MISSING_EVIDENCE', 'This composition requires saved chart data.'],
    'short-sequence': [items.length >= 2 && items.length <= 4, 'MISSING_STRUCTURE', 'This frame supports two to four ordered items.'],
    ledger: [chart || table?.rows?.length, 'MISSING_LEDGER', 'No rows are available for the ledger.'],
  };
  return layout.advanced.requirements.flatMap((test) => {
    const [ok, code, message] = conditions[test];
    return ok ? [] : [{ code, message }];
  });
}
