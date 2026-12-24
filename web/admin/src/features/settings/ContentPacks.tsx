import { useState } from "react";
import { readPreference, useLocale, writePreference } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Field, FormSection } from "../../components/Field";
import { post } from "../../services/api";

import { PackComparison, packFieldLabel } from "./PackComparison";
import { packReason, packValidationMessage } from "./packReason";

const sections = ["commands", "greetings", "characters", "host", "awards", "levels", "achievements", "dictionaries", "episodes"];
type Action = "import" | "export";
type Row = { section: string; id: string; action: string; reason?: string; selectable?: boolean; profile?: unknown; pack?: unknown; validation_errors?: Record<string, string> };
type Report = { slug: string; snapshot: string; token: string; rows: Row[] };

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
  const [open, setOpen] = useState(false);
  const selected = selections[action];
  const [ids, setIDs] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [resolved, setResolved] = useState<string[]>([]);
  const [applied, setApplied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function reset() { setReport(null); setResolved([]); setKept([]); setApplied(false); setError(""); }
  function changeDirectory(path: string) {
    reset(); setDirectory(path);
    writePreference(preferenceKey + "directory", path);
  }
  function changeSelection(next: string[]) {
    reset(); setSelections(current => ({ ...current, [action]: next }));
    writePreference(preferenceKey + action + ".sections", JSON.stringify(next));
  }
  async function transfer(preview: boolean, resolve = resolved, keep = kept) {
    setResolved(resolve); setKept(keep);
    setBusy(true); setError("");
    try {
      const result = await post<Report>("/api/packs/" + action, {
        directory: directory.trim(), sections: selected, ids: selected.length === 1 ? ids.split(",").map(x => x.trim()).filter(Boolean) : [],
        replace_existing: replaceExisting,
        resolve, keep_profile: keep, snapshot: report?.snapshot, dry_run: preview, expected: preview ? "" : report?.token,
      });
      setReport(result); setApplied(!preview);
      if (!preview && action === "import") {
        try { await refreshConfig(); } catch (e) { setError(String(e)); }
      }
    } catch (e) { setResolved([]); setKept([]); setReport(null); setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function browse() {
    setBusy(true);
    try { const path = await chooseDirectory(directory); if (path) changeDirectory(path); }
    catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  function start(next: Action) {
    reset(); setIDs(""); setReplaceExisting(false); setAction(next); setOpen(true);
    writePreference(preferenceKey + "action", next);
  }
  const rows = report?.rows ?? [];
  const unchanged = rows.filter(row => row.action === "same");
  const visible = rows.filter(row => row.action !== "same");
  const changes = visible.filter(row => row.action === "create" || row.action === "update").length;
  const accepted = visible.filter(row => row.action === "accepted").length;
  function record(r: Row) {
    const key = r.section + "/" + r.id;
    const validation = Object.entries(r.validation_errors ?? {});
    return <li key={key}><strong>{t("packs." + r.section)} · {r.id}</strong> — {t("packs." + (validation.length ? "invalid" : r.action))}
      {validation.length ? <ul>{validation.map(([field, message]) => {
        const path = field.replace(/^ai_messages\./, "").split(".");
        return <li key={field} className="field-error">
          {packFieldLabel(path, t)} — {packValidationMessage(message, t)}
        </li>;
      })}</ul> : r.reason && <span> ({packReason(r.reason, t)})</span>}
      {(r.selectable || r.action === "conflict" || ((r.action === "keep" || r.action === "update") && r.pack !== undefined)) && <>
        <PackComparison local={r.profile} incoming={r.pack} />
        {action === "import" && r.selectable && !applied && <fieldset className="pack-choices" disabled={busy}>
          <legend>{t("packs.choice", { id: r.id })}</legend>
          {(["skip", "local", "incoming"] as const).map(choice => <label key={choice}>
            <input type="radio" name={"pack-choice-" + key}
              checked={choice === (kept.includes(key) ? "local" : resolved.includes(key) ? "incoming" : "skip")}
              onChange={() => {
                const take = resolved.filter(item => item !== key);
                const keep = kept.filter(item => item !== key);
                if (choice === "local") keep.push(key);
                if (choice === "incoming") take.push(key);
                void transfer(true, take, keep);
              }} />
            {t("packs." + (choice === "incoming" && r.profile === undefined ? "restore" : choice))}
          </label>)}
        </fieldset>}
        {action === "export" && !applied && r.action === "conflict" && <Button disabled={busy} onClick={() => void transfer(true, [...resolved, key])}>
          {t("packs.resolve")}</Button>}
      </>}
    </li>;
  }
  return <section className="panel" aria-labelledby="pack-title">
    <header className="panel__header"><h3 id="pack-title">{t("packs.title")}</h3></header>
    <div className="panel__body">
      {directory && <p className="pack-path">{t("packs.directory")} · {directory}</p>}
      <div className="pack-actions">{(["import", "export"] as const).map(mode =>
        <Button key={mode} variant={mode === action ? "primary" : "secondary"} onClick={() => start(mode)}>
          {t("packs." + mode)}…
        </Button>)}</div>
    </div>
    <Dialog id="pack-dialog" open={open} onClose={() => { if (!busy) setOpen(false); }} title={t("packs." + action)}
      actions={<>
        <Button disabled={busy} onClick={() => setOpen(false)}>{t("dialog.close")}</Button>
        {report && !applied && <Button disabled={busy} onClick={reset}>{t("packs.back")}</Button>}
        {!report && <Button variant="primary" type="submit" form="pack-options" disabled={busy || !directory.trim() || !selected.length}>{t("packs.preview")}</Button>}
        {report && !applied && <Button variant="primary" disabled={busy} onClick={() => void transfer(false)}>
          {t(replaceExisting ? (action === "export" ? "packs.applyExportReplacement" : "packs.applyReplacement") : "packs.apply", { count: changes + accepted })}
        </Button>}
      </>}>
      {!report && <form id="pack-options" className="form" aria-busy={busy} onSubmit={e => {
        e.preventDefault(); if (!busy && directory.trim() && selected.length) void transfer(true);
      }}>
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
      <Field>
        <label className="checkbox">
          <input type="checkbox" checked={replaceExisting} disabled={busy} aria-describedby="pack-replacement-hint"
            onChange={e => { reset(); setReplaceExisting(e.target.checked); }} />
          <span>{t(action === "export" ? "packs.exportReplacement" : "packs.replaceExisting")}</span>
        </label>
        <p id="pack-replacement-hint" className="field-hint">{t(action === "export" ? "packs.exportReplacementHint" : "packs.replaceExistingHint")}</p>
      </Field>
      </form>}
      {error && <p className="field-error" role="alert">{error}</p>}
      {report && <>
        <p role="status">{t(applied ? "packs.finished" : "packs.planned", { slug: report.slug, count: rows.length })}
          {action === "import" && <>{" · "}{t("packs.summary", { incoming: changes, local: accepted })}</>}
          {" · "}{t("packs.skipped", { count: visible.length - changes - accepted })}</p>
        {visible.length > 0 && <ul>{visible.map(record)}</ul>}
        {unchanged.length > 0 && <details><summary>{t("packs.same")} ({unchanged.length})</summary>
          <ul>{unchanged.map(record)}</ul></details>}
      </>}
    </Dialog>
  </section>;
}
