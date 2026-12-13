import { useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { CustomizationContact } from "../CustomizationContact";

const themes = [
  ["default", "obs.themeDefault"],
  ["dashboard", "obs.themeTextOnly"],
  ["cockpit_popups", "obs.themeCockpitPopups"],
  ["g_rebels_popups", "obs.themeGRebels"],
  ["polar_night", "obs.themePolarNight"],
];
const archived = ["cockpit_panel", "obs.themeCockpitPanel"];

export function ThemePicker({ theme, busy, invalid, choose }: {
  theme: string;
  busy: boolean;
  invalid: boolean;
  choose: (theme: string) => void;
}) {
  const { t } = useLocale();
  const [contact, setContact] = useState(false);
  const choices = theme === archived[0] ? [archived, ...themes] : themes;
  return (
    <>
      <select id="overlay-theme" name="overlay_theme" className="visually-hidden"
        tabIndex={-1} aria-hidden="true" aria-invalid={invalid} value={theme}
        disabled={busy} onChange={(event) => choose(event.target.value)}>
        {choices.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
      </select>
      <div className="theme-picker">
        <div className="theme-picker__choices" id="overlay-theme-picker" role="radiogroup" aria-labelledby="overlay-theme-label">
          {choices.map(([id, label], index) => (
            <button key={id} type="button" className="theme-card" data-theme={id}
              role="radio" aria-checked={theme === id} tabIndex={theme === id ? 0 : -1}
              disabled={busy} onClick={() => choose(id)}
              onKeyDown={(event) => {
                const offsets: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
                const offset = offsets[event.key];
                if (!offset) return;
                event.preventDefault();
                const [next] = choices[(index + offset + choices.length) % choices.length];
                event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-theme="${next}"]`)?.focus();
                choose(next);
              }}>
              <span className="theme-card__thumb" aria-hidden="true" />
              <span className="theme-card__label">{t(label)}</span>
            </button>
          ))}
        </div>
        <button type="button" className="theme-card theme-card--contact" aria-haspopup="dialog" onClick={(event) => { event.currentTarget.focus(); setContact(true); }}>
          <span className="theme-card__plus" aria-hidden="true">＋</span>
          <span className="theme-card__label">{t("obs.customTheme")}</span>
          <small>{t("obs.customThemeHint")}</small>
        </button>
      </div>
      {contact && <Dialog id="custom-theme-dialog" open onClose={() => setContact(false)}
        title={t("obs.customThemeTitle")} actions={<Button onClick={() => setContact(false)}>{t("dialog.close")}</Button>}>
        <CustomizationContact />
      </Dialog>}
    </>
  );
}
