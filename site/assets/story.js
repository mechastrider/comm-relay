const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const wide = matchMedia("(width > 60rem) and (min-height: 36rem)");
const menu = document.querySelector(".menu");
const header = menu.closest("header");
menu.hidden = false;
menu.addEventListener("click", () => {
  menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true"));
});
header.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    menu.setAttribute("aria-expanded", "false");
    menu.focus();
  }
});
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) menu.setAttribute("aria-expanded", "false");
});
header.addEventListener("focusout", event => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) menu.setAttribute("aria-expanded", "false");
});

const story = document.querySelector(".story");
const steps = [...story.querySelectorAll(".beat")];
const frames = [...story.querySelectorAll(".story-frame")];
let pending = 0;

function showNearestStep() {
  pending = 0;
  let nearest = 0;
  let distance = Infinity;
  for (const [index, step] of steps.entries()) {
    const rect = step.getBoundingClientRect();
    const offset = Math.abs(rect.top + rect.height / 2 - innerHeight / 2);
    if (offset < distance) {
      nearest = index;
      distance = offset;
    }
  }
  frames.forEach((frame, index) => {
    const active = index === nearest;
    frame.classList.toggle("current", active);
    if (frame.inert === active) frame.inert = !active;
  });
}

function scheduleUpdate() {
  if (!pending) pending = requestAnimationFrame(showNearestStep);
}

function updateLayout() {
  const pinned = wide.matches && motion.matches;
  story.classList.toggle("is-pinned", pinned);
  if (pinned) {
    showNearestStep();
    addEventListener("scroll", scheduleUpdate, { passive: true });
    addEventListener("resize", scheduleUpdate);
  } else {
    removeEventListener("scroll", scheduleUpdate);
    removeEventListener("resize", scheduleUpdate);
    cancelAnimationFrame(pending);
    pending = 0;
    for (const frame of frames) {
      frame.inert = false;
      frame.classList.remove("current");
    }
  }
}
wide.addEventListener("change", updateLayout);
motion.addEventListener("change", updateLayout);
updateLayout();

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("reveal");
      observer.unobserve(entry.target);
    }
  });
  document.querySelectorAll(".intro, .tagline, .feature, .tool, .setup ol").forEach(el => observer.observe(el));
}

// Both hero controls operate the same recording. No audio is fetched before a click.
const switches = document.querySelector(".switcher");
const portraits = document.querySelectorAll(".art img");
const transmissions = document.querySelectorAll(".transmission");
const controls = document.querySelectorAll("[data-listen]");
const track = document.querySelector(".track");
const time = track.querySelector(".time");
let selected = transmissions[0].dataset;
let currentAudio = null;

function updateControls() {
  for (const control of controls) {
    const clip = control.dataset.listen || selected.audio;
    const playing = currentAudio?.clip === clip;
    control.classList.toggle("playing", playing);
    control.querySelector("use").setAttribute("href", playing ? "#stop" : "#play");
    const action = playing ? "Остановить" : "Послушать";
    if (control === track) {
      control.setAttribute("aria-label", action + " " + selected.speaker);
    } else {
      control.querySelector("span").textContent = action + (control.dataset.listen ? " Фарада" : " пример");
    }
  }
  track.dataset.voice = selected.audio;
  track.style.setProperty("--progress", "0%");
  time.textContent = selected.duration;
}

function stopAudio() {
  currentAudio?.pause();
  currentAudio = null;
  updateControls();
}

async function listen(control) {
  const clip = control.dataset.listen || selected.audio;
  const stopping = currentAudio?.clip === clip;
  stopAudio();
  if (stopping) return;
  const error = control.dataset.listen ? control.nextElementSibling : document.querySelector(".demo .error");
  error.textContent = "";
  const audio = new Audio("./assets/" + clip + ".mp3");
  audio.clip = clip;
  currentAudio = audio;
  updateControls();
  audio.onended = () => {
    if (audio === currentAudio) stopAudio();
  };
  audio.ontimeupdate = () => {
    if (audio === currentAudio && clip === selected.audio && audio.duration) {
      track.style.setProperty("--progress", (100 * audio.currentTime / audio.duration) + "%");
    }
  };
  audio.onerror = () => {
    if (audio !== currentAudio) return;
    stopAudio();
    error.textContent = "Не удалось воспроизвести запись. Попробуйте ещё раз.";
  };
  try {
    await audio.play();
  } catch {
    audio.onerror();
  }
}

for (const control of controls) {
  control.hidden = false;
  control.addEventListener("click", () => listen(control));
}
switches.hidden = false;
switches.querySelectorAll("button").forEach((button, index) => {
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") === "true") return;
    selected = transmissions[index].dataset;
    document.querySelector(".demo .error").textContent = "";
    stopAudio();
    transmissions.forEach((item, i) => {
      switches.children[i].setAttribute("aria-pressed", String(i === index));
      portraits[i].classList.toggle("active", i === index);
      item.classList.toggle("active", i === index);
      item.inert = i !== index;
    });
  });
});
updateControls();
addEventListener("pagehide", stopAudio);

const launch = document.querySelector("#launch");
const video = document.querySelector(".sky video");
if (video.canPlayType("video/webm")) {
  launch.hidden = false;
  launch.addEventListener("click", async () => {
    launch.nextElementSibling.textContent = "";
    if (!motion.matches) {
      video.hidden = !video.hidden;
      launch.querySelector("span").textContent = video.hidden ? "Показать фейерверк" : "Скрыть фейерверк";
      return;
    }
    try {
      if (!video.hasAttribute("src")) video.src = video.dataset.src;
      video.currentTime = 0;
      await video.play();
      launch.querySelector("span").textContent = "Повторить фейерверк";
    } catch {
      launch.nextElementSibling.textContent = "Не удалось запустить эффект. Попробуйте ещё раз.";
    }
  });
  function resetEffect() {
    video.hidden = false;
    if (video.hasAttribute("src")) {
      video.removeAttribute("src");
      video.load();
    }
    launch.querySelector("span").textContent = motion.matches ? "Запустить фейерверк" : "Скрыть фейерверк";
  }
  video.addEventListener("ended", resetEffect);
  motion.addEventListener("change", resetEffect);
  resetEffect();
}
