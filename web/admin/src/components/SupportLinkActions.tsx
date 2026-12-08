import { useState } from "react";
import { useLocale } from "../app/locale";
import { Button } from "./Button";
import { post } from "../services/api";

export function SupportLinkActions({ links }: {
  links: { label: string; url: string; primary?: boolean }[];
}) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  async function openLink(url: string) {
    try {
      await post("/api/support/open", { url });
      setFailed(false);
    } catch {
      setFailed(true);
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
      {failed && <p role="alert">{t("banner.couldNotOpenLink")}</p>}
    </>
  );
}
