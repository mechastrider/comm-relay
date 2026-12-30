import { Presentation, type PresentationState } from "./Presentation";
import { normalizeViewerContractState } from "../../../../shared/viewer-contract-state.js";
import { Field } from "../../components/Field";
import { Button } from "../../components/Button";
import { useEffect, useRef, useState } from "react";
import { useNavigation } from "../../app/navigation";
import { useLocale } from "../../app/locale";
import { useWire } from "../../app/runtime";
import { Modal } from "../../components/Dialog";
import { ApiError, post } from "../../services/api";
import { useResource } from "../../services/resource";
import { validateViewerContractDraft } from "./contract-model";
import type { Award } from "./MessageActions";
interface Viewer {
  id: string;
  display_name: string;
  platforms?: string[];
}
export function Contracts({ showPresentation = false }: { showPresentation?: boolean }) {
  const { t, locale } = useLocale();
  const current = useResource<PresentationState>(
    "/api/viewer-contracts/current",
  );
  const catalog = useResource<{ awards: Award[] }>("/api/awards");
  const { contractDraft: draft, setContractDraft: setDraft } = useNavigation();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false),
    alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [dialog, setDialog] = useState<"winner" | "award" | "close" | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Viewer | null>(null);
  const viewers = useResource<{ viewers: Viewer[] }>(
    dialog === "winner"
      ? "/api/viewers?q=" + encodeURIComponent(query.trim())
      : null,
  );
  const titleRef = useRef<HTMLInputElement>(null),
    objectiveRef = useRef<HTMLTextAreaElement>(null),
    pointsRef = useRef<HTMLInputElement>(null),
    rewardRef = useRef<HTMLSelectElement>(null);
  const contract = current.data?.contract;
  const awards = catalog.data?.awards ?? [];
  const reload = () => {
    void current.refresh();
    void catalog.refresh();
  };
  useWire((frame) => {
    if (frame.type === "reconnected") reload();
    const updated = normalizeViewerContractState(frame);
    if (updated) {
      if (current.data && updated.contract?.id !== contract?.id && !inFlight.current) {
        setDialog(null);
        setSelected(null);
        setStatus(t("contracts.conflict"));
      }
      current.receive(updated);
    }
  });
  const close = () => {
    if (!inFlight.current) setDialog(null);
  };
  const act = async (action: "open" | "announce" | "award" | "close") => {
    if (inFlight.current) return;
    const normalized = validateViewerContractDraft(draft);
    if (action === "open") {
      const next: Record<string, string> = {};
      if (!normalized.titleValid) next.title = t("contracts.invalidTitle");
      if (!normalized.objectiveValid)
        next.objective = t("contracts.invalidObjective");
      if (!normalized.rewardValid) next.reward = t("contracts.invalidReward");
      setErrors(next);
      if (Object.keys(next).length) {
        (next.title
          ? titleRef
          : next.objective
            ? objectiveRef
            : draft.rewardID ? rewardRef : pointsRef
        ).current?.focus();
        return;
      }
    } else if (!contract || (action === "award" && !selected)) return;
    const body =
      action === "open"
        ? {
            title: normalized.title,
            objective: normalized.objective,
            ...(normalized.rewardID ? {reward_id: normalized.rewardID} : {points: Number(draft.points)}),
          }
        : action === "award"
          ? { id: contract!.id, viewer_id: selected!.id }
          : { id: contract!.id };
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const payload = await post<PresentationState>(
        "/api/viewer-contracts/" + action,
        body,
      );
      if (!alive.current) return;
      if (action === "open") {
        current.receive(payload);
        setDraft({ title: "", objective: "", rewardID: "", points: "30" });
      }
      if (action === "award" || action === "close") {
        current.receive({ contract: null, content: "contract", visible: false });
        setDialog(null);
        requestAnimationFrame(() => titleRef.current?.focus());
      }
      setStatus(
        t(
          "contracts." +
            {
              open: "opened",
              announce: "announcedAgain",
              award: "awarded",
              close: "closed",
            }[action],
        ),
      );
    } catch (cause) {
      if (!alive.current) return;
      if (cause instanceof ApiError && cause.status === 409) {
        setDialog(null);
        setStatus(t("contracts.conflict"));
        await current.refresh();
      } else if (
        cause instanceof ApiError &&
        cause.status === 404 &&
        action === "award"
      ) {
        setSelected(null);
        setDialog("winner");
        setStatus(t("contracts.viewerMissing"));
      } else
        setError(
          cause instanceof Error ? cause.message : t("contracts.requestFailed"),
        );
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const failure = error || current.error?.message || catalog.error?.message;
  const fetching = current.loading || catalog.loading;
  return (
    <div
      id="live-contracts-region"
      className="live-region live-contracts-region"
      aria-busy={busy || fetching}
    >
      <p id="live-contracts-status" className="field-hint" aria-live="polite">
        {status || (fetching ? t("state.loading") : "")}
      </p>
      {failure && (
        <div id="live-contracts-error" className="notice notice--error">
          <p className="notice__body">{failure}</p>
          <Button
            id="live-contracts-retry"
            className="btn-small"
            onClick={reload}
          >
            {t("state.retry")}
          </Button>
        </div>
      )}
      {!contract && (
        <form
          id="live-contracts-draft"
          className="live-contracts-draft"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void act("open");
          }}
        >
          <Field>
            <label htmlFor="live-contract-title">{t("contracts.title")}</label>
            <input
              ref={titleRef}
              id="live-contract-title"
              type="text"
              maxLength={320}
              value={draft.title}
              onChange={(event) =>
                setDraft({ ...draft, title: event.target.value })
              }
              aria-invalid={!!errors.title}
              aria-describedby="live-contract-title-hint live-contract-title-error"
            />
            <p id="live-contract-title-hint" className="field-hint">
              {t("contracts.titleHint")}
            </p>
            <p
              id="live-contract-title-error"
              className="field-error"
              role="alert"
              hidden={!errors.title}
            >
              {errors.title}
            </p>
          </Field>
          <Field>
            <label htmlFor="live-contract-objective">
              {t("contracts.objective")}
            </label>
            <textarea
              ref={objectiveRef}
              id="live-contract-objective"
              rows={4}
              maxLength={1120}
              value={draft.objective}
              onChange={(event) =>
                setDraft({ ...draft, objective: event.target.value })
              }
              aria-invalid={!!errors.objective}
              aria-describedby="live-contract-objective-hint live-contract-objective-error"
            />
            <p id="live-contract-objective-hint" className="field-hint">
              {t("contracts.objectiveHint")}
            </p>
            <p
              id="live-contract-objective-error"
              className="field-error"
              role="alert"
              hidden={!errors.objective}
            >
              {errors.objective}
            </p>
          </Field>
          <Field>
            <label htmlFor="live-contract-reward">
              {t("contracts.reward")}
            </label>
            <select
              ref={rewardRef}
              id="live-contract-reward"
              value={draft.rewardID}
              onChange={(event) =>
                setDraft({ ...draft, rewardID: event.target.value })
              }
              aria-invalid={!!errors.reward}
              aria-describedby="live-contract-reward-error"
            >
              <option value="">{t("contracts.directXP")}</option>
              {awards.map((award) => (
                <option key={award.id} value={award.id}>
                  {award.name} · +{award.points} XP
                </option>
              ))}
            </select>
            <p
              id="live-contract-reward-error"
              className="field-error"
              role="alert"
              hidden={!errors.reward}
            >
              {errors.reward}
            </p>
          </Field>
          {!draft.rewardID && <Field>
            <label htmlFor="contract-points">{t("contracts.directXP")}</label>
            <input ref={pointsRef} aria-invalid={!!errors.reward} aria-describedby="live-contract-reward-error" id="contract-points" type="number" min="1" max="2147483647" step="1" value={draft.points}
              onChange={event => setDraft({...draft, points: event.target.value})} />
          </Field>}
          <div className="live-contracts-actions">
            <Button variant="primary"
              id="live-contract-open"
              type="submit"
              disabled={busy || fetching}
            >
              {t("contracts.announce")}
            </Button>
          </div>
        </form>
      )}
      {contract && (
        <article
          id="live-contracts-active"
          className="live-contract-card"
          aria-labelledby="live-contract-active-title"
        >
          <p className="live-contract-card__status">{t("contracts.active")}</p>
          <h3 id="live-contract-active-title">{contract.title}</h3>
          {showPresentation && <Presentation current={current} />}
          <p
            id="live-contract-active-objective"
            className="live-contract-card__objective"
          >
            {contract.objective}
          </p>
          <p
            id="live-contract-active-reward"
            className="live-contract-card__reward"
          >
            {contract.reward_name} · +{contract.reward_points} XP
          </p>
          <p id="live-contract-active-time" className="field-hint">
            {Number.isNaN(Date.parse(contract.announced_at))
              ? ""
              : t("contracts.announcedAt", {
                  time: new Date(contract.announced_at).toLocaleString(locale),
                })}
          </p>
          <div className="live-contracts-actions">
            <Button
              id="live-contract-award"
              disabled={busy}
              onClick={() => {
                setSelected(null);
                setQuery("");
                setDialog("winner");
              }}
            >
              {t("contracts.awardWinner")}
            </Button>
            <Button
              id="live-contract-repeat"
              className="btn-small"
              disabled={busy}
              onClick={() => void act("announce")}
            >
              {t("contracts.announceAgain")}
            </Button>
            <button
              id="live-contract-close"
              className="btn-danger btn-small"
              disabled={busy}
              onClick={() => setDialog("close")}
            >
              {t("contracts.close")}
            </button>
          </div>
        </article>
      )}
      <Modal
        id="live-contract-winner-dialog"
        open={dialog === "winner"}
        onClose={close}
        className="viewer-contract-dialog"
        labelledBy="live-contract-winner-heading"
      >
        <header className="viewer-contract-dialog__header">
          <h2 id="live-contract-winner-heading">{t("contracts.pickWinner")}</h2>
        </header>
        <div className="viewer-contract-dialog__body">
          <label htmlFor="live-contract-viewer-search">
            {t("contracts.searchViewer")}
          </label>
          <input
            id="live-contract-viewer-search"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <p
            id="live-contract-viewer-status"
            className="field-hint"
            aria-live="polite"
          >
            {viewers.loading
              ? t("state.loading")
              : viewers.error
                ? t("contracts.viewerLoadFailed")
                : !viewers.data?.viewers.length
                  ? t("contracts.noViewers")
                  : ""}
          </p>
          <p
            id="live-contract-viewer-selected"
            className="viewer-contract-selected"
            aria-live="polite"
          >
            {selected
              ? t("contracts.selectedViewer", {
                  viewer: selected.display_name || selected.id,
                })
              : t("contracts.selectedNone")}
          </p>
          <ul
            id="live-contract-viewer-results"
            className="viewer-contract-viewers"
            aria-label={t("contracts.viewerResults")}
          >
            {viewers.data?.viewers.slice(0, 50).map((viewer) => (
              <li key={viewer.id}>
                <button
                  type="button"
                  className={`viewer-contract-viewer${selected?.id === viewer.id ? " viewer-contract-viewer--selected" : ""}`}
                  aria-pressed={selected?.id === viewer.id}
                  onClick={() => setSelected(viewer)}
                >
                  {viewer.display_name || viewer.id}
                  <span className="viewer-contract-viewer__meta">
                    {viewer.platforms?.join(" · ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <footer className="viewer-contract-dialog__footer">
          <Button
            id="live-contract-winner-cancel"
            className="btn-small"
            onClick={close}
          >
            {t("dialog.cancel")}
          </Button>
          <Button
            id="live-contract-winner-next"
            disabled={!selected}
            onClick={() => setDialog("award")}
          >
            {t("contracts.continue")}
          </Button>
        </footer>
      </Modal>
      {(["award", "close"] as const).map((kind) => (
        <Modal
          key={kind}
          id={`live-contract-${kind}-dialog`}
          open={dialog === kind}
          onClose={close}
          className="viewer-contract-dialog"
          labelledBy={`live-contract-${kind}-heading`}
        >
          <header className="viewer-contract-dialog__header">
            <h2 id={`live-contract-${kind}-heading`}>
              {t(
                kind === "award"
                  ? "contracts.confirmAward"
                  : "contracts.confirmClose",
              )}
            </h2>
          </header>
          <div className="viewer-contract-dialog__body">
            <p
              id={`live-contract-${kind}-confirmation`}
              className="viewer-contract-confirmation"
            >
              {kind === "award" && contract && selected
                ? t("contracts.awardConfirmation", {
                    viewer: selected.display_name || selected.id,
                    title: contract.title,
                    reward: contract.reward_name,
                    points: contract.reward_points,
                  })
                : t("contracts.closeConfirmation")}
            </p>
            {kind === "award" && <p>{contract?.objective}</p>}
            {error && <p role="alert">{error}</p>}
          </div>
          <footer className="viewer-contract-dialog__footer">
            <Button
              id={`live-contract-${kind}-cancel`}
              className="btn-small"
              disabled={busy}
              onClick={close}
            >
              {t("dialog.cancel")}
            </Button>
            <Button
              id={`live-contract-${kind}-confirm`}
              className={kind === "award" ? "btn-physical" : "btn-danger"}
              disabled={busy}
              onClick={() => void act(kind)}
            >
              {t(
                kind === "award" ? "contracts.awardWinner" : "contracts.close",
              )}
            </Button>
          </footer>
        </Modal>
      ))}
    </div>
  );
}
