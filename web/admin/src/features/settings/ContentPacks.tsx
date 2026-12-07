import { useState } from "react";
import { readPreference, useLocale, writePreference } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { Field, FormSection } from "../../components/Field";
import { post } from "../../services/api";

const sections = ["commands", "greetings", "characters", "host", "awards", "levels", "achievements"];
type Action = "import" | "export";
type Row = { section: string; id: string; action: string; reason?: string; profile?: unknown; pack?: unknown };
type Report = { slug: string; token: string; rows: Row[] };

const preferenceKey = "commRelay.contentPacks.";

function savedSections(action: Action): string[] {
  const saved = readPreference(preferenceKey + action + ".sections", "");
  if (saved) {
    try {
      const values: unknown = JSON.parse(saved);
      if (Array.isArray(values) && values.every(value => typeof value === "string")) {
        return sections.filter(section => values.includes(section));
      }
    } catch { /* Use the initial selection when a preference is malformed. */ }
  }
  return action === "export" ? sections : sections.filter(section => section !== "host");
}

function chooseDirectory(directory: string): Promise<string> {
  const origin = /Windows/.test(navigator.userAgent) ? "http://wails.localhost" : "wails://wails";
  const channel = new MessageChannel();
  return new Promise((resolve, reject) => {
    const port = channel.port1;
    const timeout = setTimeout(() => { port.close(); reject(new Error("Desktop bridge unavailable")); }, 1000);
    port.onmessage = ({ data }) => {
      clearTimeout(timeout);
      if (data.ready) return;
      port.close();
      if (data.error) reject(new Error(String(data.error)));
      else resolve(data.path ?? "");
    };
    window.parent.postMessage({ type: "comm-relay:pack-directory", directory }, origin, [channel.port2]);
  });
}

export function ContentPacks() {
  const { t } = useLocale();
  const { refreshConfig } = useRuntime();
  const [action, setAction] = useState<Action>(() => readPreference(preferenceKey + "action", "import") === "export" ? "export" : "import");
  const [directory, setDirectory] = useState(() => readPreference(preferenceKey + "directory", ""));
  const [selections, setSelections] = useState(() => ({
    import: savedSections("import"), export: savedSections("export"),
  }));
  const selected = selections[action];
  const [ids, setIDs] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [resolved, setResolved] = useState<string[]>([]);
  const [applied, setApplied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function reset() { setReport(null); setResolved([]); setApplied(false); setError(""); }
  function changeDirectory(path: string) {
    reset(); setDirectory(path);
    writePreference(preferenceKey + "directory", path);
  }
  function changeSelection(next: string[]) {
    reset(); setSelections(current => ({ ...current, [action]: next }));
    writePreference(preferenceKey + action + ".sections", JSON.stringify(next));
  }
  async function transfer(preview: boolean) {
    setBusy(true); setError("");
    try {
      const result = await post<Report>("/api/packs/" + action, {
        directory: directory.trim(), sections: selected, ids: selected.length === 1 ? ids.split(",").map(x => x.trim()).filter(Boolean) : [],
        resolve: resolved, dry_run: preview, expected: preview ? "" : report?.token,
      });
      setReport(result); setApplied(!preview);
      if (!preview && action === "import") await refreshConfig();
    } catch (e) { setReport(null); setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function browse() {
    setBusy(true);
    try { const path = await chooseDirectory(directory); if (path) changeDirectory(path); }
    catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  return <section className="panel" aria-labelledby="pack-title">
    <header className="panel__header"><h3 id="pack-title">{t("packs.title")}</h3></header>
    <form className="form" aria-labelledby="pack-title" aria-busy={busy} onSubmit={e => {e.preventDefault(); if (!busy && directory.trim() && selected.length) void transfer(true);}}>
      <Field><label htmlFor="pack-action">{t("packs.action")}</label>
        <select id="pack-action" disabled={busy} value={action} onChange={e => {
          const next = e.target.value as Action; reset(); setAction(next);
          writePreference(preferenceKey + "action", next);
        }}>{(["import", "export"] as const).map(x => <option key={x} value={x}>{t("packs." + x)}</option>)}</select></Field>
      <Field><label htmlFor="pack-directory">{t("packs.directory")}</label>
        <input type="text" id="pack-directory" value={directory} disabled={busy}
          onChange={e => changeDirectory(e.target.value)} />
        {window.parent !== window && <Button type="button" disabled={busy} onClick={() => void browse()}>{t("packs.browse")}</Button>}
      </Field>
      <FormSection title={t("packs.sections")} disabled={busy}>{sections.map(s =>
        <label className="checkbox" key={s}><input type="checkbox" checked={selected.includes(s)} onChange={e => {
          changeSelection(e.target.checked ? [...selected, s] : selected.filter(x => x !== s));
        }} /><span>{t("packs." + s)}</span></label>)}</FormSection>
      {selected.length === 1 && <Field><label htmlFor="pack-ids">{t("packs.ids")}</label>
        <input type="text" id="pack-ids" value={ids} disabled={busy} onChange={e => { reset(); setIDs(e.target.value); }} /></Field>}
      <Button type="submit" disabled={busy || !directory.trim() || !selected.length}>{t("packs.preview")}</Button>
      {error && <p className="field-error" role="alert">{error}</p>}
      {report && <>
        <p role="status">{t(applied ? "packs.finished" : "packs.planned", { slug: report.slug, count: report.rows.length })}</p>
        <ul>{report.rows.map(r => {
          const key = r.section + "/" + r.id;
          return <li key={key}><strong>{t("packs." + r.section)} · {r.id}</strong> — {t("packs." + r.action)}
            {r.reason && <span> ({r.reason})</span>}
            {(r.action === "conflict" || (r.action === "keep" && r.pack !== undefined)) && <details><summary>{t("packs.compare")}</summary>
              <p>{t("packs.profile")}</p><pre className="pack-record">{JSON.stringify(r.profile ?? null, null, 2)}</pre>
              <p>{t("packs.repository")}</p><pre className="pack-record">{JSON.stringify(r.pack ?? null, null, 2)}</pre>
              {!applied && <Button type="button" disabled={busy} onClick={() => {setResolved([...resolved, key]); setReport(null);}}>
                {t("packs.resolve")}</Button>}</details>}
          </li>;
        })}</ul>
        {!applied && <Button type="button" variant="primary" disabled={busy} onClick={() => void transfer(false)}>{t("packs.apply")}</Button>}
      </>}
    </form>
  </section>;
}
