(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const ballsEl = document.getElementById("balls");
  const multiplierEl = document.getElementById("multiplier");
  const statusEl = document.getElementById("status");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");
  const startBtn = document.getElementById("start-btn");

  const W = 600;
  const H = 900;
  const GRAVITY = 620;
  const MAX_SPEED = 1250;
  const STEP = 1 / 120;
  const assetNames = ["table", "ball", "flipper", "bumper", "bumper_hit", "target", "target_down", "slingshot", "spinner", "plunger", "glow"];
  const images = {};

  let score = 0;
  let best = 0;
  let ballsLeft = 3;
  let multiplier = 1;
  let combo = 0;
  let comboTimer = 0;
  let started = false;
  let paused = false;
  let gameOver = false;
  let ballSaveTimer = 0;
  let plungerCharge = 0;
  let plungerHolding = false;
  let nudgeCount = 0;
  let tiltTimer = 0;
  let spinAngle = 0;
  let jackpotBanner = 0;
  let jackpotAwarded = false;
  let targetResetTimer = 0;
  let lastTime = 0;
  let accumulator = 0;
  let frameCount = 0;
  let muted = false;
  let audioCtx = null;

  function safeGetStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSetStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      // ignore storage failures (private mode/quota)
    }
  }

  best = parseInt(safeGetStorage("pinball_best_neon") || "0", 10) || 0;

  const bumpers = [
    { x: 210, y: 245, r: 42, flash: 0 },
    { x: 390, y: 245, r: 42, flash: 0 },
    { x: 300, y: 355, r: 42, flash: 0 },
  ];

  const targets = [
    { x: 245, y: 118, w: 28, h: 48, down: false },
    { x: 279, y: 118, w: 28, h: 48, down: false },
    { x: 313, y: 118, w: 28, h: 48, down: false },
    { x: 347, y: 118, w: 28, h: 48, down: false },
  ];

  const posts = [
    { x: 150, y: 745, r: 12 },
    { x: 450, y: 745, r: 12 },
    { x: 190, y: 690, r: 10 },
    { x: 410, y: 690, r: 10 },
  ];

  const laneSensors = [
    { x: 90, y: 95, r: 18, points: 250, label: "LANE" },
    { x: 140, y: 95, r: 18, points: 250, label: "LANE" },
    { x: 190, y: 95, r: 18, points: 250, label: "LANE" },
    { x: 430, y: 95, r: 18, points: 250, label: "LANE" },
  ];

  const slingshotSegments = [
    { x1: 80, y1: 640, x2: 170, y2: 680, side: "left" },
    { x1: 170, y1: 680, x2: 80, y2: 718, side: "left" },
    { x1: 520, y1: 640, x2: 430, y2: 680, side: "right" },
    { x1: 430, y1: 680, x2: 520, y2: 718, side: "right" },
  ];

  const walls = [
    { x1: 18, y1: 18, x2: 584, y2: 18, rest: 0.48 },
    { x1: 18, y1: 18, x2: 18, y2: 860, rest: 0.45 },
    { x1: 584, y1: 18, x2: 584, y2: 885, rest: 0.45 },
    { x1: 548, y1: 120, x2: 548, y2: 875, rest: 0.5 },
    { x1: 18, y1: 720, x2: 190, y2: 790, rest: 0.42 },
    { x1: 548, y1: 720, x2: 410, y2: 790, rest: 0.42 },
    { x1: 18, y1: 860, x2: 250, y2: 860, rest: 0.35 },
    { x1: 350, y1: 860, x2: 584, y2: 860, rest: 0.35 },
  ];

  const flippers = {
    left: {
      pivot: { x: 190, y: 790 },
      length: 92,
      rest: 0.35,
      up: -0.55,
      angle: 0.35,
      omega: 0,
      pressed: false,
      side: "left",
    },
    right: {
      pivot: { x: 410, y: 790 },
      length: 92,
      rest: Math.PI - 0.35,
      up: Math.PI + 0.55,
      angle: Math.PI - 0.35,
      omega: 0,
      pressed: false,
      side: "right",
    },
  };

  let balls = [];
  let particles = [];
  let texts = [];

  function loadAssets() {
    return new Promise((resolve) => {
      let loaded = 0;
      assetNames.forEach((name) => {
        const img = new Image();
        img.onload = img.onerror = () => {
          loaded += 1;
          if (loaded === assetNames.length) resolve();
        };
        img.src = `assets/${name}.png`;
        images[name] = img;
      });
    });
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function ensureAudio() {
    if (muted) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function beep(freq, duration, type, gain) {
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;
    try {
      const osc = ctxAudio.createOscillator();
      const vol = ctxAudio.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, ctxAudio.currentTime);
      vol.gain.setValueAtTime(gain || 0.035, ctxAudio.currentTime);
      vol.gain.exponentialRampToValueAtTime(0.0001, ctxAudio.currentTime + duration);
      osc.connect(vol);
      vol.connect(ctxAudio.destination);
      osc.start();
      osc.stop(ctxAudio.currentTime + duration);
    } catch (e) {
      // ignore transient audio errors
    }
  }

  function syncHud() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    ballsEl.textContent = String(Math.max(0, ballsLeft));
    multiplierEl.textContent = `${multiplier}x`;
  }

  function setStatus(message) {
    statusEl.textContent = message;
  }

  function showOverlay(title, text, button) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    startBtn.textContent = button;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function makeBall(x, y, vx, vy, inPlunger) {
    return {
      x,
      y,
      vx,
      vy,
      r: 10,
      inPlunger: Boolean(inPlunger),
      dead: false,
      trail: [],
      hitCooldowns: {},
      sensorCooldowns: {},
    };
  }

  function makePlungerBall() {
    return makeBall(566, 820, 0, 0, true);
  }

  function resetTargets() {
    targets.forEach((t) => {
      t.down = false;
    });
    targetResetTimer = 0;
  }

  function clearInputs() {
    plungerHolding = false;
    plungerCharge = 0;
    flippers.left.pressed = false;
    flippers.right.pressed = false;
  }

  function fullReset() {
    score = 0;
    ballsLeft = 3;
    multiplier = 1;
    combo = 0;
    comboTimer = 0;
    ballSaveTimer = 0;
    plungerCharge = 0;
    plungerHolding = false;
    nudgeCount = 0;
    tiltTimer = 0;
    spinAngle = 0;
    jackpotBanner = 0;
    jackpotAwarded = false;
    particles = [];
    texts = [];
    balls = [makePlungerBall()];
    bumpers.forEach((b) => {
      b.flash = 0;
    });
    resetTargets();
    for (const key of Object.keys(flippers)) {
      flippers[key].angle = flippers[key].rest;
      flippers[key].omega = 0;
      flippers[key].pressed = false;
    }
    syncHud();
    setStatus("Hold Space to charge the plunger.");
  }

  function addScore(points, x, y, label) {
    const total = points * multiplier;
    score += total;
    if (score > best) {
      best = score;
      safeSetStorage("pinball_best_neon", String(best));
    }
    if (label) {
      texts.push({ x: x, y: y, text: `${label} +${total}`, life: 1.15, max: 1.15, color: "#ffe58a" });
    }
    syncHud();
  }

  function addBurst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 130;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 30,
        life: 0.35 + Math.random() * 0.45,
        max: 0.8,
        size: 2 + Math.random() * 3,
        color: color,
      });
    }
  }

  function flipperEndpoints(f) {
    const tx = f.pivot.x + Math.cos(f.angle) * f.length;
    const ty = f.pivot.y + Math.sin(f.angle) * f.length;
    return { x1: f.pivot.x, y1: f.pivot.y, x2: tx, y2: ty };
  }

  function updateFlipper(f, dt) {
    const target = f.pressed ? f.up : f.rest;
    const speed = f.pressed ? 20 : 12;
    const diff = target - f.angle;
    const move = Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
    f.angle += move;
    f.omega = dt > 0 ? move / dt : 0;
  }

  function collideSegment(ball, seg, thickness, rest, impulse, onHit, surface, boost) {
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const len2 = dx * dx + dy * dy;
    let t = ((ball.x - seg.x1) * dx + (ball.y - seg.y1) * dy) / len2;
    t = clamp(t, 0, 1);
    const cx = seg.x1 + dx * t;
    const cy = seg.y1 + dy * t;
    let nx = ball.x - cx;
    let ny = ball.y - cy;
    let dist = Math.hypot(nx, ny);
    const minDist = ball.r + thickness;
    if (dist >= minDist) return;
    if (dist < 0.0001) {
      const len = Math.sqrt(len2) || 1;
      nx = -dy / len;
      ny = dx / len;
      dist = 0.0001;
      if (ball.vx * nx + ball.vy * ny > 0) {
        nx = -nx;
        ny = -ny;
      }
    } else {
      nx /= dist;
      ny /= dist;
    }
    ball.x += nx * (minDist - dist + 0.4);
    ball.y += ny * (minDist - dist + 0.4);

    let svx = 0;
    let svy = 0;
    if (surface) {
      const rx = cx - surface.pivot.x;
      const ry = cy - surface.pivot.y;
      svx = -ry * surface.omega;
      svy = rx * surface.omega;
    }

    const rvx = ball.vx - svx;
    const rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;

    ball.vx -= (1 + rest) * vn * nx;
    ball.vy -= (1 + rest) * vn * ny;
    if (impulse) {
      ball.vx += nx * impulse;
      ball.vy += ny * impulse;
    }
    if (boost && surface && Math.abs(surface.omega) > 1) {
      const amount = Math.min(300, Math.abs(surface.omega) * 15);
      ball.vx += nx * amount;
      ball.vy += ny * amount - 70;
    }
    if (onHit) onHit(cx, cy);
    capSpeed(ball);
  }

  function collideCircle(ball, cx, cy, radius, rest, impulse, onHit) {
    let dx = ball.x - cx;
    let dy = ball.y - cy;
    let dist = Math.hypot(dx, dy);
    const minDist = ball.r + radius;
    if (dist >= minDist) return;
    if (dist < 0.0001) {
      dx = 0;
      dy = -1;
      dist = 0.0001;
    } else {
      dx /= dist;
      dy /= dist;
    }
    ball.x += dx * (minDist - dist + 0.5);
    ball.y += dy * (minDist - dist + 0.5);
    const vn = ball.vx * dx + ball.vy * dy;
    if (vn < 0) {
      ball.vx -= (1 + rest) * vn * dx;
      ball.vy -= (1 + rest) * vn * dy;
      if (impulse) {
        ball.vx += dx * impulse;
        ball.vy += dy * impulse;
      }
      if (onHit) onHit(cx + dx * radius, cy + dy * radius);
    }
    capSpeed(ball);
  }

  function collideRect(ball, rect, rest, impulse, onHit) {
    const closestX = clamp(ball.x, rect.x, rect.x + rect.w);
    const closestY = clamp(ball.y, rect.y, rect.y + rect.h);
    let dx = ball.x - closestX;
    let dy = ball.y - closestY;
    let dist = Math.hypot(dx, dy);
    if (dist >= ball.r) return;
    if (dist < 0.0001) {
      const left = Math.abs(ball.x - rect.x);
      const right = Math.abs(rect.x + rect.w - ball.x);
      const top = Math.abs(ball.y - rect.y);
      const bottom = Math.abs(rect.y + rect.h - ball.y);
      const m = Math.min(left, right, top, bottom);
      if (m === left) { dx = -1; dy = 0; }
      else if (m === right) { dx = 1; dy = 0; }
      else if (m === top) { dx = 0; dy = -1; }
      else { dx = 0; dy = 1; }
      dist = 0.0001;
    } else {
      dx /= dist;
      dy /= dist;
    }
    ball.x += dx * (ball.r - dist + 0.4);
    ball.y += dy * (ball.r - dist + 0.4);
    const vn = ball.vx * dx + ball.vy * dy;
    if (vn < 0) {
      ball.vx -= (1 + rest) * vn * dx;
      ball.vy -= (1 + rest) * vn * dy;
      if (impulse) {
        ball.vx += dx * impulse;
        ball.vy += dy * impulse;
      }
      if (onHit) onHit(closestX, closestY);
    }
    capSpeed(ball);
  }

  function capSpeed(ball) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > MAX_SPEED) {
      const scale = MAX_SPEED / speed;
      ball.vx *= scale;
      ball.vy *= scale;
    }
  }

  function cooldownReady(ball, key, time) {
    return !ball.hitCooldowns[key] || ball.hitCooldowns[key] <= 0;
  }

  function setCooldown(ball, key, time) {
    ball.hitCooldowns[key] = time;
  }

  function registerCombo() {
    combo += 1;
    comboTimer = 4.5;
    multiplier = Math.min(5, 1 + Math.floor(combo / 3));
    syncHud();
  }

  function spawnExtraBalls() {
    if (balls.length >= 3) return;
    const source = balls.find((b) => !b.inPlunger && !b.dead) || balls[0];
    if (!source) return;
    balls.push(makeBall(source.x - 24, source.y - 10, -220, -420, false));
    balls.push(makeBall(source.x + 24, source.y - 10, 220, -380, false));
  }

  function triggerJackpot() {
    if (jackpotAwarded) return;
    jackpotAwarded = true;
    addScore(3000, 300, 170, "JACKPOT");
    jackpotBanner = 2.8;
    addBurst(300, 170, "#ffd05a", 28);
    spawnExtraBalls();
    beep(880, 0.18, "square", 0.05);
    targetResetTimer = 1.2;
    setStatus("Jackpot! Multiball launched.");
  }

  function handleTargetHit(target, ball) {
    if (target.down || !cooldownReady(ball, `target-${target.x}`, 0.1)) return;
    target.down = true;
    setCooldown(ball, `target-${target.x}`, 0.12);
    addScore(500, target.x + 14, target.y, "TARGET");
    addBurst(target.x + 14, target.y + 24, "#77c8ff", 10);
    beep(520, 0.08, "triangle", 0.03);
    registerCombo();
    if (targets.every((t) => t.down)) triggerJackpot();
  }

  function handleBumperHit(bumper, ball, hx, hy) {
    bumper.flash = 0.12;
    if (!cooldownReady(ball, `bumper-${bumper.x}`, 0.09)) return;
    setCooldown(ball, `bumper-${bumper.x}`, 0.1);
    addScore(100, hx, hy, "BUMPER");
    addBurst(hx, hy, "#ffb45c", 8);
    beep(210 + bumper.x, 0.07, "square", 0.025);
    registerCombo();
  }

  function handleSlingHit(seg, ball, hx, hy) {
    if (!cooldownReady(ball, `sling-${seg.side}`, 0.1)) return;
    setCooldown(ball, `sling-${seg.side}`, 0.12);
    addScore(50, hx, hy, "SLING");
    addBurst(hx, hy, "#ff7b6b", 7);
    beep(330, 0.05, "triangle", 0.025);
    registerCombo();
  }

  function checkSensors(ball, dt) {
    for (const key of Object.keys(ball.sensorCooldowns)) {
      ball.sensorCooldowns[key] -= dt;
    }
    laneSensors.forEach((sensor, index) => {
      const key = `lane-${index}`;
      const d = Math.hypot(ball.x - sensor.x, ball.y - sensor.y);
      if (d < sensor.r && (ball.sensorCooldowns[key] || 0) <= 0) {
        ball.sensorCooldowns[key] = 1.2;
        addScore(sensor.points, sensor.x, sensor.y - 12, sensor.label);
        beep(680, 0.05, "sine", 0.02);
      }
    });
    const inSpinner = Math.abs(ball.x - 300) < 28 && Math.abs(ball.y - 520) < 16;
    if (inSpinner && (ball.sensorCooldowns.spinner || 0) <= 0) {
      ball.sensorCooldowns.spinner = 0.35;
      spinAngle += Math.PI * 2;
      addScore(150, 300, 505, "SPIN");
      beep(760, 0.04, "sine", 0.02);
    }
  }

  function updateBallPhysics(ball, dt) {
    if (ball.inPlunger || ball.dead) return;
    ball.vy += GRAVITY * dt;
    const damping = Math.pow(0.998, dt * 60);
    ball.vx *= damping;
    ball.vy *= damping;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.x > 545 && ball.y < 220 && ball.vy < 0) {
      ball.vx = Math.min(ball.vx - 700 * dt, -180);
    }

    walls.forEach((wall) => {
      collideSegment(ball, wall, 4, wall.rest, 0, null, null, 0);
    });

    bumpers.forEach((bumper) => {
      collideCircle(ball, bumper.x, bumper.y, bumper.r, 0.94, 180, (hx, hy) => handleBumperHit(bumper, ball, hx, hy));
    });

    posts.forEach((post) => {
      collideCircle(ball, post.x, post.y, post.r, 0.82, 80, () => {
        if (cooldownReady(ball, `post-${post.x}`, 0.08)) {
          setCooldown(ball, `post-${post.x}`, 0.1);
          addScore(25, post.x, post.y - 14, "POST");
          beep(420, 0.04, "sine", 0.018);
        }
      });
    });

    targets.forEach((target) => {
      if (target.down) return;
      collideRect(ball, target, 0.75, 90, () => handleTargetHit(target, ball));
    });

    slingshotSegments.forEach((seg) => {
      collideSegment(ball, seg, 5, 0.92, 140, (hx, hy) => handleSlingHit(seg, ball, hx, hy), null, 0);
    });

    for (const key of Object.keys(flippers)) {
      const flipper = flippers[key];
      const seg = flipperEndpoints(flipper);
      const hitKey = `flip-${key}`;
      const pressed = flipper.pressed && tiltTimer <= 0;
      collideSegment(
        ball,
        seg,
        9,
        0.62,
        0,
        () => {
          if (!cooldownReady(ball, hitKey, 0.07)) return;
          setCooldown(ball, hitKey, 0.09);
          addScore(10, ball.x, ball.y - 16, "FLIP");
          beep(pressed ? 260 : 180, 0.05, "square", 0.022);
        },
        { pivot: flipper.pivot, omega: pressed ? flipper.omega : 0 },
        pressed ? 1 : 0
      );
    }

    checkSensors(ball, dt);

    if (frameCount % 2 === 0) {
      ball.trail.push({ x: ball.x, y: ball.y, life: 0.28 });
      if (ball.trail.length > 12) ball.trail.shift();
    }

    if (ball.y > H + 30 || ball.x < -80 || ball.x > W + 80) {
      ball.dead = true;
    }
  }

  function update(dt) {
    frameCount += 1;
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 0;
        multiplier = 1;
        syncHud();
      }
    }
    if (ballSaveTimer > 0) ballSaveTimer = Math.max(0, ballSaveTimer - dt);
    if (tiltTimer > 0) tiltTimer = Math.max(0, tiltTimer - dt);
    if (jackpotBanner > 0) jackpotBanner = Math.max(0, jackpotBanner - dt);
    if (nudgeCount > 0) nudgeCount = Math.max(0, nudgeCount - dt * 0.8);
    if (targetResetTimer > 0) {
      targetResetTimer -= dt;
      if (targetResetTimer <= 0) resetTargets();
    }
    bumpers.forEach((b) => {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
    });

    for (const key of Object.keys(flippers)) {
      const f = flippers[key];
      if (tiltTimer > 0) f.pressed = false;
      updateFlipper(f, dt);
    }

    if (plungerHolding) {
      plungerCharge = Math.min(1, plungerCharge + dt * 0.9);
    }

    balls.forEach((ball) => {
      Object.keys(ball.hitCooldowns).forEach((key) => {
        if (ball.hitCooldowns[key] > 0) ball.hitCooldowns[key] -= dt;
      });
      if (ball.inPlunger) {
        ball.x = 566;
        ball.y = 820 + plungerCharge * 30;
        ball.vx = 0;
        ball.vy = 0;
      } else {
        updateBallPhysics(ball, dt);
      }
      ball.trail.forEach((p) => {
        p.life -= dt;
      });
      ball.trail = ball.trail.filter((p) => p.life > 0);
    });

    const drained = balls.filter((b) => b.dead).length;
    if (drained > 0) {
      balls = balls.filter((b) => !b.dead);
      beep(130, 0.25, "sawtooth", 0.028);
      if (balls.length === 0) {
        jackpotAwarded = false;
        if (ballSaveTimer > 0) {
          ballSaveTimer = 0;
          balls.push(makePlungerBall());
          clearInputs();
          setStatus("Ball saved! Relaunch.");
        } else {
          ballsLeft -= 1;
          if (ballsLeft > 0) {
            balls.push(makePlungerBall());
            clearInputs();
            setStatus(`Ball ${4 - ballsLeft} ready. Hold Space.`);
          } else {
            gameOver = true;
            started = false;
            paused = false;
            clearInputs();
            showOverlay("Game Over", `Final score: ${score}. Best: ${best}.`, "Play Again");
            setStatus("Game over. Press R or Play Again.");
          }
        }
        syncHud();
      } else {
        setStatus("Multiball continues!");
      }
    }

    particles.forEach((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * dt;
    });
    particles = particles.filter((p) => p.life > 0);
    texts.forEach((t) => {
      t.life -= dt;
      t.y -= 24 * dt;
    });
    texts = texts.filter((t) => t.life > 0);
  }

  function launchPlunger() {
    if (!started || paused || gameOver) return;
    const ball = balls.find((b) => b.inPlunger);
    if (!ball) return;
    ball.inPlunger = false;
    ball.x = 566;
    ball.y = 820;
    ball.vx = (Math.random() - 0.5) * 25;
    ball.vy = -(1050 + plungerCharge * 350);
    plungerHolding = false;
    plungerCharge = 0;
    ballSaveTimer = 8;
    addBurst(566, 820, "#8ee6ff", 8);
    beep(180 + 260 * ball.vy / -1400, 0.12, "square", 0.035);
    setStatus("Ball launched!");
  }

  function pressFlipper(side) {
    if (!started || paused || gameOver) return;
    if (tiltTimer > 0) return;
    flippers[side].pressed = true;
    updateFlipper(flippers[side], 0.012);
    beep(side === "left" ? 150 : 170, 0.035, "square", 0.015);
  }

  function releaseFlipper(side) {
    flippers[side].pressed = false;
  }

  function nudge() {
    if (!started || paused || gameOver || tiltTimer > 0) return;
    nudgeCount += 1;
    balls.forEach((ball) => {
      if (!ball.inPlunger) {
        ball.vx += (Math.random() - 0.5) * 120;
        ball.vy -= 110;
      }
    });
    setStatus("Nudge! Too many and the table tilts.");
    beep(110, 0.08, "sawtooth", 0.02);
    if (nudgeCount >= 5) {
      tiltTimer = 2.2;
      nudgeCount = 0;
      clearInputs();
      setStatus("TILT! Flippers disabled briefly.");
    }
  }

  function startGame() {
    ensureAudio();
    if (gameOver) {
      fullReset();
      started = true;
      paused = false;
      hideOverlay();
      setStatus("Hold Space to charge the plunger.");
      beep(520, 0.1, "triangle", 0.03);
      return;
    }
    if (!started) {
      started = true;
      hideOverlay();
      setStatus("Hold Space to charge the plunger.");
      beep(520, 0.1, "triangle", 0.03);
      return;
    }
    if (paused) {
      paused = false;
      hideOverlay();
      setStatus("Back in play.");
      return;
    }
    hideOverlay();
  }

  function restartGame() {
    ensureAudio();
    fullReset();
    started = true;
    paused = false;
    gameOver = false;
    hideOverlay();
    setStatus("Hold Space to charge the plunger.");
    beep(520, 0.1, "triangle", 0.03);
  }

  function togglePause() {
    if (!started || gameOver) return;
    paused = !paused;
    clearInputs();
    if (paused) {
      showOverlay("Paused", "The table is frozen. Resume when ready.", "Resume");
      setStatus("Paused.");
    } else {
      hideOverlay();
      setStatus("Back in play.");
    }
  }

  function handleKeyDown(e) {
    const key = e.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", " ", "p", "r", "a", "d", "w", "m", "enter"].includes(key)) {
      e.preventDefault();
    }
    if (key === "m") {
      muted = !muted;
      if (!muted) ensureAudio();
      setStatus(muted ? "Sound muted." : "Sound on.");
      return;
    }
    if (key === "p") {
      togglePause();
      return;
    }
    if (key === "r") {
      restartGame();
      return;
    }
    if (key === "enter") {
      startGame();
      return;
    }
    if (!started) startGame();
    if (!started || paused || gameOver) return;
    if (key === "arrowleft" || key === "a") pressFlipper("left");
    else if (key === "arrowright" || key === "d") pressFlipper("right");
    else if (key === "arrowup" || key === "w") nudge();
    else if (key === " " && !plungerHolding) {
      plungerHolding = true;
      plungerCharge = 0;
    }
  }

  function handleKeyUp(e) {
    const key = e.key.toLowerCase();
    if (key === "arrowleft" || key === "a") releaseFlipper("left");
    else if (key === "arrowright" || key === "d") releaseFlipper("right");
    else if (key === " ") {
      if (plungerHolding && started && !paused && !gameOver) launchPlunger();
      plungerHolding = false;
      if (!started || paused || gameOver) plungerCharge = 0;
    }
  }

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!started) startGame();
    if (paused || gameOver) return;
    e.preventDefault();
    const p = canvasPoint(e);
    if (p.x > 548) {
      plungerHolding = true;
      plungerCharge = 0;
    } else if (p.x < 300) {
      pressFlipper("left");
    } else {
      pressFlipper("right");
    }
  });

  window.addEventListener("pointerup", () => {
    releaseFlipper("left");
    releaseFlipper("right");
    if (plungerHolding && started && !paused && !gameOver) launchPlunger();
    plungerHolding = false;
    if (!started || paused || gameOver) plungerCharge = 0;
  });

  window.addEventListener("pointercancel", () => {
    releaseFlipper("left");
    releaseFlipper("right");
    plungerHolding = false;
    plungerCharge = 0;
  });

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  startBtn.addEventListener("click", startGame);

  function drawImage(name, x, y, w, h) {
    const img = images[name];
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, x, y, w, h);
  }

  function drawGlow(x, y, size, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    drawImage("glow", x - size / 2, y - size / 2, size, size);
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    drawImage("table", 0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = "#7ad8ff";
    ctx.fillRect(548, 120, 4, 755);
    ctx.restore();

    laneSensors.forEach((sensor) => {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 320 + sensor.x);
      ctx.save();
      ctx.globalAlpha = 0.25 + pulse * 0.25;
      drawGlow(sensor.x, sensor.y, 34, 0.5);
      ctx.fillStyle = "#ffe6a0";
      ctx.beginPath();
      ctx.arc(sensor.x, sensor.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    bumpers.forEach((bumper) => {
      drawGlow(bumper.x, bumper.y, 118, bumper.flash > 0 ? 0.85 : 0.4);
      drawImage(bumper.flash > 0 ? "bumper_hit" : "bumper", bumper.x - 48, bumper.y - 48, 96, 96);
    });

    targets.forEach((target) => {
      drawImage(target.down ? "target_down" : "target", target.x - 8, target.y - 8, 44, 64);
    });

    ctx.save();
    ctx.translate(300, 520);
    ctx.rotate(spinAngle);
    drawImage("spinner", -36, -17, 72, 34);
    ctx.restore();

    ctx.save();
    drawImage("slingshot", 45, 640, 120, 88);
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    drawImage("slingshot", 45, 640, 120, 88);
    ctx.restore();

    posts.forEach((post) => {
      ctx.save();
      ctx.fillStyle = "#cfe9ff";
      ctx.shadowColor = "#7ed8ff";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(post.x, post.y, post.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    for (const key of Object.keys(flippers)) {
      const f = flippers[key];
      ctx.save();
      ctx.translate(f.pivot.x, f.pivot.y);
      ctx.rotate(f.angle);
      if (tiltTimer > 0) ctx.globalAlpha = 0.45 + 0.25 * Math.sin(performance.now() / 70);
      drawImage("flipper", -18, -20, 130, 42);
      ctx.restore();
    }

    ctx.save();
    const plungerY = 760 + plungerCharge * 35;
    drawImage("plunger", 550, plungerY, 34, 132);
    ctx.strokeStyle = "rgba(255,220,120,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(566, plungerY + 10);
    ctx.lineTo(566, plungerY + 10 + plungerCharge * 40);
    ctx.stroke();
    ctx.restore();

    balls.forEach((ball) => {
      ball.trail.forEach((p) => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / 0.28) * 0.22;
        ctx.fillStyle = "#d8f5ff";
        ctx.beginPath();
        ctx.arc(p.x, p.y, ball.r * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      ctx.save();
      ctx.shadowColor = "rgba(180,230,255,0.55)";
      ctx.shadowBlur = 12;
      drawImage("ball", ball.x - 14, ball.y - 14, 28, 28);
      ctx.restore();
    });

    particles.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    texts.forEach((t) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, t.life / t.max);
      ctx.fillStyle = t.color;
      ctx.font = "bold 15px 'Avenir Next', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    });

    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = "bold 13px 'Avenir Next', sans-serif";
    ctx.textAlign = "center";
    if (ballSaveTimer > 0 && started && !gameOver) {
      ctx.fillStyle = `rgba(120,230,255,${0.35 + 0.25 * Math.sin(performance.now() / 220)})`;
      ctx.fillText(`BALL SAVE ${Math.ceil(ballSaveTimer)}s`, W / 2, 34);
    }
    if (jackpotBanner > 0) {
      const scale = 1 + Math.sin(performance.now() / 90) * 0.04;
      ctx.translate(W / 2, 430);
      ctx.scale(scale, scale);
      ctx.fillStyle = "#ffe07a";
      ctx.font = "bold 32px Georgia, serif";
      ctx.fillText("JACKPOT!", 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 16px 'Avenir Next', sans-serif";
      ctx.fillText("MULTIBALL", 0, 26);
    }
    if (tiltTimer > 0) {
      ctx.fillStyle = "#ff7c6b";
      ctx.font = "bold 30px Georgia, serif";
      ctx.fillText("TILT!", W / 2, 470);
    }
    ctx.restore();
  }

  function frame(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.04, (ts - lastTime) / 1000);
    lastTime = ts;
    if (started && !paused && !gameOver) {
      accumulator += dt;
      let iterations = 0;
      while (accumulator >= STEP && iterations < 8) {
        update(STEP);
        accumulator -= STEP;
        iterations += 1;
      }
      if (iterations >= 8) accumulator = 0;
    }
    render();
    requestAnimationFrame(frame);
  }

  async function init() {
    fullReset();
    showOverlay("Neon Pinball", "Launch the ball, keep it alive, and rack up combos with bumpers, targets, and slingshots.", "Play");
    setStatus("Loading table textures...");
    await loadAssets();
    setStatus("Ready. Hold Space to charge the plunger.");
    requestAnimationFrame(frame);
  }

  init();
})();
