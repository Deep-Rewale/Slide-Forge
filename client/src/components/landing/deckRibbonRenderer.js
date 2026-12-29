import {
  CatmullRomCurve3, Color, DoubleSide, LinearSRGBColorSpace, Mesh, NoColorSpace,
  PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Texture, Vector3, WebGLRenderer,
} from 'three';

const width = 2.1;
const height = width * 9 / 16;
const stride = width + .03;
const columns = 28;
const rows = 3;
const samples = 1200;
const gridDepth = 8;
// Start with the leading decks already on the front of the curve.
const ribbonEntry = .45;
const ribbonEnd = .62;

const clamp = (value) => Math.min(1, Math.max(0, value));
const blend = (from, to, t) => from + (to - from) * t;
const range = (value, from, to) => clamp((value - from) / (to - from));

const vertexShader = `
  varying vec2 cardUv;
  void main() {
    cardUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
const fragmentShader = `
  varying vec2 cardUv;
  uniform sampler2D slide;
  uniform vec3 paper;
  uniform vec3 accent;
  uniform float invertInk;
  uniform float lightPosition;
  uniform float lightAmount;
  void main() {
    float radius = .05;
    vec2 q = (abs(cardUv - .5) - .5) * vec2(1.77778, 1.) + radius;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius;
    float px = max(fwidth(d), .001);
    float alpha = 1. - smoothstep(-px, px, d);
    if (alpha < .01) discard;
    vec2 uv = cardUv;
    if (!gl_FrontFacing) uv.x = 1. - uv.x;
    vec4 art = texture2D(slide, uv);
    // The texture is premultiplied: invert its ink without inverting the paper.
    vec3 ink = mix(art.rgb, art.a - art.rgb, invertInk);
    float light = (1. - smoothstep(0., .54, abs(uv.x - lightPosition))) * lightAmount;
    vec3 surface = mix(paper, accent, light);
    gl_FragColor = vec4(ink + surface * (1. - art.a), alpha);
  }
