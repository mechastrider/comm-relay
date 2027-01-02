import { ExternalDialogue } from "./ExternalDialogue";
import {FieldHelp} from "../../components/FieldHelp";
import { SuggestionInput } from "../../components/SuggestionInput";
import { CredentialField } from "../../components/CredentialField";
import { translateAIError } from "./errors";
import {
  useId,
  useState,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import {
  presets,
  defaultDecisionsModel,
  type AIChatContextSettings,
  type AISettings,
  type AIProvider,
} from "./types";

const limitMax: Record<string, number> = { banner_hold_seconds: 60, keyword_air_pause_seconds: 3600, keyword_requests_per_hour: 3600 };
const chatContextDefaults: AIChatContextSettings = {
  dialogue_pairs: 3,
  dialogue_bytes: 3000,
  twitch_quote: false,
  recent_messages: 0,
  recent_window_seconds: 60,
};
const chatContextFields = [
  { key: "dialogue_pairs", min: 0, max: 20 },
  { key: "dialogue_bytes", min: 1, max: 24000 },
  { key: "recent_messages", min: 0, max: 20 },
  { key: "recent_window_seconds", min: 1, max: 3600 },
] as const;

export function AISection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="panel ai-panel" aria-labelledby={id}>
      <div className="panel__header">
        <h3 id={id}>{title}</h3>
      </div>
      <div className="form">{children}</div>
    </section>
  );
}

