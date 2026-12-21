import { type ReactNode } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { FormSection } from "../../components/Field";
import { uploadAsset } from "../../services/assets";
import { AIField, type ImageCommand } from "./AIFields";
import { deliveries, type AICharacter } from "./types";

export function CharacterEditor({
  character: ch,
  change,
  commands,
  runUpload,
  section,
  children,
}: {
  character: AICharacter;
  change: (next: AICharacter) => void;
  commands: ImageCommand[];
  runUpload: (action: () => Promise<void>) => void;
  section: string;
  children: ReactNode;
}) {
  const { t } = useLocale();
  const patch = (next: Partial<AICharacter>) => change({ ...ch, ...next });
  const ext = ch.external ?? {enabled:false,voice_names:"",relationship:""};
  return (
    <>
      {section === "basics" && (
        <>
          <FormSection title={t("characters.basics")}>
            <AIField label={t("ai.label")}>
              <input
                type="text"
                value={ch.label}
                onChange={(e) => patch({ label: e.target.value })}
              />
            </AIField>
            {children}
          </FormSection>
          <FormSection title={t("external.title")}>
            <label className="checkbox"><input type="checkbox" checked={ext.enabled} onChange={ev=>patch({external:{...ext,enabled:ev.target.checked}})}/><span>{t("external.allow")}</span></label>
            <AIField label={t("external.names")}><input type="text" required={ext.enabled} maxLength={500} value={ext.voice_names} onChange={ev=>patch({external:{...ext,voice_names:ev.target.value}})}/></AIField>
            <AIField label={t("external.relationship")}><textarea rows={2} maxLength={2000} value={ext.relationship} onChange={ev=>patch({external:{...ext,relationship:ev.target.value}})}/></AIField>
          </FormSection>
        </>
      )}
      {section === "personality" && (
        <FormSection title={t("characters.personality")}>
          <AIField label={t("ai.description")}>
            <textarea
              rows={3}
              value={ch.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </AIField>
          <p className="field-hint">{t("ai.roleExample")}</p>
          <AIField label={t("ai.use_when")}>
            <textarea
              rows={2}
              value={ch.use_when ?? ""}
              onChange={(e) => patch({ use_when: e.target.value })}
            />
          </AIField>
        </FormSection>
      )}
      {section === "voice" && (
        <FormSection title={t("characters.voice")}>
          <AIField label={t("ai.voice_id")}>
            <input
              type="text"
              value={ch.voice_id}
              onChange={(e) => patch({ voice_id: e.target.value })}
            />
          </AIField>
          <p className="field-hint">{t("characters.voiceHint")}</p>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={!ch.speech_disabled}
              onChange={(e) => patch({ speech_disabled: !e.target.checked })}
            />
            <span>{t("ai.useSpeech")}</span>
          </label>
          <AIField label={t("ai.delivery")}>
            <select
              value={ch.default_delivery}
              onChange={(e) => patch({ default_delivery: e.target.value })}
            >
              {deliveries.map((delivery) => (
                <option key={delivery} value={delivery}>
                  {t("ai.delivery." + delivery)}
                </option>
              ))}
            </select>
          </AIField>
        </FormSection>
      )}
      {section === "images" && (
        <FormSection title={t("characters.images")}>
          <div className="form">
            {ch.images.map((im, i) => (
              <div className="ai-image-binding" key={i}>
                <AIField
                  label={t(i === 0 ? "ai.defaultImage" : "ai.variantImage")}
                >
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      runUpload(async () => {
                        const asset = await uploadAsset(file, "alert_image", t);
                        patch({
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
                {(im.asset ||
                  commands.find((cmd) => cmd.id === im.command_id)
                    ?.image_asset) && (
                  <img
                    className="ai-preview"
                    alt={im.description}
                    src={
                      "/overlay/assets/" +
                      encodeURIComponent(
                        im.asset ||
                          commands.find((cmd) => cmd.id === im.command_id)!
                            .image_asset!,
                      )
                    }
                  />
                )}
                <AIField label={t("host.emotionVoice")}>
                  <input
                    type="text"
                    value={im.voice_id ?? ""}
                    onChange={(e) =>
                      patch({
                        images: ch.images.map((item, n) =>
                          n === i
                            ? { ...item, voice_id: e.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                </AIField>
                <AIField label={t("ai.delivery")}>
                  <select
                    value={im.delivery ?? ""}
                    onChange={(e) =>
                      patch({
                        images: ch.images.map((item, n) =>
                          n === i
                            ? { ...item, delivery: e.target.value }
                            : item,
                        ),
                      })
                    }
                  >
                    <option value="">{t("host.inherit")}</option>
                    {deliveries.map((d) => (
                      <option key={d} value={d}>
                        {t("ai.delivery." + d)}
                      </option>
                    ))}
                  </select>
                </AIField>
                <AIField label={t("ai.situation")}>
                  <input
                    type="text"
                    value={im.description}
                    onChange={(e) =>
                      patch({
                        images: ch.images.map((image, n) =>
                          n === i
                            ? { ...image, description: e.target.value }
                            : image,
                        ),
                      })
                    }
                  />
                </AIField>
                <div className="ai-actions">
                  {i > 0 && (
                    <Button
                      type="button"
                      onClick={() =>
                        patch({
                          images: [im, ...ch.images.filter((_, n) => n !== i)],
                        })
                      }
                    >
                      {t("characters.makeDefault")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    onClick={() =>
                      patch({ images: ch.images.filter((_, n) => n !== i) })
                    }
                  >
                    {t("ai.removeImage")}
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              disabled={ch.images.length >= 50}
              onClick={() =>
                patch({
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
          </div>
        </FormSection>
      )}
    </>
  );
}
