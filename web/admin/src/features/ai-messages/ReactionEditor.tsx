import { useDraftGuard, validateDraft } from "../../components/useDraftGuard";
import { useReportSaveStatus } from "../../app/save-status";
import {
  useImperativeHandle,
  type Ref,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ApiError } from "../../services/api";
import { firstAIErrorTarget, focusAIError } from "./error-focus";

export type ReactionGuard = { request: (next: () => void) => void };
type Props = {
  title: string;
  dirty: boolean;
  guardRef: Ref<ReactionGuard>;
  onSave: () => Promise<void>;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => Promise<void>;
  children: (error: string) => ReactNode;
};

export function ReactionEditor({
  title,
  dirty,
  guardRef,
  onSave,
  onClose,
  onSaved,
  onDelete,
  children,
}: Props) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const errorSummary = useRef<HTMLParagraphElement>(null);
  useReportSaveStatus(dirty, busy);
  const guard = useDraftGuard(dirty, busy, {
    reset: onClose,
    save: () => submit(onSave),
  });
  useImperativeHandle(guardRef, () => ({ request: guard.request }));
  useLayoutEffect(() => {
    if (!busy && error) {
      focusAIError(firstAIErrorTarget(form.current, errorSummary.current));
    }
  }, [busy, error]);
  async function submit(action: () => Promise<void>) {
    if (busy || (action === onSave && !validateDraft(form.current)))
      return false;
    setConfirm(false);
    setBusy(true);
    setError("");
    try {
      await action();
      onSaved();
      return true;
    } catch (e) {
      setError(
        e instanceof ApiError && e.fields["ai_messages.keyword_rules"]
          ? t("keywords.invalid")
          : e instanceof Error
            ? e.message
            : t("ai.error.operation"),
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section
        className="pult-page reaction-editor"
        id="reaction-editor"
        aria-label={title}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) {
            event.preventDefault();
            guard.request(onClose);
          }
        }}
      >
        <header className="pult-title">
          <h2>{title}</h2>
        </header>
        <form
          className="pult-scroll"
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
              <p
                ref={errorSummary}
                role="alert"
                tabIndex={-1}
                className="field-error"
              >
                {error}
              </p>
            )}
          </fieldset>
        </form>

        <footer className="pult-actions">
          {onDelete && (
            <Button
              className="reaction-delete"
              variant="danger"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              {t("keywords.remove")}
            </Button>
          )}
          {dirty && <span className="pult-dirty">{t("pult.unsaved")}</span>}
          <Button disabled={busy} onClick={() => guard.request(onClose)}>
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
        </footer>
      </section>
      {guard.dialog}
      {confirm && (
        <Dialog
          id="reaction-confirm"
          className="prompt-dialog"
          open
          title={t("keywords.remove")}
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Button onClick={() => setConfirm(false)}>
                {t("dialog.keepEditing")}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (onDelete) void submit(onDelete);
                }}
              >
                {t("catalog.deleteConfirm")}
              </Button>
            </>
          }
        >
          <p>{title}</p>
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
  active,
  onEdit,
  children,
}: {
  id: string;
  name: string;
  trigger: string;
  performer: string;
  enabled: boolean;
  active: boolean;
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
        aria-current={active || undefined}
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
