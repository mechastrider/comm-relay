import { lazy, useState } from "react";
import {
  Navigate,
  useBlocker,
  useNavigate,
  useParams,
} from "react-router";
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

const sections = ["characters", "dictionaries", "reactions", "queue", "settings"] as const;
type Section = (typeof sections)[number];

function InteractiveEditor({
  surface,
}: {
  surface: Section;
}) {
  const { t } = useLocale();
  const [dirty, setDirty] = useState(false);
  const blocker = useBlocker(dirty);
  return (
    <>
      {surface === "dictionaries" ? <Dictionaries onDirtyChange={setDirty}/> : surface === "characters" ? (
        <Characters onDirtyChange={setDirty} />
      ) : surface === "reactions" ? (
        <Reactions onDirtyChange={setDirty} />
      ) : (
        <AIMessages
          surface={surface === "settings" ? "speech" : "queue"}
          onDirtyChange={setDirty}
        />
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
  const { section, mode } = useParams();
  if (section === "speech")
    return <Navigate to="/interactive/settings" replace />;
  if (section === "commands")
    return (
      <Navigate
        to={
          mode === "direct"
            ? "/interactive/characters"
            : "/interactive/reactions/actions"
        }
        replace
      />
    );
  const selected = sections.find((item) => item === section) ?? "characters";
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
          {selected === "reactions" ? (
            <>
              <Tabs
                items={[
                  { id: "host", label: t("host.reaction") },
                  { id: "actions", label: t("host.viewerActions") },
                ]}
                selected={mode === "actions" ? "actions" : "host"}
                onSelect={(id) =>
                  void navigate(
                    id === "actions"
                      ? "/interactive/reactions/actions"
                      : "/interactive/reactions",
                  )
                }
                label={t("interactive.reactions")}
                idPrefix="reaction-group"
                className="dialog-tabs settings-platform-tabs"
              />
              <div role="tabpanel" className="audience-panel" id={`reaction-group-${mode==="actions"?"actions":"host"}-panel`} aria-labelledby={`reaction-group-${mode==="actions"?"actions":"host"}-tab`}>
                {mode==="actions"?<Catalog kind="commands"/>:<InteractiveEditor surface="reactions"/>}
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
