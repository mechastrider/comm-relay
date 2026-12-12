import { lazy, useState } from "react";
import { useBlocker, useNavigate, useParams } from "react-router";
import { useLocale } from "../../app/locale";
import { Tabs } from "../../components/Tabs";
import { Dialog } from "../../components/Dialog";
import { Button } from "../../components/Button";
const Catalog = lazy(() =>
  import("../catalog/Catalog").then((module) => ({ default: module.Catalog })),
);
import { AIMessages } from "./AIMessages";
import { Dictionaries } from "./Dictionaries";
import { Characters } from "./Characters";

import { Reactions } from "./Reactions";

const sections = [
  "commands",
  "reactions",
  "characters",
  "dictionaries",
  "history",
] as const;
type Section = (typeof sections)[number];

function InteractiveEditor({ surface }: { surface: Section }) {
  const { t } = useLocale();
  const [dirty, setDirty] = useState(false);
  const blocker = useBlocker(dirty);
  return (
    <>
      {surface === "characters" ? (
        <Characters onDirtyChange={setDirty} />
      ) : (
        <Reactions onDirtyChange={setDirty} />
      )}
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
  const { section } = useParams();
  const selected = sections.find((item) => item === section) ?? "commands";
  return (
    <section id="workspace-interactive" className="workspace workspace--active">
      <div className="audience-workspace interactive-workspace">
        <header className="audience-toolbar audience-toolbar--primary">
          <h1 className="workspace-heading" tabIndex={-1}>
            {t("nav.interactive")}
          </h1>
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
            <Catalog kind="commands" />
          ) : selected === "dictionaries" ? (
            <Dictionaries />
          ) : selected === "history" ? (
            <AIMessages
              surface="queue"
              queueView="recent"
              onDirtyChange={ignoreDirty}
            />
          ) : (
            <InteractiveEditor key={selected} surface={selected} />
          )}
        </div>
      </div>
    </section>
  );
}

function ignoreDirty() {
  /* No editable configuration on this surface. */
}
