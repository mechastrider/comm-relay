import { useLocale } from "../app/locale";
import { SupportLinkActions } from "../components/SupportLinkActions";

export function CustomizationContact() {
  const { t } = useLocale();
  return (
    <div className="about-section-content">
      <p>{t("about.customizationBody")}</p>
      <SupportLinkActions links={[
        { label: "about.telegram", url: "https://t.me/mechastrider_apps/2", primary: true },
        { label: "about.github", url: "https://github.com/mechastrider/comm-relay/issues" },
      ]} />
    </div>
  );
}
