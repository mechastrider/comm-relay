import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRuntime } from "../../app/runtime";
import { useLocale } from "../../app/locale";
import { useReportSaveStatus } from "../../app/save-status";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ApiError, request } from "../../services/api";
import { AIField, type ImageCommand } from "./AIFields";
import { CharacterEditor } from "./CharacterEditor";
import { CharacterPreview } from "./CharacterPreview";
import { translateAIError } from "./errors";
import type { AICharacter } from "./types";

export function Characters({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const runtime = useRuntime();
  const { t } = useLocale();
  const [draft, setDraft] = useState<AICharacter[] | null>(null);
  const [selectedID, setSelectedID] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [addressEnabled,setAddressEnabled]=useState<boolean|null>(null);
  const [chatName,setChatName]=useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [commands, setCommands] = useState<ImageCommand[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [discard, setDiscard] = useState<"back" | "cancel" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const locked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const returnID = useRef<string | null>(null);
  const cards = useRef(new Map<string, HTMLButtonElement>());
  const config = runtime.config?.ai_messages;
  const characters = draft ?? config?.characters ?? [];
  const character = characters.find((ch) => ch.id === selectedID);
  const dirty = draft !== null || chatName !== null || addressEnabled!==null;
  useReportSaveStatus(dirty, busy);
  useEffect(() => { onDirtyChange(dirty || busy); return () => onDirtyChange(false); }, [dirty, busy, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  useEffect(() => {
    const controller = new AbortController();
    void request<{ commands: ImageCommand[] }>("/api/commands", { signal: controller.signal }).then((r) => { setCommands(r.commands); setLoadError(false); }).catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [loadAttempt]);
  useLayoutEffect(() => {
    if (selectedID) heading.current?.focus();
    else if (returnID.current) (cards.current.get(returnID.current) ?? heading.current)?.focus();
  }, [selectedID, editing]);
  useLayoutEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  function portrait(ch: AICharacter) {
    const im = ch.images[0];
    const asset = im?.asset || commands.find((cmd) => cmd.id === im?.command_id)?.image_asset;
    return asset ? "/overlay/assets/" + encodeURIComponent(asset) : "";
  }
  function bindings(id: string) { return config?.commands?.filter((cmd) => cmd.character_id === id) ?? []; }
  function missing(ch: AICharacter) {
    return [!ch.voice_id.trim() && t("characters.noVoice"), !portrait(ch) && t("characters.noImage")].filter(Boolean).join(" · ");
  }
  function leave(destination: "back" | "cancel") {
    if (locked.current) return;
    if (dirty) { setDiscard(destination); return; }
    finishLeave(destination);
  }
  function finishLeave(destination: "back" | "cancel") {
    setAddressEnabled(null); setChatName(null); setDraft(null); setEditing(false); setError(""); setFeedback(""); setDiscard(null);
    if (destination === "back" || !config?.characters.some((ch) => ch.id === selectedID)) {
      returnID.current = selectedID; setSelectedID(null);
    }
  }
  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(""); setFeedback("");
    try { await action(); }
    catch (cause) {
      const messages = cause instanceof ApiError ? Object.values(cause.fields) : [];
      setError(messages.length ? [...new Set(messages)].map((m) => translateAIError(m, t)).join(" ") : translateAIError(cause instanceof Error ? cause.message : String(cause), t));
    } finally { locked.current = false; setBusy(false); }
  }
  async function persist(next: AICharacter[]) {
    await runtime.updateConfig((latest) => {
      const current = latest.ai_messages!;
      const commands = [...(current.commands ?? [])];
      const edited = next.find(ch => ch.id === selectedID);
      if (edited && (chatName !== null || addressEnabled !== null)) {
        const index = commands.findIndex(cmd => cmd.character_id === edited.id);
        const trigger = (chatName ?? edited.chat_name ?? commands[index]?.trigger ?? "").trim();
        if (trigger) {
          const binding = { trigger, character_id: edited.id, enabled: addressEnabled ?? commands[index]?.enabled ?? false };
          if (index >= 0) commands[index] = binding;
          else commands.push(binding);
        } else if (index >= 0) commands.splice(index, 1);
      }
      const characters = next.map(ch => ch.id === selectedID && chatName !== null ? {...ch, chat_name: chatName.trim()} : ch);
      return {...latest, ai_messages: {...current, characters, commands}};
    },"cast");
    setAddressEnabled(null); setChatName(null); setDraft(null); setEditing(false); setFeedback(t("ai.saved"));
  }
  async function deleteCharacter(id: string) {
    await runtime.updateConfig((latest) => {
      const current = latest.ai_messages!;
      return {
        ...latest,
        ai_messages: {
          ...current,
          characters: current.characters.filter((ch) => ch.id !== id),
          commands: (current.commands ?? []).filter((cmd) => cmd.character_id !== id),
        },
      };
    }, "cast");
    setDeleting(false);
    setSelectedID(null);
    setFeedback(t("ai.saved"));
  }
  if (!config) return <p role="status">{runtime.configError || t("state.loading")}</p>;
  const filtered = characters.filter((ch) => [ch.label, ch.description, ...bindings(ch.id).map((cmd) => "!" + cmd.trigger)].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const linkedCommands = character ? bindings(character.id).map((cmd) => "!" + cmd.trigger) : [];
  return <div className="characters-workspace">
    {loadError && <p className="field-error" role="alert">{t("characters.commandsFailed")} <Button type="button" onClick={() => setLoadAttempt((n) => n + 1)}>{t("characters.retry")}</Button></p>}
    {error && <p className="field-error" role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
    {!character ? <>
      <div className="character-toolbar"><h2 ref={heading} tabIndex={-1}>{t("ai.characters")}</h2><Button type="button" variant="primary" disabled={busy || characters.length >= 32} onClick={() => {
        const next: AICharacter = { id: crypto.randomUUID(), label: "", description: "", voice_id: "", default_delivery: "neutral", images: [] };
        setDraft([...characters, next]); setSelectedID(next.id); setEditing(true); setFeedback(""); setError("");
      }}>{t("ai.addCharacter")}</Button></div>
      <AIField label={t("characters.search")}><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></AIField>
      {!filtered.length && <p className="field-hint">{t(characters.length ? "characters.noMatches" : "characters.empty")}</p>}
      <ul className="character-gallery">{filtered.map((ch) => <li key={ch.id}><button type="button" className="character-card" ref={(node) => { if (node) cards.current.set(ch.id, node); else cards.current.delete(ch.id); }} onClick={() => { if (locked.current) return; setSelectedID(ch.id); setFeedback(""); setError(""); }}>
        <div className="character-art">{portrait(ch) ? <img src={portrait(ch)} alt="" /> : <span>{t("characters.noImage")}</span>}</div>
        <strong>{ch.label || t("ai.character")}{ch.id===config.host_id && " · "+t("host.title")}</strong><span className="character-role">{ch.description || t("characters.noRole")}</span>
        <span className="character-bindings">{bindings(ch.id).map((cmd) => <span key={cmd.trigger}>!{cmd.trigger}{!cmd.enabled && " · " + t("characters.disabled")}</span>)}</span>
        <span className="field-hint">{missing(ch) || t("characters.configured")}</span>
      </button></li>)}</ul>
    </> : <>
      <div className="character-toolbar"><Button type="button" disabled={busy} onClick={() => leave("back")}>{t("characters.back")}</Button>{!editing && <Button type="button" onClick={() => { setEditing(true); setFeedback(""); }}>{t("characters.configure")}</Button>}</div>
      <div className="character-detail">
        <aside className="character-identity"><div className="character-art">{portrait(character) ? <img src={portrait(character)} alt={character.label} /> : <span>{t("characters.noImage")}</span>}</div><h2 ref={heading} tabIndex={-1}>{character.label || t("ai.character")}</h2><p>{character.description}</p><p className="character-bindings">{bindings(character.id).map((cmd) => <span key={cmd.trigger}>!{cmd.trigger}</span>)}</p>{missing(character) && <p className="field-hint">{missing(character)}</p>}</aside>
        <div className="character-content">
          {editing ? <form className="settings-section__form ai-form" onSubmit={(event) => { event.preventDefault(); if (dirty) void run(() => persist(characters)); }}>
            <fieldset className="ai-fields" disabled={busy} aria-busy={busy}><CharacterEditor character={character} commands={commands} hasError={!!error} runUpload={(action) => void run(action)} change={(next) => { setDraft(characters.map((ch) => ch.id === next.id ? next : ch)); setError(""); }}>
                <AIField label={t("host.chatName")}><input type="text" value={chatName ?? character.chat_name ?? bindings(character.id)[0]?.trigger ?? ""} onChange={e=>setChatName(e.target.value)}/></AIField><label className="checkbox"><input type="checkbox" checked={addressEnabled ?? bindings(character.id)[0]?.enabled ?? false} onChange={e=>setAddressEnabled(e.target.checked)}/><span>{t("host.directEnabled")}</span></label>
              </CharacterEditor></fieldset>
            <div className="settings-section__actions ai-save"><Button type="submit" variant="primary" disabled={busy || !dirty}>{t(busy ? "characters.saving" : "ai.save")}</Button><Button type="button" disabled={busy} onClick={() => leave("cancel")}>{t("characters.cancel")}</Button></div>
          </form> : <>
            <Button type="button" disabled={busy || config.host_id===character.id} onClick={()=>void run(async()=>{await runtime.updateConfig(latest=>({...latest,ai_messages:{...latest.ai_messages!,host_id:character.id}}),"host");setFeedback(t("ai.saved"));})}>{t(config.host_id===character.id?"host.title":"host.assign")}</Button>
            <CharacterPreview images={character.images} key={JSON.stringify(character)} characterID={character.id} limit={config.limits.input_max_chars} />
            <details className="character-disclosure"><summary>{t("characters.personaVoice")}<span>{t("ai.delivery." + character.default_delivery)}</span></summary><div className="form"><p>{character.description || t("characters.noRole")}</p><p>{t("ai.voice_id")}: {character.voice_id || t("characters.noVoice")}</p><p>{t("ai.use_when")}: {character.use_when || "—"}</p></div></details>
            <details className="character-disclosure"><summary>{t("characters.images")}<span>{character.images.length}</span></summary><div className="character-image-gallery">{character.images.map((im, i) => { const asset = im.asset || commands.find((cmd) => cmd.id === im.command_id)?.image_asset; return <figure key={im.id}>{asset && <img src={"/overlay/assets/" + encodeURIComponent(asset)} alt={im.description} />}<figcaption>{i === 0 && <strong>{t("ai.defaultImage")} · </strong>}{im.description || "—"}</figcaption></figure>; })}</div></details>
            <details className="character-disclosure"><summary>{t("characters.usage")}<span>{bindings(character.id).map((cmd) => "!" + cmd.trigger).join(", ") || t("characters.noCommands")}</span></summary><div className="form"><p>{t(character.speech_disabled ? "characters.speechOff" : "characters.speechOn")}</p>{bindings(character.id).map((cmd) => <p key={cmd.trigger}>!{cmd.trigger} · {t(cmd.enabled ? "characters.enabled" : "characters.disabled")}</p>)}</div></details>
            <div className="ai-actions"><Button type="button" variant="danger" disabled={busy || config.host_id === character.id} onClick={() => { setError(""); setDeleting(true); }}>{t("ai.removeCharacter")}</Button></div>
          </>}
        </div>
      </div>
    </>}
    <Dialog id="character-discard" open={discard !== null} title={t("dialog.discardUnsavedTitle")} onClose={() => setDiscard(null)} actions={<><Button type="button" onClick={() => setDiscard(null)}>{t("dialog.keepEditing")}</Button><Button type="button" variant="danger" onClick={() => { if (discard) finishLeave(discard); }}>{t("dialog.discardChanges")}</Button></>}><p>{t("settings.discardConfirm")}</p></Dialog>
    <Dialog
      id="character-delete"
      open={deleting}
      title={t("ai.removeCharacter")}
      onClose={() => { if (!busy) setDeleting(false); }}
      actions={<>
        <Button type="button" disabled={busy} onClick={() => setDeleting(false)}>{t("characters.cancel")}</Button>
        <Button type="button" variant="danger" disabled={busy || !character || config.host_id === character.id} onClick={() => {
          if (character) void run(() => deleteCharacter(character.id));
        }}>{t("ai.removeCharacter")}</Button>
      </>}
    >
      <p><strong>{character?.label}</strong></p>
      <p>{t("characters.deleteHint")}</p>
      {linkedCommands.length > 0 && <p>{t("characters.deleteCommands")} {linkedCommands.join(", ")}</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
    </Dialog>
  </div>;
}
