import { useState } from "react";
import { useLocale } from "../app/locale";
import { Button } from "./Button";
import { post } from "../services/api";

export function SupportLinkActions({ links }: {
  links: { label: string; url: string; primary?: boolean }[];
}) {
  const { t } = useLocale();
  const [failedURL, setFailedURL] = useState("");
  async function openLink(url: string) {
    try {
      await post("/api/support/open", { url });
      setFailedURL("");
    } catch {
      setFailedURL(url);
    }
  }

  return (
    <>
      <div className="about-actions">
        {links.map(({ label, url, primary }) => (
          <Button key={url} type="button" variant={primary ? "primary" : "secondary"}
            onClick={() => void openLink(url)}>
            {t(label)}
          </Button>
        ))}
      </div>
      {failedURL && <p role="alert" className="support-link-error">{t("banner.couldNotOpenLink")} <code>{failedURL}</code></p>}
    </>
  );
}
