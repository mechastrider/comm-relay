import { effectAudio } from "./sound.js?v=2";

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

function between(min, max) {
  return min + Math.random() * (max - min);
}

function snow(density) {
  const wind = between(-32, 32);
  const gust = between(10, 36);
  const frequency = between(0.35, 0.9);
  const flakes = Array.from({ length: Math.round(155 * density) }, () => ({
    x: between(0, 1000), y: Math.random(), size: 0.9 + Math.random() ** 2 * 4,
    phase: Math.random() * tau, speed: between(0.7, 1.4), spin: between(-0.75, 0.75),
  }));
  return (p, seconds, height) => {
    ctx.fillStyle = "#effaff";
    ctx.strokeStyle = "#e3f7ff";
    for (const f of flakes) {
      const drift = seconds * wind + gust * Math.sin(seconds * frequency + f.y * 3);
      const offset = f.x + drift * f.speed + 14 * Math.sin(f.phase + seconds * f.speed);
      const x = ((offset % 1020 + 1020) % 1020) - 10;
      const y = ((f.y * height + seconds * f.speed * (26 + f.size * 11)) % (height + 12)) - 6;
      ctx.globalAlpha = Math.min(1, p * 12, (1 - p) * 7) * (0.45 + f.size * 0.1);
      if (f.size < 3) {
        ctx.beginPath();
        ctx.arc(x, y, f.size, 0, tau);
        ctx.fill();
      } else {
        ctx.lineWidth = 1.15;
        for (let arm = 0; arm < 3; arm++) {
          const angle = f.phase + arm * Math.PI / 3 + seconds * f.spin;
          const dx = Math.cos(angle) * f.size, dy = Math.sin(angle) * f.size;
          line(x - dx, y - dy, x + dx, y + dy);
        }
      }
    }
  };
}

function frostCorner(density) {
  const layers = [[], [], []];
  function grow(x, y, direction, length, depth, birth) {
    const dx = Math.cos(direction) * length, dy = Math.sin(direction) * length;
    layers[depth].push({ x, y, dx, dy, birth });
    if (!depth) return;
    for (const side of [-1, 1]) {
      for (let index = 0; index < 3; index++) {
        const at = (index + between(0.25, 0.95)) / 3;
        grow(x + dx * at, y + dy * at, direction + side * between(0.55, 1.05),
          length * between(0.22, 0.52), depth - 1, birth + at * 0.13);
      }
    }
  }
  const roots = Math.max(1, Math.round(density * between(4, 8)));
  for (let i = 0; i < roots; i++) {
    grow(between(0, 115), between(-12, 0), between(0.25, 1.95), between(64, 158), 2, between(0, 0.14));
  }
  return { layers, radius: between(100, 210) };
}

function frost(density, durationMs, cue) {
  cue("frost", Math.min(1.3, durationMs / 2500));
  const corners = Array.from({ length: 4 }, () => frostCorner(density));
  return (p, _seconds, height) => {
    ctx.strokeStyle = "#cef6ff";
    corners.forEach(({ layers, radius }, i) => {
      ctx.save();
      const right = i % 2, bottom = i >= 2;
      ctx.translate(right ? 1000 : 0, bottom ? height : 0);
      ctx.scale(right ? -1 : 1, bottom ? -1 : 1);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      glow.addColorStop(0, "rgba(204,244,255,0.82)");
      glow.addColorStop(1, "rgba(108,192,226,0)");
      ctx.globalAlpha = Math.min(1, p * 4, (1 - p) * 4);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, radius, radius);
      layers.forEach((branches, depth) => {
        ctx.lineWidth = 0.65 + depth * 0.78;
        ctx.beginPath();
        for (const b of branches) {
          const growth = Math.min(1, (p - b.birth) * 6);
          if (growth <= 0) continue;
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x + b.dx * growth, b.y + b.dy * growth);
        }
        ctx.stroke();
      });
      ctx.restore();
    });
  };
}

