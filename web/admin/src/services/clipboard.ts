export async function copyText(value: string, input?: HTMLInputElement | null) {
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    if (!input?.isConnected) return false;
    const previous = document.activeElement;
    input.focus({ preventScroll: true });
    input.select();
    // A clipped input can produce an empty selection even when execCommand
    // returns true. Supply the actual value and verify that the event ran.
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
