import { uploadAsset } from "../../services/assets";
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
import { Dialog } from "../../components/Dialog";
import { Field, FormSection } from "../../components/Field";
import {
  deliveries,
  presets,
  type AISettings,
  type AICharacter,
} from "./types";

function AISection({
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
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  const id = useId();
  const { t } = useLocale();
  const control = isValidElement(children)
    ? cloneElement(
        children as ReactElement<{
          id?: string;
          "aria-describedby"?: string;
          "aria-invalid"?: boolean;
        }>,
        {
          id,
          "aria-describedby": error ? id + "-error" : undefined,
          "aria-invalid": !!error,
        },
      )
    : children;
  return (
    <Field>
      <label htmlFor={id}>{label}</label>
      {control}
      {error && (
        <p
          id={id + "-error"}
          role="alert"
          className="field-error"
          data-ai-error
          tabIndex={-1}
        >
          {translateAIError(error, t)}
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
  change,
  commands,
  surface,
  errors,
  credentials,
  runUpload,
}: {
  value: AISettings;
  change: (next: AISettings) => void;
  surface: string;
  commands: ImageCommand[];
  errors: Record<string, string>;
  runUpload: (action: () => Promise<void>) => void;
  credentials?: Record<string, boolean>;
}) {
  const { t } = useLocale();
  const id = useId();
  const [help, setHelp] = useState(false);
  function character(index: number, patch: Partial<AICharacter>) {
    change({
      ...value,
      characters: value.characters.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    });
  }
  const eligible = commands.filter(
    (item) => item.enabled && item.action === "alert" && item.image_asset,
  );
  return (
    <>
      {errors["ai_messages"] && (
        <p role="alert" className="field-error" data-ai-error tabIndex={-1}>
          {translateAIError(errors["ai_messages"], t)}
        </p>
      )}
      {surface === "providers" &&
        (["llm", "tts"] as const).map((kind) => {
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
                          ? { base_url: preset.url, api_key_env: preset.key }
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
              {(["base_url", "model", "api_key_env"] as const).map((key) => (
                <AIField
                  key={key}
                  label={t("ai." + key)}
                  error={errors[`ai_messages.${kind}.${key}`]}
                >
                  <input
                    type="text"
                    list={
                      kind === "tts" && key === "model"
                        ? id + "-tts-models"
                        : undefined
                    }
                    value={profile[key]}
                    aria-invalid={!!errors[`ai_messages.${kind}.${key}`]}
                    onChange={(e) => update({ [key]: e.target.value })}
                    autoComplete="off"
                    spellCheck={false}
                  />
                </AIField>
              ))}
              {kind === "tts" && (
                <datalist id={id + "-tts-models"}>
                  {["eleven_v4", "eleven_v4_turbo", "eleven_v3"].map(
                    (model) => (
                      <option key={model} value={model} />
                    ),
                  )}
                </datalist>
              )}
              <div className="ai-actions">
                <Button
                  type="button"
                  className="btn-small"
                  onClick={() => setHelp(true)}
                >
                  {t("ai.keyHelp")}
                </Button>
                <span role="status" className="field-hint">
                  {" "}
                  {t(credentials?.[kind] ? "ai.keyAvailable" : "ai.keyMissing")}
                </span>
              </div>
              <AIField
                label={t("ai.timeout")}
                error={errors[`ai_messages.${kind}.timeout_seconds`]}
              >
                <input
                  type="number"
                  min={1}
                  max={kind === "llm" ? 60 : 120}
                  value={profile.timeout_seconds}
                  onChange={(e) =>
                    update({ timeout_seconds: Number(e.target.value) })
                  }
                />
              </AIField>
              {kind === "llm" && (
                <AIField label={t("ai.outputMode")}>
                  <select
                    value={profile.output_mode}
                    onChange={(e) => update({ output_mode: e.target.value })}
                  >
                    <option value="json_schema">JSON Schema</option>
                    <option value="json_object">JSON object</option>
                  </select>
                </AIField>
              )}
            </AISection>
          );
        })}
      {surface === "speech" && (
        <AISection title={t("ai.policy")}>
          <p className="field-hint">{t("ai.policyHint")}</p>
          <AIField label={t("ai.context")}>
            <textarea
              rows={3}
              maxLength={4000}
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
          {(value.commands ?? []).map((cmd, index) => {
            function update(patch: Partial<typeof cmd>) {
              change({
                ...value,
                commands: value.commands?.map((v, i) =>
                  i === index ? { ...v, ...patch } : v,
                ),
              });
            }
            return (
              <FormSection key={index} title={"!" + cmd.trigger}>
                <AIField label={t("ai.trigger")}>
                  <input
                    value={cmd.trigger}
                    onChange={(e) =>
                      update({ trigger: e.target.value.replace(/^!/, "") })
                    }
                  />
                </AIField>
                <AIField label={t("ai.character")}>
                  <select
                    value={cmd.character_id}
                    onChange={(e) => update({ character_id: e.target.value })}
                  >
                    {value.characters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                </AIField>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={cmd.enabled}
                    onChange={(e) => update({ enabled: e.target.checked })}
                  />
                  {t("ai.enabled")}
                </label>
                <Button
                  type="button"
                  onClick={() =>
                    change({
                      ...value,
                      commands: value.commands?.filter((_, i) => i !== index),
                    })
                  }
                >
                  {t("ai.removeBinding")}
                </Button>
              </FormSection>
            );
          })}
          <Button
            type="button"
            disabled={!value.characters.length}
            onClick={() =>
              change({
                ...value,
                commands: [
                  ...(value.commands ?? []),
                  {
                    trigger: "",
                    enabled: false,
                    character_id: value.characters[0].id,
                  },
                ],
              })
            }
          >
            {t("ai.addBinding")}
          </Button>
        </AISection>
      )}
      {surface === "speech" && (
        <AISection title={t("ai.useSpeech")}>
          {value.characters.map((ch, index) => (
            <label key={ch.id} className="checkbox">
              <input
                type="checkbox"
                checked={!ch.speech_disabled}
                onChange={(e) =>
                  character(index, { speech_disabled: !e.target.checked })
                }
              />
              {ch.label}
            </label>
          ))}
        </AISection>
      )}
      {surface === "characters" && (
        <AISection title={t("ai.characters")}>
          <p className="field-hint">{t("ai.charactersHint")}</p>
          {errors["ai_messages.characters"] && (
            <p role="alert" className="field-error" data-ai-error tabIndex={-1}>
              {translateAIError(errors["ai_messages.characters"], t)}
            </p>
          )}
          {value.characters.map((ch, index) => (
            <FormSection key={index} title={ch.label || t("ai.character")}>
              <p>
                {(value.commands ?? [])
                  .filter((cmd) => cmd.character_id === ch.id)
                  .map((cmd) => "!" + cmd.trigger)
                  .join(", ")}
              </p>

              {(
                ["label", "description", "use_when", "voice_id"] as const
              ).map((key) => (
                <AIField key={key} label={t("ai." + key)}>
                  <input
                    type="text"
                    value={ch[key] ?? ""}
                    onChange={(e) =>
                      character(index, { [key]: e.target.value })
                    }
                  />
                </AIField>
              ))}
              <AIField label={t("ai.delivery")}>
                <select
                  value={ch.default_delivery}
                  onChange={(e) =>
                    character(index, { default_delivery: e.target.value })
                  }
                >
                  {deliveries.map((d) => (
                    <option key={d} value={d}>
                      {t("ai.delivery." + d)}
                    </option>
                  ))}
                </select>
              </AIField>
              {ch.images.map((im, i) => (
                <div key={i} className="ai-image-binding">
                  <AIField
                    label={
                      i === 0 ? t("ai.defaultImage") : t("ai.variantImage")
                    }
                  >
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        runUpload(async () => {
                          const asset = await uploadAsset(
                            file,
                            "alert_image",
                            t,
                          );
                          character(index, {
                            images: ch.images.map((image, n) =>
                              n === i
                                ? { ...image, asset, command_id: "" }
                                : image,
                            ),
                          });
                        });
                      }}
                    />
                  </AIField>
                  {im.asset && (
                    <img
                      width="80"
                      alt={im.description}
                      src={"/overlay/assets/" + encodeURIComponent(im.asset)}
                    />
                  )}
                  <AIField label={t("ai.imageID")}>
                    <input
                      type="text"
                      value={im.id}
                      onChange={(e) =>
                        character(index, {
                          images: ch.images.map((v, n) =>
                            n === i ? { ...v, id: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  </AIField>
                  <AIField label={t("ai.commandImage")}>
                    <select
                      value={im.command_id}
                      onChange={(e) =>
                        character(index, {
                          images: ch.images.map((v, n) =>
                            n === i
                              ? { ...v, asset: "", command_id: e.target.value }
                              : v,
                          ),
                        })
                      }
                    >
                      <option value="">{t("ai.selectImage")}</option>
                      {eligible.map((cmd) => (
                        <option key={cmd.id} value={cmd.id}>
                          !{cmd.trigger}
                        </option>
                      ))}
                    </select>
                  </AIField>
                  <AIField label={t("ai.situation")}>
                    <input
                      type="text"
                      value={im.description}
                      onChange={(e) =>
                        character(index, {
                          images: ch.images.map((v, n) =>
                            n === i ? { ...v, description: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  </AIField>
                  <Button
                    type="button"
                    onClick={() =>
                      character(index, {
                        images: ch.images.filter((_, n) => n !== i),
                      })
                    }
                  >
                    {t("ai.removeImage")}
                  </Button>
                </div>
              ))}
              <div className="ai-actions">
                <Button
                  type="button"
                  disabled={ch.images.length >= 50}
                  onClick={() =>
                    character(index, {
                      images: [
                        ...ch.images,
                        {
                          id: crypto.randomUUID(),
                          command_id: "",
                          description: "",
                        },
                      ],
                    })
                  }
                >
                  {t("ai.addImage")}
                </Button>
                <Button
                  type="button"
                  disabled={value.commands?.some(
                    (cmd) => cmd.character_id === ch.id,
                  )}
                  title={
                    value.commands?.some((cmd) => cmd.character_id === ch.id)
                      ? t("ai.unlinkFirst")
                      : undefined
                  }
                  onClick={() =>
                    change({
                      ...value,
                      characters: value.characters.filter(
                        (_, i) => i !== index,
                      ),
                    })
                  }
                >
                  {t("ai.removeCharacter")}
                </Button>
              </div>
            </FormSection>
          ))}
          <Button
            type="button"
            disabled={value.characters.length >= 32}
            onClick={() =>
              change({
                ...value,
                characters: [
                  ...value.characters,
                  {
                    id: crypto.randomUUID(),
                    label: "",
                    description: "",
                    voice_id: "",
                    default_delivery: "neutral",
                    images: [],
                  },
                ],
              })
            }
          >
            {t("ai.addCharacter")}
          </Button>
        </AISection>
      )}
      {surface === "speech" && (
        <AISection title={t("ai.limits")}>
          <p className="field-hint">{t("ai.budgetHint")}</p>
          {Object.entries(value.limits).map(([key, n]) => (
            <AIField
              key={key}
              label={t("ai.limit." + key)}
              error={errors["ai_messages.limits." + key]}
            >
              <input
                type="number"
                min={
                  key.includes("cooldown") || key.includes("interval") ? 0 : 1
                }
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
      <Dialog
        id={id}
        open={help}
        onClose={() => setHelp(false)}
        title={t("ai.keyHelp")}
        actions={
          <Button type="button" onClick={() => setHelp(false)}>
            {t("ai.close")}
          </Button>
        }
      >
        <p>{t("ai.keyHelpText")}</p>
      </Dialog>
    </>
  );
}
