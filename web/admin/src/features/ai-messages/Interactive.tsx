import { useState } from "react";
import { useBlocker, useNavigate, useParams } from "react-router";
import { useLocale } from "../../app/locale";
import { Tabs } from "../../components/Tabs";
import { Dialog } from "../../components/Dialog";
import { Button } from "../../components/Button";
import { Catalog } from "../catalog/Catalog";
import { AIMessages } from "./AIMessages";
import { Characters } from "./Characters";

const sections = ["queue", "speech", "characters", "commands"] as const;
type Section = (typeof sections)[number];

function InteractiveEditor({ surface }: { surface: Section }) {
  const { t } = useLocale();
  const [dirty, setDirty] = useState(false);
  const blocker = useBlocker(dirty);
  return (
    <>
      {surface === "characters" ? <Characters onDirtyChange={setDirty} /> : <AIMessages surface={surface} onDirtyChange={setDirty} />}
      <Dialog
        id="discard-changes-dialog"
        open={blocker.state === "blocked"}
        title={t("dialog.discardUnsavedTitle")}
        onClose={() => blocker.reset?.()}
        actions={
          <>
            <Button
              id="discard-changes-cancel"
              onClick={() => blocker.reset?.()}
            >
              {t("dialog.keepEditing")}
            </Button>
            <Button
              id="discard-changes-confirm"
              variant="danger"
              onClick={() => blocker.proceed?.()}
            >
              {t("dialog.discardChanges")}
            </Button>
          </>
        }
      >
        <p>{t("settings.discardConfirm")}</p>
      </Dialog>
    </>
  );
}

export function Interactive() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const { section, mode } = useParams();
  const selected = sections.find((item) => item === section) ?? "queue";
  const commandMode = mode === "direct" ? "direct" : "prepared";
  return (
    <section id="workspace-interactive" className="workspace workspace--active">
      <div className="audience-workspace interactive-workspace">
        <header className="audience-toolbar audience-toolbar--primary">
          <h1 className="workspace-heading">{t("nav.interactive")}</h1>
          <Tabs
            items={sections.map((id) => ({
              id,
              label: t("interactive." + id),
            }))}
            selected={selected}
            onSelect={(id) => void navigate("/interactive/" + id)}
            label={t("nav.interactive")}
            idPrefix="interactive"
            className="audience-tabs console-tabs"
          />
        </header>
        <div
          className="audience-panel"
          id={`interactive-${selected}-panel`}
          role="tabpanel"
          aria-labelledby={`interactive-${selected}-tab`}
        >
          {selected === "commands" ? (
            <>
              <Tabs
                items={[
                  { id: "prepared", label: t("ai.preparedCommands") },
                  { id: "direct", label: t("ai.direct") },
                ]}
                selected={commandMode}
                onSelect={(id) => void navigate(id === "direct" ? "/interactive/commands/direct" : "/interactive/commands")}
                label={t("interactive.commands")}
                idPrefix="command-mode"
                className="dialog-tabs settings-platform-tabs"
              />
              <div className="audience-panel" role="tabpanel" id={`command-mode-${commandMode}-panel`} aria-labelledby={`command-mode-${commandMode}-tab`}>
                {commandMode === "prepared" ? <Catalog kind="commands" /> : <InteractiveEditor surface="commands" />}
              </div>
            </>
          ) : (
            <InteractiveEditor key={selected} surface={selected} />
          )}
        </div>
      </div>
    </section>
  );
}
