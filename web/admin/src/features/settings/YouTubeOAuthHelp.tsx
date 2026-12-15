import { useState } from "react";
import { useLocale } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { SupportLinkActions } from "../../components/SupportLinkActions";

const consoleURL = "https://console.cloud.google.com/";

export function YouTubeOAuthHelp() {
  const { t } = useLocale();
  const { config } = useRuntime();
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  if (!config) return null;
  const callback = `http://127.0.0.1:${config.server_port}/oauth/youtube/callback`;

  async function copyCallback() {
    try {
      await navigator.clipboard.writeText(callback);
      setFeedback("obs.copyCopied");
    } catch {
      setFeedback("obs.copyManual");
    }
  }

  return (
    <>
      <Button type="button" aria-haspopup="dialog" onClick={() => {
        setFeedback("");
        setOpen(true);
      }}>
        {t("oauth.help")}
      </Button>
      {open && (
        <Dialog
          id="youtube-oauth-help"
          open
          title={t("oauth.title")}
          onClose={() => setOpen(false)}
          actions={<Button type="button" onClick={() => setOpen(false)}>{t("dialog.close")}</Button>}
        >
          <p>{t("oauth.intro")}</p>
          <ol>
            <li>
              {t("oauth.project")}
              <SupportLinkActions links={[
                { label: "oauth.createProject", url: consoleURL + "projectcreate" },
                { label: "oauth.api", url: consoleURL + "apis/library/youtube.googleapis.com" },
              ]} />
            </li>
            <li>
              {t("oauth.consent")}
              <SupportLinkActions links={[
                { label: "oauth.branding", url: consoleURL + "auth/branding" },
                { label: "oauth.audience", url: consoleURL + "auth/audience" },
                { label: "oauth.scopes", url: consoleURL + "auth/scopes" },
              ]} />
              <p className="field-hint">{t("oauth.testing")}</p>
            </li>
            <li>
              {t("oauth.client")}
              <div className="oauth-callback">
                <code>{callback}</code>
                <Button type="button" onClick={() => void copyCallback()}>{t("oauth.copy")}</Button>
                <span role="status">{feedback && t(feedback)}</span>
              </div>
              <SupportLinkActions links={[{ label: "oauth.clients", url: consoleURL + "auth/clients" }]} />
              <p className="field-hint">{t("oauth.mismatch")}</p>
            </li>
            <li>
              {t("oauth.save")}
              <p className="field-hint">{t("oauth.server")}</p>
            </li>
            <li>{t("oauth.connect")}</li>
          </ol>
        </Dialog>
      )}
    </>
  );
}