`;

function makeRail() {
  const points = Array.from({ length: 161 }, (_, index) => {
    const t = index / 160;
    const phase = blend(-1.5, Math.PI * 2 + 1.35, t);
    const cosine = Math.cos(phase);
    const depth = cosine > 0 ? 7.6 + 16.4 * cosine ** .9 : 7.6 + 2.2 * cosine;
    const edge = .84 + .5 * range(.14 - t, 0, .14) + .8 * range(t, .84, 1);
    const u = 2 * t - 1;
    return new Vector3(edge * Math.sin(phase) * depth * .561, .315 * Math.sign(u) * Math.abs(u) ** 1.4 * depth, -depth);
  });
  const path = new CatmullRomCurve3(points, false, 'centripetal');
  path.arcLengthDivisions = 1500;
  const length = path.getLength();
  const cached = Array.from({ length: samples + 1 }, (_, i) => [path.getPointAt(i / samples), path.getTangentAt(i / samples)]);
  return { length, cached };
}

async function imageFromSlide(source) {
  const xml = new XMLSerializer().serializeToString(source);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function createDeckRibbon(canvas, sources) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = LinearSRGBColorSpace;
  const camera = new PerspectiveCamera(35, 1, .1, 100);
  const scene = new Scene();
  const rail = makeRail();
  const position = new Vector3();
  const tangent = new Vector3();
  const upright = new Vector3();
  const invertInk = { value: 0 };
  const lightPosition = { value: 0 };
  const lightAmount = { value: 0 };
  let cards;
  let viewWidth;
  let viewHeight;
  let grid = [];

  try {
    const images = await Promise.all(sources.map(imageFromSlide));
    cards = images.map((image) => {
      const texture = new Texture(image);
      texture.colorSpace = NoColorSpace;
      texture.premultiplyAlpha = true;
      texture.needsUpdate = true;
      const geometry = new PlaneGeometry(1, 1, columns, rows);
      const material = new ShaderMaterial({
        vertexShader, fragmentShader, side: DoubleSide, transparent: true,
        uniforms: {
          slide: { value: texture }, paper: { value: new Color() }, accent: { value: new Color() },
          invertInk, lightPosition, lightAmount,
        },
      });
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, texture };
    });
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  function followRail(attribute, center) {
    for (let x = 0; x <= columns; x += 1) {
      const coordinate = clamp((center + (x / columns - .5) * width) / rail.length) * samples;
      const index = Math.min(samples - 1, Math.floor(coordinate));
      const [pointA, tangentA] = rail.cached[index];
      const [pointB, tangentB] = rail.cached[index + 1];
      const t = coordinate - index;
      position.lerpVectors(pointA, pointB, t);
      tangent.lerpVectors(tangentA, tangentB, t).normalize();
      upright.set(0, 1, 0).addScaledVector(tangent, -tangent.y).normalize();
      for (let y = 0; y <= rows; y += 1) {
        const distance = (.5 - y / rows) * height;
        attribute.setXYZ(y * (columns + 1) + x, position.x + upright.x * distance, position.y + upright.y * distance, position.z + upright.z * distance);
      }
    }
  }

  function land(attribute, slot, t) {
    const remaining = (1 - t) ** 3;
    const side = slot.x / viewWidth;
    const row = slot.y > 0 ? 1 : -1;
    const xOffset = side * viewWidth * 2.12 * remaining;
    const yOffset = row * viewHeight * (Math.abs(side) < .1 ? 1.02 : .69) * remaining;
    const tilt = remaining * (side < 0 ? -.24 : .24) * row;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    for (let x = 0; x <= columns; x += 1) {
      const localX = (x / columns - .5) * slot.width;
      for (let y = 0; y <= rows; y += 1) {
        const localY = (.5 - y / rows) * slot.height;
        attribute.setXYZ(y * (columns + 1) + x,
          slot.x + xOffset + localX * cos - localY * sin,
          slot.y + yOffset + localY * cos + localX * sin,
          -gridDepth - remaining * .6 * Math.sin(x / columns * Math.PI));
      }
    }
  }

  return {
    setPalette(colors, dark) {
      invertInk.value = Number(dark);
      cards.forEach(({ mesh }, index) => {
        const { paper, accent } = colors[index];
        mesh.material.uniforms.paper.value.setStyle(paper, LinearSRGBColorSpace);
        mesh.material.uniforms.accent.value.setStyle(accent, LinearSRGBColorSpace);
      });
    },
    resize(w, h, slots) {
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.fov = camera.aspect < 16 / 9 ? Math.atan(.561 / camera.aspect) * 360 / Math.PI : 35;
      camera.updateProjectionMatrix();
      viewHeight = 2 * gridDepth * Math.tan(camera.fov * Math.PI / 360);
      viewWidth = viewHeight * camera.aspect;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h, false);
      grid = slots.map(({ x, y, width, height }) => ({
        x: ((x + width / 2) / w - .5) * viewWidth,
        y: (.5 - (y + height / 2) / h) * viewHeight,
        width: width / w * viewWidth, height: height / h * viewHeight,
      }));
    },
    draw(progress) {
      // Sweep the tint over the moving slides, then fall back to their exact
      // colors before the WebGL-to-grid crossfade.
      lightPosition.value = blend(-.1, 1.1, range(progress, 0, .7));
      lightAmount.value = .2 * (1 - range(progress, .53, .72));
      const course = rail.length + cards.length * stride;
      const head = course * blend(ribbonEntry, 1, range(progress, 0, ribbonEnd));
      const end = rail.length - width;
      for (const [index, { mesh }] of cards.entries()) {
        const center = head - index * stride;
        const attribute = mesh.geometry.attributes.position;
        if (center < end) {
          mesh.visible = center > width;
          if (mesh.visible) followRail(attribute, center);
        } else {
          const start = ribbonEnd * range((end + index * stride) / course, ribbonEntry, 1);
          const arrival = range(progress, start, start + .13);
          mesh.visible = Boolean(grid[index] && arrival > .001);
          if (mesh.visible) land(attribute, grid[index], arrival);
        }
        if (mesh.visible) attribute.needsUpdate = true;
      }
      renderer.render(scene, camera);
    },
    dispose() {
      for (const { mesh, texture } of cards) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        texture.dispose();
      }
      renderer.dispose();
    },
  };
}
