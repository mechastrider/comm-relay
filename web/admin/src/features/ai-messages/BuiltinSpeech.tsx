import { Link } from "react-router";
import { useLocale } from "../../app/locale";
import { AIMessages } from "./AIMessages";

export function BuiltinSpeech({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { t } = useLocale();
  return (
    <aside id="commands-editor" className="audience-catalog-editor" aria-labelledby="commands-editor-heading">
      <header className="audience-catalog-editor__header">
        <h2 id="commands-editor-heading" className="audience-catalog-editor__title">
          {t("commands.editorHeading")}
        </h2>
        <div className="audience-catalog-editor__actions">
          <Link className="btn-physical btn-small" to="/settings/providers">{t("characters.providers")}</Link>
        </div>
      </header>
      <div className="audience-catalog-editor__body">
        <AIMessages surface="speech" onDirtyChange={onDirtyChange} />
      </div>
    </aside>
  );
}
