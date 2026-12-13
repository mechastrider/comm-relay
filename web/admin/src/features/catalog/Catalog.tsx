import { Button } from "../../components/Button";
import { useReportSaveStatus } from "../../app/save-status";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  type Ref,
  useRef,
  useState,
} from "react";
import { useNavigation } from "../../app/navigation";
import { SplitPane } from "../../components/SplitPane";
import {
  useDraftGuard,
  type DraftActions,
} from "../../components/useDraftGuard";
import { useLocale } from "../../app/locale";
import { Dialog } from "../../components/Dialog";
import { ApiError, post } from "../../services/api";
import { useResource } from "../../services/resource";
import {
  validateCommandTrigger,
  validateCommandAliasesText,
  validateCommandAliasesAgainstTrigger,
  parseCommandAliasesText,
  validateAwardPoints,
  formatCommandAliasesForEditor,
} from "../audience/viewer-model";
import {
  buildCommandPayload,
  phraseRuleFromDraft,
  normalizeCommandAction,
  screenEffects,
} from "./command-model";
import { readCatalogMediaFromRecord } from "./media-model";
import { CommandFields, AwardFields } from "./Fields";
import { useMedia } from "./useMedia";
import type { CatalogRecord, CatalogDraft } from "./types";
type Kind = "commands" | "awards";
const fresh = { id: "" };
export function toDraft(record: CatalogRecord, kind: Kind): CatalogDraft {
  const media = readCatalogMediaFromRecord(record);
  return {
    name: record.name || "",
    points: String(record.points ?? (kind === "commands" ? 25 : 10)),
    trigger: record.trigger || "",
    aliases: formatCommandAliasesForEditor(record.aliases),
    action: normalizeCommandAction(
      record.id ? record.action : "show_leaderboard",
    ),
    enabled: record.enabled ?? true,
    cooldown_seconds: String(record.cooldown_seconds ?? 30),
    award_id: record.award_id || "",
    splash_template: record.splash_template || "",
    sound: record.sound || "",
    duration_ms: String(record.duration_ms ?? 5000),
    phrase_enabled: record.phrase_rule?.enabled ?? false,
    phrase_groups:
      record.phrase_rule?.groups?.map((group) => group.join("|")).join("\n") ??
      "",
    phrase_typo: record.phrase_rule?.allow_typo ?? false,
    phrase_pause: String(record.phrase_rule?.pause_seconds ?? 30),
    effect_density_pct: String(record.effect_density_pct ?? 100),
    image_asset: media.imageAsset,
    sound_file: media.soundFile,
    sound_volume: String(media.soundVolume),
    image_fit: media.imageFit,
    image_size_pct: String(media.imageSizePct),
    layout: media.layout,
  };
}
export function Catalog({ kind }: { kind: Kind }) {
  const { t } = useLocale();
  const resource = useResource<Record<Kind, CatalogRecord[]>>("/api/" + kind);
  const catalog = resource.data?.[kind] ?? [];
  const { lists } = useNavigation();
  const previous = lists.get(kind);
  const [query, setQuery] = useState(previous?.query ?? "");
  const [detail, setDetail] = useState(false);
  const [feedback, setFeedback] = useState("");
  const editor = useRef<DraftActions>(null);
  const available =
    kind === "commands" && resource.data
      ? catalog
          .filter((item) => item.action && item.action !== "alert")
          .sort((a, b) => (a.trigger || "").localeCompare(b.trigger || ""))
      : catalog;
  const filter = query.trim().toLocaleLowerCase().replace(/^!/, "");
  const rows = available.filter(
    (item) =>
      [item.name, item.trigger, ...(item.aliases ?? [])].some((value) =>
        value?.toLocaleLowerCase().includes(filter),
      ) || !filter,
  );
  const [selected, setSelected] = useState<string | null>(
    previous?.selection ?? null,
  );
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false);
  const refs = useRef(new Map<string, HTMLLIElement>());
  const activeID =
    selected === "__new__" || available.some((r) => r.id === selected)
      ? selected!
      : (available[0]?.id ?? "");
  useEffect(() => {
    lists.set(kind, {
      ...lists.get(kind),
      query,
      selection: selected === "__new__" ? undefined : (selected ?? undefined),
    });
  }, [lists, kind, query, selected]);
  const record =
    activeID === "__new__"
      ? fresh
      : catalog.find((item) => item.id === activeID);
  useReportSaveStatus(dirty, busy);
  const reset = () => {
    setFeedback("");
    setDirty(false);
    if (selected === "__new__") setSelected(null);
    setRevision((n) => n + 1);
  };
  const guard = useDraftGuard(dirty, busy, {
    reset,
    save: async () => (await editor.current?.save()) ?? false,
  });
  // Focus the newly mounted editor before the operator can move to the
  // next field. A deferred focus could redirect the next keystrokes.
  const focusSelection = useRef<string | null>(null);
  useLayoutEffect(() => {
    const id = focusSelection.current;
    if (!id || id !== activeID) return;
    focusSelection.current = null;
    const row = refs.current.get(id);
    if (row?.offsetWidth) row.focus();
    else document.getElementById(
      kind === "commands" ? "command-trigger-input" : "award-name-input",
    )?.focus();
  }, [activeID, detail, kind, selected]);
  const select = (id: string, open = true) => {
    if (busy) return;
    const show = () => {
      setDetail(open);
      setFeedback("");
      focusSelection.current = id;
      setSelected(id);
    };
    if (id === activeID) show();
    else guard.request(show);
  };
  const back = () =>
    guard.request(() => {
      setDetail(false);
      setSelected((current) => current === "__new__" ? null : current);
      requestAnimationFrame(() =>
        (
          refs.current.get(activeID) ??
          document.getElementById(kind + "-search")
        )?.focus({ preventScroll: true }),
      );
    });
  const onState = useCallback((nextDirty: boolean, nextBusy: boolean) => {
    if (nextDirty) setFeedback("");
    setDirty(nextDirty);
    setBusy(nextBusy);
  }, []);
  const saved = (value: CatalogRecord) => {
    const entries = catalog.some((item) => item.id === value.id)
      ? catalog.map((item) => (item.id === value.id ? value : item))
      : [...catalog, value];
    resource.receive({ ...resource.data, [kind]: entries } as Record<
      Kind,
      CatalogRecord[]
    >);
    setSelected(value.id);
    setFeedback(t("settings.sectionSaved"));
    if (activeID === "__new__") setQuery("");
    setRevision((value) => value + 1);
    setDirty(false);
    setBusy(false);
    void resource.refresh();
  };
  const deleted = (id: string) => {
    const index = catalog.findIndex((item) => item.id === id);
    const remaining = catalog.filter((item) => item.id !== id);
    const next = remaining[Math.min(index, remaining.length - 1)]?.id ?? null;
    resource.receive({ ...resource.data, [kind]: remaining } as Record<
      Kind,
      CatalogRecord[]
    >);
    setSelected(next);
    setDetail(false);
    setFeedback("");
    setRevision((value) => value + 1);
    setDirty(false);
    setBusy(false);
    requestAnimationFrame(() => {
      if (next) refs.current.get(next)?.focus();
      else document.getElementById(kind + "-create-button")?.focus();
    });
  };
  return (
    <SplitPane
      name={kind}
      detail={detail || dirty || busy}
      onBack={back}
      scrollTop={previous?.top}
      onListScroll={(top) => lists.set(kind, { ...lists.get(kind), top })}
      list={
        <section
          id={`${kind}-list-region`}
          className="audience-catalog-list"
          aria-labelledby={`${kind}-list-heading`}
          aria-busy={resource.loading}
        >
          <header className="audience-catalog-list__header">
            <h2
              id={`${kind}-list-heading`}
              className="audience-catalog-list__title"
            >
              {t(kind + ".listHeading")}
            </h2>
            <Button
              id={`${kind}-create-button`}
              className="btn-small"
              disabled={busy}
              variant="primary"
              onClick={() => select("__new__")}
            >
              {t("catalog.create")}
            </Button>
            <input
              type="search"
              id={kind + "-search"}
              value={query}
              aria-label={t("pult.search")}
              placeholder={t("pult.search")}
              onChange={(event) => setQuery(event.target.value)}
            />
          </header>
          <div className="audience-catalog-list__body">
            <ul
              id={`${kind}-list`}
              className="audience-catalog-items"
              role="listbox"
              aria-labelledby={`${kind}-list-heading`}
              hidden={!rows.length && !!resource.data}
            >
              {rows.map((item, index) => (
                <li
                  key={item.id}
                  ref={(node) => {
                    if (node) refs.current.set(item.id, node);
                    else refs.current.delete(item.id);
                  }}
                  role="option"
                  className={
                    "audience-catalog-items__item" +
                    (item.id === activeID
                      ? " audience-catalog-items__item--selected"
                      : "")
                  }
                  aria-selected={item.id === activeID}
                  tabIndex={
                    item.id === activeID ||
                    (index === 0 &&
                      !rows.some((entry) => entry.id === activeID))
                      ? 0
                      : -1
                  }
                  data-command-id={kind === "commands" ? item.id : undefined}
                  data-award-id={kind === "awards" ? item.id : undefined}
                  onClick={() => select(item.id)}
                  onKeyDown={(event) => {
                    if (
                      ![
                        "ArrowUp",
                        "ArrowDown",
                        "Home",
                        "End",
                        "Enter",
                        " ",
                      ].includes(event.key)
                    )
                      return;
                    event.preventDefault();
                    const next =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? rows.length - 1
                          : event.key === "ArrowDown"
                            ? Math.min(rows.length - 1, index + 1)
                            : event.key === "ArrowUp"
                              ? Math.max(0, index - 1)
                              : index;
                    select(
                      rows[next].id,
                      event.key === "Enter" || event.key === " ",
                    );
                  }}
                >
                  {kind === "commands" ? (
                    <>
                      <div className="audience-catalog-items__label">
                        <span className="audience-catalog-items__primary">
                          !{item.trigger}
                        </span>
                        {!!item.aliases?.length && (
                          <span className="audience-catalog-items__aliases">
                            {item.aliases
                              .map((alias) => "!" + alias)
                              .join(", ")}
                          </span>
                        )}
                      </div>
                      <span className="audience-catalog-items__meta">
                        {item.action && screenEffects.includes(item.action)
                          ? t("effects." + item.action)
                          : t(
                              "commands.action" +
                                ({
                                  show_leaderboard: "Leaderboard",
                                  like: "Like",
                                  buff: "Buff",
                                  alert: "Alert",
                                }[item.action || "alert"] ?? "Alert") +
                                "Short",
                            )}{" "}
                        ·{" "}
                        {t(
                          item.enabled
                            ? "commands.enabledShort"
                            : "commands.disabledShort",
                        )}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="audience-catalog-items__primary">
                        {item.name}
                      </span>
                      <span className="audience-catalog-items__meta">
                        {t("awards.pointsShort", { points: item.points || 0 })}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {!rows.length && resource.data && !resource.error && (
              <div
                id={`${kind}-list-empty`}
                className="empty-state audience-region-empty"
              >
                <p className="audience-region-empty__message">
                  {t(filter ? "pult.noResults" : kind + ".empty")}
                </p>
                <Button
                  id={`${kind}-empty-create`}
                  className="btn-small"
                  onClick={() => select("__new__")}
                >
                  {t("catalog.create")}
                </Button>
              </div>
            )}
            {resource.loading && !resource.data && (
              <p className="empty-state">{t("state.loading")}</p>
            )}
            {resource.error && (
              <div
                id={`${kind}-list-error`}
                className="notice notice--error audience-region-error"
              >
                <p className="notice__body">{resource.error.message}</p>
                <Button
                  className="state-retry btn-small"
                  onClick={() => void resource.refresh()}
                >
                  {t("state.retry")}
                </Button>
              </div>
            )}
          </div>
        </section>
      }
    >
      {record ? (
        <Editor
          key={`${activeID}:${revision}`}
          kind={kind}
          record={record}
          onSaved={saved}
          onDeleted={deleted}
          onState={onState}
          actionsRef={editor}
          onCancel={guard.cancel}
          feedback={feedback}
        />
      ) : (
        <aside
          id={`${kind}-editor`}
          className="audience-catalog-editor"
          aria-labelledby={`${kind}-editor-heading`}
        >
          <header className="audience-catalog-editor__header">
            <h2
              id={`${kind}-editor-heading`}
              className="audience-catalog-editor__title"
            >
              {t(kind + ".editorHeading")}
            </h2>
          </header>
          <p
            id={`${kind}-editor-empty`}
            className="empty-state audience-catalog-editor__empty"
          >
            {t(kind + ".selectOrCreate")}
          </p>
        </aside>
      )}
      {guard.dialog}
    </SplitPane>
  );
}
function Editor({
  kind,
  record,
  onSaved,
  onDeleted,
  onState,
  actionsRef,
  onCancel,
  feedback,
}: {
  actionsRef: Ref<DraftActions>;
  onCancel: () => void;
  feedback: string;
  kind: Kind;
  record: CatalogRecord;
  onSaved: (record: CatalogRecord) => void;
  onDeleted: (id: string) => void;
  onState: (dirty: boolean, busy: boolean) => void;
}) {
  const { t } = useLocale();
  const [baseline] = useState(() => toDraft(record, kind));
  const [draft, setDraft] = useState(baseline);
  const [errors, setErrors] = useState<Record<string, string>>({}),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(false);
  const inFlight = useRef(false);
  const awards = useResource<{ awards: { id: string; name: string }[] }>(
    kind === "commands" ? "/api/awards" : null,
  );
  const change = (key: keyof CatalogDraft, value: string | boolean) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: "" }));
    setError("");
  };
  const media = useMedia(record, draft, change, (key, message) =>
    setErrors((previous) => ({ ...previous, [key]: message })),
  );
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  useLayoutEffect(() => {
    onState(dirty, busy || media.uploading);
  }, [dirty, busy, media.uploading, onState]);
  const focusError = (fields: Record<string, string>) =>
    requestAnimationFrame(() => {
      const form = document.getElementById(kind + "-editor-form");
      const first = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (Object.values(fields).some(Boolean)) first?.focus();
    });
  const save = async () => {
    if (inFlight.current || media.uploading) return false;
    const fields: Record<string, string> = {};
    if (kind === "commands") {
      const trigger = validateCommandTrigger(draft.trigger);
      if (trigger) fields.trigger = t(trigger);
      const aliases =
        validateCommandAliasesText(draft.aliases) ||
        validateCommandAliasesAgainstTrigger(draft.aliases, draft.trigger);
      if (aliases) fields.aliases = t(aliases);
      if (draft.action === "like" && !draft.award_id)
        fields.award_id = t("commands.likeAwardRequired");
      if (
        draft.action === "buff" &&
        (!Number.isFinite(Number(draft.points)) ||
          Number(draft.points) < 1 ||
          Number(draft.points) > 1000)
      )
        fields.points = t("commands.buffPointsInvalid");
    } else {
      if (!draft.name.trim()) fields.name = t("awards.nameRequired");
      const points = validateAwardPoints(Number(draft.points));
      if (points) fields.points = t(points);
    }
    if (
      (kind === "awards" || draft.action === "alert") &&
      !draft.splash_template.trim()
    )
      fields.splash_template = t("catalog.splashRequired");
    setErrors(fields);
    setError("");
    if (Object.keys(fields).length) {
      focusError(fields);
      return false;
    }
    const presentation = {
      splash_template: draft.splash_template,
      sound: draft.sound,
      duration_ms: Number(draft.duration_ms),
      image_asset: draft.image_asset,
      sound_file: draft.sound_file,
      sound_volume: Number(draft.sound_volume),
      layout: draft.layout,
      image_fit: draft.image_fit,
      image_size_pct: Number(draft.image_size_pct),
    };
    const payload =
      kind === "commands"
        ? buildCommandPayload(
            {
              trigger: draft.trigger,
              aliases: parseCommandAliasesText(draft.aliases),
              enabled: draft.enabled,
              action: draft.action,
              phrase_rule:
                draft.phrase_enabled ||
                record.phrase_rule ||
                draft.phrase_groups
                  ? phraseRuleFromDraft(draft)
                  : undefined,
              effect_density_pct: Number(draft.effect_density_pct),
              cooldown_seconds: Number(draft.cooldown_seconds),
              award_id: draft.award_id,
              points: Number(draft.points),
            },
            presentation,
          )
        : { name: draft.name, points: Number(draft.points), ...presentation };
    inFlight.current = true;
    setBusy(true);
    try {
      const saved = await post<CatalogRecord>(
        "/api/" + kind + (record.id ? "/update" : "/create"),
        { ...payload, ...(record.id ? { id: record.id } : {}) },
      );
      media.commit(saved);
      onSaved(saved);
      return true;
    } catch (cause) {
      if (cause instanceof ApiError) {
        setErrors(cause.fields);
        focusError(cause.fields);
      }
      setError(
        cause instanceof Error ? cause.message : t("catalog.saveFailed"),
      );
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  useImperativeHandle(actionsRef, () => ({
    save,
    reset: () => setDraft(baseline),
  }));
  const remove = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await post("/api/" + kind + "/delete", { id: record.id });
      media.release();
      onDeleted(record.id);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t("catalog.deleteFailed"),
      );
      setDeleting(false);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const Fields = kind === "commands" ? CommandFields : AwardFields;
  return (
    <aside
      id={`${kind}-editor`}
      className="audience-catalog-editor"
      aria-labelledby={`${kind}-editor-heading`}
    >
      <header className="audience-catalog-editor__header">
        <h2
          id={`${kind}-editor-heading`}
          className="audience-catalog-editor__title"
        >
          {t(kind + ".editorHeading")}
        </h2>
      </header>
      <Fields
        draft={draft}
        errors={errors}
        busy={busy || media.uploading}
        identifier={
          kind === "commands"
            ? draft.trigger || record.id
            : record.id || draft.name
        }
        awards={awards.data?.awards ?? []}
        change={change}
        media={media}
        onSubmit={() => void save()}
      />
      <footer className="pult-actions">
        <Button
          variant="danger"
          id={kind + "-delete-button"}
          type="button"
          disabled={busy || media.uploading || !record.id}
          onClick={() => setDeleting(true)}
        >
          {t("catalog.delete")}
        </Button>
        <span
          id={kind + "-editor-status"}
          role={error ? "alert" : "status"}
          className={
            error ? "field-error" : dirty ? "pult-dirty" : "pult-success"
          }
        >
          {error || (dirty ? t("settings.sectionDirty") : feedback)}
        </span>
        <Button
          type="button"
          disabled={busy || media.uploading || !dirty}
          onClick={onCancel}
        >
          {t("pult.undo")}
        </Button>
        <Button
          variant="primary"
          id={kind + "-save-button"}
          type="submit"
          form={kind + "-editor-form"}
          disabled={busy || media.uploading || !dirty}
        >
          {t(busy ? "shell.saving" : error ? "state.retry" : "catalog.save")}
        </Button>
      </footer>
      <Dialog
        id="catalog-delete-prompt"
        className="prompt-dialog"
        open={deleting}
        onClose={() => {
          if (!busy) setDeleting(false);
        }}
        title={t("catalog.delete")}
        actions={
          <>
            <Button
              id="catalog-delete-cancel"
              disabled={busy}
              onClick={() => setDeleting(false)}
            >
              {t("dialog.cancel")}
            </Button>
            <Button
              variant="danger"
              id="catalog-delete-confirm"
              disabled={busy}
              onClick={() => void remove()}
            >
              {t("catalog.delete")}
            </Button>
          </>
        }
      >
        <p id="catalog-delete-prompt-message">
          {t("catalog.deleteMessage", {
            name:
              kind === "commands"
                ? "!" + record.trigger
                : record.name || record.id,
          })}
        </p>
      </Dialog>
    </aside>
  );
}
