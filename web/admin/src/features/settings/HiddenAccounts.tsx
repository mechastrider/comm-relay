import { useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { useResource } from "../../services/resource";
import { setChatHidden } from "../../../../shared/chat-visibility";

type Account = {
  platform: string;
  user_id: string;
  name?: string;
  display_name?: string;
  username?: string;
};
export function HiddenAccounts() {
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const hidden = useResource<Account[]>("/api/chat-visibility");
  const matches = useResource<{
    viewers: { id: string; display_name: string }[];
  }>(query ? "/api/viewers?q=" + encodeURIComponent(query) : null);
  const [selected, select] = useState("");
  const detail = useResource<{ identities: Account[] }>(
    selected ? "/api/viewers/get?id=" + encodeURIComponent(selected) : null,
  );
  async function change(account: Account, value: boolean) {
    try {
      await setChatHidden(account, value);
      await hidden.refresh();
      setStatus(t(value ? "chat.hidden" : "chat.restored"));
    } catch (err) {
      setStatus(String(err));
    }
  }
  const row = (account: Account, value: boolean) => (
    <li key={account.platform + ":" + account.user_id}>
      {account.name ||
        account.display_name ||
        account.username ||
        account.user_id}{" "}
      · {account.platform}{" "}
      <Button type="button" onClick={() => void change(account, value)}>
        {t(value ? "chat.hide" : "chat.restore")}
      </Button>
    </li>
  );
  return (
    <section className="panel">
      <div className="panel__header">
        <h3>{t("chat.hiddenAccounts")}</h3>
      </div>
      <div className="form">
        <label>
          {t("chat.findAccount")}{" "}
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              select("");
            }}
          />
        </label>
        {query && (
          <ul>
            {matches.data?.viewers.map((v) => (
              <li key={v.id}>
                <Button onClick={() => select(v.id)}>{v.display_name}</Button>
              </li>
            ))}
          </ul>
        )}
        {selected && (
          <ul>{detail.data?.identities.map((a) => row(a, true))}</ul>
        )}
        <ul>{hidden.data?.map((a) => row(a, false))}</ul>
        <p role="status">
          {status ||
            hidden.error?.message ||
            matches.error?.message ||
            detail.error?.message}
        </p>
      </div>
    </section>
  );
}
