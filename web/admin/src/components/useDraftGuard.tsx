import { useEffect, useState } from "react";
import { useBlocker } from "react-router";
import { useLocale } from "../app/locale";
import { Dialog } from "./Dialog";
import { Button } from "./Button";

// A modal prompt makes the editor inert. Dispatch invalid events now and
// let the guard reveal and focus the field once the prompt has closed.
export function validateDraft(form: HTMLFormElement | null) {
  if (!form) return false;
  return document.querySelector("#discard-changes-dialog[open]")
    ? form.checkValidity()
    : form.reportValidity();
}

export type DraftActions = {
  save: () => Promise<boolean>;
  reset: () => void;
};

export function useDraftGuard(
  dirty: boolean,
  busy: boolean,
  { save, reset }: DraftActions,
) {
  const { t } = useLocale();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (dirty || busy) &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  const [pending, setPending] = useState<{
    go: () => void;
    undo: boolean;
  } | null>(null);
  const [failure, setFailure] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dirty && !busy) return;
    const prevent = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty, busy]);

  function request(go: () => void, undo = false) {
    if (busy) return;
    if (dirty) setPending({ go, undo });
    else go();
  }
  function stay() {
    setPending(null);
    blocker.reset?.();
  }
  function proceed() {
    setPending(null);
    if (blocker.state === "blocked") blocker.proceed();
    else pending?.go();
  }
  async function commit() {
    setSaving(true);
    try {
      if (await save()) proceed();
      else {
        stay();
        setFailure(true);
      }
    } finally {
      setSaving(false);
    }
  }
  // Modal cleanup restores the initiating control first. Validation owns
  // the final focus only after the dialog and busy state have both cleared.
  useEffect(() => {
    if (!failure || busy || saving || pending || blocker.state === "blocked")
      return;
    const area = document.querySelector("#workspace-main") ?? document;
    const target =
      area.querySelector<HTMLElement>(
        'input:invalid, select:invalid, textarea:invalid, [aria-invalid="true"]',
      ) ?? area.querySelector<HTMLElement>('[role="alert"][tabindex="-1"]');
    if (target) {
      for (let node = target.parentElement; node; node = node.parentElement)
        if (node instanceof HTMLDetailsElement) node.open = true;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center" });
    }
    setFailure(false);
  }, [failure, pending, busy, saving, blocker.state]);
  const undo = pending?.undo;
  const dialog = (
    <Dialog
      id="discard-changes-dialog"
      className="prompt-dialog draft-guard"
      open={!!pending || blocker.state === "blocked"}
      title={t(undo ? "pult.undoTitle" : "pult.unsaved")}
      onClose={() => {
        if (!saving) stay();
      }}
      actions={
        <>
          <Button id="discard-changes-cancel" disabled={saving} onClick={stay}>
            {t(undo ? "dialog.keepEditing" : "pult.stay")}
          </Button>
          <Button
            id="discard-changes-confirm"
            variant="danger"
            disabled={busy || saving}
            onClick={() => {
              reset();
              proceed();
            }}
          >
            {t(undo ? "dialog.discardChanges" : "pult.leave")}
          </Button>
          {!undo && (
            <Button
              id="save-and-continue"
              variant="primary"
              disabled={busy || saving}
              onClick={() => void commit()}
            >
              {t(saving ? "shell.saving" : "pult.commit")}
            </Button>
          )}
        </>
      }
    >
      <p>{t(undo ? "settings.discardConfirm" : "pult.ask")}</p>
    </Dialog>
  );
  return { request, dialog, cancel: () => request(() => {}, true) };
}
