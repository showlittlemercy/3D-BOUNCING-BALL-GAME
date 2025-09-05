/* 3D Jumping Ball — Endless Runner
 * - Responsive canvas with high-DPI scaling
 * - 3D-ish shading (ball & trees) via radial/linear gradients + shadows
 * - Controls: Up Arrow (keyboard), tap/click (touch/mouse)
 * - Difficulty ramps with score (speed & spawn cadence)
 */

// ====== Canvas & DPI ======
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const scoreEl = document.getElementById('score');
const statusEl = document.getElementById('status');
const btnRestart = document.getElementById('btnRestart');
const tapHint = document.getElementById('tapHint');
document.getElementById('year').textContent = new Date().getFullYear();

// Handle high-DPI screens (draw in CSS pixels, render in device pixels)
function fitCanvas() {
  const dpr = window.devicePixelRatio || 1; // MDN: Window.devicePixelRatio
  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // draw in CSS px
  // Background clear
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, cssWidth, cssHeight);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

// ====== Game State ======
const state = {
  running: true,
  score: 0,
  time: 0,
  baseSpeed: 5.2,      // starting ground/obstacle speed
  speed: 5.2,          // current speed (ramps up)
  gravity: 0.75,
  jumpImpulse: -15.5,
  spawnTimer: 0,
  spawnEvery: 80,      // frames baseline (will shrink)
  obstacles: [],
  clouds: []
};

// ====== Player (Ball) ======
const player = {
  x: 120,
  y: 0,
  r: 26,
  vy: 0,
  onGround: false
};

// ====== Ground ======
function groundY() {
  return canvas.clientHeight - 70; // CSS pixels
}

// ====== Helpers ======
function rand(min, max) { return Math.random() * (max - min) + min; }

// ====== Drawing: Backdrop parallax (subtle 3D depth) ======
function drawBackdrop(w, h, t) {
  // Distant gradient haze
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(77,216,255,0.06)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Parallax hills
  ctx.save();
  ctx.translate(0, h - 140);
  drawHill(w, 90, 0.25, t * 0.1, 'rgba(155,107,255,0.10)');
  ctx.translate(0, 22);
  drawHill(w, 80, 0.35, t * 0.15, 'rgba(77,216,255,0.10)');
  ctx.restore();
}
function drawHill(w, amp, scale, shift, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 1000);
  for (let x = 0; x <= w; x += 8) {
    const y = Math.sin((x + shift) * 0.01 * scale) * amp;
    ctx.lineTo(x, 60 + y);
  }
  ctx.lineTo(w, 1000); ctx.closePath(); ctx.fill();
}

// ====== Drawing: Ground ======
function drawGround(w, h) {
  const y = groundY();
  // ground plane gradient to fake depth
  const g = ctx.createLinearGradient(0, y - 80, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0.02)');
  g.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, w, h - y);

  // lane lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 14]);
  ctx.beginPath();
  ctx.moveTo(0, y + 24);
  ctx.lineTo(w, y + 24);
  ctx.stroke();
  ctx.setLineDash([]);
}

