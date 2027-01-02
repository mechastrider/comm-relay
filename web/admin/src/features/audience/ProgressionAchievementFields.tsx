import { useRuntime } from "../../app/runtime";
import { useLocale } from "../../app/locale";
import type { ProgressionFieldProps } from "./progression-fields";
import { AchievementIcon } from "./AchievementIcon";
import { Button } from "../../components/Button";
export function ProgressionAchievementFields({
  values,
  errors,
  busy,
  change,
  condition,
  subjectOptions,
  subjectLoading,
  subjectError,
  retrySubjects,
  uploadIcon,
}: ProgressionFieldProps & {
  condition: string;
  uploadIcon: (file: File) => Promise<void>;
  subjectOptions: { id: string; label: string }[];
  subjectLoading: boolean;
  subjectError: boolean;
  retrySubjects: () => void;
}) {
  const { t } = useLocale();
  const runtime = useRuntime();
  const ai = runtime.config?.ai_messages;
  const character = ai?.characters.find(
    (ch) => ch.id === values["progression-achievement-character_id"],
  );
  const filters = [
    {
      key: "response_type",
      options: ["character_reply", "keyword_reaction"].map((id) => ({
        id,
        label: t("progression." + id),
      })),
    },
    {
      key: "character_id",
      options: (ai?.characters ?? []).map((ch) => ({
        id: ch.id,
        label: ch.label,
      })),
    },
    {
      key: "image_id",
      options: (character?.images ?? []).map((im) => ({
        id: im.id,
        label: im.description || im.id,
      })),
      disabled: !character,
    },
    {
      key: "rule_id",
      options: (ai?.keyword_rules ?? []).map((r) => ({
        id: r.id,
        label: r.name,
      })),
      disabled:
        values["progression-achievement-response_type"] === "character_reply",
    },
  ];
  const isReply =
    values["progression-achievement-metric"] === "character_reply_count";
  const collection =
    values["progression-achievement-metric"] === "achievement_all";
  const fixedList =
    collection ||
    values["progression-achievement-metric"] === "character_reply_list";
  const selected = values["progression-achievement-subjects"] as string[];
  const icon = String(values["progression-achievement-icon"] ?? "");
  const subject = String(values["progression-achievement-subject"] ?? "");
  const needsSubject = [
    "award_count",
    "command_count",
    "character_reply_count",
  ].includes(String(values["progression-achievement-metric"]));
  const missingSubject =
    !!subject && !subjectOptions.some((item) => item.id === subject);
  return (
    <>
      <fieldset className="progression-fieldset">
        <legend>{t("progression.identity")}</legend>
        <input
          id="progression-achievement-id"
          type="hidden"
          value={String(values["progression-achievement-id"] ?? "")}
          onChange={(event) =>
            change("progression-achievement-id", event.target.value)
          }
          disabled={busy}
          aria-invalid={!!errors["progression-achievement-id"]}
        />
        <label
          htmlFor="progression-achievement-name"
          data-i18n="progression.name"
        >
          {t("progression.name")}
        </label>
        <input
          id="progression-achievement-name"
          type="text"
          maxLength={64}
          required={true}
          value={String(values["progression-achievement-name"] ?? "")}
          onChange={(event) =>
            change("progression-achievement-name", event.target.value)
          }
          disabled={busy}
          aria-invalid={!!errors["progression-achievement-name"]}
          aria-describedby={"progression-achievement-name-error"}
        />
        <p
          id="progression-achievement-name-error"
          className="field-error"
          role="alert"
          hidden={!errors["progression-achievement-name"]}
        >
          {errors["progression-achievement-name"]}
        </p>
        <label htmlFor="progression-achievement-icon">
          {t("progression.icon")}
        </label>
        <input
          type="file"
          id="progression-achievement-icon"
          accept="image/svg+xml,image/jpeg,image/png"
          disabled={busy}
          aria-describedby="achievement-icon-formats"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void uploadIcon(file);
          }}
        />
        <p id="achievement-icon-formats" className="field-hint">
          {t("progression.iconFormats")}
        </p>
        <div className="achievement-icon-previews">
          <div className="achievement-icon-light">
            <AchievementIcon asset={icon} />
          </div>
          <div className="achievement-icon-dark">
            <AchievementIcon asset={icon} />
          </div>
          {icon && (
            <Button
              type="button"
              disabled={busy}
              onClick={() => change("progression-achievement-icon", "")}
            >
              {t("progression.iconRemove")}
            </Button>
          )}
        </div>
        <label
          htmlFor="progression-achievement-description"
          data-i18n="progression.description"
        >
          {t("progression.description")}
        </label>
        <input
          id="progression-achievement-description"
          type="text"
          maxLength={240}
          value={String(values["progression-achievement-description"] ?? "")}
          onChange={(event) =>
            change("progression-achievement-description", event.target.value)
          }
          disabled={busy}
          aria-invalid={!!errors["progression-achievement-description"]}
          aria-describedby={"progression-achievement-description-error"}
        />
        <p
          id="progression-achievement-description-error"
          className="field-error"
          role="alert"
          hidden={!errors["progression-achievement-description"]}
        >
          {errors["progression-achievement-description"]}
        </p>
      </fieldset>
      <fieldset className="progression-fieldset">
        <legend>{t("progression.rule")}</legend>{" "}
        <label
          htmlFor="progression-achievement-metric"
          data-i18n="progression.metric"
        >
          {t("progression.metric")}
        </label>
        <select
          id="progression-achievement-metric"
          value={String(values["progression-achievement-metric"] ?? "")}
          onChange={(event) =>
            change("progression-achievement-metric", event.target.value)
          }
          disabled={busy}
          aria-invalid={!!errors["progression-achievement-metric"]}
          aria-describedby={"progression-achievement-metric-error"}
        >
          <option value="message_count" data-i18n="progression.metricMessages">
            {t("progression.metricMessages")}
          </option>
          <option value="xp" data-i18n="progression.metricXP">
            {t("progression.metricXP")}
          </option>
          <option value="award_count" data-i18n="progression.metricAwards">
            {t("progression.metricAwards")}
          </option>
          <option value="command_count" data-i18n="progression.metricCommands">
            {t("progression.metricCommands")}
          </option>
          <option value="character_reply_count">
            {t("progression.replies")}
          </option>
          <option value="ai_response_count">
            {t("progression.aiResponses")}
          </option>
          <option value="achievement_all">{t("progression.collection")}</option>
          <option value="character_reply_list">
            {t("progression.replyList")}
          </option>
          <option value="session_count" data-i18n="progression.metricSessions">
            {t("progression.metricSessions")}
          </option>
          <option
            value="contract_win_count"
            data-i18n="progression.metricContracts"
          >
            {t("progression.metricContracts")}
          </option>
        </select>
        <p
          id="progression-achievement-metric-error"
          className="field-error"
          role="alert"
          hidden={!errors["progression-achievement-metric"]}
        >
          {errors["progression-achievement-metric"]}
        </p>
        {values["progression-achievement-metric"] === "ai_response_count" &&
          filters.map((field) => {
            const id = "progression-achievement-" + field.key;
            const value = String(values[id] || "");
            return (
              <div key={id}>
                <label htmlFor={id}>{t("progression." + field.key)}</label>
                <select
                  id={id}
                  value={value}
                  disabled={busy || field.disabled}
                  onChange={(event) => change(id, event.target.value)}
                  aria-invalid={!!errors[id]}
                  aria-describedby={errors[id] ? id + "-error" : undefined}
                >
                  <option value="">{t("progression.anyFilter")}</option>
                  {value &&
                    !field.options.some((option) => option.id === value) && (
                      <option value={value}>{value}</option>
                    )}
                  {field.options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors[id] && (
                  <p id={id + "-error"} className="field-error" role="alert">
                    {errors[id]}
                  </p>
                )}
              </div>
            );
          })}
        <div
          id="progression-subject-field"
          hidden={
            !fixedList &&
            !["award_count", "command_count", "character_reply_count"].includes(
              String(values["progression-achievement-metric"]),
            )
          }
        >
          <label
            htmlFor={
              fixedList
                ? "progression-achievement-subjects"
                : "progression-achievement-subject"
            }
          >
            {t(
              collection
                ? "progression.requirements"
                : fixedList
                  ? "progression.characters"
                  : isReply
                    ? "progression.character"
                    : "progression.subject",
            )}
          </label>
          {fixedList ? (
            <select
              id="progression-achievement-subjects"
              multiple
              aria-invalid={!!errors["progression-achievement-subjects"]}
              aria-describedby={
                collection ? "collection-help collection-error" : undefined
              }
              required
              value={selected}
              onChange={(event) =>
                change(
                  "progression-achievement-subjects",
                  Array.from(
                    event.currentTarget.selectedOptions,
                    (option) => option.value,
                  ).sort(),
                )
              }
              disabled={busy || subjectLoading}
            >
              {selected
                .filter((id) => !subjectOptions.some((item) => item.id === id))
                .map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              {subjectOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          ) : (
            <select
              id="progression-achievement-subject"
              value={subject}
              onChange={(event) =>
                change("progression-achievement-subject", event.target.value)
              }
              disabled={busy || subjectLoading || !needsSubject}
              required={needsSubject && !isReply}
              aria-invalid={!!errors["progression-achievement-subject"]}
              aria-describedby="progression-achievement-subject-error progression-subject-hint"
            >
              <option value="">
                {t(
                  subjectLoading
                    ? "state.loading"
                    : isReply
                      ? "progression.anyCharacter"
                      : "progression.subjectChoose",
                )}
              </option>
              {missingSubject && (
                <option value={subject}>
                  {subjectLoading || subjectError
                    ? subject
                    : t("progression.subjectUnavailable", { id: subject })}
                </option>
              )}
              {subjectOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          )}
          <p
            hidden={fixedList}
            id="progression-subject-hint"
            className="field-hint"
          >
            {t(
              missingSubject && !subjectLoading && !subjectError
                ? isReply
                  ? "progression.characterMissing"
                  : "progression.subjectMissingHint"
                : isReply
                  ? "progression.replyHint"
                  : "progression.subjectHint",
            )}
          </p>
          {collection && (
            <p
              id="collection-error"
              role="alert"
              className="field-error"
              hidden={!errors["progression-achievement-subjects"]}
            >
              {errors["progression-achievement-subjects"]}
            </p>
          )}
          {collection && (
            <p className="field-hint" id="collection-help">
              {t("progression.collectionHelp")}
            </p>
          )}
          {subjectError && (
            <div role="alert" className="notice notice--error">
              <p>
                {t(
                  collection
                    ? "progression.collectionLoadFailed"
                    : isReply || fixedList
                      ? "progression.characterLoadFailed"
                      : "progression.subjectLoadFailed",
                )}
              </p>
              <Button
                type="button"
                className="btn-small"
                onClick={retrySubjects}
              >
                {t("state.retry")}
              </Button>
            </div>
          )}
          <p
            id="progression-achievement-subject-error"
            className="field-error"
            role="alert"
            hidden={!errors["progression-achievement-subject"]}
          >
            {errors["progression-achievement-subject"]}
          </p>
        </div>
        <label
          htmlFor="progression-achievement-target"
          data-i18n="progression.target"
        >
          {t("progression.target")}
        </label>
        <input
          id="progression-achievement-target"
          type="number"
          min="1"
          required={true}
          readOnly={fixedList}
          value={
            fixedList
              ? selected.length
              : String(values["progression-achievement-target"] ?? "")
          }
          onChange={(event) =>
            change("progression-achievement-target", event.target.value)
          }
          disabled={busy}
          aria-invalid={!!errors["progression-achievement-target"]}
          aria-describedby={"progression-achievement-target-error"}
        />
        <p
          id="progression-achievement-target-error"
          className="field-error"
          role="alert"
          hidden={!errors["progression-achievement-target"]}
        >
          {errors["progression-achievement-target"]}
        </p>
        <p
          id="progression-achievement-condition"
          className="field-hint"
          aria-live="polite"
        >
          {condition}
        </p>
      </fieldset>
      <fieldset className="progression-fieldset">
        <legend>{t("progression.options")}</legend>{" "}
        <div className="progression-checks">
          <label className="checkbox">
            <input
              id="progression-achievement-enabled"
              type="checkbox"
              checked={Boolean(values["progression-achievement-enabled"])}
              onChange={(event) =>
                change("progression-achievement-enabled", event.target.checked)
              }
              disabled={busy}
              aria-invalid={!!errors["progression-achievement-enabled"]}
              aria-describedby={"progression-achievement-enabled-error"}
            />
            <p
              id="progression-achievement-enabled-error"
              className="field-error"
              role="alert"
              hidden={!errors["progression-achievement-enabled"]}
            >
              {errors["progression-achievement-enabled"]}
            </p>
            <span data-i18n="progression.enabled">
              {t("progression.enabled")}
            </span>
          </label>
          <label className="checkbox">
            <input
              id="progression-achievement-secret"
              type="checkbox"
              checked={Boolean(values["progression-achievement-secret"])}
              onChange={(event) =>
                change("progression-achievement-secret", event.target.checked)
              }
              disabled={busy}
              aria-invalid={!!errors["progression-achievement-secret"]}
              aria-describedby={"progression-achievement-secret-error"}
            />
            <p
              id="progression-achievement-secret-error"
              className="field-error"
              role="alert"
              hidden={!errors["progression-achievement-secret"]}
            >
              {errors["progression-achievement-secret"]}
            </p>
            <span data-i18n="progression.secret">
              {t("progression.secret")}
            </span>
          </label>
          <label className="checkbox">
            <input
              id="progression-achievement-repeatable"
              type="checkbox"
              checked={
                !fixedList &&
                Boolean(values["progression-achievement-repeatable"])
              }
              onChange={(event) =>
                change(
                  "progression-achievement-repeatable",
                  event.target.checked,
                )
              }
              disabled={busy || fixedList}
              aria-invalid={!!errors["progression-achievement-repeatable"]}
              aria-describedby={"progression-achievement-repeatable-error"}
            />
            <p
              id="progression-achievement-repeatable-error"
              className="field-error"
              role="alert"
              hidden={!errors["progression-achievement-repeatable"]}
            >
              {errors["progression-achievement-repeatable"]}
            </p>
            <span data-i18n="progression.repeatable">
              {t("progression.repeatable")}
            </span>
          </label>
          <label className="checkbox">
            <input
              id="progression-achievement-announce"
              type="checkbox"
              checked={Boolean(values["progression-achievement-announce"])}
              onChange={(event) =>
                change("progression-achievement-announce", event.target.checked)
              }
              disabled={busy}
              aria-invalid={!!errors["progression-achievement-announce"]}
              aria-describedby={"progression-achievement-announce-error"}
            />
            <p
              id="progression-achievement-announce-error"
              className="field-error"
              role="alert"
              hidden={!errors["progression-achievement-announce"]}
            >
              {errors["progression-achievement-announce"]}
            </p>
            <span data-i18n="progression.announce">
              {t("progression.announce")}
            </span>
          </label>
        </div>
        {!values["progression-achievement-alert-enabled"] && (
          <p className="notice">{t("progression.globalAlertsOff")}</p>
        )}
      </fieldset>
    </>
  );
}
