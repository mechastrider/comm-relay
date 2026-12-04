const story = document.querySelector(".story");
const wideScreen = matchMedia("(min-width: 51rem) and (min-height: 32rem) and (prefers-reduced-motion: no-preference)");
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
  frames.forEach((frame, index) => frame.classList.toggle("current", index === nearest));
}

function scheduleUpdate() {
  if (!pending) pending = requestAnimationFrame(showNearestStep);
}

function updateLayout() {
  story.classList.toggle("is-pinned", wideScreen.matches);
  if (wideScreen.matches) {
    showNearestStep();
    addEventListener("scroll", scheduleUpdate, { passive: true });
    addEventListener("resize", scheduleUpdate);
    story.addEventListener("toggle", scheduleUpdate, true);
  } else {
    removeEventListener("scroll", scheduleUpdate);
    removeEventListener("resize", scheduleUpdate);
    story.removeEventListener("toggle", scheduleUpdate, true);
    cancelAnimationFrame(pending);
    pending = 0;
  }
}
wideScreen.addEventListener("change", updateLayout);
updateLayout();
