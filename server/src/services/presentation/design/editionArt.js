const art = {
  strategy: 'Architectural illustration of an operations campus',
  module: 'Monochrome architectural study of repeating fins and crossing bands',
  'material-study': 'Abstract exhibit illustrating folded green paper; not a plot',
  halo: 'Indigo product rendering of a circular desk light',
  'salt-yard': 'Editorial illustration of an amphitheatre beside a waterfront',
  canopy: 'Illustrative canopy sampling plate; not a measured figure',
  'event-path': 'Illustration of the synthetic ingress, queue and worker sequence',
  'pop-specimen': 'Acid-green and violet print specimen with original geometric motifs',
  terra: 'Warm studio illustration of a fluted clay vessel',
  daybreak: 'Original sample campaign graphic with overlapping sun, triangle and play device',
};

export const editionArt = Object.freeze(Object.fromEntries(Object.entries(art).map(([id, alt]) => [
  id, Object.freeze({ id, version: 1, width: 1200, height: 800, alt, credit: 'SlideForge · original illustration' }),
])));
