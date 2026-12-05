import { useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { FormSection } from "../../components/Field";
import { uploadAsset } from "../../services/assets";
import { AIField, type ImageCommand } from "./AIFields";
import { deliveries, type AICharacter } from "./types";

export function CharacterEditor({ character: ch, change, commands, runUpload, hasError }: {
  character: AICharacter; change: (next: AICharacter) => void; commands: ImageCommand[];
  runUpload: (action: () => Promise<void>) => void; hasError: boolean;
}) {
  const { t } = useLocale();
  const [imagesOpen, setImagesOpen] = useState(ch.images.length === 0);
  const patch = (next: Partial<AICharacter>) => change({ ...ch, ...next });
  const eligible = commands.filter((cmd) => cmd.enabled && cmd.action === "alert" && cmd.image_asset);
  return <>
    <FormSection title={t("characters.basics")}>
      <AIField label={t("ai.label")}><input type="text" value={ch.label} onChange={(e) => patch({ label: e.target.value })} /></AIField>
      <AIField label={t("ai.description")}><textarea rows={3} value={ch.description} onChange={(e) => patch({ description: e.target.value })} /></AIField>
      <p className="field-hint">{t("ai.roleExample")}</p>
      <AIField label={t("ai.voice_id")}><input type="text" value={ch.voice_id} onChange={(e) => patch({ voice_id: e.target.value })} /></AIField>
      <p className="field-hint">{t("characters.voiceHint")}</p>
    </FormSection>
    <details className="character-disclosure" open={hasError || undefined}>
      <summary>{t("characters.behavior")}<span>{t("ai.delivery." + ch.default_delivery)}</span></summary>
      <div className="form">
        <label><input type="checkbox" checked={!ch.speech_disabled} onChange={e=>patch({speech_disabled:!e.target.checked})}/>{t("ai.useSpeech")}</label>
        <AIField label={t("ai.use_when")}><textarea rows={2} value={ch.use_when ?? ""} onChange={(e) => patch({ use_when: e.target.value })} /></AIField>
        <AIField label={t("ai.delivery")}><select value={ch.default_delivery} onChange={(e) => patch({ default_delivery: e.target.value })}>{deliveries.map((delivery) => <option key={delivery} value={delivery}>{t("ai.delivery." + delivery)}</option>)}</select></AIField>
      </div>
    </details>
    <details className="character-disclosure" open={hasError || imagesOpen} onToggle={(event) => setImagesOpen(event.currentTarget.open)}>
      <summary>{t("characters.images")}<span>{ch.images.length}</span></summary>
      <div className="form">
        {ch.images.map((im, i) => <div className="ai-image-binding" key={i}>
          <AIField label={t(i === 0 ? "ai.defaultImage" : "ai.variantImage")}><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
            const file = e.target.files?.[0]; if (!file) return;
            runUpload(async () => { const asset = await uploadAsset(file, "alert_image", t); patch({ images: ch.images.map((image, n) => n === i ? { ...image, asset, command_id: "" } : image) }); });
          }} /></AIField>
          {(im.asset || commands.find((cmd) => cmd.id === im.command_id)?.image_asset) && <img className="ai-preview" alt={im.description} src={"/overlay/assets/" + encodeURIComponent(im.asset || commands.find((cmd) => cmd.id === im.command_id)!.image_asset!)} />}
          <AIField label={t("host.emotionVoice")}><input value={im.voice_id ?? ""} onChange={e=>patch({images:ch.images.map((item,n)=>n===i?{...item,voice_id:e.target.value}:item)})}/></AIField>
          <AIField label={t("ai.delivery")}><select value={im.delivery ?? ""} onChange={e=>patch({images:ch.images.map((item,n)=>n===i?{...item,delivery:e.target.value}:item)})}><option value="">{t("host.inherit")}</option>{deliveries.map(d=><option key={d} value={d}>{t("ai.delivery."+d)}</option>)}</select></AIField>
          <AIField label={t("ai.situation")}><input type="text" value={im.description} onChange={(e) => patch({ images: ch.images.map((image, n) => n === i ? { ...image, description: e.target.value } : image) })} /></AIField>
          <details className="character-disclosure" open={hasError || undefined}><summary>{t("characters.imageSource")}</summary><div className="form"><AIField label={t("ai.commandImage")}><select value={im.command_id} onChange={(e) => patch({ images: ch.images.map((image, n) => n === i ? { ...image, asset: "", command_id: e.target.value } : image) })}><option value="">{t("ai.selectImage")}</option>{eligible.map((cmd) => <option key={cmd.id} value={cmd.id}>!{cmd.trigger}</option>)}</select></AIField><AIField label={t("ai.imageID")}><input type="text" value={im.id} onChange={(e) => patch({ images: ch.images.map((image, n) => n === i ? { ...image, id: e.target.value } : image) })} /></AIField></div></details>
          <div className="ai-actions">{i > 0 && <Button type="button" onClick={() => patch({ images: [im, ...ch.images.filter((_, n) => n !== i)] })}>{t("characters.makeDefault")}</Button>}<Button type="button" onClick={() => patch({ images: ch.images.filter((_, n) => n !== i) })}>{t("ai.removeImage")}</Button></div>
        </div>)}
        <Button type="button" disabled={ch.images.length >= 50} onClick={() => patch({ images: [...ch.images, { id: crypto.randomUUID(), command_id: "", description: "" }] })}>{t("ai.addImage")}</Button>
      </div>
    </details>
    <details className="character-disclosure"><summary>{t("characters.technical")}</summary><div className="form"><p>{t("characters.characterID")}: <code>{ch.id}</code></p></div></details>
  </>;
}
