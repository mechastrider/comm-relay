import { useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import { post } from "../../services/api";
import { phraseRuleFromDraft } from "./command-model";
import type { CatalogDraft } from "./types";

export function PhraseFields({ draft, change, error, busy }: {
  draft: CatalogDraft;
  change: (key: keyof CatalogDraft, value: string | boolean) => void;
  error?: string;
  busy: boolean;
}) {
  const { t } = useLocale();
  const [sample, setSample] = useState("");
  const [result, setResult] = useState<{ key: string; text: string }>();
  const [checking, setChecking] = useState(false);
  const rule = phraseRuleFromDraft(draft);
  const key = JSON.stringify([rule, sample]);
  async function check() {
    setChecking(true);
    try {
      const { match } = await post<{ match: { words: string[]; approximate: boolean } | null }>(
        "/api/commands/check-phrases", { text: sample, rule },
      );
      const text = match ? [t(match.approximate ? "keywords.approximate" : "keywords.exact"), ...match.words].join(" · ") : t("keywords.none");
      setResult({ key, text });
    } catch (e) {
      setResult({ key, text: e instanceof Error ? e.message : t("keywords.invalid") });
    } finally {
      setChecking(false);
    }
  }
  return <>
    <label className="checkbox"><input type="checkbox" checked={draft.phrase_enabled}
      disabled={busy} onChange={e => change("phrase_enabled", e.target.checked)} />
      <span>{t("effects.phraseEnabled")}</span></label>
    {draft.phrase_enabled && <>
      <Field>
        <label htmlFor="effect-phrase-groups">{t("keywords.groups")}</label>
        <textarea id="effect-phrase-groups" rows={3} required disabled={busy} value={draft.phrase_groups}
          aria-describedby="effect-phrase-help" aria-invalid={!!error}
          onChange={e => change("phrase_groups", e.target.value)} />
        <p id="effect-phrase-help" className="field-hint">{t("keywords.groupHelp")}</p>
      </Field>
      <label className="checkbox"><input type="checkbox" checked={draft.phrase_typo}
        disabled={busy} onChange={e => change("phrase_typo", e.target.checked)} />
        <span>{t("keywords.typo")}</span></label>
      <Field>
        <label htmlFor="effect-phrase-pause">{t("effects.phrasePause")}</label>
        <input id="effect-phrase-pause" type="number" step={1} min={0} max={86400} required
          disabled={busy} value={draft.phrase_pause} onChange={e => change("phrase_pause", e.target.value)} />
      </Field>
      <Field>
        <label htmlFor="effect-phrase-sample">{t("keywords.sample")}</label>
        <input id="effect-phrase-sample" type="text" maxLength={4000} value={sample} onChange={e => setSample(e.target.value)} />
        <Button type="button" disabled={busy || checking || !sample.trim()} onClick={() => void check()}>{t("keywords.check")}</Button>
        <output id="effect-phrase-result" aria-live="polite">{result?.key === key ? result.text : ""}</output>
      </Field>
    </>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </>;
}
