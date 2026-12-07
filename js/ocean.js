/* =========================================================
   OCEAN BACKGROUND: flowing water + cute jellyfish.
   Tweak the settings below to change the vibe.
   ========================================================= */
(() => {
  const SETTINGS = {
    jellyDensity: 110000,   // px² of screen per jellyfish (smaller = more jellies)
    maxJellies: 11,
    sizeRange: [12, 24],    // bell radius in px
    current: 0.004,         // how hard the water pushes everything to the right
    colors: [[56, 189, 248], [52, 211, 153], [167, 139, 250], [244, 114, 182]],

    fishEvery: [12, 25],    // seconds between fish schools (random in this range)
    fishPerSchool: [5, 9],
    fishColors: [[251, 191, 36], [251, 146, 60], [125, 211, 252], [244, 114, 182]],

    krakenEvery: [60, 120], // seconds between kraken chances (random in this range)
    krakenChance: 0.6,      // 0–1, odds it actually shows up each time (lower = rarer)
    krakenColors: [[176, 52, 60], [150, 58, 88], [190, 88, 58]], // crimson, maroon, rust

    firstFishAfter: 4,      // seconds after load, so visitors actually see them
    firstKrakenAfter: [20, 45], // a number or a [min, max] range

    cursorBubbles: true,    // little bubbles trail the mouse over empty background
    bubbleSpacing: 34,      // px the mouse must move between bubbles (bigger = fewer)
    maxBubbles: 24,
    bubbleOpacity: 0.45,    // 0–1, how visible the cursor bubbles are
  };
  // a page can tweak any of these by setting window.OCEAN_SETTINGS before loading this script
  Object.assign(SETTINGS, window.OCEAN_SETTINGS || {});

  // Hovering any of these counts as "doing something important": no bubbles there.
  const NO_BUBBLES_OVER = [
    "a", "button", "input", "textarea", "select", "label", "summary", "[role='tab']",
    "p", "h1", "h2", "h3", "h4", "li", "pre", "code", "img", "svg",
    ".card", ".tile", ".code-card", ".avatar-wrap", ".status", ".socials", ".cta",
    ".sidebar", ".topbar", ".scrim", ".grid",
  ].join(",");

  const canvas = document.getElementById("ocean");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  // reduced motion or "data saver" on: draw one calm, static scene instead of animating
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || saveData;
  // lighter scene on low-end devices (few CPU cores)
  const lowEnd = (navigator.hardwareConcurrency || 8) <= 4;
  // calm mode (js/calm.js) hides the canvas and stops the loop entirely
  const isCalm = () => document.documentElement.classList.contains("calm");
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  let W = 0, H = 0;
  let jellies = [], specks = [], rays = [];
  let schools = [], kraken = null, bubbles = [];
  let lastBubbleAt = null;
  let nextFish = null, nextKraken = null, lastT = 0;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shade = ([r, g, b], k) => `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
  const mouse = { x: -9999, y: -9999 };

  function makeJelly(anywhere) {
    const size = rand(...SETTINGS.sizeRange);
    return {
      x: rand(0, W), y: anywhere ? rand(0, H) : H + size * 4,
      vx: 0, vy: 0, angle: 0, size,
      color: SETTINGS.colors[Math.floor(Math.random() * SETTINGS.colors.length)],
      phase: rand(0, TAU),
      pulseSpeed: rand(1.4, 2.2),
      seed: rand(0, 1000),
      alpha: rand(0.45, 0.75),
      blinkEvery: rand(3, 7),
    };
  }

  function resize() {
    // a soft background doesn't need full retina resolution; capping it saves a lot of pixels per frame
    const dpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1 : 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const density = SETTINGS.jellyDensity * (lowEnd ? 1.6 : 1);
    const want = Math.max(4, Math.min(SETTINGS.maxJellies, Math.round((W * H) / density)));
    while (jellies.length < want) jellies.push(makeJelly(true));
    jellies.length = want;

    specks = Array.from({ length: Math.round((W * H) / (lowEnd ? 24000 : 14000)) }, () => ({
      x: rand(0, W), y: rand(0, H), r: rand(0.5, 1.8), s: rand(0.15, 0.6), a: rand(0.12, 0.45), bob: rand(0, TAU),
    }));
    if (!rays.length) {
      rays = Array.from({ length: 5 }, () => ({ x: rand(0.05, 0.95), w: rand(60, 160), sway: rand(0, TAU), a: rand(0.03, 0.06) }));
    }
  }

  /* ---------- water ---------- */
  function drawWater(t, f) {
    ctx.clearRect(0, 0, W, H);

    // lighter near the "surface", fading into the deep
    const depth = ctx.createLinearGradient(0, 0, 0, H);
    depth.addColorStop(0, "rgba(20, 60, 100, 0.5)");
    depth.addColorStop(0.55, "rgba(11, 30, 55, 0.2)");
    depth.addColorStop(1, "rgba(11, 17, 32, 0)");
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, W, H);

    // light rays shining down from the surface
    for (const r of rays) {
      const cx = r.x * W + Math.sin(t * 0.25 + r.sway) * 60;
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.85);
      g.addColorStop(0, `rgba(125, 211, 252, ${r.a})`);
      g.addColorStop(1, "rgba(125, 211, 252, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - r.w * 0.3, 0);
      ctx.lineTo(cx + r.w * 0.3, 0);
      ctx.lineTo(cx + r.w * 1.4 + 80, H * 0.85);
      ctx.lineTo(cx - r.w * 1.4 + 80, H * 0.85);
      ctx.closePath();
      ctx.fill();
    }

    // flowing currents: soft wide bands with a thin glint, sliding sideways
    for (let i = 0; i < 6; i++) {
      const y0 = H * (0.12 + i * 0.16);
      const amp = 14 + i * 4, k = 0.004 + i * 0.0007, speed = 0.35 + i * 0.08;
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 16) {
        const y = y0 + Math.sin(x * k - t * speed + i) * amp + Math.sin(x * k * 2.3 + t * speed * 0.6) * amp * 0.35;
        if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(56, 189, 248, 0.035)";
      ctx.lineWidth = 40 + i * 6;
      ctx.stroke();
      ctx.strokeStyle = "rgba(125, 211, 252, 0.07)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // little specks drifting with the current
    ctx.fillStyle = "rgb(186, 230, 253)";
    for (const p of specks) {
      if (f) {
        p.x += p.s * f;
        p.y += (Math.sin(t + p.bob) * 0.15 - p.s * 0.15) * f;
        if (p.x > W + 5) { p.x = -5; p.y = rand(0, H); }
        if (p.y < -5) p.y = H + 5;
      }
      ctx.globalAlpha = p.a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- jellyfish ---------- */
  function updateJelly(j, t, f) {
    j.phase += (j.pulseSpeed * f) / 60;
    const thrust = Math.max(0, Math.sin(j.phase)) ** 2;     // a squish = a push
    const heading = Math.sin(t * 0.15 + j.seed) * 0.35;     // lazy wandering, mostly upward
    j.vx += (Math.sin(heading) * thrust * 0.05 + SETTINGS.current) * f;
    j.vy += (-Math.cos(heading) * thrust * 0.06 + 0.006) * f; // drift down a little between pulses

    // shy: swim away from the cursor
    const dx = j.x - mouse.x, dy = j.y - mouse.y, d2 = dx * dx + dy * dy;
    if (d2 < 140 * 140) {
      const d = Math.sqrt(d2) || 1;
      j.vx += (dx / d) * 0.08 * f;
      j.vy += (dy / d) * 0.08 * f;
    }

    const drag = Math.pow(0.97, f);
    j.vx *= drag; j.vy *= drag;
    j.x += j.vx * f; j.y += j.vy * f;
    j.angle = heading + j.vx * 0.15;

    const m = j.size * 5;
    if (j.y < -m) Object.assign(j, makeJelly(false)); // left through the top: respawn below
    if (j.y > H + m) j.y = H + m;
    if (j.x > W + m) j.x = -m;
    if (j.x < -m) j.x = W + m;
  }

  function drawJelly(j, t) {
    const [r, g, b] = j.color;
    const s = j.size;
    const pulse = Math.max(0, Math.sin(j.phase));
    const rx = s * (1 + pulse * 0.12);
    const ry = s * 0.85 * (1 - pulse * 0.14);

    ctx.save();
    ctx.translate(j.x, j.y);
    ctx.rotate(j.angle);
    ctx.globalAlpha = j.alpha;

    // glow
    const glow = ctx.createRadialGradient(0, s * 0.3, 0, 0, s * 0.3, s * 2.6);
    glow.addColorStop(0, `rgba(${r},${g},${b},0.25)`);
    glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, s * 0.3, s * 2.6, 0, TAU);
    ctx.fill();

    // wiggly tentacles
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(${r},${g},${b},0.55)`;
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 5; k++) {
      const bx = (k / 4 - 0.5) * rx * 1.5;
      const len = s * (2 + (k % 2) * 0.6) * (1 + pulse * 0.15);
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      for (let i = 1; i <= 8; i++) {
        const p = i / 8;
        ctx.lineTo(bx * (1 - p * 0.3) + Math.sin(t * 2.2 + k * 1.3 + p * 4) * s * 0.22 * p, p * len);
      }
      ctx.stroke();
    }
    // two thicker frilly arms in the middle
    ctx.strokeStyle = `rgba(${r},${g},${b},0.7)`;
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * rx * 0.15, 0);
      for (let i = 1; i <= 8; i++) {
        const p = i / 8;
        ctx.lineTo(side * rx * 0.15 + Math.sin(t * 1.6 + side + p * 5) * s * 0.18, p * s * 1.4);
      }
      ctx.stroke();
    }

    // bell: a dome with a scalloped bottom edge
    const lite = (c) => Math.min(c + 80, 255);
    const bell = ctx.createLinearGradient(0, -ry, 0, ry * 0.2);
    bell.addColorStop(0, `rgba(${lite(r)},${lite(g)},${lite(b)},0.95)`);
    bell.addColorStop(1, `rgba(${r},${g},${b},0.75)`);
    ctx.fillStyle = bell;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, Math.PI, 0);
    const scallops = 4, step = (2 * rx) / scallops;
    for (let i = 0; i < scallops; i++) {
      const x0 = rx - i * step, x1 = x0 - step;
      ctx.quadraticCurveTo((x0 + x1) / 2, ry * 0.28, x1, 0);
    }
    ctx.closePath();
    ctx.fill();

    // shiny highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.4, -ry * 0.55, rx * 0.22, ry * 0.13, -0.5, 0, TAU);
    ctx.fill();

    // cute face :)
    const ey = -ry * 0.25, ex = rx * 0.32, er = Math.max(1.4, s * 0.09);
    const blinking = (t + j.seed) % j.blinkEvery < 0.15;
    ctx.fillStyle = "#0b1120";
    if (blinking) {
      ctx.fillRect(-ex - er, ey - 0.6, er * 2, 1.2);
      ctx.fillRect(ex - er, ey - 0.6, er * 2, 1.2);
    } else {
      for (const x of [-ex, ex]) { ctx.beginPath(); ctx.arc(x, ey, er, 0, TAU); ctx.fill(); }
      ctx.fillStyle = "#fff";
      for (const x of [-ex, ex]) { ctx.beginPath(); ctx.arc(x + er * 0.35, ey - er * 0.35, er * 0.4, 0, TAU); ctx.fill(); }
    }
    ctx.fillStyle = "rgba(244, 114, 182, 0.55)"; // blush
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sd * ex * 1.45, ey + er * 1.8, er * 1.1, er * 0.6, 0, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = "#0b1120"; // smile
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.beginPath();
    ctx.arc(0, ey + er * 1.2, er * 0.9, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  /* ---------- fish schools ---------- */
  function spawnSchool() {
    const dir = Math.random() < 0.5 ? 1 : -1; // 1 = swimming right
    const size = rand(7, 11);
    const school = {
      dir, size,
      x: dir > 0 ? -60 : W + 60,
      y: rand(H * 0.15, H * 0.75),
      speed: rand(1.3, 2.1),
      color: pick(SETTINGS.fishColors),
      seed: rand(0, 1000),
      fish: [],
    };
    const n = Math.round(rand(...SETTINGS.fishPerSchool));
    for (let i = 0; i < n; i++) {
      school.fish.push({
        ox: -dir * (i === 0 ? 0 : rand(10, 110)), // trailing behind the leader
        oy: i === 0 ? 0 : rand(-38, 38),
        px: 0, py: 0, vx: 0, vy: 0,                 // scatter offset (cursor), springs back
        phase: rand(0, TAU),
        s: size * rand(0.8, 1.15),
      });
    }
    schools.push(school);
  }

  function updateAndDrawSchools(t, f) {
    schools = schools.filter((sc) => {
      if (f) sc.x += sc.dir * sc.speed * f;
      const wave = Math.sin(t * 0.8 + sc.seed) * 14;
      for (const fish of sc.fish) {
        let x = sc.x + fish.ox + fish.px;
        let y = sc.y + fish.oy + wave + Math.sin(t * 3 + fish.phase) * 3 + fish.py;
        if (f) {
          const dx = x - mouse.x, dy = y - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < 110 * 110) {
            const d = Math.sqrt(d2) || 1;
            fish.vx += (dx / d) * 0.9 * f;
            fish.vy += (dy / d) * 0.9 * f;
          }
          fish.vx += -fish.px * 0.02 * f; fish.vy += -fish.py * 0.02 * f; // spring back into formation
          const damp = Math.pow(0.88, f);
          fish.vx *= damp; fish.vy *= damp;
          fish.px += fish.vx * f; fish.py += fish.vy * f;
        }
        drawFish(x, y, fish.s, sc.dir, sc.color, t * 12 + fish.phase);
      }
      // keep until the last fish is off screen
      return sc.dir > 0 ? sc.x - 140 < W + 40 : sc.x + 140 > -40;
    });
  }

  function drawFish(x, y, s, dir, color, wagT) {
    const wag = Math.sin(wagT) * 0.35 * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.globalAlpha = 0.8;
    // tail
    ctx.fillStyle = shade(color, 0.75);
    ctx.beginPath();
    ctx.moveTo(-s * 0.75, 0);
    ctx.lineTo(-s * 1.6, -s * 0.6 + wag);
    ctx.lineTo(-s * 1.6, s * 0.6 + wag);
    ctx.closePath();
    ctx.fill();
    // top fin
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.5);
    ctx.quadraticCurveTo(0, -s * 1.05, s * 0.3, -s * 0.5);
    ctx.fill();
    // body
    ctx.fillStyle = shade(color, 1);
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.6, 0, 0, TAU);
    ctx.fill();
    // belly shine
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.ellipse(s * 0.05, s * 0.2, s * 0.6, s * 0.2, 0, 0, TAU);
    ctx.fill();
    // eye
    ctx.fillStyle = "#0b1120";
    ctx.beginPath(); ctx.arc(s * 0.5, -s * 0.12, s * 0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(s * 0.55, -s * 0.18, s * 0.06, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ---------- kraken: a squid that darts across the screen ---------- */
  // Moves like a real squid: the mantle squeezes to jet it forward (pointy end first),
  // then it glides and slows while the arms trail behind and fan out, then it jets again.
  // It stays 3–5 seconds, bolts (with a puff of ink) if the cursor gets close, then jets off screen.
  const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const span = (v) => (Array.isArray(v) ? rand(v[0], v[1]) : v);
  const lighten = ([r, g, b], n) => `rgb(${Math.min(r + n, 255)},${Math.min(g + n, 255)},${Math.min(b + n, 255)})`;
  const JET = 0.2; // seconds each jet pulse lasts
  let inks = [];

  function krakenBounds(L) {
    const minX = W > 860 ? 260 : 0; // the desktop sidebar covers the left 260px
    const pad = Math.min(L * 1.4, Math.min(W - minX, H) * 0.25);
    return { x0: minX + pad, x1: W - pad, y0: pad, y1: H - pad, minX };
  }

  // a random spot to dart toward: far enough away, and not a crazy U-turn
  function pickWaypoint(k) {
    const b = krakenBounds(k.L), minDist = Math.min(W - b.minX, H) * 0.35;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < 6; i++) {
      const x = rand(b.x0, b.x1), y = rand(b.y0, b.y1);
      const turn = Math.abs(angleDiff(Math.atan2(y - k.y, x - k.x), k.h));
      const score = turn + (Math.hypot(x - k.x, y - k.y) < minDist ? 3 : 0);
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    }
    return best;
  }

  function jet(k, t, heading, power) {
    k.targetH = heading;
    k.jetAt = t;
    k.vPeak = rand(13, 18) * (k.L / 100) * power;
    k.nextJet = t + rand(0.55, 0.9) / (k.exiting ? 1.3 : 1);
  }

  function inkPuff(k, heading, n) {
    const r0 = k.L / 100;
    for (let i = 0; i < n && inks.length < 70; i++) {
      const a = heading + Math.PI + rand(-0.6, 0.6), sp = rand(0.6, 2.6); // squirted out behind it
      inks.push({
        x: k.x + rand(-4, 4), y: k.y + rand(-4, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: rand(5, 10) * r0, grow: rand(0.35, 0.8) * r0, age: 0, life: rand(100, 170), // frames
      });
    }
  }

  // 8 arms + 2 long feeding tentacles with clubs. Sizes are fractions of the mantle length.
  function makeLimbs() {
    const limbs = [];
    for (let i = 0; i < 8; i++) limbs.push({ off: (i / 7) * 2 - 1, n: 9, seg: 0.1, w: 0.032, tip: 0.005 });
    for (const sd of [-1, 1]) limbs.push({ off: sd * 0.22, n: 15, seg: 0.12, w: 0.013, tip: 0.004, club: true });
    for (const limb of limbs) {
      limb.phase = rand(0, TAU);
      limb.pts = Array.from({ length: limb.n + 1 }, () => ({ x: 0, y: 0 }));
    }
    return limbs;
  }

  // each arm is a chain of points: the first is stuck to the head, the rest get dragged along
  // (bundled up and trailing when it's fast) and relax into a fanned-out pose as it slows
  function updateLimbs(k, t, f, init) {
    const slow = 1 - Math.min(1, k.v / (11 * k.L / 100)); // 0 = full speed, 1 = nearly stopped
    const spread = 0.06 + slow * 0.55, wave = 0.04 + slow * 0.14;
    const pull = init ? 1 : 1 - Math.pow(1 - (0.08 + slow * 0.35), f);
    const c = Math.cos(k.h), sn = Math.sin(k.h);
    for (const limb of k.limbs) {
      const seg = limb.seg * k.L, pts = limb.pts;
      const lx = -0.19 * k.L, ly = limb.off * k.L * 0.07;
      pts[0].x = k.x + c * lx - sn * ly;
      pts[0].y = k.y + sn * lx + c * ly;
      for (let i = 1; i <= limb.n; i++) {
        const prev = pts[i - 1], pt = pts[i], q = i / limb.n;
        const dir = k.h + Math.PI + limb.off * spread * (0.6 + q * 0.6) + Math.sin(t * 4.5 + limb.phase - q * 4) * wave * q;
        pt.x += (prev.x + Math.cos(dir) * seg - pt.x) * pull;
        pt.y += (prev.y + Math.sin(dir) * seg - pt.y) * pull;
        const dx = pt.x - prev.x, dy = pt.y - prev.y, d = Math.hypot(dx, dy) || 1;
        pt.x = prev.x + (dx / d) * seg;
        pt.y = prev.y + (dy / d) * seg;
      }
    }
  }

  function spawnKraken(t) {
    if (kraken || !W) return;
    const L = Math.max(70, Math.min(120, Math.min(W, H) * 0.14)); // mantle length in px
    const b = krakenBounds(L), m = L * 1.2;
    const edges = ["right", "top", "bottom"];
    if (!b.minX) edges.push("left"); // no sidebar in the way
    const edge = pick(edges);
    let x, y;
    if (edge === "right") { x = W + m; y = rand(b.y0, b.y1); }
    else if (edge === "left") { x = -m; y = rand(b.y0, b.y1); }
    else { x = rand(b.x0, b.x1); y = edge === "top" ? -m : H + m; }

    const goal = { x: rand(b.x0, b.x1), y: rand(b.y0, b.y1) };
    const k = {
      x, y, h: Math.atan2(goal.y - y, goal.x - x), targetH: 0, v: 0, L,
      t0: t, life: rand(3, 5), exiting: false, startledAt: -99,
      jetAt: t, vPeak: 0, nextJet: 0, squeeze: 1,
      finPhase: rand(0, TAU), color: pick(SETTINGS.krakenColors),
      spots: Array.from({ length: 34 }, () => ({ u: rand(0.04, 0.9), v: rand(-0.9, 0.9), r: rand(0.006, 0.016), ph: rand(0, TAU) })),
      limbs: makeLimbs(),
    };
    updateLimbs(k, t, 1, true);
    jet(k, t, k.h, 1.35); // burst in from off screen
    kraken = k;
  }

  function updateKraken(t, f) {
    const k = kraken, L = k.L;
    if (!k.exiting && t - k.startledAt > 1.2 && Math.hypot(mouse.x - k.x, mouse.y - k.y) < L * 1.4) {
      // cursor got too close: ink and bolt the other way
      k.startledAt = t;
      const away = Math.atan2(k.y - mouse.y, k.x - mouse.x);
      inkPuff(k, away, 12);
      jet(k, t, away, 1.4);
    } else if (t >= k.nextJet) {
      if (k.exiting) {
        jet(k, t, k.targetH, 1.5);
      } else if (t - k.t0 > k.life) {
        // time's up: head for the nearest edge
        k.exiting = true;
        const b = krakenBounds(L);
        const ways = [[W - k.x, 0], [k.x - b.minX, Math.PI], [k.y, -Math.PI / 2], [H - k.y, Math.PI / 2]];
        ways.sort((p, q) => p[0] - q[0]);
        const dir = ways[0][1] + rand(-0.25, 0.25);
        inkPuff(k, dir, 8);
        jet(k, t, dir, 1.6);
      } else {
        const w = pickWaypoint(k);
        jet(k, t, Math.atan2(w.y - k.y, w.x - k.x), 1);
      }
    }

    const since = t - k.jetAt, jetting = since < JET;
    k.h += angleDiff(k.targetH, k.h) * (1 - Math.pow(jetting ? 0.8 : 0.93, f));
    if (jetting) k.v += (k.vPeak - k.v) * (1 - Math.pow(0.72, f)); // squeeze: whoosh
    else k.v *= Math.pow(0.935, f);                                  // glide: slow down
    k.x += Math.cos(k.h) * k.v * f;
    k.y += Math.sin(k.h) * k.v * f;
    k.finPhase += f * (jetting ? 0.12 : 0.22);
    k.squeeze = jetting ? 1 - 0.16 * Math.sin((since / JET) * Math.PI / 2) : 0.84 + 0.16 * Math.min(1, (since - JET) / 0.45);
    updateLimbs(k, t, f, false);

    const m = L * 2.8;
    const gone = k.x < -m || k.x > W + m || k.y < -m || k.y > H + m;
    if ((k.exiting && gone) || t - k.t0 > k.life + 6) kraken = null;
  }

  // one arm as a tapered ribbon along its chain of points
  function drawLimb(limb, L) {
    const pts = limb.pts, n = pts.length, left = [], right = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b.x - a.x, ty = b.y - a.y;
      const d = Math.hypot(tx, ty) || 1;
      tx /= d; ty /= d;
      const q = i / (n - 1);
      let w = (limb.w * (1 - q) + limb.tip * q) * L;
      if (limb.club && q > 0.72) w += Math.sin(((q - 0.72) / 0.28) * Math.PI) * 0.02 * L; // the club
      left.push(pts[i].x - ty * w, pts[i].y + tx * w);
      right.push(pts[i].x + ty * w, pts[i].y - tx * w);
    }
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
    for (let i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function drawKraken(t) {
    const k = kraken, L = k.L, [r, g, b] = k.color;
    const alarm = Math.max(0, 1 - (t - k.startledAt) / 0.8); // skin flashes dark when startled
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.lineJoin = "round";

    // arms + tentacles (screen space, under the body)
    ctx.fillStyle = shade(k.color, 0.72);
    ctx.strokeStyle = shade(k.color, 0.45);
    ctx.lineWidth = 0.8;
    for (const limb of k.limbs) drawLimb(limb, L);
    ctx.fillStyle = "rgba(255, 222, 210, 0.28)"; // suckers
    for (const limb of k.limbs) {
      const n = limb.pts.length;
      for (let i = limb.club ? Math.floor(n * 0.74) : 2; i < n - 1; i++) {
        const q = i / (n - 1);
        ctx.beginPath();
        ctx.arc(limb.pts[i].x, limb.pts[i].y, Math.max(0.6, L * 0.006 * (limb.club ? 1 : 1 - q)), 0, TAU);
        ctx.fill();
      }
    }

    // body in its own space: +x is the direction it's moving (the pointy mantle tip leads)
    ctx.translate(k.x, k.y);
    ctx.rotate(k.h);
    const len = L * (1 + (1 - k.squeeze) * 0.25), hw0 = L * 0.13, hw = hw0 * k.squeeze;

    // fins near the tip, rippling
    const fin = hw0 * (1.9 + Math.sin(k.finPhase) * 0.35);
    const finFill = ctx.createLinearGradient(len * 0.6, 0, len * 0.85, 0);
    finFill.addColorStop(0, `rgba(${r},${g},${b},0.85)`);
    finFill.addColorStop(1, `rgba(${Math.min(r + 40, 255)},${Math.min(g + 40, 255)},${Math.min(b + 40, 255)},0.6)`);
    ctx.fillStyle = finFill;
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.56, sd * hw * 0.5);
      ctx.quadraticCurveTo(len * 0.7, sd * fin, len * 0.85, sd * fin * 0.82);
      ctx.quadraticCurveTo(len * 0.97, sd * fin * 0.4, len, 0);
      ctx.lineTo(len * 0.6, 0);
      ctx.closePath();
      ctx.fill();
    }

    // head with big eyes bulging out each side
    const hx = -L * 0.1, hr = hw0 * 0.78;
    ctx.fillStyle = shade(k.color, 0.82);
    ctx.beginPath(); ctx.ellipse(hx, 0, L * 0.12, hr, 0, 0, TAU); ctx.fill();
    for (const sd of [-1, 1]) {
      const ex = hx + L * 0.01, ey = sd * hr * 0.88, er = hw0 * 0.36;
      ctx.fillStyle = "rgba(200, 214, 230, 0.5)"; // silvery ring
      ctx.beginPath(); ctx.ellipse(ex, ey, er * 1.15, er * 0.95, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#05070d";
      ctx.beginPath(); ctx.ellipse(ex, ey, er, er * 0.8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.beginPath(); ctx.arc(ex + er * 0.3, ey - er * 0.25, er * 0.2, 0, TAU); ctx.fill();
    }

    // mantle: torpedo shape from the collar (x = 0) to the tip (x = len)
    const mantle = () => {
      ctx.beginPath();
      ctx.moveTo(0, -hw);
      ctx.bezierCurveTo(len * 0.35, -hw * 1.08, len * 0.78, -hw * 0.55, len, 0);
      ctx.bezierCurveTo(len * 0.78, hw * 0.55, len * 0.35, hw * 1.08, 0, hw);
      ctx.quadraticCurveTo(-hw * 0.25, 0, 0, -hw);
      ctx.closePath();
    };
    const along = ctx.createLinearGradient(0, 0, len, 0);
    along.addColorStop(0, shade(k.color, 0.9));
    along.addColorStop(0.55, lighten(k.color, 18));
    along.addColorStop(1, shade(k.color, 0.75));
    ctx.fillStyle = along;
    mantle();
    ctx.fill();

    ctx.save();
    ctx.clip();
    // round it out: dark at the sides, a soft highlight down the middle
    const across = ctx.createLinearGradient(0, -hw, 0, hw);
    across.addColorStop(0, "rgba(0, 0, 0, 0.42)");
    across.addColorStop(0.4, "rgba(255, 255, 255, 0.08)");
    across.addColorStop(0.5, "rgba(255, 255, 255, 0.14)");
    across.addColorStop(0.62, "rgba(255, 255, 255, 0.04)");
    across.addColorStop(1, "rgba(0, 0, 0, 0.48)");
    ctx.fillStyle = across;
    ctx.fillRect(-hw, -hw * 1.2, len + hw * 2, hw * 2.4);
    // chromatophores: little pigment spots that pulse (and bloom when alarmed)
    ctx.fillStyle = `rgba(${Math.round(r * 0.45)},${Math.round(g * 0.35)},${Math.round(b * 0.4)},${0.55 + alarm * 0.3})`;
    for (const sp of k.spots) {
      const rr = sp.r * L * (0.8 + 0.3 * Math.sin(t * 5 + sp.ph)) * (1 + alarm * 1.2);
      ctx.beginPath(); ctx.arc(sp.u * len, sp.v * hw, rr, 0, TAU); ctx.fill();
    }
    // the faint line down its back
    ctx.strokeStyle = "rgba(255, 215, 200, 0.16)";
    ctx.lineWidth = Math.max(1, hw * 0.12);
    ctx.beginPath(); ctx.moveTo(len * 0.05, 0); ctx.lineTo(len * 0.92, 0); ctx.stroke();
    ctx.restore();

    mantle();
    ctx.strokeStyle = "rgba(255, 190, 170, 0.22)"; // faint rim light so it reads on the dark water
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function updateAndDrawInk(f) {
    if (!inks.length) return;
    inks = inks.filter((p) => {
      p.age += f;
      const q = p.age / p.life;
      if (q >= 1) return false;
      const drag = Math.pow(0.94, f);
      p.vx *= drag; p.vy *= drag;
      p.x += (p.vx + 0.15) * f; // drifts with the current
      p.y += p.vy * f;
      p.r += p.grow * f * (1 - q);
      const a = (q < 0.06 ? q / 0.06 : 1) * Math.pow(1 - q, 1.6) * 0.6;
      const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      gr.addColorStop(0, `rgba(6, 4, 14, ${a})`);
      gr.addColorStop(0.6, `rgba(10, 6, 20, ${a * 0.6})`);
      gr.addColorStop(1, "rgba(10, 6, 20, 0)");
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
      return true;
    });
  }

  /* ---------- cursor bubbles ---------- */
  function maybeBlowBubble(e) {
    if (!SETTINGS.cursorBubbles || still || isCalm() || e.pointerType !== "mouse") return;
    if (e.buttons !== 0) { lastBubbleAt = null; return; }           // dragging / selecting text
    if (e.target instanceof Element && e.target.closest(NO_BUBBLES_OVER)) { lastBubbleAt = null; return; }
    if (lastBubbleAt && Math.hypot(e.clientX - lastBubbleAt.x, e.clientY - lastBubbleAt.y) < SETTINGS.bubbleSpacing) return;
    lastBubbleAt = { x: e.clientX, y: e.clientY };
    if (bubbles.length >= SETTINGS.maxBubbles) return;
    bubbles.push({
      x: e.clientX + rand(-5, 5), y: e.clientY + rand(-3, 3),
      r: rand(1.4, 3.2), vy: rand(-1, -0.5),
      wobble: rand(0, TAU), age: 0, life: rand(40, 70), // frames
    });
  }

  function updateAndDrawBubbles(t, f) {
    if (!bubbles.length) return;
    bubbles = bubbles.filter((b) => {
      b.age += f;
      b.y += b.vy * f;
      b.x += Math.sin(t * 4 + b.wobble) * 0.35 * f;
      const p = b.age / b.life;
      if (p >= 1) return false;
      const r = b.r * (1 + p * 0.5);
      const a = p < 0.15 ? p / 0.15 : 1 - Math.pow((p - 0.15) / 0.85, 2); // fade in, then out
      ctx.globalAlpha = a * SETTINGS.bubbleOpacity;
      ctx.fillStyle = "rgba(186, 230, 253, 0.12)";
      ctx.strokeStyle = "rgba(186, 230, 253, 0.8)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)"; // shine
      ctx.beginPath(); ctx.arc(b.x - r * 0.35, b.y - r * 0.35, Math.max(0.6, r * 0.25), 0, TAU); ctx.fill();
      return true;
    });
    ctx.globalAlpha = 1;
  }

  /* ---------- loop ---------- */
  function render(t, f) {
    drawWater(t, f);
    if (f) {
      lastT = t;
      if (nextFish === null) {
        nextFish = t + SETTINGS.firstFishAfter;
        nextKraken = t + span(SETTINGS.firstKrakenAfter);
      }
      if (t > nextFish) { spawnSchool(); nextFish = t + rand(...SETTINGS.fishEvery); }
      if (t > nextKraken) {
        if (Math.random() < SETTINGS.krakenChance) spawnKraken(t); // semi-rare: it doesn't always come
        nextKraken = t + span(SETTINGS.krakenEvery);
      }
    }
    updateAndDrawInk(f);
    if (kraken && f) updateKraken(t, f);
    if (kraken) drawKraken(t);
    updateAndDrawSchools(t, f);
    for (const j of jellies) {
      if (f) updateJelly(j, t, f);
      drawJelly(j, t);
    }
    updateAndDrawBubbles(t, f);
  }

  // summon them from the browser console: ocean.fish() / ocean.kraken()
  window.ocean = { fish: () => spawnSchool(), kraken: () => spawnKraken(lastT) };

  let last = performance.now();
  let running = false;
  function frame(now) {
    if (isCalm()) { running = false; return; } // calm mode: stop until it's switched off
    const f = Math.min((now - last) / 16.67, 3); // frame-rate independent, capped after tab switches
    last = now;
    render(now / 1000, f);
    requestAnimationFrame(frame); // browsers pause this automatically in hidden tabs
  }
  function start() {
    if (still) { render(0, 0); return; } // reduced motion: one calm, static scene
    if (running || isCalm()) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  document.addEventListener("calmchange", () => {
    bubbles = []; inks = []; kraken = null;
    if (!isCalm()) { resize(); start(); }
  });

  window.addEventListener("resize", () => { resize(); if (still) render(0, 0); });
  window.addEventListener("pointermove", (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    maybeBlowBubble(e);
  }, { passive: true });
  document.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });

  resize();
  start();
})();
