import { useViewState } from "../../app/navigation";
import { useRuntime } from "../../app/runtime";
import { AchievementIcon } from "./AchievementIcon";
import { deleteAsset, uploadAsset } from "../../services/assets";
import { Button } from "../../components/Button";
import { useReportSaveStatus } from "../../app/save-status";
import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { useLocale } from "../../app/locale";
import { Dialog } from "../../components/Dialog";
import { ApiError, post } from "../../services/api";
import { useResource } from "../../services/resource";
import type { CatalogRecord } from "../catalog/types";
import { ProgressionView } from "./ProgressionView";
import {
  valuesFor,
  payloadFor,
  fieldMap,
  emptyLevel,
  emptyAchievement,
  emptySettings,
  type Level,
  type Achievement,
  type ProgressionSettings,
  type Values,
  type FieldValue,
  type Group,
  type Revision,
} from "./progression-model";
interface Draft {
  baseline: Values;
  values: Values;
}
export function Progression() {
  const { t } = useLocale();
  const runtime = useRuntime();
  const characters = runtime.config?.ai_messages?.characters ?? [];
  const awards = useResource<{ awards: CatalogRecord[] }>("/api/awards");
  const commands = useResource<{ commands: CatalogRecord[] }>("/api/commands");
  const levels = useResource<{ levels: Level[] }>("/api/progression/levels");
  const achievements = useResource<{ achievements: Achievement[] }>(
    "/api/progression/achievements",
  );
  const settings = useResource<ProgressionSettings>(
    "/api/progression/settings",
  );
  const statusResource = useResource<{ state: string }>(
    "/api/progression/status",
  );
  const [levelID, setLevelID] = useViewState<string | null>(
      "progression.level",
      null,
    ),
    [achievementID, setAchievementID] = useViewState<string | null>(
      "progression.achievement",
      null,
    );
  const [drafts, setDrafts] = useState<Partial<Record<Group, Draft>>>({});
  const [query, setQuery] = useViewState("progression.query", ""),
    [filter, setFilter] = useViewState("progression.filter", "all");
  const [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const draftIcon = useRef("");
  const mounted = useRef(false);
  const releaseDraftIcon = () => {
    if (draftIcon.current) void deleteAsset(draftIcon.current);
    draftIcon.current = "";
  };
  useEffect(() => {
    mounted.current = true;
    window.addEventListener("pagehide", releaseDraftIcon);
    return () => {
      mounted.current = false;
      window.removeEventListener("pagehide", releaseDraftIcon);
      releaseDraftIcon();
    };
  }, []);
  const [catalog, setCatalog] = useViewState<"level" | "achievement">(
    "progression.catalog",
    "level",
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statusGroup, setStatusGroup] = useState<Group | "maintenance">(
    "level",
  );
  const [confirmation, setConfirmation] = useState<{
    group?: Group;
    kind: "discard" | "revision" | "delete" | "cancel";
    message: string;
    run: () => void;
  } | null>(null);
  const list = [...(levels.data?.levels ?? [])].sort(
    (left, right) =>
      left.min_xp - right.min_xp || left.id.localeCompare(right.id),
  );
  const allAchievements = achievements.data?.achievements ?? [];
  const level =
    levelID === ""
      ? emptyLevel
      : (list.find((item) => item.id === levelID) ?? list[0] ?? emptyLevel);
  const achievement =
    achievementID === ""
      ? emptyAchievement
      : (allAchievements.find((item) => item.id === achievementID) ??
        allAchievements[0] ??
        emptyAchievement);
  const source = {
    level: valuesFor("level", level),
    achievement: valuesFor("achievement", {
      ...achievement,
      ...achievement.revision,
    }),
    settings: valuesFor("settings", settings.data ?? emptySettings),
  };
  const values: Values = {
    ...source.level,
    ...source.achievement,
    ...source.settings,
    ...drafts.level?.values,
    ...drafts.achievement?.values,
    ...drafts.settings?.values,
    "progression-achievement-search": query,
    "progression-achievement-filter": filter,
  };
  const isDirty = (group: Group) =>
    !!drafts[group] &&
    JSON.stringify(drafts[group].baseline) !==
      JSON.stringify(drafts[group].values);
  const dirty = (["level", "achievement", "settings"] as const).some(isDirty);
  useReportSaveStatus(dirty, busy);
  const blocker = useBlocker(dirty || busy);
  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy, dirty]);
  const clearDraft = (group: Group) => {
    if (group === "achievement") releaseDraftIcon();
    setDrafts((previous) => {
      const next = { ...previous };
      delete next[group];
      return next;
    });
    setErrors({});
    setError("");
  };
  const change = (id: string, value: FieldValue) => {
    if (id === "progression-achievement-icon" && value !== draftIcon.current)
      releaseDraftIcon();
    if (id === "progression-achievement-search") {
      setQuery(String(value));
      return;
    }
    if (id === "progression-achievement-filter") {
      setFilter(String(value));
      return;
    }
    const group: Group = Object.keys(fieldMap.settings).some(
      (field) => "progression-" + field === id,
    )
      ? "settings"
      : id.startsWith("progression-level-")
        ? "level"
        : "achievement";
    setDrafts((previous) => {
      const draft = previous[group] ?? {
        baseline: source[group],
        values: source[group],
      };
      return {
        ...previous,
        [group]: {
          baseline: draft.baseline,
          values: {
            ...draft.values,
            [id]: value,
            ...(id === "progression-achievement-character_id"
              ? { "progression-achievement-image_id": "" }
              : {}),
            ...(id === "progression-achievement-response_type" &&
            value === "character_reply"
              ? { "progression-achievement-rule_id": "" }
              : {}),
            ...(id === "progression-achievement-metric" &&
            draft.values[id] !== value
              ? {
                  "progression-achievement-subject": "",
                  "progression-achievement-subjects": [],
                  "progression-achievement-response_type": "",
                  "progression-achievement-character_id": "",
                  "progression-achievement-image_id": "",
                  "progression-achievement-rule_id": "",
                }
              : {}),
          },
        },
      };
    });
    setErrors((previous) => ({ ...previous, [id]: "" }));
    setStatusGroup(group);
    setStatus("");
    setError("");
  };
  const guard = (group: Group, run: () => void) => {
    if (pending.current || busy) return;
    if (isDirty(group))
      setConfirmation({
        group,
        kind: "discard",
        message: t("progression.discardConfirm"),
        run,
      });
    else run();
  };
  const choose = (group: "level" | "achievement", id: string) => {
    const openEditor = () => {
      setEditorOpen(true);
      if (!id || window.matchMedia("(max-width: 1023px)").matches)
        requestAnimationFrame(() =>
          document
            .getElementById(
              group === "level"
                ? "progression-level-title"
                : "progression-achievement-name",
            )
            ?.focus(),
        );
    };
    if (id && id === (group === "level" ? level.id : achievement.id)) {
      openEditor();
      return;
    }
    guard(group, () => {
      clearDraft(group);
      setStatus("");
      if (group === "level") setLevelID(id);
      else setAchievementID(id);
      openEditor();
    });
  };
  const switchCatalog = (next: "level" | "achievement") => {
    if (next === catalog) return;
    guard(catalog, () => {
      clearDraft(catalog);
      setStatus("");
      setCatalog(next);
      setEditorOpen(false);
      requestAnimationFrame(() =>
        document.getElementById(`progression-${next}-tab`)?.focus(),
      );
    });
  };
  const back = () =>
    guard(catalog, () => {
      clearDraft(catalog);
      setStatus("");
      setEditorOpen(false);
      requestAnimationFrame(() =>
        (
          document.querySelector<HTMLElement>(
            `#progression-${catalog}-list [aria-selected="true"]`,
          ) ?? document.getElementById(`progression-${catalog}-new`)
        )?.focus({ preventScroll: true }),
      );
    });
  const closeSettings = () =>
    guard("settings", () => {
      clearDraft("settings");
      setSettingsOpen(false);
      requestAnimationFrame(() =>
        document
          .getElementById("progression-alerts-open")
          ?.focus({ preventScroll: true }),
      );
    });
  const report = (cause: unknown, group?: Group) => {
    const message =
      cause instanceof ApiError && cause.code === "achievement_cycle"
        ? t("progression.cycle")
        : cause instanceof ApiError && cause.code === "achievement_dependency"
          ? t("progression.dependency") + " " + cause.message
          : cause instanceof Error
            ? cause.message
            : String(cause);
    setError(message);
    if (cause instanceof ApiError && group) {
      const fields: Record<string, string> = {};
      if (cause.code === "achievement_cycle")
        fields["progression-achievement-subjects"] = message;
      for (const [field, key] of Object.entries(fieldMap[group]))
        if (cause.fields[key])
          fields[
            "progression-" + (group === "settings" ? "" : group + "-") + field
          ] = cause.fields[key];
      if (!Object.keys(fields).length && group === "level")
        fields["progression-level-xp"] = message;
      setErrors(fields);
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(
            '#audience-progression-panel [aria-invalid="true"]',
          )
          ?.focus(),
      );
    }
  };
  const uploadIcon = async (file: File) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setStatusGroup("achievement");
    try {
      const filename = await uploadAsset(file, "achievement_icon", t);
      if (!mounted.current) {
        void deleteAsset(filename);
        return;
      }
      releaseDraftIcon();
      draftIcon.current = filename;
      change("progression-achievement-icon", filename);
    } catch (cause) {
      report(cause, "achievement");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const save = async (group: Group) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    setStatusGroup(group);
    setErrors({});
    const payload = payloadFor(group, values);
    if (group === "achievement") {
      const catalog =
        payload.metric === "award_count"
          ? awards.data?.awards
          : commands.data?.commands;
      const item = catalog?.find((entry) => entry.id === payload.subject_id);
      payload.subject_label = item
        ? (payload.metric === "award_count"
            ? item.name
            : `!${item.trigger || item.id}`) || item.id
        : payload.subject_id === achievement.revision.subject_id
          ? achievement.revision.subject_label || String(payload.subject_id)
          : String(payload.subject_id);
      if (!["award_count", "command_count"].includes(String(payload.metric)))
        payload.subject_label = "";
    }
    try {
      if (group === "settings") {
        settings.receive(
          await post<ProgressionSettings>(
            "/api/progression/settings/update",
            payload,
          ),
        );
      } else if (group === "level") {
        const saved = await post<Level>(
          "/api/progression/levels/" + (payload.id ? "update" : "create"),
          payload,
        );
        levels.receive({
          levels: list.some((item) => item.id === saved.id)
            ? list.map((item) => (item.id === saved.id ? saved : item))
            : [...list, saved],
        });
        setLevelID(saved.id);
      } else {
        const saved = await post<Achievement>(
          "/api/progression/achievements/" + (payload.id ? "update" : "create"),
          payload,
        );
        achievements.receive({
          achievements: allAchievements.some((item) => item.id === saved.id)
            ? allAchievements.map((item) =>
                item.id === saved.id ? saved : item,
              )
            : [...allAchievements, saved],
        });
        if (saved.icon_asset === draftIcon.current) draftIcon.current = "";
        if (
          achievement.icon_asset &&
          achievement.icon_asset !== saved.icon_asset
        )
          void deleteAsset(achievement.icon_asset);
        setAchievementID(saved.id);
      }
      clearDraft(group);
      setStatus(t("progression.saved"));
      void statusResource.refresh();
      return true;
    } catch (cause) {
      report(cause, group);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const remove = async (group: "level" | "achievement") => {
    if (pending.current) return;
    const id = group === "level" ? level.id : achievement.id;
    if (!id || (group === "level" && level.min_xp === 0)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    setStatusGroup(group);
    try {
      await post(
        "/api/progression/" +
          (group === "level" ? "levels" : "achievements") +
          "/delete",
        { id },
      );
      if (group === "level") {
        levels.receive({ levels: list.filter((item) => item.id !== id) });
        setLevelID(null);
      } else {
        achievements.receive({
          achievements: allAchievements.filter((item) => item.id !== id),
        });
        if (achievement.icon_asset) void deleteAsset(achievement.icon_asset);
        setAchievementID(null);
      }
      clearDraft(group);
      setStatus(t("progression.saved"));
    } catch (cause) {
      report(cause, group);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const [preview, setPreview] = useState<"level" | "achievement" | null>(null);
  const previewFrame = useRef<HTMLIFrameElement>(null);
  function closePreview() {
    setPreview(null);
    requestAnimationFrame(() =>
      document.getElementById(`progression-${preview}-test`)?.focus(),
    );
  }
  function replayPreview() {
    if (!preview) return;
    const draft = payloadFor(preview, values);
    const appearance = payloadFor("settings", values);
    const content =
      preview === "level"
        ? {
            level: {
              title:
                String(draft.title || "").trim() ||
                t("studio.sampleLevelTitle"),
              emblem: draft.emblem,
            },
          }
        : {
            achievements: [
              {
                name:
                  String(draft.name || "").trim() ||
                  t("studio.sampleAchievementName"),
                icon_asset: draft.icon_asset,
              },
            ],
          };
    previewFrame.current?.contentWindow?.postMessage(
      {
        type: "studio_achievement_preview",
        frame: {
          type: "viewer_progression",
          display_name: t("studio.sampleViewer"),
          ...appearance,
          ...content,
        },
      },
      location.origin,
    );
  }
  const reconcile = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    setStatusGroup("maintenance");
    try {
      const result = await post<{ state: string }>(
        "/api/progression/reconcile",
        {},
      );
      statusResource.receive(result);
      setStatus(t("progression.status") + ": " + result.state);
    } catch (cause) {
      report(cause);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  function changesRevision() {
    const payload = payloadFor("achievement", values),
      old = achievement.revision;
    return !!(
      achievement.id &&
      (old.metric !== payload.metric ||
        (old.subject_id || "") !== payload.subject_id ||
        JSON.stringify(old.subject_ids) !==
          JSON.stringify(payload.subject_ids) ||
        (
          ["response_type", "character_id", "image_id", "rule_id"] as const
        ).some((key) => (old[key] || "") !== (payload[key] || "")) ||
        old.target !== payload.target ||
        old.repeatable !== payload.repeatable)
    );
  }
  const action = (id: string) => {
    if (id === "progression-level-new") choose("level", "");
    else if (id === "progression-achievement-new") choose("achievement", "");
    else if (id === "progression-achievement-copy") {
      guard("achievement", () => {
        clearDraft("achievement");
        const baseline = valuesFor("achievement", {
          ...emptyAchievement,
          ...emptyAchievement.revision,
        });
        setAchievementID("");
        setDrafts((previous) => ({
          ...previous,
          achievement: {
            baseline,
            values: { ...source.achievement, "progression-achievement-id": "" },
          },
        }));
        setStatus("");
        requestAnimationFrame(() =>
          document.getElementById("progression-achievement-name")?.focus(),
        );
      });
    } else if (id === "progression-level-form") void save("level");
    else if (id === "progression-settings-form") void save("settings");
    else if (id === "progression-achievement-form") {
      if (changesRevision())
        setConfirmation({
          kind: "revision",
          message: t("progression.revisionConfirm"),
          run: () => void save("achievement"),
        });
      else void save("achievement");
    } else if (id === "progression-level-test") setPreview("level");
    else if (id === "progression-achievement-test") setPreview("achievement");
    else if (
      id === "progression-level-delete" ||
      id === "progression-achievement-delete"
    )
      setConfirmation({
        kind: "delete",
        message: t("progression.deleteConfirm"),
        run: () =>
          void remove(
            id === "progression-level-delete" ? "level" : "achievement",
          ),
      });
    else if (id === "progression-reconcile") void reconcile();
    else if (id === "progression-retry") {
      void levels.refresh();
      void achievements.refresh();
      void settings.refresh();
      void statusResource.refresh();
    }
  };
  const collection =
    values["progression-achievement-metric"] === "achievement_all";
  const replyList =
    values["progression-achievement-metric"] === "character_reply_list";
  const replyMetric =
    replyList ||
    values["progression-achievement-metric"] === "character_reply_count";
  const condition = (revision: Revision) => {
    if (revision.metric === "ai_response_count") {
      const character = characters.find(
        (ch) => ch.id === revision.character_id,
      );
      const image = character?.images.find((im) => im.id === revision.image_id);
      const rule = runtime.config?.ai_messages?.keyword_rules?.find(
        (r) => r.id === revision.rule_id,
      );
      return [
        t("progression.aiResponses"),
        revision.response_type && t("progression." + revision.response_type),
        character?.label || revision.character_id,
        image?.description || revision.image_id,
        rule?.name || revision.rule_id,
        "× " + revision.target,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (revision.metric === "achievement_all") {
      const names = revision.subject_ids?.map(
        (id) => allAchievements.find((item) => item.id === id)?.name || id,
      );
      return [t("progression.collection"), names?.join(", ")]
        .filter(Boolean)
        .join(" · ");
    }
    if (revision.subject_ids) {
      const names = revision.subject_ids.map(
        (id) => characters.find((ch) => ch.id === id)?.label || id,
      );
      return (
        t("progression.replyList") +
        (names.length ? " · " + names.join(", ") : "")
      );
    }
    if (revision.metric === "character_reply_count") {
      const character =
        characters.find((ch) => ch.id === revision.subject_id)?.label ||
        revision.subject_label ||
        revision.subject_id ||
        t("progression.anyCharacter");
      return t(
        revision.repeatable
          ? "progression.replyEvery"
          : "progression.replyOnce",
        { character, target: revision.target || 1 },
      );
    }
    const labels: Record<string, string> = {
      message_count: "progression.metricMessages",
      xp: "progression.metricXP",
      award_count: "progression.metricAwards",
      command_count: "progression.metricCommands",
      session_count: "progression.metricSessions",
      contract_win_count: "progression.metricContracts",
    };
    const catalog =
      revision.metric === "award_count"
        ? awards.data?.awards
        : commands.data?.commands;
    const item = catalog?.find((entry) => entry.id === revision.subject_id);
    const subject = item
      ? (revision.metric === "award_count"
          ? item.name
          : `!${item.trigger || item.id}`) || item.id
      : revision.subject_label || revision.subject_id || "";
    return t(
      revision.repeatable
        ? "progression.conditionRepeat"
        : "progression.condition",
      {
        target: revision.target || 1,
        subject: subject ? subject + " " : "",
        metric: t(labels[revision.metric] || revision.metric),
      },
    );
  };
  const filtered = allAchievements.filter(
    (item) =>
      (filter !== "enabled" || item.enabled) &&
      (filter !== "disabled" || !item.enabled) &&
      (filter !== "secret" || item.secret) &&
      (filter !== "repeatable" || item.revision.repeatable) &&
      [
        item.name,
        item.description,
        item.revision.metric,
        item.revision.subject_label,
        item.revision.subject_id,
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  const row = (
    group: "level" | "achievement",
    id: string,
    label: string,
    selected: boolean,
    summary: string,
    state?: string,
    icon?: string,
  ) => (
    <li
      key={id}
      role="option"
      className={
        "audience-catalog-items__item" +
        (selected ? " audience-catalog-items__item--selected" : "")
      }
      tabIndex={
        selected ||
        (!(group === "level" ? list : filtered).some(
          (item) => item.id === (group === "level" ? level.id : achievement.id),
        ) &&
          id === (group === "level" ? list[0]?.id : filtered[0]?.id))
          ? 0
          : -1
      }
      aria-selected={selected}
      onClick={() => choose(group, id)}
      onKeyDown={(event) => {
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const options = Array.from(
            event.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
              '[role="option"]',
            ) ?? [],
          );
          const index = options.indexOf(event.currentTarget);
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? options.length - 1
                : Math.max(
                    0,
                    Math.min(
                      options.length - 1,
                      index + (event.key === "ArrowDown" ? 1 : -1),
                    ),
                  );
          options[next]?.focus();
        } else if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          choose(group, id);
        }
      }}
    >
      {group === "achievement" && <AchievementIcon asset={icon} />}
      <span className="audience-catalog-items__label">
        <span className="audience-catalog-items__primary">{label}</span>
        <span className="audience-catalog-items__meta">{summary}</span>
      </span>
      {state && <span className="audience-catalog-items__meta">{state}</span>}
    </li>
  );
  const failed = !!(
    levels.error ||
    achievements.error ||
    settings.error ||
    statusResource.error
  );
  const loading =
    levels.loading ||
    achievements.loading ||
    settings.loading ||
    statusResource.loading;
  const leaving = !confirmation || confirmation.kind === "discard";
  const groups = (["level", "achievement", "settings"] as const).filter(
    isDirty,
  );
  const group =
    confirmation?.group ?? (groups.length === 1 ? groups[0] : undefined);
  const revision = confirmation?.kind === "revision";
  const deletion = confirmation?.kind === "delete";
  function proceed() {
    const callback = confirmation?.run;
    setConfirmation(null);
    if (callback) callback();
    else if (blocker.state === "blocked") blocker.proceed();
  }
  const cancel = () => {
    if (pending.current) return;
    setConfirmation(null);
    if (blocker.state === "blocked") blocker.reset();
  };
  return (
    <>
      <ProgressionView
        dirty={isDirty(catalog)}
        cancelDraft={() =>
          setConfirmation({
            kind: "cancel",
            message: t("settings.discardConfirm"),
            run: () => clearDraft(catalog),
          })
        }
        uploadIcon={uploadIcon}
        catalog={catalog}
        editorOpen={editorOpen || isDirty(catalog)}
        settingsOpen={settingsOpen}
        switchCatalog={switchCatalog}
        back={back}
        openSettings={() => {
          setSettingsOpen(true);
        }}
        closeSettings={closeSettings}
        values={values}
        errors={errors}
        busy={busy || loading}
        baseline={!!level.id && level.min_xp === 0}
        change={change}
        action={action}
        levelList={list.map((item) =>
          row(
            "level",
            item.id,
            item.title,
            item.id === level.id,
            item.min_xp +
              " XP · " +
              t("progression.quotaListShort", {
                like: item.like_quota ?? 0,
                buff: item.buff_quota ?? 0,
              }),
          ),
        )}
        achievementList={filtered.map((item) =>
          row(
            "achievement",
            item.id,
            item.name,
            item.id === achievement.id,
            condition(item.revision),
            t(
              item.enabled
                ? "progression.filterEnabled"
                : "progression.filterDisabled",
            ),
            item.icon_asset,
          ),
        )}
        achievementsEmpty={!filtered.length}
        condition={condition({
          metric: String(values["progression-achievement-metric"]),
          subject_ids:
            collection || replyList
              ? (values["progression-achievement-subjects"] as string[])
              : undefined,
          response_type: String(
            values["progression-achievement-response_type"] || "",
          ),
          character_id: String(
            values["progression-achievement-character_id"] || "",
          ),
          image_id: String(values["progression-achievement-image_id"] || ""),
          rule_id: String(values["progression-achievement-rule_id"] || ""),
          subject_id: String(values["progression-achievement-subject"]),
          target: Number(values["progression-achievement-target"]),
          repeatable: Boolean(values["progression-achievement-repeatable"]),
        })}
        status={error || status}
        statusGroup={statusGroup}
        statusError={!!error}
        resourceStatus={
          levels.error?.message ||
          achievements.error?.message ||
          settings.error?.message ||
          statusResource.error?.message ||
          (loading ? t("state.loading") : "")
        }
        failed={failed}
        subjectOptions={
          collection
            ? allAchievements
                .filter((item) => item.id !== achievement.id)
                .map((item) => ({
                  id: item.id,
                  label: [
                    item.name,
                    item.id,
                    item.secret && t("progression.filterSecret"),
                    !item.enabled && t("progression.filterDisabled"),
                  ]
                    .filter(Boolean)
                    .join(" · "),
                }))
            : replyMetric
              ? characters.map(({ id, label }) => ({ id, label }))
              : ((String(values["progression-achievement-metric"]) ===
                "award_count"
                  ? awards.data?.awards
                  : commands.data?.commands
                )?.map((item) => ({
                  id: item.id,
                  label:
                    (String(values["progression-achievement-metric"]) ===
                    "award_count"
                      ? item.name
                      : `!${item.trigger || item.id}`) || item.id,
                })) ?? [])
        }
        subjectLoading={
          collection
            ? achievements.loading
            : replyMetric
              ? !runtime.config && !runtime.configError
              : awards.loading ||
                commands.loading ||
                (!awards.data && !awards.error) ||
                (!commands.data && !commands.error)
        }
        subjectError={
          collection
            ? !!achievements.error
            : replyMetric
              ? !!runtime.configError
              : !!(awards.error || commands.error)
        }
        retrySubjects={() => {
          if (collection) return void achievements.refresh();
          if (replyMetric) {
            void runtime.refreshConfig().catch(() => undefined);
            return;
          }
          void awards.refresh();
          void commands.refresh();
        }}
      />
      <Dialog
        id="progression-preview"
        open={!!preview}
        title={t("progression.preview")}
        onClose={closePreview}
        actions={
          <>
            <Button onClick={replayPreview}>{t("obs.replay")}</Button>
            <Button variant="primary" onClick={closePreview}>
              {t("dialog.close")}
            </Button>
          </>
        }
      >
        {preview && (
          <iframe
            ref={previewFrame}
            inert
            title={t("progression.preview")}
            src="/overlay/alert?preview=sample&scenario=achievement&preview_background=dark"
            onLoad={replayPreview}
          />
        )}
      </Dialog>
      <Dialog
        id="discard-changes-dialog"
        className="prompt-dialog"
        open={!!confirmation || blocker.state === "blocked"}
        onClose={cancel}
        title={t(
          revision
            ? "catalog.save"
            : deletion
              ? "catalog.deleteTitle"
              : leaving
                ? "pult.unsaved"
                : "pult.undoTitle",
        )}
        actions={
          <>
            <Button
              id="discard-changes-cancel"
              disabled={busy}
              onClick={cancel}
            >
              {t(
                leaving
                  ? "pult.stay"
                  : revision || deletion
                    ? "dialog.cancel"
                    : "dialog.keepEditing",
              )}
            </Button>
            <Button
              variant={revision ? "primary" : "danger"}
              id="discard-changes-confirm"
              disabled={busy}
              onClick={proceed}
            >
              {t(
                revision
                  ? "catalog.save"
                  : deletion
                    ? "catalog.delete"
                    : leaving
                      ? "pult.leave"
                      : "dialog.discardChanges",
              )}
            </Button>
            {leaving && group && (
              <Button
                id="save-and-continue"
                variant="primary"
                disabled={busy}
                onClick={async () => {
                  if (await save(group)) proceed();
                  else cancel();
                }}
              >
                {t("pult.commit")}
              </Button>
            )}
          </>
        }
      >
        <p>
          {leaving && group
            ? t("pult.ask")
            : confirmation?.message || t("progression.discardConfirm")}
        </p>
        {leaving && group === "achievement" && changesRevision() && (
          <p>{t("progression.revisionConfirm")}</p>
        )}
        {(revision || deletion) && (
          <p>{catalog === "level" ? level.title : achievement.name}</p>
        )}
      </Dialog>
    </>
  );
}
