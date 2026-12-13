import { AIMessages } from "../ai-messages/AIMessages";
import { Button } from "../../components/Button";
import { useReportSaveStatus } from "../../app/save-status";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useRuntime } from "../../app/runtime";
import { useLocale } from "../../app/locale";
import { SplitPane } from "../../components/SplitPane";
import {
  useDraftGuard,
  validateDraft,
  type DraftActions,
} from "../../components/useDraftGuard";
import { SettingsTree, resolvePage, pageTitle } from "./SettingsTree";
import { useNavigation } from "../../app/navigation";
import { ApiError, NetworkError, post } from "../../services/api";
import { playSound, unlockAudio } from "../../services/sound";
import { sectionValues, composeSectionUpdate } from "./values";
import {
  PlatformsFields,
  NetworkFields,
  DataFields,
  ApplicationFields,
  type FieldValues,
} from "./Fields";
import { ContentPacks } from "./ContentPacks";
import { DiagnosticsView } from "./Diagnostics";

const components = {
  platforms: PlatformsFields,
  network: NetworkFields,
  data: DataFields,
  application: ApplicationFields,
};
interface Draft {
  page: string;
  baseline: FieldValues;
  values: FieldValues;
}
export function Settings() {
  const runtime = useRuntime();
  const { config } = runtime;
  const { t } = useLocale();
  const navigate = useNavigate();
  const { section: route, leaf } = useParams();
  const { section, page } = resolvePage(route, leaf);
  const { lists } = useNavigation();
  const { key, pathname } = useLocation();
  const [listAt, setListAt] = useState<string | null>(route ? null : key);
  const detail = listAt !== key;
  const focusTree = useRef(false);
  useLayoutEffect(() => {
    if (detail || !focusTree.current) return;
    focusTree.current = false;
    document.querySelector<HTMLElement>(".pult-tree [aria-current]")?.focus();
  }, [detail]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const aiActions = useRef<DraftActions>(null);
  const [aiBusy, setAIBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [focusInvalidToken, setFocusInvalidToken] = useState(0);
  const [sectionFeedback, setSectionFeedback] = useState<{
    section: string;
    text: string;
  } | null>(null);
  const feedback =
    sectionFeedback?.section === page ? sectionFeedback.text : "";
  const setFeedback = (text: string) =>
    setSectionFeedback(text ? { section: page, text } : null);
  const oauth = useRef<AbortController | null>(null);
  useEffect(() => () => oauth.current?.abort(), []);
  const [experimentalDirty, setExperimentalDirty] = useState(false);
  const editable =
    section !== "diagnostics" &&
    section !== "providers" &&
    section !== "speech";
  const currentDraft = draft?.page === page ? draft : null;
  const dirty = !!currentDraft;
  useReportSaveStatus(dirty, busy);
  const guard = useDraftGuard(dirty || experimentalDirty, busy || aiBusy, {
    reset: () => {
      reset();
      aiActions.current?.reset();
    },
    save: async () =>
      editable ? save() : ((await aiActions.current?.save()) ?? false),
  });
  // Move focus after the invalid fields are committed to the DOM. A one-shot
  // requestAnimationFrame can run before React applies aria-invalid and miss
  // the field, leaving focus on the save button.
  useLayoutEffect(() => {
    if (!focusInvalidToken) return;
    document
      .querySelector<HTMLElement>(
        '#settings-section-form [aria-invalid="true"]',
      )
      ?.focus();
  }, [focusInvalidToken]);
  const reset = () => {
    if (editable) setDraft(null);
    setErrors({});
    setFeedback("");
  };
  const change = (id: string, value: string | boolean) => {
    if (!config || !editable || busy) return;
    setDraft((previous) => {
      const current = previous?.page === page ? previous : null;
      const baseline = current?.baseline ?? sectionValues(config, section);
      const values = { ...(current?.values ?? baseline), [id]: value };
      return JSON.stringify(values) === JSON.stringify(baseline)
        ? null
        : { page, baseline, values };
    });
    setFeedback("");
    setErrors((current) => {
      const next = { ...current };
      delete next[id.replaceAll("-", "_")];
      return next;
    });
  };
  const save = async () => {
    if (!config || !editable || !currentDraft || !dirty || inFlight.current)
      return false;
    const form = document.querySelector<HTMLFormElement>(
      "#settings-section-form",
    );
    if (form && !validateDraft(form)) return false;
    inFlight.current = true;
    setBusy(true);
    setErrors({});
    setFeedback("");
    try {
      await runtime.updateConfig((latest) =>
        composeSectionUpdate(latest, section, currentDraft.values, page, currentDraft.baseline, t("settings.concurrentEdit")),
      );
      setDraft(null);
      setFeedback(t("settings.sectionSaved"));
      void runtime.refreshDiagnostics().catch(() => undefined);
      return true;
    } catch (cause) {
      if (cause instanceof ApiError) {
        setErrors(cause.fields);
        setFocusInvalidToken((token) => token + 1);
      }
      setFeedback(
        cause instanceof NetworkError
          ? t("settings.saveConnectionFailed")
          : cause instanceof Error
            ? cause.message
            : t("banner.cannotReach"),
      );
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const values =
    config && editable
      ? (currentDraft?.values ?? sectionValues(config, section))
      : {};
  const action = async (name: string) => {
    if (name === "sound") {
      try {
        await unlockAudio();
        playSound(
          String(values["message-sound-type"]),
          Number(values["message-sound-volume"]) / 100,
        );
      } catch {
        setFeedback(t("banner.soundUnavailable"));
      }
    } else if (name === "oauth" && !oauth.current) {
      const controller = new AbortController();
      oauth.current = controller;
      try {
        const result = await post<{
          opened: boolean;
          authorization_url?: string;
        }>("/api/youtube/oauth/start", {}, controller.signal);
        setFeedback(
          result.opened
            ? t("banner.youtubeSignIn")
            : result.authorization_url
              ? t("banner.youtubeOpenLink", {
                  url: result.authorization_url,
                })
              : t("banner.youtubeBrowserFailed"),
        );
        if (result.opened || result.authorization_url) {
          const deadline = Date.now() + 300_000;
          while (!controller.signal.aborted && Date.now() < deadline) {
            const response = await fetch("/api/status", {
              signal: controller.signal,
            });
            if (!response.ok) throw new Error(t("banner.cannotReach"));
            const status = (await response.json()) as {
              youtube?: { oauth_connected?: boolean };
            };
            if (status.youtube?.oauth_connected) {
              setFeedback(t("banner.youtubeConnected"));
              await runtime.refreshDiagnostics();
              return;
            }
            await new Promise<void>((resolve) => {
              const done = () => {
                clearTimeout(timer);
                controller.signal.removeEventListener("abort", done);
                resolve();
              };
              const timer = setTimeout(done, 1000);
              controller.signal.addEventListener("abort", done, {
                once: true,
              });
            });
          }
          if (!controller.signal.aborted)
            setFeedback(t("banner.youtubeTimeout"));
        }
      } catch (cause) {
        if (!controller.signal.aborted)
          setFeedback(
            cause instanceof Error ? cause.message : t("banner.cannotReach"),
          );
      } finally {
        oauth.current = null;
      }
    }
  };
  const Fields = editable ? components[section] : null;
  return (
    <section
      id="workspace-settings"
      className="workspace settings-workspace"
      data-workspace="settings"
      aria-labelledby="workspace-settings-heading"
    >
      <div className="settings-workspace__layout">
        <header className="settings-workspace__header">
          <h1
            id="workspace-settings-heading"
            className="workspace-heading"
            tabIndex={-1}
          >
            {t("workspace.settingsHeading")}
          </h1>
        </header>
        <SplitPane
          name="settings"
          detail={detail || dirty || experimentalDirty}
          scrollTop={lists.get("settings")?.top}
          onListScroll={(top) =>
            lists.set("settings", { ...lists.get("settings"), top })
          }
          onBack={() =>
            guard.request(() => {
              focusTree.current = true;
              setListAt(key);
            })
          }
          list={
            <SettingsTree
              page={page}
              select={(path) => {
                setListAt(null);
                if (path !== pathname) void navigate(path);
              }}
            />
          }
        >
          <section
            key={page}
            id={`settings-${section}-panel`}
            className="pult-page"
            aria-label={t("settings.section." + section)}
          >
            <h2 id="settings-page-title" className="pult-title">
              {pageTitle(page, t)}
            </h2>
            {section === "providers" || section === "speech" ? (
              <AIMessages
                surface={section}
                profile={page === "tts" ? "tts" : "llm"}
                actionsRef={aiActions}
                onCancel={guard.cancel}
                onBusyChange={setAIBusy}
                onDirtyChange={setExperimentalDirty}
              />
            ) : section === "diagnostics" ? (
              <div className="pult-scroll">
                <DiagnosticsView />
              </div>
            ) : !config ? (
              <p role="status">{runtime.configError || t("state.loading")}</p>
            ) : (
              <div className="settings-section__form">
                <div
                  className={`settings-section__body${section === "application" ? " settings-application-body" : ""}`}
                >
                  <form
                    id="settings-section-form"
                    className="settings-fields-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void save();
                    }}
                  >
                    {Fields && (
                      <Fields
                        values={values}
                        errors={errors}
                        onChange={change}
                        onAction={(name) => void action(name)}
                        platform={page}
                      />
                    )}
                  </form>
                  {section === "data" && <ContentPacks />}
                </div>
              </div>
            )}
            {editable && (
              <footer className="pult-actions">
                <span
                  role="status"
                  className={
                    dirty
                      ? feedback
                        ? "field-error"
                        : "pult-dirty"
                      : "pult-success"
                  }
                >
                  {feedback || (dirty ? t("settings.sectionDirty") : "")}
                </span>
                <Button
                  type="button"
                  data-section-reset
                  disabled={!dirty || busy}
                  onClick={guard.cancel}
                >
                  {t("pult.undo")}
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  form="settings-section-form"
                  data-section-save
                  disabled={!dirty || busy}
                  aria-busy={busy}
                >
                  {t(busy ? "shell.saving" : "catalog.save")}
                </Button>
              </footer>
            )}
          </section>
        </SplitPane>
      </div>
      {guard.dialog}
    </section>
  );
}
