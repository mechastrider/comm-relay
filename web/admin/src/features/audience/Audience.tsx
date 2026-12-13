import { Outlet, useLocation, useNavigate } from "react-router";
import { useLocale } from "../../app/locale";
import { Tabs } from "../../components/Tabs";
export function Audience({ awards = false }: { awards?: boolean }) {
  const sections = awards
    ? ["awards", "history"]
    : ["viewers", "progression", "archive"];
  const workspace = awards ? "awards" : "audience";
  const { t } = useLocale();
  const location = useLocation(),
    navigate = useNavigate();
  const selected =
    sections.find((section) => section === location.pathname.split("/")[2]) ??
    sections[0];
  return (
    <section
      id={"workspace-" + workspace}
      className="workspace workspace--active"
      data-workspace={workspace}
      aria-labelledby="workspace-audience-heading"
    >
      <div className="audience-workspace">
        <header className="audience-toolbar audience-toolbar--primary">
          <h1
            id="workspace-audience-heading"
            className="workspace-heading"
            tabIndex={-1}
          >
            {t("nav." + workspace)}
          </h1>
          <Tabs
            items={sections.map((id) => ({
              id,
              label: t("audience.tab" + id[0].toUpperCase() + id.slice(1)),
            }))}
            selected={selected}
            onSelect={(next) => {
              void navigate(
                "/" + workspace + (next === sections[0] ? "" : "/" + next),
              );
            }}
            label={t("nav." + workspace)}
            idPrefix="audience"
            className="audience-tabs console-tabs"
          />
        </header>
        <div
          id={`audience-${selected}-panel`}
          className={
            "audience-panel " +
            (["awards"].includes(selected)
              ? "audience-catalog-panel"
              : "audience-" + selected + "-panel")
          }
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={`audience-${selected}-tab`}
        >
          <Outlet />
        </div>
      </div>
    </section>
  );
}