function fireworks(density, durationMs, cue) {
  const launchFraction = 0.24;
  const seconds = durationMs / 1000;
  const count = Math.max(1, Math.round(Math.max(2, seconds) * density));
  const typicalSpan = Math.min(0.55, 2.2 / seconds);
  const bursts = Array.from({ length: count }, (_, i) => {
    const slot = i === 0 || i === count - 1 ? i : i + between(-0.44, 0.44);
    const start = slot / Math.max(1, count - 1) * (1 - typicalSpan);
    const span = i === count - 1 ? 1 - start : Math.min(1 - start, typicalSpan * between(0.72, 1.22));
    const radius = between(54, 138);
    const hue = between(0, 360);
    const rings = [0.46, 1].map((scale, ring) => {
      const size = Math.round(between(19, 38) * Math.sqrt(density));
      const phase = Math.random() * tau;
      const color = `hsl(${(hue + ring * between(28, 85)) % 360} 96% ${ring ? 72 : 87}%)`;
      const sparks = Array.from({ length: size }, (_, j) => {
        const angle = phase + tau * (j + between(-0.34, 0.34)) / size;
        const speed = radius * scale * between(0.68, 1.18);
        return { dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed };
      });
      return { sparks, color };
    });
    return { start, span, rings, launched: false, flashed: false, x: between(80, 920), y: between(0.15, 0.53),
      launchOffset: between(-105, 105), gravity: between(28, 82), width: between(1.25, 2.45) };
  });
  return (p, _seconds, height) => {
    for (const b of bursts) {
      const phase = (p - b.start) / b.span;
      if (phase <= 0 || phase >= 1) continue;
      const y = height * b.y;
      ctx.lineWidth = b.width;
      if (phase < launchFraction) {
        if (!b.launched) {
          b.launched = true;
          cue("whistle", (launchFraction - phase) * b.span * seconds);
        }
        const remaining = (1 - phase / launchFraction) ** 1.6;
        const x = b.x + b.launchOffset * remaining, top = y + (height - y) * remaining;
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#fff2c4";
        line(x, top, x + b.launchOffset * 0.015, top + 12);
        continue;
      }
      if (!b.flashed) {
        b.flashed = true;
        cue("burst");
      }
      const t = (phase - launchFraction) / (1 - launchFraction);
      ctx.globalAlpha = (1 - t) ** 0.75;
      const travel = 1 - (1 - t) ** 2, drop = b.gravity * t * t;
      for (const { sparks, color } of b.rings) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        for (const { dx, dy } of sparks) {
          ctx.moveTo(b.x + dx * travel * 0.85, y + dy * travel * 0.85 + drop * 0.85);
          ctx.lineTo(b.x + dx * travel, y + dy * travel + drop);
        }
        ctx.stroke();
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

function play(key, duration, densityPct, preview) {
  const create = renderers.get(key);
  if (!create || !Number.isInteger(duration) || duration < 1000 || duration > 120000) return;
  const now = performance.now();
  // Admission happens on the server. A new accepted frame supersedes any
  // final frame delayed locally by rendering or WebSocket delivery.
  if (!active.size) requestAnimationFrame(frame);
  const density = Number.isInteger(densityPct) && densityPct >= 10 && densityPct <= 300 ? densityPct / 100 : 1;
  const volume = Number(query.get(key + "_volume") ?? 70);
  const cue = key === "effect_snow" ? null : effectAudio(volume, preview);
  active.set(key, { start: now, duration, draw: create(density, duration, cue) });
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
    if (event?.type === "screen_effect") play(event.effect, event.duration_ms, event.effect_density_pct);
  };
}

const query = new URLSearchParams(location.search);
if (query.has("preview")) {
  const background = query.get("preview_background");
  if (["white", "dark", "checker", "scene"].includes(background)) {
    document.documentElement.classList.add("overlay-preview--" + background);
  }
  const start = preview => play(query.get("effect"), Number(query.get("duration_ms")),
    Number(query.get("effect_density_pct")), preview);
  if (query.has("studio")) {
    window.addEventListener("studio-play-effect", event => start(event.detail), {once: true});
  } else start();
} else connect();
