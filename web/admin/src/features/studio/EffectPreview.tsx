import { useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { copyText } from "./preferences";
import { Field } from "../../components/Field";
import { screenEffects } from "../catalog/command-model";

const source = "/overlay/effects/";

export function useEffectSample() {
  const [sample, setSample] = useState({ url: source + "?preview=1", revision: 0 });
  function play(effect: string, duration: number) {
    const query = new URLSearchParams({ preview: "1", effect, duration_ms: String(duration) });
    setSample(previous => ({ url: source + "?" + query, revision: previous.revision + 1 }));
  }
  function clear() {
    setSample({ url: source + "?preview=1", revision: 0 });
  }
  return { sample, play, clear };
}

export function SampleFrame({ sample }: { sample: ReturnType<typeof useEffectSample>["sample"] }) {
  const { t } = useLocale();
  return <iframe title={t("effects.preview")} className="screen-effect-preview"
    key={sample.revision} src={sample.url} />;
}

export function EffectPlayer({ effect, duration }: { effect: string; duration: number }) {
  const { t } = useLocale();
  const { sample, play } = useEffectSample();
  return <>
    <SampleFrame sample={sample} />
    <Button type="button" disabled={duration < 1000 || duration > 120000}
      onClick={() => play(effect, duration)}>{t("effects.play")}</Button>
  </>;
}

export function EffectInspector({ play }: { play: (effect: string, duration: number) => void }) {
  const { t } = useLocale();
  const [effect, setEffect] = useState("effect_snow");
  const [seconds, setSeconds] = useState("5");
  const [copyStatus, setCopyStatus] = useState("");
  const duration = Number(seconds) * 1000;
  const url = new URL(source, location.origin).href;
  return (
    <section className="panel overlay-appearance-panel">
      <div className="panel__body form form--compact">
          <Field><label htmlFor="studio-effect">{t("effects.kind")}</label>
            <select id="studio-effect" value={effect} onChange={(event) => setEffect(event.target.value)}>
              {screenEffects.map(key => <option key={key} value={key}>{t("effects." + key)}</option>)}
            </select>
          </Field>
          <Field><label htmlFor="studio-effect-seconds">{t("effects.seconds")}</label>
            <input id="studio-effect-seconds" type="number" min="1" max="120" value={seconds}
              onChange={(event) => setSeconds(event.target.value)} />
          </Field>
          <Button type="button" disabled={!Number.isInteger(duration) || duration < 1000 || duration > 120000}
            onClick={() => play(effect, duration)}>{t("effects.play")}</Button>
          <Field><label htmlFor="effects-obs-url">{t("effects.source")}</label>
            <input type="text" id="effects-obs-url" readOnly value={url}
              onFocus={(event) => event.target.select()} />
          </Field>
          <Button type="button" onClick={async () => {
            const copied = await copyText(url, document.querySelector<HTMLInputElement>("#effects-obs-url"));
            setCopyStatus(t(copied ? "obs.copyCopied" : "obs.copyManual"));
          }}>{t("studio.copyObsLink")}</Button>
          {copyStatus && <span role="status">{copyStatus}</span>}
      </div>
    </section>
  );
}
