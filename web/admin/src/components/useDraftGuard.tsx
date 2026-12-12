import { useEffect, useState } from "react";
import { useBlocker } from "react-router";
import { useLocale } from "../app/locale";
import { Dialog } from "./Dialog";
import { Button } from "./Button";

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
        requestAnimationFrame(() => {
          document
            .querySelector<HTMLElement>(
              'form :invalid, form [aria-invalid="true"]',
            )
            ?.focus();
        });
      }
    } finally {
      setSaving(false);
    }
  }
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
