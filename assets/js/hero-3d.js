// The home page opening: a Himalayan ridge drawn in points of light, over the school video.
// modern.js loads it after the page. If 3D is not available, the video opening stays as it is.
import { WebGLRenderer, Scene, PerspectiveCamera, Points, BufferGeometry, BufferAttribute, ShaderMaterial, Color } from './vendor/three.min.js';

const COLUMNS = innerWidth < 768 ? 150 : 280, ROWS = innerWidth < 768 ? 44 : 64;

const vertexShader = `
  uniform float time, size;
  varying float height, fade;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }
  float ridge(vec2 p) {
    float sum = 0.0, part = 0.55;
    for (int i = 0; i < 4; i++) { sum += part * (1.0 - abs(noise(p) * 2.0 - 1.0)); p = p * 2.1 + 7.0; part *= 0.5; }
    return sum;
  }
  void main() {
    vec3 p = position;
    float far = uv.y;
    float peak = pow(ridge(vec2(p.x * 0.16 + time * 0.02, p.z * 0.2)), 3.0);
    height = peak * smoothstep(0.1, 0.8, far);
    p.y = height * 7.5 + sin(p.x * 0.9 + time * 0.8 + p.z) * 0.05;
    fade = smoothstep(0.0, 0.25, far) * (1.0 - smoothstep(0.85, 1.0, far)) * smoothstep(0.0, 0.12, uv.x) * smoothstep(1.0, 0.88, uv.x);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = size * (0.6 + height) * (16.0 / -view.z);
  }`;
const fragmentShader = `
  uniform vec3 low, high;
  varying float height, fade;
  void main() {
    float dot = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(mix(low, high, smoothstep(0.15, 0.75, height)), dot * fade);
    #include <colorspace_fragment>
  }`;

export function startHero(intro, video) {
  const canvas = document.createElement('canvas');
  canvas.className = 'intro-3d';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new WebGLRenderer({ canvas, alpha: true, powerPreference: 'low-power' });
  intro.querySelector('.hero-video-overlay').after(canvas);

  const points = new Float32Array(COLUMNS * ROWS * 3), uv = new Float32Array(COLUMNS * ROWS * 2);
  for (let i = 0; i < COLUMNS * ROWS; i++) {
    const x = (i % COLUMNS) / (COLUMNS - 1), z = Math.floor(i / COLUMNS) / (ROWS - 1);
    points.set([(x - 0.5) * 36, 0, 6 - z * 16], i * 3);
    uv.set([x, z], i * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(points, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  const css = getComputedStyle(document.documentElement);
  const uniforms = {
    time: { value: 0 }, size: { value: 4 },
    low: { value: new Color(css.getPropertyValue('--dps-gold').trim()) }, high: { value: new Color('#ffffff') },
  };
  const ridge = new Points(geometry, new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false }));
  ridge.frustumCulled = false;
  const scene = new Scene();
  scene.add(ridge);
  const camera = new PerspectiveCamera(45, 1, 0.1, 60);

  let pointerX = 0, pointerY = 0, onScreen = true, frame = 0, last = 0;
  const draw = now => {
    frame = 0;
    const step = Math.min((now - last) / 1000, 0.05);
    last = now;
    uniforms.time.value += step;
    camera.position.x += (pointerX * 1.2 - camera.position.x) * 0.04;
    camera.position.y += (3.4 - pointerY * 0.5 + scrollY / innerHeight * 3 - camera.position.y) * 0.08;
    camera.lookAt(0, 3.6, -6);
    renderer.render(scene, camera);
    run();
  };
  // Still while it is off the screen, in a hidden tab, or when the visitor pauses the opening.
  const run = () => { if (!frame && onScreen && !video.paused && !document.hidden) frame = requestAnimationFrame(draw); };
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = intro, ratio = Math.min(devicePixelRatio, 1.5);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    uniforms.size.value = 4 * ratio;
    camera.aspect = w / h;
    camera.position.z = w < h ? 15 : 12;
    camera.updateProjectionMatrix();
    requestAnimationFrame(draw);
  };
  camera.position.y = 3.4;
  new ResizeObserver(resize).observe(intro);
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; run(); }).observe(intro);
  video.addEventListener('play', run);
  document.addEventListener('visibilitychange', run);
  intro.addEventListener('pointermove', e => {
    pointerX = e.clientX / innerWidth * 2 - 1;
    pointerY = e.clientY / innerHeight * 2 - 1;
  }, { passive: true });
  canvas.addEventListener('webglcontextlost', () => canvas.remove());
}
