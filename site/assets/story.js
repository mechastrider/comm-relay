const story = document.querySelector(".story");
const wideScreen = matchMedia("(min-width: 51rem) and (min-height: 32rem) and (prefers-reduced-motion: no-preference)");
const nativeTimeline = CSS.supports("(timeline-scope: --story) and (animation-range: entry)");
const steps = [...story.querySelectorAll(".beat")];
const frames = [...story.querySelectorAll(".story-frame")];

function showNearestStep() {
  const middle = innerHeight / 2;
  let nearest = 0;
  let distance = Infinity;
  for (const [index, step] of steps.entries()) {
    const rect = step.getBoundingClientRect();
    const offset = Math.abs(rect.top + rect.height / 2 - middle);
    if (offset < distance) {
      nearest = index;
      distance = offset;
    }
  }
  frames.forEach((frame, index) => frame.classList.toggle("current", index === nearest));
}

const observer = new IntersectionObserver(showNearestStep, { rootMargin: "-49% 0px -49%" });
function updateLayout() {
  observer.disconnect();
  story.classList.toggle("is-pinned", wideScreen.matches);
  const fallback = wideScreen.matches && !nativeTimeline;
  story.classList.toggle("fallback", fallback);
  if (fallback) {
    showNearestStep();
    steps.forEach(step => observer.observe(step));
  }
}
wideScreen.addEventListener("change", updateLayout);
updateLayout();
