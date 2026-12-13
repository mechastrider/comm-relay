// Dock tools run inside a same-origin browser frame. Only the Wails parent
// is cross-origin, and messages must always target its exact built-in origin.
export function desktopOrigin(): string | null {
  if (window.parent === window) return null;
  try {
    if (window.parent.location.origin === location.origin) return null;
  } catch {
    // WebView refuses access to the parent location across origins.
  }
  return /Windows/.test(navigator.userAgent)
    ? "http://wails.localhost"
    : "wails://wails";
}