export function AIField({
  label,
  help,
  error,
  children,
}: {
  label: string;
  help?:string;
  error?: string;
  children: ReactNode;
}) {
  const id = useId();
  const { t } = useLocale();
  const [validation, setValidation] = useState("");
  const message = error || validation;
  const control = isValidElement(children)
    ? cloneElement(
        children as ReactElement<{
          id?: string;
          onInvalid?: (event: React.InvalidEvent<HTMLInputElement>) => void;
          onInput?: () => void;
          "aria-describedby"?: string;
          "aria-invalid"?: boolean;
        }>,
        {
          id,
          onInvalid: (event) => setValidation(event.currentTarget.validationMessage),
          onInput: () => setValidation(""),
          "aria-describedby": message ? id + "-error" : undefined,
          "aria-invalid": !!message,
        },
      )
    : children;
  return (
    <Field>
      {help ? <div className="field-help-heading"><label htmlFor={id}>{label}</label><FieldHelp label={label} text={help}/></div> : <label htmlFor={id}>{label}</label>}
      {control}
      {message && (
        <p
          id={id + "-error"}
          role="alert"
          className="field-error"
          data-ai-error
          tabIndex={-1}
        >
          {error ? translateAIError(error, t) : validation}
        </p>
      )}
    </Field>
  );
}
export interface ImageCommand {
  id: string;
  trigger: string;
  image_asset?: string;
  action: string;
  enabled: boolean;
}
export function AIFields({
  value,
  savedProviders,
  profileKind,
  testDecisions,
  change,
  surface,
  errors,
}: {
  value: AISettings;
  change: (next: AISettings) => void;
  surface: string;
  errors: Record<string, string>;
  testDecisions?: () => void;
  profileKind?: "llm" | "tts";
  savedProviders?: Pick<AISettings, "llm" | "tts">;
}) {
  const { t } = useLocale();
  const directOpenAI = value.llm.preset === "openai" &&
    value.llm.base_url.replace(/\/+$/, "") === presets.openai.url;
  const updateLLM = (patch: Partial<AISettings["llm"]>) =>
    change({ ...value, llm: { ...value.llm, ...patch } });
  const chatContext = value.chat_context ?? chatContextDefaults;
  return (
    <>
      {errors["ai_messages"] && (
        <p role="alert" className="field-error" data-ai-error tabIndex={-1}>
          {translateAIError(errors["ai_messages"], t)}
        </p>
      )}
      {surface === "providers" &&
        (["llm", "tts"] as const).filter(k=>!profileKind||k===profileKind).map((kind) => {
          const profile = value[kind];
          const update = (patch: Partial<typeof profile>) =>
            change({ ...value, [kind]: { ...profile, ...patch } });
          return (
            <AISection key={kind} title={t("ai." + kind)}>
              {kind === "llm" && (
                <AIField label={t("ai.provider")}>
                  <select
                    value={profile.preset}
                    onChange={(e) => {
                      const preset = presets[e.target.value];
                      update({
                        preset: e.target.value,
                        ...(preset
                          ? { base_url: preset.url }
                          : {}),
                      });
                    }}
                  >
                    {[...Object.keys(presets), "custom"].map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </AIField>
              )}
              {kind === "tts" ? (
                <SpeechFields profile={profile} update={update} errors={errors} />
              ) : (["base_url", "model"] as const).map((key) => (
                <AIField key={key} label={t("ai." + key)} error={errors[`ai_messages.llm.${key}`]}>
                  <input type="text" value={profile[key]} onChange={(e) => update({ [key]: e.target.value })}
                    autoComplete="off" spellCheck={false} />
                </AIField>
              ))}
              {profile.base_url === savedProviders?.[kind].base_url ? (
                <CredentialField key={profile.base_url} kind={kind} endpoint={profile.base_url} />
              ) : (
                <p className="field-hint" role="status">{t("ai.credential.unsaved")}</p>
              )}
              {kind === "llm" && (
              <AIField
                label={t("ai.timeout")}
                error={errors[`ai_messages.${kind}.timeout_seconds`]}
              >
                <input
                  type="number"
                  min={1}
                  max={60}
                  aria-invalid={!!errors["ai_messages."+kind+".timeout_seconds"]}
                  value={profile.timeout_seconds}
                  onChange={(e) =>
                    update({ timeout_seconds: Number(e.target.value) })
                  }
                />
              </AIField>
              )}
              {kind === "llm" && (
                <>
                  <AIField label={t("ai.serviceTier")} help={t("ai.serviceTierHelp")} error={errors["ai_messages.llm.service_tier"]}>
                    <select value={profile.service_tier ?? ""} onChange={(e) => update({ service_tier: e.target.value })}>
                      <option value="">{t("ai.providerDefault")}</option>
                      <option value="default">Standard</option>
                      <option value="fast">Fast</option>
                    </select>
                  </AIField>
                  <AIField label={t("ai.reasoning")} help={t("ai.reasoningHelp")} error={errors["ai_messages.llm.reasoning_effort"]}>
                    <select value={profile.reasoning_effort ?? ""} onChange={(e) => update({ reasoning_effort: e.target.value })}>
                      <option value="">{t("ai.providerDefault")}</option>
                      {["none", "low", "medium", "high", "xhigh", "max"].map(level =>
                        <option key={level} value={level}>{t("ai.effort." + level)}</option>)}
                    </select>
                  </AIField>
                  <AIField label={t("ai.outputMode")}>
                    <select
                      value={profile.output_mode}
                      onChange={(e) => update({ output_mode: e.target.value })}
                    >
                      <option value="json_schema">JSON Schema</option>
                      <option value="json_object">JSON object</option>
                    </select>
                  </AIField>
                </>
              )}
            </AISection>
          );
        })}
      {surface === "providers" && profileKind !== "tts" && directOpenAI && (
        <AISection title="OpenAI Decisions">
          <p className="field-hint">{t(value.secondary_check ? "ai.decisionsOn" : "ai.decisionsOff")}</p>
          <AIField label={t("ai.decisionsModel")} help={t("ai.decisionsModelHelp")}
            error={errors["ai_messages.llm.decisions_model"]}>
            <SuggestionInput
              suggestions={[defaultDecisionsModel]}
              value={value.llm.decisions_model ?? defaultDecisionsModel}
              placeholder={defaultDecisionsModel}
              maxLength={200}
              spellCheck={false}
              autoComplete="off"
              onValue={(model) => updateLLM({ decisions_model: model })}
            />
          </AIField>
          <div className="field-help-heading">
            <label className="checkbox">
              <input type="checkbox" checked={!value.llm.disable_decisions_fallback}
                onChange={(e) => updateLLM({ disable_decisions_fallback: !e.target.checked })} />
              <span>{t("ai.decisionsFallback")}</span>
            </label>
            <FieldHelp label={t("ai.decisionsFallback")} text={t("ai.decisionsFallbackHelp")} />
          </div>
          <div>
            <Button type="button" disabled={!testDecisions} onClick={testDecisions}>
              {t("ai.decisionsTest")}
            </Button>
          </div>
        </AISection>
      )}
      {surface === "speech" && (
        <AISection title={t("ai.policy")}>
          <p className="field-hint">{t("ai.policyHint")}</p>
          <AIField label={t("ai.context")}>
            <textarea
              rows={3}
              maxLength={4000}
              placeholder={t("ai.streamExample")}
              value={value.stream_context}
              onChange={(e) =>
                change({ ...value, stream_context: e.target.value })
              }
            />
          </AIField>
          <AIField
            label={t("ai.denylist")}
            error={errors["ai_messages.denylist"]}
          >
            <textarea
              rows={3}
              value={value.denylist.join("\n")}
              onChange={(e) =>
                change({ ...value, denylist: e.target.value.split("\n") })
              }
            />
          </AIField>
        </AISection>
      )}
      {surface === "commands" && (
        <AISection title={t("ai.direct")}>
          <p className="field-hint">{t("characters.legacyHint")}</p>
          <a href="#/interactive/characters">{t("ai.characters")}</a>
        </AISection>
      )}
      {surface === "speech" && (
        <AISection title={t("ai.secondary")}>
          <div className="field-help-heading">
            <label className="checkbox">
              <input type="checkbox" checked={value.secondary_check ?? false}
                onChange={(e) => change({ ...value, secondary_check: e.target.checked })} />
              <span>{t("ai.secondaryLabel")}</span>
            </label>
            <FieldHelp label={t("ai.secondaryLabel")} text={t("ai.secondaryHelp")} />
          </div>
          <p className="field-hint">{t(!directOpenAI ? "ai.secondaryOther" :
            value.llm.disable_decisions_fallback ? "ai.secondaryManual" : "ai.secondaryHint")}</p>
        </AISection>
      )}
      {surface === "speech" && <ExternalDialogue value={value} change={change}/>}
      {surface === "speech" && (
        <AISection title={t("ai.chatContext.title")}>
          <p className="field-hint">{t("ai.chatContext.hint")}</p>
          <label className="checkbox">
            <input
              type="checkbox"
              name="twitch_quote"
              checked={chatContext.twitch_quote}
              onChange={(e) =>
                change({ ...value, chat_context: { ...chatContext, twitch_quote: e.target.checked } })
              }
            />
            <span>{t("ai.chatContext.twitchQuote")}</span>
          </label>
          {chatContextFields.map(({ key, min, max }) => (
            <AIField
              key={key}
              label={t("ai.chatContext." + key)}
              help={t("ai.chatContext.help." + key)}
              error={errors["ai_messages.chat_context." + key]}
            >
              <input
                type="number"
                name={key}
                min={min}
                max={max}
                required
                value={chatContext[key]}
                onChange={(e) =>
                  change({ ...value, chat_context: { ...chatContext, [key]: Number(e.target.value) } })
                }
              />
            </AIField>
          ))}
        </AISection>
      )}
      {surface === "speech" && (
        <AISection title={t("ai.limits")}>
          <p className="field-hint">{t("ai.budgetHint")}</p>
          {Object.entries(value.limits).map(([key, n]) => (
            <AIField
              key={key}
              label={t("ai.limit." + key)}
              help={t("ai.limitHelp."+key)}
              error={errors["ai_messages.limits." + key]}
            >
              <input
                type="number"
                min={
                  key === "keyword_air_pause_seconds" || key === "banner_hold_seconds" || key.includes("cooldown") || key.includes("interval") ? 0 : 1
                }
                max={limitMax[key]}
                value={n}
                aria-invalid={!!errors["ai_messages.limits." + key]}
                onChange={(e) =>
                  change({
                    ...value,
                    limits: { ...value.limits, [key]: Number(e.target.value) },
                  })
                }
              />
            </AIField>
          ))}
        </AISection>
      )}
    </>
  );
}

const speechModels = {
  stream: "eleven_v4",
  turbo: "eleven_v4_turbo",
  flash: "eleven_flash_v2_5",
};

function SpeechFields({ profile, update, errors }: {
  profile: AIProvider;
  update: (patch: Partial<AIProvider>) => void;
  errors: Record<string, string>;
}) {
  const { t } = useLocale();
  const mode = profile.speech_mode || "";
  const early = !!mode && !profile.wait_for_complete;
  const [manual, setManual] = useState(mode ? "eleven_v4" : profile.model);
  const billing = t("speech.billing");
  return <>
    <AIField label={t("speech.mode")} help={t("speech.modeHelp")} error={errors["ai_messages.tts.speech_mode"]}>
      <select value={mode} onChange={(event) => {
        const next = event.target.value as NonNullable<AIProvider["speech_mode"]>;
        if (!mode) setManual(profile.model);
        update({ speech_mode: next, model: next ? speechModels[next] : manual });
      }}>
        {["", ...Object.keys(speechModels)].map(key =>
          <option key={key} value={key}>{t("speech." + (key || "ordinary"))}</option>)}
      </select>
    </AIField>
    <p role="status" className="field-hint">{t("speech." + (mode || "ordinary") + "Hint")}</p>
    <AIField label={t("ai.model")} help={t("speech.modelHelp")} error={errors["ai_messages.tts.model"]}>
      {mode ? <input type="text" readOnly value={profile.model} /> :
        <SuggestionInput type="text" suggestions={["eleven_v4", "eleven_v4_turbo", "eleven_v3", "eleven_flash_v2_5"]}
          value={profile.model} onValue={(model) => update({ model })} spellCheck={false} />}
    </AIField>
    <label className="checkbox">
      <input type="checkbox" disabled={!mode} checked={early}
        onChange={event => update({ wait_for_complete: !event.target.checked })} />
      <span>{t("speech.early")}</span>
    </label>
    <p className="field-hint">{t(early ? "speech.earlyHint" : "speech.fileHint")}</p>
    <div className="field-help-heading">
      <span>{billing}</span><FieldHelp label={billing} text={t("speech.billingHelp")} />
    </div>
    <p className="field-hint">{t(mode === "turbo" || mode === "flash" ? "speech.lower" : "speech.cost")}{" "}
      <a href="https://elevenlabs.io/pricing/api" target="_blank" rel="noreferrer">{t("speech.pricing")}</a>
    </p>
    <details open={!!(errors["ai_messages.tts.timeout_seconds"] || errors["ai_messages.tts.base_url"] || errors["ai_messages.tts.buffer_ms"])}>
      <summary>{t("speech.advanced")}</summary>
      <div className="form">
        <AIField label={t("speech.buffer")} help={t("speech.bufferHelp")} error={errors["ai_messages.tts.buffer_ms"]}>
          <select disabled={!early} value={profile.buffer_ms || 250}
            onChange={event => update({ buffer_ms: Number(event.target.value) })}>
            {[100, 250, 500, 1000].map(ms => <option key={ms} value={ms}>{t("speech.buffer" + ms)}</option>)}
          </select>
        </AIField>
        <AIField label={t("ai.timeout")} error={errors["ai_messages.tts.timeout_seconds"]}>
          <input type="number" min={1} max={120} value={profile.timeout_seconds}
            onChange={event => update({ timeout_seconds: Number(event.target.value) })} />
        </AIField>
        <AIField label={t("speech.format")}><input type="text" readOnly value="MP3 · 44.1 kHz · 128 kbps" /></AIField>
        <AIField label={t("ai.base_url")} error={errors["ai_messages.tts.base_url"]}>
          <input type="text" value={profile.base_url} autoComplete="off" spellCheck={false}
            onChange={event => update({ base_url: event.target.value })} />
        </AIField>
      </div>
    </details>
  </>;
}
