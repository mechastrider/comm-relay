import { useLocale } from "../../app/locale";

export function MessageVisibilityFilter({ includeHidden, onChange }: {
  includeHidden: boolean;
  onChange: (include: boolean) => void;
}) {
  const { t } = useLocale();
  const label = t("chat.visibilityFilter");
  return (
    <label className="message-visibility" data-active={includeHidden} title={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18l-7 8v5l-4 2v-7z" /></svg>
      <select aria-label={label} value={includeHidden ? "all" : "ordinary"} onChange={event => onChange(event.target.value === "all")}>
        <optgroup label={label}>
          <option value="ordinary">{t("chat.ordinary")}</option>
          <option value="all">{t("chat.includingHidden")}</option>
        </optgroup>
      </select>
    </label>
  );
}
