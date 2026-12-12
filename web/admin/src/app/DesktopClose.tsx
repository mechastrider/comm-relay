import { useEffect, useState } from "react";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { useLocale } from "./locale";

const shellOrigin = /Windows/.test(navigator.userAgent)
  ? "http://wails.localhost"
  : "wails://wails";

export function DesktopClose({ pending }: { pending: boolean }) {
  const { t } = useLocale();
  const [reply, setReply] = useState<MessagePort>();
  useEffect(() => {
    if (window.parent === window) return;
    function ask(event: MessageEvent) {
      if (
        event.source !== window.parent ||
        event.origin !== shellOrigin ||
        event.data?.type !== "comm-relay:request-close" ||
        !event.ports[0]
      )
        return;
      setReply(event.ports[0]);
    }
    window.addEventListener("message", ask);
    return () => window.removeEventListener("message", ask);
  }, []);
  useEffect(() => {
    if (window.parent !== window)
      window.parent.postMessage(
        { type: "comm-relay:draft", pending },
        shellOrigin,
      );
  }, [pending]);
  useEffect(() => () => reply?.close(), [reply]);
  function answer(decision: "stay" | "discard") {
    reply?.postMessage(decision);
    setReply(undefined);
  }
  if (!reply) return null;
  return (
    <Dialog
      id="desktop-close"
      className="prompt-dialog draft-guard"
      title={t("pult.exitTitle")}
      open
      onClose={() => answer("stay")}
      actions={
        <>
          <Button onClick={() => answer("stay")}>{t("pult.stay")}</Button>
          <Button variant="danger" onClick={() => answer("discard")}>
            {t("pult.exitDiscard")}
          </Button>
        </>
      }
    >
      <p>{t("pult.exitWarning")}</p>
    </Dialog>
  );
}
