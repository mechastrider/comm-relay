const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const active = new Map();
const tau = Math.PI * 2;

function line(x, y, endX, endY) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
}

function snow() {
  const flakes = Array.from({ length: 155 }, () => ({
    x: Math.random(), y: Math.random(), size: 0.9 + Math.random() ** 2 * 4,
    phase: Math.random() * tau,
  }));
  return (p, seconds, height) => {
    ctx.fillStyle = "#effaff";
    ctx.strokeStyle = "#e3f7ff";
    for (const f of flakes) {
      const x = f.x * 1000 + Math.sin(f.phase + seconds * 0.7) * 18;
      const y = ((f.y * height + seconds * (26 + f.size * 11)) % (height + 12)) - 6;
      ctx.globalAlpha = Math.min(1, p * 12, (1 - p) * 7) * (0.45 + f.size * 0.1);
      if (f.size < 3) {
        ctx.beginPath();
        ctx.arc(x, y, f.size, 0, tau);
        ctx.fill();
      } else {
        ctx.lineWidth = 1.15;
        for (let arm = 0; arm < 3; arm++) {
          const angle = f.phase + arm * Math.PI / 3 + seconds * 0.24;
          const dx = Math.cos(angle) * f.size, dy = Math.sin(angle) * f.size;
          line(x - dx, y - dy, x + dx, y + dy);
        }
      }
    }
  };
}

function frost() {
  const branches = [];
  function grow(x, y, angle, length, depth, birth) {
    const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length;
    branches.push({ x, y, dx, dy, depth, birth });
    if (depth === 0) return;
    for (const side of [-1, 1]) {
      for (const fraction of [0.35, 0.72]) {
        grow(x + dx * fraction, y + dy * fraction, angle + side * 0.86,
          length * (0.34 + Math.random() * 0.12), depth - 1, birth + fraction * 0.09);
      }
    }
  }
  for (let root = 0; root < 5; root++) {
    grow(root * 22, 0, 0.23 + root * 0.25, 82 + Math.random() * 72, 3, root * 0.014);
  }
  return (p, _seconds, height) => {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#cef6ff";
    for (const [x, y] of [[0, 0], [1000, 0], [0, height], [1000, height]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(x ? -1 : 1, y ? -1 : 1);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 195);
      glow.addColorStop(0, "rgba(204,244,255,0.82)");
      glow.addColorStop(1, "rgba(108,192,226,0)");
      ctx.globalAlpha = Math.min(1, p * 4, (1 - p) * 4);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 195, 195);
      for (const b of branches) {
        const growth = Math.min(1, (p - b.birth) * 5);
        if (growth <= 0) continue;
        ctx.lineWidth = 0.55 + b.depth * 0.65;
        line(b.x, b.y, b.x + b.dx * growth, b.y + b.dy * growth);
      }
      ctx.restore();
    }
  };
}

function fireworks() {
  const colors = ["#ffd681", "#89dbff", "#ff96c1", "#abffd2"];
  const bursts = colors.map((color, i) => ({
    color, x: (i + 0.4 + Math.random() * 0.22) * 255,
    y: 0.19 + Math.random() * 0.29, start: i * 0.19,
    sparks: Array.from({ length: 58 }, (_, k) => ({
      angle: tau * (k + Math.random()) / 58, speed: 48 + Math.random() * 84,
    })),
  }));
  return (p, _seconds, height) => {
    ctx.lineWidth = 1.9;
    for (const b of bursts) {
      const phase = (p - b.start) / 0.43;
      if (phase <= 0 || phase >= 1) continue;
      ctx.strokeStyle = b.color;
      const y = height * b.y;
      if (phase < 0.26) {
        const t = phase / 0.26;
        const top = height + (y - height) * t;
        ctx.globalAlpha = 0.86;
        line(b.x, top, b.x, top + 11);
        continue;
      }
      const t = (phase - 0.26) / 0.74;
      ctx.globalAlpha = (1 - t) ** 0.8;
      for (const spark of b.sparks) {
        const distance = spark.speed * (1 - (1 - t) ** 2);
        const dx = Math.cos(spark.angle) * distance, dy = Math.sin(spark.angle) * distance;
        line(b.x + dx * 0.88, y + dy * 0.88 + 48 * t * t, b.x + dx, y + dy + 48 * t * t);
      }
    }
  };
}

const renderers = new Map([["effect_snow", snow], ["effect_frost", frost], ["effect_fireworks", fireworks]]);

function frame(now) {
  const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
  const height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const scale = width / 1000;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, 1000, height / scale);
  for (const [key, effect] of active) {
    const elapsed = Math.max(0, now - effect.start);
    if (elapsed >= effect.duration) active.delete(key);
    else effect.draw(elapsed / effect.duration, elapsed / 1000, height / scale);
  }
  if (active.size) requestAnimationFrame(frame);
}

function play(key, duration) {
  const create = renderers.get(key);
  if (!create || !Number.isInteger(duration) || duration < 1000 || duration > 120000) return;
  const now = performance.now();
  // Admission happens on the server. A new accepted frame supersedes any
  // final frame delayed locally by rendering or WebSocket delivery.
  if (!active.size) requestAnimationFrame(frame);
  active.set(key, { start: now, duration, draw: create() });
}

let retry = 500;
function connect() {
  const url = new URL("/ws", location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(url);
  socket.onopen = () => { retry = 500; };
  socket.onclose = () => {
    setTimeout(connect, retry);
    retry = Math.min(retry * 2, 10000);
  };
  socket.onmessage = ({ data }) => {
    let event;
    try { event = JSON.parse(data); } catch { return; }
    if (event?.type === "screen_effect") play(event.effect, event.duration_ms);
  };
}

const query = new URLSearchParams(location.search);
if (query.has("preview")) {
  const background = query.get("preview_background");
  if (["white", "dark", "checker", "scene"].includes(background)) {
    document.documentElement.classList.add("overlay-preview--" + background);
  }
  play(query.get("effect"), Number(query.get("duration_ms")));
} else connect();
