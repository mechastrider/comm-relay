import { type Ref, useRef, useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { FormSection } from "../../components/Field";
import { ApiError, post } from "../../services/api";
import { AIField } from "./AIFields";
import { CharacterPreview } from "./CharacterPreview";
import { ReactionEditor, type ReactionGuard } from "./ReactionEditor";
import type { AISettings, KeywordRule } from "./types";

type Match = {
  rule_id: string;
  name: string;
  words: string[];
  approximate: boolean;
  character_id: string;
};
export type ChangeRules = (
  update: (rules: KeywordRule[]) => KeywordRule[],
) => Promise<void>;

export function KeywordEditor({
  config,
  initial,
  isNew,
  update,
  guardRef,
  onClose,
  onSaved,
}: {
  config: AISettings;
  initial: KeywordRule;
  isNew: boolean;
  update: ChangeRules;
  guardRef: Ref<ReactionGuard>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLocale();
  const [rule, setRule] = useState(initial);
  const [sample, setSample] = useState("");
  const [match, setMatch] = useState<Match[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  function invalidate() {
    revision.current++;
    setMatch(undefined);
    setError("");
    setBusy(false);
  }
  function patch(fields: Partial<KeywordRule>) {
    invalidate();
    setRule({ ...rule, ...fields });
  }
  const performer = config.characters.find(
    (ch) => ch.id === (rule.character_id || config.host_id),
  );
  function replace(current: KeywordRule[]) {
    if (isNew) return [...current, rule];
    if (!current.some((r) => r.id === rule.id))
      throw new Error(t("keywords.missing"));
    return current.map((r) => (r.id === rule.id ? rule : r));
  }
  const rules = config.keyword_rules ?? [];
  function rehearsalRules() {
    return replace(rules).map((r) => r.id === rule.id ? { ...r, enabled: true } : r);
  }
  async function check() {
    invalidate();
    const version = revision.current;
    setBusy(true);
    try {
      const result = await post<{ candidates: Match[] }>("/api/ai-messages/check-keywords", {
        text: sample,
        rules: rehearsalRules(),
      });
      if (version === revision.current) setMatch(result.candidates);
    } catch (e) {
      if (version === revision.current)
        setError(
          e instanceof ApiError && e.status === 400
            ? t("keywords.invalid")
            : e instanceof Error
              ? e.message
              : t("ai.error.operation"),
        );
    } finally {
      if (version === revision.current) setBusy(false);
    }
  }
  return (
    <ReactionEditor
      title={isNew ? t("keywords.new") : initial.name}
      dirty={rule !== initial}
      guardRef={guardRef}
      onClose={onClose}
      onSaved={onSaved}
      onSave={() => update(replace)}
      onDelete={
        isNew
          ? undefined
          : () => update((current) => current.filter((r) => r.id !== rule.id))
      }
    >
      {() => (
        <>
          <AIField label={t("keywords.name")}>
            <input
              type="text"
              required
              maxLength={100}
              value={rule.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </AIField>
          <AIField label={t("keywords.groups")} help={t("keywords.groupHelp")}>
            <textarea
              required
              rows={3}
              value={rule.groups.map((g) => g.join("|")).join("\n")}
              onChange={(e) =>
                patch({
                  groups: e.target.value
                    .split("\n")
                    .map((line) => line.split("|")),
                })
              }
            />
          </AIField>
          <AIField label={t("keywords.performer")}>
            <select
              value={rule.character_id || ""}
              onChange={(e) =>
                patch({ character_id: e.target.value, image_ids: [] })
              }
            >
              <option value="">{t("keywords.host")}</option>
              {config.characters.map((ch) => (
                <option value={ch.id} key={ch.id}>
                  {ch.label}
                </option>
              ))}
            </select>
          </AIField>
          {!!performer?.images.length && (
            <details className="character-disclosure">
              <summary>
                {t("keywords.emotionSummary")} ·{" "}
                {rule.image_ids?.length
                  ? t("keywords.selectedCount", {
                      count: rule.image_ids.length,
                      total: performer.images.length,
                    })
                  : t("keywords.all")}
              </summary>
              <FormSection title={t("keywords.emotions")}>
                {performer.images.map((im) => (
                  <label key={im.id} className="checkbox">
                    <input
                      type="checkbox"
                      checked={rule.image_ids?.includes(im.id) ?? false}
                      onChange={(e) =>
                        patch({
                          image_ids: e.target.checked
                            ? [...(rule.image_ids ?? []), im.id]
                            : rule.image_ids?.filter((id) => id !== im.id),
                        })
                      }
                    />
                    <span>{im.description || im.id}</span>
                  </label>
                ))}
              </FormSection>
            </details>
          )}
          <AIField label={t("keywords.instruction")}>
            <textarea
              required
              value={rule.instruction}
              maxLength={2000}
              onChange={(e) => patch({ instruction: e.target.value })}
            />
          </AIField>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={rule.allow_typo}
              onChange={(e) => patch({ allow_typo: e.target.checked })}
            />
            <span>{t("keywords.typo")}</span>
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={rule.enabled}
              onChange={(e) => patch({ enabled: e.target.checked })}
            />
            <span>{t("characters.enabled")}</span>
          </label>

          <details className="character-disclosure">
            <summary>{t("keywords.testing")}</summary>
            <div className="ai-form">
              <AIField
                label={t("keywords.sample")}
                help={t("keywords.sampleHelp")}
              >
                <textarea
                  value={sample}
                  maxLength={config.limits.input_max_chars}
                  onChange={(e) => {
                    setSample(e.target.value);
                    invalidate();
                  }}
                />
              </AIField>
              <Button
                type="button"
                disabled={busy || !sample.trim()}
                onClick={() => void check()}
              >
                {t("keywords.check")}
              </Button>
              {match && (
                <div role="status">
                  {match.length ? (
                    <ul>{match.map(candidate => (
                      <li key={candidate.rule_id}>
                        {candidate.name} · {config.characters.find(ch => ch.id === candidate.character_id)?.label ?? t("host.unassigned")} · <mark>{candidate.words.join(" · ")}</mark> · {t(candidate.approximate ? "keywords.approximate" : "keywords.exact")}
                      </li>
                    ))}</ul>
                  ) : t("keywords.none")}
                </div>
              )}
              {match?.some(candidate => candidate.character_id) && (
                <CharacterPreview
                  keyword={rehearsalRules()}
                  sampleText={sample}
                  characterID=""
                  limit={config.limits.input_max_chars}
                />
              )}

              {error && (
                <p className="field-error" role="alert">
                  {error}
                </p>
              )}
            </div>
          </details>
        </>
      )}
    </ReactionEditor>
  );
}
