import { ConnectionNotes } from "./ConnectionNotes";
import { useToast } from "../components/Toasts";
import { Button } from "../components/Button";
import { SupportLinkActions } from "../components/SupportLinkActions";
import { Wordmark } from "../components/Wordmark";
import { useState } from "react";
import { useLocale } from "../app/locale";
import { CustomizationContact } from "./CustomizationContact";
export function About({ version }: { version: string }) {
  const { t } = useLocale();
  const toast = useToast();
  const [feedback, setFeedback] = useState("");
  async function copyVersion() {
    try {
      await navigator.clipboard.writeText("CommRelay " + version);
      setFeedback("");
      toast(t("about.versionCopied"));
    } catch {
      setFeedback(t("about.copyFailed"));
    }
  }
  return (
    <section
      id="workspace-about"
      className="workspace about-workspace"
      data-workspace="about"
      aria-labelledby="workspace-about-heading"
    >
      <header className="about-workspace__header">
        <h1
          id="workspace-about-heading"
          className="workspace-heading"
          tabIndex={-1}
          data-i18n="nav.about"
        >
          {t("nav.about")}
        </h1>
        <p
          className="about-workspace__lead field-hint"
          data-i18n="about.subtitle"
        >
          {t("about.subtitle")}
        </p>
      </header>
      <div className="about-workspace__body">
        <section
          className="panel about-panel"
          data-i18n-aria-label="about.aboutCommRelay"
          aria-label={t("about.aboutCommRelay")}
        >
          <div className="about-identity">
            <div className="about-product">
              <Wordmark />
            </div>
            <div className="about-workspace__actions">
              <span
                id="about-version"
                className="about-version"
                aria-live="polite"
              >
                {t("about.version", { version })}
              </span>
              <Button
                id="about-copy-version"
                type="button"
                onClick={() => void copyVersion()}
              >
                {t("about.copyVersion")}
              </Button>
              <span
                id="about-feedback"
                className="about-feedback"
                role="status"
              >
                {feedback}
              </span>
            </div>
            <p className="about-status" data-i18n="about.privacy">
              {t("about.privacy")}
            </p>
          </div>
          <ConnectionNotes topic="about" />
          <section
            className="about-section"
            aria-labelledby="about-support-heading"
          >
            <h2
              className="about-section-title"
              id="about-support-heading"
              data-i18n="about.customizationTitle"
            >
              {t("about.customizationTitle")}
            </h2>
            <CustomizationContact />
          </section>
          <section
            className="about-section"
            aria-labelledby="about-donate-heading"
          >
            <h2 className="about-section-title" id="about-donate-heading">
              {t("about.donateTitle")}
            </h2>
            <div className="about-section-content">
              <p>{t("about.donateBody")}</p>
              <SupportLinkActions
                links={[
                  {
                    label: "about.donateAction",
                    url: "https://www.donationalerts.com/r/mechastrider",
                  },
                ]}
              />
            </div>
          </section>
          <p className="about-license" data-i18n="about.license">
            {t("about.license")}
          </p>
        </section>
      </div>
    </section>
  );
}
