import { useState } from "react";
import { useLocale } from "../app/locale";
import { Button } from "../components/Button";
import { post } from "../services/api";

export function CustomizationContact() {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);

  async function openContact(url: string) {
    try {
      await post("/api/support/open", { url });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="customization-contact">
      <p>{t("about.customizationBody")}</p>
      <div className="about-actions">
        <Button type="button" variant="primary" onClick={() => void openContact("https://t.me/mechastrider_apps/2")}>
          {t("about.telegram")}
        </Button>
        <Button type="button" onClick={() => void openContact("https://github.com/mechastrider/comm-relay/issues")}>
          {t("about.github")}
        </Button>
      </div>
      {failed && <p role="alert">{t("banner.couldNotOpenLink")}</p>}
    </div>
  );
}
