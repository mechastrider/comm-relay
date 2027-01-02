import { describeReason } from "./errors";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ApiError, post } from "../../services/api";
import { AIField } from "./AIFields";
import type { AIJob, KeywordRule } from "./types";

export type CharacterPreviewResult = {
  prepared: NonNullable<AIJob["prepared"]> & { input_decision: string; reason: string; reason_code?: string; rule_id?:string };
  presentation: { image_asset: string; layout: string; image_fit: string; image_size_pct: number; sound_volume: number };
  duration_seconds: number;
  audio?: string;
  audio_mime?: string;
};

export function CharacterPreview({ characterID, limit, images, onAllowed, greeting, keyword, sampleText }: { keyword?:KeywordRule[]; sampleText?:string; greeting?: {event:string;instruction:string;use_history:boolean}; images?: {id:string;description:string}[]; characterID: string; limit: number; onAllowed?: (result: CharacterPreviewResult, text: string) => void }) {
  const { t } = useLocale();
  const [enteredText, setText] = useState("");
  const text=sampleText ?? enteredText;
  const [sample,setSample]=useState("first");
  const previewID = keyword ? "keyword-preview" : greeting ? "greeting-preview-"+greeting.event : "character-preview";
  const [kind,setKind]=useState("character_reply");
  const [image,setImage]=useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CharacterPreviewResult | null>(null);
  const [error, setError] = useState("");
  const [audioURL, setAudioURL] = useState("");
  const controller = useRef<AbortController | null>(null);
  const blobURL = useRef("");
  useEffect(() => () => {
    controller.current?.abort();
    if (blobURL.current) URL.revokeObjectURL(blobURL.current);
  }, []);
  async function preview() {
    if (controller.current) return;
    const current = new AbortController();
    controller.current = current;
    setConfirm(false); setBusy(true); setError(""); setResult(null); setAudioURL("");
    if (blobURL.current) URL.revokeObjectURL(blobURL.current);
    blobURL.current = "";
    try {
      const next = await post<CharacterPreviewResult>("/api/ai-messages/preview", keyword ? {rules:keyword,text} : greeting ? {greeting:{sample,instruction:greeting.instruction,use_history:greeting.use_history}} : { ...(kind==="speech"?{kind}:{}), ...(image?{image_id:image}:{}), character_id: characterID, text: text.trim() }, current.signal);
      if (current.signal.aborted) return;
      if (onAllowed && next.prepared.input_decision === "allow") {
        onAllowed(next, text.trim());
        return;
      }
      if (next.audio) {
        const bytes = Uint8Array.from(atob(next.audio), (c) => c.charCodeAt(0));
        // Local audio playback only; this URL is revoked on replacement/unmount and never downloaded.
        // eslint-disable-next-line no-restricted-syntax
        blobURL.current = URL.createObjectURL(new Blob([bytes], { type: next.audio_mime || "audio/mpeg" }));
        setAudioURL(blobURL.current);
      }
      setResult(next);
    } catch (cause) {
      if (current.signal.aborted) return;
      if (cause instanceof ApiError && cause.status === 503 && cause.code === "provider_paused") {
        setError("characters.previewPaused");
      } else {
        setError(cause instanceof ApiError && cause.status === 409 ? "characters.previewBusy" : "characters.previewFailed");
      }
    } finally {
      if (controller.current === current) { controller.current = null; setBusy(false); }
    }
  }
  return <section className="panel character-preview" aria-labelledby={previewID+"-title"}>
    <div className="panel__header"><h3 id={previewID+"-title"}>{t(greeting?"host.previewScenario":"characters.try")}</h3></div>
    <div className="form">
      <p className="field-hint">{t("characters.localHint")}</p>
      {!onAllowed && !keyword && !greeting && <AIField label={t("ai.kind")}><select value={kind} disabled={busy} onChange={e=>setKind(e.target.value)}><option value="character_reply">{t("host.ask")}</option><option value="speech">{t("host.speak")}</option></select></AIField>}
      {images && <AIField label={t("characters.images")}><select value={image} disabled={busy} onChange={e=>setImage(e.target.value)}><option value="">{t("host.auto")}</option>{images.map(im=><option key={im.id} value={im.id}>{im.description || im.id}</option>)}</select></AIField>}
      {greeting ? <AIField label={t("host.previewScenario")}><select value={sample} disabled={busy} onChange={e=>setSample(e.target.value)}>{["first","regular","return"].map(id=><option key={id} value={id}>{t("host.sample."+id)}</option>)}</select></AIField> : !keyword && <AIField label={t(kind==="speech"?"host.speak":"characters.address")}><textarea value={text} disabled={busy} onChange={(event) => setText(event.target.value)} rows={2} /></AIField>}
      {[...text.trim()].length > limit && <p className="field-error" role="alert">{t("characters.tooLong")} {limit}</p>}
      <div className="ai-actions">
        <Button type="button" variant="primary" disabled={busy || !(greeting ? greeting.instruction.trim() : text.trim()) || [...text.trim()].length > limit} onClick={() => setConfirm(true)}>{t(busy ? "characters.preparing" : "characters.testReply")}</Button>
        {busy && <Button type="button" onClick={() => controller.current?.abort()}>{t("characters.cancel")}</Button>}
      </div>
      {error && <p className="field-error" role="alert">{t(error)} {error === "characters.previewPaused"
        ? <Link to="/interactive/queue">{t("interactive.queue")}</Link>
        : <Link to="/settings/providers">{t("characters.providers")}</Link>}</p>}
      {result && <div className="character-preview-result" role="status">
        <p>{t("characters.decision." + result.prepared.input_decision)} {keyword?.find(rule => rule.id === result.prepared.rule_id)?.name}</p>
        {result.prepared.display_text && <blockquote>{result.prepared.display_text}</blockquote>}
        {result.prepared.reason && <p>{describeReason(result.prepared, t)}</p>}
        {result.presentation.image_asset && <img className="ai-preview" alt={t("characters.selectedImage")} src={"/overlay/assets/" + encodeURIComponent(result.presentation.image_asset)} />}
        {audioURL && <audio controls src={audioURL} aria-label={t("characters.listen")} onError={() => setError("characters.playbackFailed")} />}
      </div>}
    </div>
    <Dialog id={greeting || keyword ? previewID+"-confirm" : "character-paid-preview"} open={confirm} title={t("characters.testReply")} onClose={() => setConfirm(false)} actions={<><Button type="button" onClick={() => setConfirm(false)}>{t("characters.cancel")}</Button><Button type="button" variant="primary" onClick={() => void preview()}>{t("ai.testConfirm")}</Button></>}><p>{t(keyword ? "keywords.paidHint" : "characters.paidHint")}</p></Dialog>
  </section>;
}
