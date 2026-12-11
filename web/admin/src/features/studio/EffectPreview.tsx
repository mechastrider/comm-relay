import { useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Field } from "../../components/Field";
import { screenEffects } from "../catalog/command-model";

const source = "/overlay/effects/";

export function EffectPlayer({ effect, duration }: { effect: string; duration: number }) {
  const { t } = useLocale();
  const [sample, setSample] = useState({ url: source + "?preview=1", revision: 0 });
  return (
    <>
      <iframe title={t("effects.preview")} className="screen-effect-preview"
        key={sample.revision} src={sample.url} />
      <Button type="button" disabled={duration < 1000 || duration > 120000}
        onClick={() => setSample({ url: source + "?preview=1&effect=" + effect + "&duration_ms=" + duration, revision: sample.revision + 1 })}>
        {t("effects.play")}
      </Button>
    </>
  );
}

export function StudioEffectPreview() {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [effect, setEffect] = useState("effect_snow");
  const [seconds, setSeconds] = useState("5");
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>{t("effects.preview")}</Button>
      <Dialog id="studio-effects-dialog" title={t("effects.preview")} open={open} onClose={() => setOpen(false)}
        actions={<Button type="button" onClick={() => setOpen(false)}>{t("dialog.close")}</Button>}>
        {open && <>
          <Field><label htmlFor="studio-effect">{t("effects.kind")}</label>
            <select id="studio-effect" value={effect} onChange={(event) => setEffect(event.target.value)}>
              {screenEffects.map(key => <option key={key} value={key}>{t("effects." + key)}</option>)}
            </select>
          </Field>
          <Field><label htmlFor="studio-effect-seconds">{t("effects.seconds")}</label>
            <input id="studio-effect-seconds" type="number" min="1" max="120" value={seconds}
              onChange={(event) => setSeconds(event.target.value)} />
          </Field>
          <EffectPlayer effect={effect} duration={Number(seconds) * 1000} />
          <Field><label htmlFor="effects-obs-url">{t("effects.source")}</label>
            <input type="text" id="effects-obs-url" readOnly value={new URL(source, location.origin).href}
              onFocus={(event) => event.target.select()} />
          </Field>
        </>}
      </Dialog>
    </>
  );
}
