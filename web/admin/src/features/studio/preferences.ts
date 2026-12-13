export function readPreference(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
export function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private webviews may disable storage. */
  }
}
export async function copyText(value: string, input?: HTMLInputElement | null) {
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    if (!input) return false;
    const previous = document.activeElement;
    input.focus({ preventScroll: true });
    input.select();
    // A clipped input can produce an empty selection even when execCommand
    // returns true. Supply the actual URL and verify that the event ran.
    let written = false;
    const write = (event: ClipboardEvent) => {
      if (!event.clipboardData) return;
      event.clipboardData.setData("text/plain", value);
      event.preventDefault();
      written = true;
    };
    document.addEventListener("copy", write);
    try {
      if (!document.execCommand("copy") || !written) return false;
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
      return true;
    } catch {
      return false;
    } finally {
      document.removeEventListener("copy", write);
    }
  }
}
