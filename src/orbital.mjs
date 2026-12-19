import { sampleCloud, states } from './hydrogen.mjs';

const root = document.querySelector('.orbital');
const canvas = root.querySelector('canvas');
const ctx = canvas.getContext('2d');
const zoom = root.querySelector('#orb-zoom');
const play = root.querySelector('#orb-play');
const options = root.querySelectorAll('[data-state-id]');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let playing = !motion.matches, visible = false, frame = 0, last = 0;
let yaw, pitch, cloud, n, drag;

function draw() {
  const w = canvas.width, h = canvas.height;
  const unit = Math.min(w, h) * zoom.valueAsNumber / (100 * 4.1 * n * n);
  const a = Math.cos(yaw), b = Math.sin(yaw);
  const c = Math.cos(pitch), d = Math.sin(pitch);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.globalCompositeOperation = 'lighter';
  const size = Math.max(1, Math.min(w, h) / 360);
  for (const sign of [1, -1]) {
    ctx.fillStyle = sign > 0 ? '#23baff' : '#ff6146';
    for (let i = 0; i < cloud.length; i += 4) {
      if (cloud[i + 3] !== sign) continue;
      const x = cloud[i], y = cloud[i + 1], z = cloud[i + 2];
      const u = a*x - b*y, v = b*x + a*y;
      const depth = (d*v + c*z) / (n*n);
      ctx.globalAlpha = Math.max(.07, Math.min(.65, .31 + depth * .15));
      ctx.fillRect(u * unit, (c*v - d*z) * unit, size, size);
    }
  }
  ctx.restore();
  // Bloom from the projected density itself, preserving nodal gaps.
  if (w && h && "filter" in ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = .58;
    ctx.filter = "blur(" + Math.round(size * 7) + "px)";
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
  }
}

function tick(time) {
  frame = 0;
  if (time - last >= 32) {
    yaw += Math.min(time - last, 70) * .00019;
    last = time;
    draw();
  }
  if (playing && visible) frame = requestAnimationFrame(tick);
}

function animate(on) {
  playing = on;
  play.textContent = on ? 'Pause' : 'Rotate';
  cancelAnimationFrame(frame);
  if (on && visible) frame = requestAnimationFrame(tick);
}

function reset() {
  yaw = n === 4 ? .32 : .08;
  pitch = n === 2 ? 1.25 : n === 4 ? .38 : .47;
  zoom.value = '100';
  draw();
}

function select(id) {
  n = states[id].n;
  cloud = sampleCloud(id, 32000);
  options.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.stateId === id)));
  root.querySelector('output').textContent =
    'n = ' + n + '   ℓ = ' + (n - 1) + '   E ≈ −' + (13.6 / (n*n)).toFixed(2) + ' eV';
  root.querySelector('.orb-key span').hidden = n === 1;
  reset();
}

options.forEach(btn => btn.onclick = () => select(btn.dataset.stateId));
play.onclick = () => animate(!playing);
zoom.oninput = draw;
root.querySelector('#orb-reset').onclick = reset;
motion.onchange = () => animate(!motion.matches);
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId);
  drag = [e.clientX, e.clientY, yaw, pitch];
  animate(false);
};
canvas.onlostpointercapture = () => drag = null;
canvas.onpointermove = e => {
  if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
  yaw = drag[2] + (e.clientX - drag[0]) * .012;
  pitch = drag[3] + (e.clientY - drag[1]) * .012;
  draw();
};
canvas.onkeydown = e => {
  if (!e.key.startsWith('Arrow')) return;
  e.preventDefault();
  animate(false);
  yaw += .12 * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'));
  pitch += .12 * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'));
  draw();
};

select('3d');
new ResizeObserver(() => {
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  draw();
}).observe(canvas);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  animate(playing);
}).observe(canvas);
