import { Link } from "react-router";
import { useLocale } from "../../app/locale";
import { AIMessages } from "./AIMessages";

export function BuiltinSpeech({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { t } = useLocale();
  return (
    <aside id="commands-editor" className="audience-catalog-editor" aria-labelledby="commands-editor-heading">
      <header className="audience-catalog-editor__header">
        <h2 id="commands-editor-heading" className="audience-catalog-editor__title">
          !m &lt;{t("ai.textArgument")}&gt; · {t("ai.builtin")}
        </h2>
      </header>
      <div className="audience-catalog-editor__body">
        <p className="field-hint"><Link to="/settings/providers">{t("settings.section.providers")}</Link></p>
        <AIMessages surface="speech" onDirtyChange={onDirtyChange} />
      </div>
    </aside>
  );
}
