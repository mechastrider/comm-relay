import { useEffect, useRef, useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import { screenEffects } from "../catalog/command-model";

const source = "/overlay/effects/";

type AudioStatus = "" | "playing" | "muted" | "blocked";

export function useEffectSample() {
  const audio = useRef<AudioContext | null>(null);
  const [status, setStatus] = useState<AudioStatus>("");
  useEffect(() => () => { void audio.current?.close(); }, []);
  function loaded(frame: HTMLIFrameElement) {
    const target = frame.contentWindow;
    if (!target || !frame.src.includes("studio=1")) return;
    const context = audio.current;
    const report = (state: AudioStatus) => {
      if (frame.isConnected && context === audio.current) setStatus(state);
    };
    target.dispatchEvent(new CustomEvent("studio-play-effect", {detail: {context, report}}));
  }
  function stop() {
    void audio.current?.close();
    audio.current = null;
    setStatus("");
  }
  const [sample, setSample] = useState({ url: source + "?preview=1", revision: 0 });
  function play(effect: string, duration: number, density: number, volume = 70) {
    stop();
    if (effect !== "effect_snow" && volume > 0) {
      try {
        audio.current = new AudioContext();
        void audio.current.resume().catch(() => {});
      } catch {
        setStatus("blocked");
      }
    }
    const query = new URLSearchParams({ preview: "1", studio: "1", effect, [effect + "_volume"]: String(volume), duration_ms: String(duration), effect_density_pct: String(density) });
    setSample(previous => ({ url: source + "?" + query, revision: previous.revision + 1 }));
  }
  function clear() {
    stop();
    setSample({ url: source + "?preview=1", revision: 0 });
  }
  return { sample: {...sample, loaded}, status, play, clear };
}

export function SampleFrame({ sample }: { sample: ReturnType<typeof useEffectSample>["sample"] }) {
  const { t } = useLocale();
  return <iframe title={t("effects.preview")} className="screen-effect-preview"
    key={sample.revision} src={sample.url} onLoad={event => sample.loaded(event.currentTarget)} />;
}

// Anchor the native one-second step to the current millisecond fraction.
// This also keeps typed and previously saved fractional durations valid.
export function effectDurationStepBase(seconds: number) {
  return 1 + (Math.max(0, Math.round(seconds * 1000)) % 1000) / 1000;
}

export function EffectDensity({ id, value, change, disabled }: {
  id: string; value: number; change: (value: number) => void; disabled?: boolean;
}) {
  const { t } = useLocale();
  return <Field>
    <label htmlFor={id}>{t("effects.density")} · {value}%</label>
    <input id={id} type="range" min="10" max="300" step="1" value={value}
      aria-valuetext={value + "%"} disabled={disabled}
      onChange={event => change(event.target.valueAsNumber)} />
  </Field>;
}

export function EffectPlayer({ effect, duration, density }: { effect: string; duration: number; density: number }) {
  const { t } = useLocale();
  const { sample, play, status } = useEffectSample();
  return <>
    <SampleFrame sample={sample} />
    <Button type="button" disabled={duration < 1000 || duration > 120000}
      onClick={() => play(effect, duration, density)}>{t("effects.play")}</Button>
    <AudioFeedback status={status} />
  </>;
}

function AudioFeedback({status}: {status: AudioStatus}) {
  const { t } = useLocale();
  return status && <p className={status === "blocked" ? "field-error" : "field-hint"} role="status">
    {t("effects.audio." + status)}
  </p>;
}

export function EffectInspector({ status, volume, setVolume, effect, seconds, density, setDensity, setEffect, setSeconds, play, canPlay }: {
  status: AudioStatus;
  effect: string;
  volume: number; setVolume: (value: number) => void;
  seconds: string;
  density: number;
  setDensity: (value: number) => void;
  setEffect: (value: string) => void;
  setSeconds: (value: string) => void;
  play: () => void;
  canPlay: boolean;
}) {
  const { t } = useLocale();
  return (
    <div className="overlay-settings-column studio-inspector">
      <section className="panel overlay-appearance-panel">
        <div className="panel__body studio-inspector__body">
          <div className="studio-inspector-essential form form--compact">
            <Field>
              <label htmlFor="studio-effect">{t("effects.kind")}</label>
              <select id="studio-effect" value={effect} onChange={(event) => setEffect(event.target.value)}>
                {screenEffects.map(key => <option key={key} value={key}>{t("effects." + key)}</option>)}
              </select>
            </Field>
            <Field>
              <label htmlFor="studio-effect-seconds">{t("effects.seconds")}</label>
              <input id="studio-effect-seconds" type="number" min={effectDurationStepBase(Number(seconds))} max="120" step="1" value={seconds}
                onChange={(event) => setSeconds(event.target.value)} />
            </Field>
            <EffectDensity id="studio-effect-density" value={density} change={setDensity} />
            {effect !== "effect_snow" && <Field>
              <label htmlFor="studio-effect-volume">{t("effects.volume")} · {volume}%</label>
              <input id="studio-effect-volume" type="range" min="0" max="100" value={volume}
                onChange={event => setVolume(event.target.valueAsNumber)} />
            </Field>}
            <Button type="button" disabled={!canPlay} onClick={play}>{t("effects.play")}</Button>
            <AudioFeedback status={status} />
          </div>
        </div>
      </section>
    </div>
  );
}
