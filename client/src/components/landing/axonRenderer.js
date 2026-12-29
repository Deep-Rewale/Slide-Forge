const wakes = 8;
const vertex = `
  attribute vec4 seed;
  uniform float clock;
  uniform float aspect;
  uniform float pixelRatio;
  uniform vec2 gaze;
  uniform vec4 trails[${wakes}];
  uniform vec2 velocity[${wakes}];
  varying vec3 ink;
  varying float alpha;

  mat2 rotate2(float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return mat2(c, s, -s, c);
  }

  void main() {
    float theta = seed.x * 6.283185 + clock * .075;
    float around = seed.y * 6.283185 + sin(clock * .26 + theta) * .29;
    float lobe = .5 + .5 * cos(theta * 2.0 - .7);
    float tube = (.12 + .142 * lobe) * (.67 + seed.z * .36);
    float radius = .60 + .086 * sin(theta * 2.0 + .4) + .045 * cos(theta * 3.0);
    vec2 section = rotate2(.8 * sin(theta * 2.0)) * (tube * vec2(cos(around), sin(around) * .68));
    vec3 point = vec3((radius + section.x) * vec2(cos(theta), sin(theta)), section.y + .22 * sin(theta * 2.0));
    point *= 1.0 + .29 * pow(seed.w, 34.0);
    point.yz = rotate2(-.55 + gaze.y * .22) * point.yz;
    point.xz = rotate2(.44 + gaze.x * .18) * point.xz;
    point.xy = rotate2(-.36) * point.xy;

    vec2 screen = point.xy * min(1.30, aspect * 1.12) * (1.0 + point.z * .31);
    screen += vec2(aspect * .39 - gaze.x * .07, -.04 - gaze.y * .07);
    float flux = 0.0;
    for (int i = 0; i < ${wakes}; i++) {
      vec2 delta = screen - trails[i].xy;
      float influence = exp(-dot(delta, delta) / trails[i].z) * trails[i].w;
      screen += (vec2(-delta.y, delta.x) * .56 + velocity[i] * .21) * influence;
      flux += influence;
    }

    float gleam = pow(.5 + .5 * sin(around + theta * 1.9), 3.0);
    ink = vec3(.93 - .22 * pow(seed.z, 5.0));
    alpha = (.055 + .145 * gleam + .31 * pow(seed.w, 16.0) + min(flux, 1.0) * .08) * (.72 + .38 * point.z);
    gl_PointSize = (1.38 + 1.55 * pow(seed.w, 8.0) + .33 * point.z) * pixelRatio;
    gl_Position = vec4(screen / vec2(aspect, 1.0), -point.z, 1.0);
  }
`;
const fragment = `
  precision mediump float;
  varying vec3 ink;
  varying float alpha;
  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float rim = dot(uv, uv);
    if (rim > 1.0) discard;
    float light = .66 + .34 * max(0.0, dot(uv, vec2(-.65, -.75)));
    gl_FragColor = vec4(ink * light, alpha * (1.0 - rim));
  }
`;

function compile(gl, kind, text) {
  const shader = gl.createShader(kind);
  gl.shaderSource(shader, text);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

export function createAxonField(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const vert = compile(gl, gl.VERTEX_SHADER, vertex);
  const frag = compile(gl, gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  if (vert && frag) {
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
  }
  if (vert) gl.deleteShader(vert);
  if (frag) gl.deleteShader(frag);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const buffer = gl.createBuffer();
  const count = matchMedia('(max-width: 760px), (pointer: coarse)').matches ? 16384 : 65536;
  const values = new Float32Array(count * 4);
  let seed = 193;
  for (let i = 0; i < values.length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    values[i] = seed / 4294967296;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
  const seedAttribute = gl.getAttribLocation(program, 'seed');
  gl.enableVertexAttribArray(seedAttribute);
  gl.vertexAttribPointer(seedAttribute, 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const timeUniform = gl.getUniformLocation(program, 'clock');
  const ratioUniform = gl.getUniformLocation(program, 'pixelRatio');
  const aspectUniform = gl.getUniformLocation(program, 'aspect');
  const gazeUniform = gl.getUniformLocation(program, 'gaze');
  const flowUniform = gl.getUniformLocation(program, 'trails[0]');
  const velocityUniform = gl.getUniformLocation(program, 'velocity[0]');

  // A short trail of velocity splats gives local curl and decays back to the rest surface.
  const flow = new Float32Array(wakes * 4);
  const velocity = new Float32Array(wakes * 2);
  for (let i = 0; i < wakes; i += 1) flow[i * 4 + 2] = .01;
  let width = 0;
  let height = 0;
  let time = 0;
  let index = 0;
  let last = 0;
  let targetX = 0;
  let targetY = 0;
  let gazeX = 0;
  let gazeY = 0;
  let previousX = 0;
  let previousY = 0;

  return {
    resize(w, h) {
      width = Math.max(w, 1);
      height = Math.max(h, 1);
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(aspectUniform, width / height);
      gl.uniform1f(ratioUniform, ratio);
    },
    move(x, y, now) {
      targetX = x / width * 2 - 1;
      targetY = 1 - y / height * 2;
      const px = targetX * width / height;
      const py = targetY;
      const dx = now - last < 85 ? px - previousX : 0;
      const dy = now - last < 85 ? py - previousY : 0;
      const speed = Math.hypot(dx, dy);
      if (speed > .014 || now - last > 200) {
        const slot = index * 4;
        flow[slot] = px - dx * .35;
        flow[slot + 1] = py - dy * .35;
        flow[slot + 2] = .055 + Math.min(speed, .44) * .5;
        flow[slot + 3] = .22 + Math.min(.8, speed * 3.4);
        velocity[index * 2] = Math.max(-1, Math.min(1, dx * 5));
        velocity[index * 2 + 1] = Math.max(-1, Math.min(1, dy * 5));
        index = (index + 1) % wakes;
      }
      previousX = px;
      previousY = py;
      last = now;
    },
    leave() {
      targetX = 0;
      targetY = 0;
      last = 0;
    },
    draw(now, elapsed) {
      if (now - last > 1400) this.leave();
      time += elapsed;
      const easing = 1 - Math.exp(-elapsed * 3.1);
      gazeX += (targetX - gazeX) * easing;
      gazeY += (targetY - gazeY) * easing;
      for (let i = 0; i < wakes; i += 1) flow[i * 4 + 3] *= Math.exp(-elapsed * 2.45);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(timeUniform, time);
      gl.uniform2f(gazeUniform, gazeX, gazeY);
      gl.uniform4fv(flowUniform, flow);
      gl.uniform2fv(velocityUniform, velocity);
      gl.drawArrays(gl.POINTS, 0, count);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
