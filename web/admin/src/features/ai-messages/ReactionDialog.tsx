import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ApiError } from "../../services/api";
import { firstAIErrorTarget, focusAIError } from "./error-focus";

type Props = {
  title: string;
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onSave: () => Promise<void>;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => Promise<void>;
  children: (error: string) => ReactNode;
};

export function ReactionDialog({
  title,
  dirty,
  onDirtyChange,
  onSave,
  onClose,
  onSaved,
  onDelete,
  children,
}: Props) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<"discard" | "delete">();
  const form = useRef<HTMLFormElement>(null);
  const errorSummary = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    onDirtyChange(dirty || busy);
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    if (dirty || busy) window.addEventListener("beforeunload", guard);
    return () => {
      window.removeEventListener("beforeunload", guard);
      onDirtyChange(false);
    };
  }, [busy, dirty, onDirtyChange]);
  useLayoutEffect(() => {
    if (!busy && error) {
      focusAIError(firstAIErrorTarget(form.current, errorSummary.current));
    }
  }, [busy, error]);
  async function submit(action: () => Promise<void>) {
    setConfirm(undefined);
    setBusy(true);
    setError("");
    try {
      await action();
      onSaved();
    } catch (e) {
      setError(
        e instanceof ApiError && e.fields["ai_messages.keyword_rules"]
          ? t("keywords.invalid")
          : e instanceof Error
            ? e.message
            : t("ai.error.operation"),
      );
    } finally {
      setBusy(false);
    }
  }
  function dismiss() {
    if (!busy) {
      if (dirty) setConfirm("discard");
      else onClose();
    }
  }
  return (
    <>
      <Dialog
        id="reaction-editor"
        open
        title={title}
        onClose={dismiss}
        className="settings-dialog reaction-editor"
        actions={
          <>
            {onDelete && (
              <Button
                className="reaction-delete"
                variant="danger"
                disabled={busy}
                onClick={() => setConfirm("delete")}
              >
                {t("keywords.remove")}
              </Button>
            )}
            <Button disabled={busy} onClick={onClose}>
              {t("dialog.cancel")}
            </Button>
            <Button
              type="submit"
              form="reaction-form"
              variant="primary"
              disabled={busy || !dirty}
            >
              {t("ai.save")}
            </Button>
          </>
        }
      >
        <form
          id="reaction-form"
          aria-label={title}
          ref={form}
          onSubmit={(e) => {
            e.preventDefault();
            void submit(onSave);
          }}
        >
          <fieldset className="ai-fields" disabled={busy}>
            {children(error)}
            {error && (
              <p ref={errorSummary} role="alert" tabIndex={-1} className="field-error">
                {error}
              </p>
            )}
          </fieldset>
        </form>
      </Dialog>
      {confirm && (
        <Dialog
          id="reaction-confirm"
          className="prompt-dialog"
          open
          title={t(
            confirm === "delete"
              ? "keywords.remove"
              : "dialog.discardUnsavedTitle",
          )}
          onClose={() => setConfirm(undefined)}
          actions={
            <>
              <Button onClick={() => setConfirm(undefined)}>
                {t("dialog.keepEditing")}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (confirm === "delete" && onDelete) void submit(onDelete);
                  else onClose();
                }}
              >
                {t(
                  confirm === "delete"
                    ? "catalog.deleteConfirm"
                    : "dialog.discardChanges",
                )}
              </Button>
            </>
          }
        >
          <p>{confirm === "delete" ? title : t("settings.discardConfirm")}</p>
        </Dialog>
      )}
    </>
  );
}

export function ReactionRow({
  id,
  name,
  trigger,
  performer,
  enabled,
  onEdit,
  children,
}: {
  id: string;
  name: string;
  trigger: string;
  performer: string;
  enabled: boolean;
  onEdit: () => void;
  children?: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <li className="audience-catalog-items__item reaction-row">
      <button
        id={id}
        type="button"
        className="reaction-row__open"
        onClick={onEdit}
        aria-label={name}
        aria-describedby={id + "-detail " + id + "-state"}
      >
        <span className="audience-catalog-items__primary">{name}</span>
        <span id={id + "-detail"} className="reaction-detail">
          <span className="reaction-condition" title={trigger}>
            {trigger}
          </span>
          <span>{performer}</span>
        </span>
        <span id={id + "-state"} className="audience-catalog-items__meta">
          {t(enabled ? "commands.enabledShort" : "commands.disabledShort")}
        </span>
      </button>
      {children}
    </li>
  );
}
