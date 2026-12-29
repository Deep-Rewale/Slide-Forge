import { z } from 'zod';
import { ADVANCED_POLICY, DESIGN_POLICY, PREMIUM_POLICY, versionPin } from './designRegistry.js';
import { registryFor, approvedPicture } from './designCatalog.js';
import { usesStructuredFrame, visualizationSchema } from './visualization/schema.js';
import { ownedPicturesSchema } from './ownedPictures.js';
import { customizationSchema } from './designCustomization.js';

const fraction = z.number().min(0).max(1);
const label = z.string().trim().min(1).max(48);
const asset = versionPin.extend({ focal: z.strictObject({ x: fraction, y: fraction }) });
const unit = z.enum(['%', 'count', 'USD', 'EUR', 'hours', 'days']);
const evidence = z.strictObject({
  period: label, order: z.literal('time').optional(),
  units: z.array(z.strictObject({ series: label, unit })).min(1).max(4),
}).refine(({ units }) => new Set(units.map(({ series }) => series)).size === units.length, 'Series labels must be unique.');
const metric = z.strictObject({
  value: z.number().finite().min(-1e15).max(1e15), unit, label, period: label.optional(),
  basis: z.enum(['actual', 'target']).optional(),
});
const material = z.strictObject({
  blocks: z.array(z.strictObject({
    id: z.uuid(),
    role: z.enum(['context', 'challenge', 'approach', 'action', 'result', 'limitation',
      'before', 'after', 'option', 'primary', 'alternative', 'commentary', 'step', 'reference']),
    label: z.string().trim().min(1).max(90),
    text: z.string().min(1).max(1000).refine((value) => Boolean(value.trim())),
  })).min(1).max(8).optional(),
  metrics: z.array(metric.extend({ id: z.uuid() })).min(1).max(3).optional(),
  caption: z.string().trim().min(1).max(160).optional(),
  second: asset.extend({ caption: z.string().trim().min(1).max(160).optional() }).optional(),
  consistency: z.enum(['finance', 'scientific-figure', 'catalog', 'appendix']).optional(),
  page: z.strictObject({
    root: z.uuid(), index: z.number().int().min(1).max(60), total: z.number().int().min(2).max(60),
  }).refine(({ index, total }) => index <= total).optional(),
}).refine(({ blocks = [], metrics = [] }) =>
  new Set([...blocks, ...metrics].map(({ id }) => id)).size === blocks.length + metrics.length,
'Composition item identities must be unique.');

export const slideDesignSchema = z.strictObject({
  slideId: z.uuid(),
  policy: z.enum([DESIGN_POLICY, PREMIUM_POLICY, ADVANCED_POLICY]),
  theme: versionPin,
  layout: versionPin,
  asset: asset.optional(),
  evidence: evidence.optional(),
  metric: metric.optional(),
  material: material.optional(),
  visualization: visualizationSchema.optional(),
  pictures: ownedPicturesSchema.optional(),
  fontProfile: z.literal('portable').optional(),
  customization: customizationSchema.optional(),
  continuity: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/).optional(),
}).superRefine((design, ctx) => {
  function require(condition, path, message) {
    if (!condition) ctx.addIssue({ code: 'custom', path: [path], message });
  }
  const designRegistry = registryFor(design.policy);
  require(designRegistry.theme(design.theme), 'theme', 'Unsupported pinned theme version.');
  const layout = designRegistry.layout(design.layout);
  require(layout && layout.types.some((type) => designRegistry.supports(design.theme, design.layout, type)),
    'layout', 'Unsupported pinned layout version for this theme.');
  require(!design.asset || ((design.policy === ADVANCED_POLICY ? layout : layout?.asset === 'pinned-picture')
    && approvedPicture(design.policy, design.asset, layout.version)),
  'asset', 'Unsupported asset or asset revision for this layout.');
  require(!design.continuity || design.asset, 'continuity', 'Stage C continuity refers to a pinned hero picture.');
  require(!design.fontProfile || layout?.version === 2 || design.policy === ADVANCED_POLICY,
    'fontProfile', 'This pin has no portable font profile.');
  require(!design.customization || design.policy === ADVANCED_POLICY,
    'customization', 'Theme variations require an advanced design pin.');
  require(!design.material || design.policy === ADVANCED_POLICY, 'material', 'Structured material requires the Stage E policy.');
  require(!design.visualization || design.policy === ADVANCED_POLICY, 'visualization', 'Visualizations require a premium composition pin.');
  require(!design.pictures || design.policy === ADVANCED_POLICY && !usesStructuredFrame(design.visualization)
    && !design.asset && !design.material?.second, 'pictures', 'Source pictures require an advanced evidence or image composition without decorative picture pins.');
  require(Boolean(layout?.advanced?.family === 'visualization') === usesStructuredFrame(design.visualization),
    'visualization', 'Structured visualizations require their dedicated frame; charts and tables use evidence layouts.');
  require(!design.material?.caption || design.asset, 'material', 'A picture caption requires a primary picture pin.');
  require(!design.material?.second || approvedPicture(design.policy, design.material.second, layout?.version),
    'material', 'The second image must be an approved pinned fixture asset.');
  if (design.material?.page) {
    const { root, index } = design.material.page;
    require((index === 1) === (root === design.slideId), 'material', 'The first continuation page retains its original identity.');
  }
  if (design.policy === DESIGN_POLICY) {
    require(!design.metric && !design.evidence?.order, 'metric', 'This content is not supported by Stage C.');
    require((design.theme.id === 'data-intelligence') === Boolean(design.evidence), 'evidence',
      'Data Intelligence requires an explicit period and series units; Cinematic does not accept those fields.');
  }
});

export function validateSlideDesign(slide, ctx) {
  if (slide.design && !registryFor(slide.design.policy).supports(slide.design.theme, slide.design.layout, slide.type)) {
    ctx.addIssue({ code: 'custom', path: ['design', 'layout'], message: 'This layout does not support the semantic slide type.' });
  }
}

export function validateDesignIdentities({ slides }, ctx) {
  const seen = new Set();
  for (const [index, { design }] of slides.entries()) {
    if (!design) continue;
    if (seen.has(design.slideId)) ctx.addIssue({
      code: 'custom', path: ['slides', index, 'design', 'slideId'], message: 'Duplicate slide identity.',
    });
    seen.add(design.slideId);
  }
}

export const usesVersionedDesign = (plan) => Boolean(plan?.slides?.some(({ design }) => design !== undefined));