// ====== Drawing: 3D-ish Ball (radial gradient + spec highlight + shadow) ======
function drawBall() {
  const yG = groundY();
  // sphere
  const sphere = ctx.createRadialGradient(player.x - player.r * 0.25, player.y - player.r * 0.4, player.r * 0.1,
    player.x, player.y, player.r * 1.2);
  sphere.addColorStop(0, '#76eaff');
  sphere.addColorStop(0.35, '#3cc9ff');
  sphere.addColorStop(1, '#0c2440');
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
  ctx.fill();

  // glossy streak
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.ellipse(player.x - player.r * 0.2, player.y - player.r * 0.35, player.r * 0.5, player.r * 0.25, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.globalAlpha = 1;

  // contact shadow (squash as it nears ground)
  const d = Math.max(0, (player.y - player.r) - yG); // negative = above ground
  const k = Math.max(0.35, 1 - Math.abs(d) / 160);
  const shadowW = player.r * 1.6 * (1.2 - 0.4 * k);
  const shadowH = player.r * 0.5 * k;
  const shadowY = yG + 6;
  const grad = ctx.createRadialGradient(player.x, shadowY, 2, player.x, shadowY, shadowW);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(player.x, shadowY, shadowW, shadowH, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ====== Obstacles: 3D trees (cone foliage + trunk + base shadow) ======
function spawnTree() {
  const h = canvas.clientHeight;
  const yG = groundY();
  const scale = rand(0.9, 1.25);
  const baseH = 54 * scale;
  const trunkH = 24 * scale;
  const tree = {
    x: canvas.clientWidth + rand(0, 40),
    y: yG - baseH,            // top of trunk area start
    baseH,
    trunkH,
    width: 32 * scale,
    passed: false
  };
  state.obstacles.push(tree);
}
function drawTree(tree) {
  const yG = groundY();
  const w = tree.width;
  const x = tree.x;
  const trunkW = w * 0.28;

  // shadow under tree
  const sh = ctx.createRadialGradient(x + w * 0.5, yG + 4, 2, x + w * 0.5, yG + 4, w);
  sh.addColorStop(0, 'rgba(0,0,0,0.38)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, yG + 4, w * 0.75, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // trunk (gradient for cylindrical feel)
  const trunkGrad = ctx.createLinearGradient(x + w * 0.5 - trunkW / 2, 0, x + w * 0.5 + trunkW / 2, 0);
  trunkGrad.addColorStop(0, '#241b16');
  trunkGrad.addColorStop(0.5, '#5a3d2b');
  trunkGrad.addColorStop(1, '#241b16');
  ctx.fillStyle = trunkGrad;
  ctx.fillRect(x + w * 0.5 - trunkW / 2, yG - tree.trunkH, trunkW, tree.trunkH);

  // foliage cone (two stacked cones for depth)
  const topY = yG - tree.trunkH;
  drawCone(x + w * 0.5, topY, w * 0.9, tree.baseH * 0.55, '#2affb3', '#083f2d');
  drawCone(x + w * 0.5, topY - tree.baseH * 0.4, w * 0.72, tree.baseH * 0.45, '#7fffd0', '#0a3a2e');
}
function drawCone(cx, baseY, baseW, height, light, dark) {
  // conical gradient approximation with linear gradient bands
  const left = cx - baseW / 2;
  const right = cx + baseW / 2;
  const top = baseY - height;

  // fill
  const g = ctx.createLinearGradient(left, top, right, top);
  g.addColorStop(0, dark);
  g.addColorStop(0.5, light);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;

  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(right, baseY);
  ctx.quadraticCurveTo(cx, baseY + baseW * 0.12, left, baseY);
  ctx.closePath();
  ctx.fill();

  // rim shine
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left + 2, baseY - 1);
  ctx.quadraticCurveTo(cx, baseY + baseW * 0.12, right - 2, baseY - 1);
  ctx.stroke();
}

// ====== Physics & Collision ======
function resetGame() {
  state.running = true;
  state.score = 0;
  state.time = 0;
  state.speed = state.baseSpeed;
  state.spawnTimer = 0;
  state.spawnEvery = 80;
  state.obstacles.length = 0;

  const yG = groundY();
  player.y = yG - player.r;
  player.vy = 0;
  player.onGround = true;

  statusEl.textContent = 'Running…';
  statusEl.classList.remove('gameover');
  scoreEl.textContent = '0';
  tapHint.style.display = (matchMedia('(pointer: coarse)').matches) ? 'block' : 'none';
}
resetGame();

function jump() {
  if (!state.running) return;
  if (!player.onGround) return;
  player.vy = state.jumpImpulse;
  player.onGround = false;
}

function update() {
  if (!state.running) return;

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  state.time++;

  // Difficulty ramp: increase speed and shorten spawn interval
  const ramp = 1 + Math.min(1.6, state.score / 800);     // cap growth
  state.speed = state.baseSpeed * ramp;
  state.spawnEvery = Math.max(38, 80 - Math.floor(state.score / 18)); // spawn faster over time

  // Physics
  player.vy += state.gravity;
  player.y += player.vy;

  const yG = groundY();
  if (player.y + player.r >= yG) {
    player.y = yG - player.r;
    player.vy = 0;
    player.onGround = true;
  }

  // Move obstacles & cull
  state.spawnTimer++;
  if (state.spawnTimer >= state.spawnEvery) {
    spawnTree();
    state.spawnTimer = 0;
  }
  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const t = state.obstacles[i];
    t.x -= state.speed;

    // score for passing
    if (!t.passed && t.x + t.width < player.x - player.r) {
      t.passed = true;
      state.score += 5;
    }

    // remove offscreen
    if (t.x + t.width < -50) {
      state.obstacles.splice(i, 1);
    }
  }

  // Collision (AABB vs circle approximation)
  for (const t of state.obstacles) {
    const rx = t.x;
    const ry = groundY() - (t.trunkH + t.baseH * 0.75); // rough foliage bounding box top
    const rw = t.width;
    const rh = t.trunkH + t.baseH * 0.9;

    const closestX = Math.max(rx, Math.min(player.x, rx + rw));
    const closestY = Math.max(ry, Math.min(player.y, ry + rh));
    const dx = player.x - closestX;
    const dy = player.y - closestY;

    if (dx * dx + dy * dy < player.r * player.r) {
      gameOver();
      break;
    }
  }

  // Render
  render();

  // Score tick (time survived)
  if (state.time % 6 === 0) state.score++;
  scoreEl.textContent = state.score.toString();

  requestAnimationFrame(update); // rAF = smooth loop
}

function render() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  // clear
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, w, h);

  drawBackdrop(w, h, state.time);
  drawGround(w, h);

  // obstacles
  for (const t of state.obstacles) drawTree(t);

  // player
  drawBall();
}

function gameOver() {
  state.running = false;
  statusEl.textContent = 'Game Over — press Restart';
  statusEl.classList.add('gameover');

  // overlay text
  const w = canvas.clientWidth, h = canvas.clientHeight;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ff6b7a';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Game Over', w / 2, h / 2 - 6);
  ctx.fillStyle = '#e7ecf2';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Score: ${state.score}`, w / 2, h / 2 + 20);
}

// ====== Controls (keyboard + touch + click) ======
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp') jump();
}, { passive: true }); // MDN: addEventListener + passive listeners where possible

// Touch/click to jump (mobile friendly)
['touchstart', 'pointerdown', 'mousedown'].forEach(evt => {
  canvas.addEventListener(evt, () => jump(), { passive: true });
});

// Restart
btnRestart.addEventListener('click', () => {
  resetGame();
  render();
  requestAnimationFrame(update);
});

// Start loop
render();
requestAnimationFrame(update);
