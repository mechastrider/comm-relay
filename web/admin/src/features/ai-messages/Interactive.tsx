import { lazy } from "react";
import { useNavigate, useParams } from "react-router";
import { useLocale } from "../../app/locale";
import { Tabs } from "../../components/Tabs";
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
          ) : selected === "characters" ? (
            <Characters />
          ) : (
            <Reactions />
          )}
        </div>
      </div>
    </section>
  );
}

function ignoreDirty() {
  /* No editable configuration on this surface. */
}
