import { useState } from "react";
import { Link } from "react-router";
import { useLocale } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { ApiError, post } from "../../services/api";
import { AIField, AISection } from "./AIFields";
import { CharacterPreview } from "./CharacterPreview";
import type { AISettings, KeywordRule } from "./types";

type Match = { rule_id: string; words: string[] | null };

export function KeywordRules({
  config,
  onDirty,
}: {
  config: AISettings;
  onDirty: (value: boolean) => void;
}) {
  const { t } = useLocale();
  const runtime = useRuntime();
  const [draft, setDraft] = useState<KeywordRule[]>();
  const rules = draft ?? config.keyword_rules ?? [];
  const [selected, select] = useState("");
  const rule = rules.find((r) => r.id === selected) ?? rules[0];
  const pos = rules.indexOf(rule);
  const [sample, setSample] = useState("");
  const [match, setMatch] = useState<Match>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const performer = config.characters.find(
    (ch) => ch.id === (rule?.character_id || config.host_id),
  );
  function edit(next: KeywordRule[]) {
    setDraft(next);
    onDirty(true);
    setMatch(undefined);
    setError("");
    setNotice("");
  }
  function patch(fields: Partial<KeywordRule>) {
    edit(rules.map((r) => (r.id === rule.id ? { ...r, ...fields } : r)));
  }
  function move(delta: number) {
    const next = [...rules];
    next.splice(pos, 1);
    next.splice(pos + delta, 0, rule);
    edit(next);
  }
  async function run(test: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    setMatch(undefined);
    try {
      if (test) {
        setMatch(
          await post<Match>("/api/ai-messages/check-keywords", {
            text: sample,
            rules: rules.map((r) =>
              r.id === rule.id ? { ...r, enabled: true } : r,
            ),
          }),
        );
      } else {
        await runtime.updateConfig(
          (latest) => ({
            ...latest,
            ai_messages: { ...latest.ai_messages!, keyword_rules: rules },
          }),
          "keyword-rules",
        );
        setDraft(undefined);
        onDirty(false);
        setNotice(t("ai.saved"));
      }
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 400
          ? t("keywords.invalid")
          : e instanceof Error
            ? e.message
            : t("ai.error.operation"),
      );
    } finally {
      setBusy(false);
    }
  }
  const winner = rules.find((r) => r.id === match?.rule_id);
  return (
    <AISection title={t("keywords.title")}>
      <fieldset className="ai-fields" disabled={busy}>
        <legend className="visually-hidden">{t("keywords.title")}</legend>
        {rule && (
          <AIField label={t("keywords.priority")}>
            <select
              value={rule.id}
              onChange={(e) => {
                select(e.target.value);
                setMatch(undefined);
              }}
            >
              {rules.map((r, i) => (
                <option key={r.id} value={r.id}>
                  {i + 1}. {r.name || t("keywords.new")}
                </option>
              ))}
            </select>
          </AIField>
        )}
        <div className="ai-actions">
          <Button
            type="button"
            disabled={rules.length >= 32}
            onClick={() => {
              const id = crypto.randomUUID();
              select(id);
              edit([
                ...rules,
                {
                  id,
                  name: "",
                  enabled: false,
                  allow_typo: false,
                  groups: [[""]],
                  instruction: "",
                },
              ]);
            }}
          >
            {t("keywords.add")}
          </Button>
          {rule && (
            <>
              <Button
                type="button"
                disabled={pos === 0}
                onClick={() => move(-1)}
              >
                {t("keywords.up")}
              </Button>
              <Button
                type="button"
                disabled={pos === rules.length - 1}
                onClick={() => move(1)}
              >
                {t("keywords.down")}
              </Button>
              <Button
                type="button"
                onClick={() => edit(rules.filter((r) => r.id !== rule.id))}
              >
                {t("keywords.remove")}
              </Button>
            </>
          )}
        </div>
        {rule && (
          <>
            <AIField label={t("keywords.name")}>
              <input
                maxLength={100}
                value={rule.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </AIField>
            <AIField
              label={t("keywords.groups")}
              help={t("keywords.groupHelp")}
            >
              <textarea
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
              <fieldset>
                <legend>{t("keywords.emotions")}</legend>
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
                    {im.description || im.id}
                  </label>
                ))}
              </fieldset>
            )}
            <AIField label={t("keywords.instruction")}>
              <textarea
                value={rule.instruction}
                maxLength={1000}
                onChange={(e) => patch({ instruction: e.target.value })}
              />
            </AIField>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={rule.allow_typo}
                onChange={(e) => patch({ allow_typo: e.target.checked })}
              />
              {t("keywords.typo")}
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={rule.enabled}
                onChange={(e) => patch({ enabled: e.target.checked })}
              />
              {t("characters.enabled")}
            </label>
            <p className="field-hint"><Link to="/interactive/settings">{t("keywords.limits")}</Link></p>
          </>
        )}
        <Button type="button" disabled={!draft} onClick={() => void run(false)}>
          {t("ai.save")}
        </Button>
        {notice && <p role="status">{notice}</p>}
        {rule && (
          <>
            <AIField
              label={t("keywords.sample")}
              help={t("keywords.sampleHelp")}
            >
              <textarea
                value={sample}
                maxLength={config.limits.input_max_chars}
                onChange={(e) => {
                  setSample(e.target.value);
                  setMatch(undefined);
                }}
              />
            </AIField>
            <Button
              type="button"
              disabled={!sample.trim()}
              onClick={() => void run(true)}
            >
              {t("keywords.check")}
            </Button>
            {match && (
              <p role="status">
                {winner ? (
                  <>
                    {winner.name} · <mark>{match.words?.join(" · ")}</mark>
                  </>
                ) : (
                  t("keywords.none")
                )}
              </p>
            )}
          </>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </fieldset>
      {winner && (winner.character_id || config.host_id) && (
        <CharacterPreview
          keyword={winner}
          sampleText={sample}
          characterID={winner.character_id || config.host_id || ""}
          limit={config.limits.input_max_chars}
        />
      )}
    </AISection>
  );
}
