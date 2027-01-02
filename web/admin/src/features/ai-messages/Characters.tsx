import { Link, useNavigate, useParams } from "react-router";
import { useDraftGuard } from "../../components/useDraftGuard";
import { useViewState } from "../../app/navigation";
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

const sections = [
  "basics",
  "personality",
  "voice",
  "images",
  "knowledge",
  "usage",
  "testing",
];
export function Characters() {
  const { mode } = useParams();
  const navigate = useNavigate();
  const [section, show] = useState("basics");
  const runtime = useRuntime();
  const { t } = useLocale();
  const [draft, setDraft] = useState<AICharacter | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const selectedID = created ?? mode ?? null;
  const [addressEnabled, setAddressEnabled] = useState<boolean | null>(null);
  const [aliases, setAliases] = useState<string | null>(null);
  const [legacy, setLegacy] = useState<Record<string, boolean>>({});
  const [chatName, setChatName] = useState<string | null>(null);
  const [query, setQuery] = useViewState("characters.query", "");
  const [commands, setCommands] = useState<ImageCommand[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [deleting, setDeleting] = useState(false);
  const locked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const returnID = useRef<string | null>(null);
  const cards = useRef(new Map<string, HTMLButtonElement>());
  const config = runtime.config?.ai_messages;
  const characters = config?.characters ?? [];
  const character = draft ?? characters.find((ch) => ch.id === selectedID);
  const hasCharacter = !!character;
  const address = character?.chat_address;
  const suggestion = character?.label.trim().match(/^[\p{L}][\p{L}\p{M}\p{N}_-]*/u)?.[0] ?? "";
  const primary = chatName ?? address?.names?.[0] ?? "";
  const otherNames = aliases ?? address?.names?.slice(1).join(", ") ?? "";
  const enabled = addressEnabled ?? address?.enabled ?? false;
  const addressDirty = chatName !== null || aliases !== null || addressEnabled !== null;
  const dirty = draft !== null || addressDirty || Object.keys(legacy).length > 0;
  useReportSaveStatus(dirty, busy);
  const guard = useDraftGuard(dirty, busy, { save, reset });
  useEffect(() => {
    if (config && mode && !hasCharacter && !busy && !dirty)
      void navigate("/interactive/characters", { replace: true });
  }, [config, mode, hasCharacter, busy, dirty, navigate]);
  useLayoutEffect(() => {
    show("basics");
    setError("");
    setFeedback("");
    setDeleting(false);
  }, [selectedID]);
  useEffect(() => {
    const controller = new AbortController();
    void request<{ commands: ImageCommand[] }>("/api/commands", {
      signal: controller.signal,
    })
      .then((r) => {
        setCommands(r.commands);
        setLoadError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [loadAttempt]);
  useLayoutEffect(() => {
    if (selectedID) heading.current?.focus();
    else if (returnID.current)
      (cards.current.get(returnID.current) ?? heading.current)?.focus();
  }, [selectedID, hasCharacter]);
  useLayoutEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function portrait(ch: AICharacter) {
    const im = ch.images[0];
    const asset =
      im?.asset ||
      commands.find((cmd) => cmd.id === im?.command_id)?.image_asset;
    return asset ? "/overlay/assets/" + encodeURIComponent(asset) : "";
  }
  function bindings(id: string) {
    return config?.commands?.filter((cmd) => cmd.character_id === id) ?? [];
  }
  function missing(ch: AICharacter) {
    return [
      !ch.voice_id.trim() && t("characters.noVoice"),
      !portrait(ch) && t("characters.noImage"),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  function reset() {
    setAliases(null);
    setLegacy({});
    setChatName(null);
    setAddressEnabled(null);
    setDraft(null);
    setError("");
    setFeedback("");
    if (created && !config?.characters.some((ch) => ch.id === created))
      setCreated(null);
  }
  function save() {
    return character ? run(() => persist(character)) : Promise.resolve(false);
  }
  function back() {
    returnID.current = selectedID;
    if (created) guard.request(() => setCreated(null));
    else void navigate("/interactive/characters");
  }
  async function run(action: () => Promise<void>) {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await action();
      return true;
    } catch (cause) {
      if (cause instanceof ApiError) {
        const first = Object.keys(cause.fields)[0] ?? "";
        if (first.includes("images")) show("images");
        else if (/voice|delivery|speech_disabled/.test(first)) show("voice");
        else if (/description|use_when/.test(first)) show("personality");
        else if (/label|command|chat_name|chat_address|external/.test(first)) show("basics");
      }
      const messages =
        cause instanceof ApiError ? Object.values(cause.fields) : [];
      setError(
        messages.length
          ? [...new Set(messages)].map((m) => translateAIError(m, t)).join(" ")
          : translateAIError(
              cause instanceof Error ? cause.message : String(cause),
              t,
            ),
      );
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function persist(edited: AICharacter) {
    await runtime.updateConfig((latest) => {
      const current = latest.ai_messages!;
      const commands = (current.commands ?? []).map((cmd) =>
        cmd.character_id === edited.id && Object.hasOwn(legacy, cmd.trigger)
          ? { ...cmd, enabled: legacy[cmd.trigger] }
          : cmd,
      );
      if (!created && !current.characters.some((ch) => ch.id === edited.id))
        throw new Error(t("characters.noMatches"));
      const names = [primary.trim(), ...otherNames.split(",").map((n) => n.trim()).filter(Boolean)];
      const record = addressDirty
        ? { ...edited, chat_address: { enabled, names: names.length === 1 && !names[0] ? [] : names } }
        : edited;
      const characters = current.characters.some((ch) => ch.id === record.id)
        ? current.characters.map((ch) => (ch.id === record.id ? record : ch))
        : [...current.characters, record];
      return { ...latest, ai_messages: { ...current, characters, commands } };
    }, "cast");
    setAddressEnabled(null);
    setAliases(null);
    setLegacy({});
    setChatName(null);
    setDraft(null);
    setFeedback(t("ai.saved"));
  }
  async function deleteCharacter(id: string) {
    await runtime.updateConfig((latest) => {
      const current = latest.ai_messages!;
      return {
        ...latest,
        ai_messages: {
          ...current,
          characters: current.characters.filter((ch) => ch.id !== id),
          commands: (current.commands ?? []).filter(
            (cmd) => cmd.character_id !== id,
          ),
        },
      };
    }, "cast");
    setDeleting(false);
    setCreated(null);
    setFeedback(t("ai.saved"));
  }
  if (!config)
    return <p role="status">{runtime.configError || t("state.loading")}</p>;
  const filtered = characters.filter((ch) =>
    [
      ch.label,
      ch.description,
      ...(ch.chat_address?.names ?? []),
      ...bindings(ch.id).map((cmd) => "!" + cmd.trigger),
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  const linkedCommands = character
    ? bindings(character.id).map((cmd) => "!" + cmd.trigger)
    : [];
  return (
    <div className="characters-workspace">
      {loadError && (
        <p className="field-error" role="alert">
          {t("characters.commandsFailed")}{" "}
          <Button type="button" onClick={() => setLoadAttempt((n) => n + 1)}>
            {t("characters.retry")}
          </Button>
        </p>
      )}
      {!character ? (
        <>
          <div className="character-toolbar">
            <h2 ref={heading} tabIndex={-1}>
              {t("ai.characters")}
            </h2>
            <Button
              type="button"
              variant="primary"
              disabled={busy || characters.length >= 32}
              onClick={() => {
                const next: AICharacter = {
                  id: crypto.randomUUID(),
                  label: "",
                  description: "",
                  voice_id: "",
                  default_delivery: "neutral",
                  images: [],
                };
                setDraft(next);
                setCreated(next.id);
                setFeedback("");
                setError("");
              }}
            >
              {t("ai.addCharacter")}
            </Button>
          </div>
          <AIField label={t("characters.search")}>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </AIField>
          {!filtered.length && (
            <p className="field-hint">
              {t(
                characters.length ? "characters.noMatches" : "characters.empty",
              )}
            </p>
          )}
          <ul className="character-gallery">
            {filtered.map((ch) => (
              <li key={ch.id}>
                <button
                  type="button"
                  className="character-card"
                  ref={(node) => {
                    if (node) cards.current.set(ch.id, node);
                    else cards.current.delete(ch.id);
                  }}
                  onClick={() => {
                    if (locked.current) return;
                    returnID.current = ch.id;
                    void navigate(
                      "/interactive/characters/" + encodeURIComponent(ch.id),
                    );
                    setFeedback("");
                    setError("");
                  }}
                >
                  <div className="character-art">
                    {portrait(ch) ? (
                      <img src={portrait(ch)} alt="" />
                    ) : (
                      <span>{t("characters.noImage")}</span>
                    )}
                  </div>
                  <strong>
                    {ch.label || t("ai.character")}
                    {ch.id === config.host_id && " · " + t("host.title")}
                  </strong>
                  <span className="character-role">
                    {ch.description || t("characters.noRole")}
                  </span>
                  <span className="character-bindings">
                    {ch.chat_address?.enabled && ch.chat_address.names.map((name) => (
                      <span key={name}>{name}</span>
                    ))}
                    {bindings(ch.id).map((cmd) => (
                      <span key={cmd.trigger}>
                        !{cmd.trigger} · {t("characters.deprecated")}
                        {!cmd.enabled && " · " + t("characters.disabled")}
                      </span>
                    ))}
                  </span>
                  <span className="field-hint">
                    {missing(ch) || t("characters.configured")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <div className="profile-layout pult-split">
            <aside className="profile-nav">
              <Button type="button" disabled={busy} onClick={back}>
                <span aria-hidden="true">←</span> {t("characters.back")}
              </Button>
              <div className="profile-heading">
                {portrait(character) && (
                  <img src={portrait(character)} alt="" />
                )}
                <h2 ref={heading} tabIndex={-1}>
                  {character.label || t("ai.character")}
                </h2>
              </div>
              <small>{missing(character) || t("characters.configured")}</small>
              <nav aria-label={t("ai.character")}>
                {sections.map((id) => (
                  <button
                    type="button"
                    className="pult-leaf"
                    key={id}
                    aria-current={section === id || undefined}
                    onClick={() => show(id)}
                  >
                    {t("characters." + id)}
                  </button>
                ))}
              </nav>
              <select
                aria-label={t("ai.character")}
                value={section}
                onChange={(e) => show(e.target.value)}
              >
                {sections.map((id) => (
                  <option key={id} value={id}>
                    {t("characters." + id)}
                  </option>
                ))}
              </select>
            </aside>
            <div className="pult-page">
              <div key={section} className="pult-scroll">
                <form
                  id="character-fields"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (dirty) void save();
                  }}
                >
                  <fieldset
                    className="ai-fields"
                    disabled={busy}
                    aria-busy={busy}
                  >
                    <CharacterEditor
                      character={character}
                      commands={commands}
                      section={section}
                      runUpload={(action) => void run(action)}
                      change={(next) => {
                        setDraft(next);
                        setError("");
                      }}
                    >
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            setAddressEnabled(e.target.checked);
                            if (e.target.checked && !primary.trim()) setChatName(suggestion);
                          }}
                        />
                        <span>{t("host.directEnabled")}</span>
                      </label>
                      <AIField label={t("host.chatName")}>
                        <input
                          type="text"
                          placeholder={suggestion}
                          required={enabled || !!otherNames.trim()}
                          value={primary}
                          onChange={(e) => setChatName(e.target.value)}
                        />
                      </AIField>
                      <AIField label={t("characters.aliases")}>
                        <input type="text" value={otherNames} onChange={(e) => setAliases(e.target.value)} />
                      </AIField>
                      <p className="field-hint">
                        {t("characters.addressHint", { name: primary.trim() || suggestion || t("characters.exampleName") })}
                      </p>
                      {linkedCommands.length > 0 && (
                        <>
                          <p className="field-hint">{t("characters.legacyHint")}</p>
                          {bindings(character.id).map((cmd) => (
                            <label className="checkbox" key={cmd.trigger}>
                              <input
                                type="checkbox"
                                checked={Object.hasOwn(legacy, cmd.trigger) ? legacy[cmd.trigger] : cmd.enabled}
                                onChange={(e) => setLegacy({ ...legacy, [cmd.trigger]: e.target.checked })}
                              />
                              <span>!{cmd.trigger} · {t("characters.deprecated")}</span>
                            </label>
                          ))}
                        </>
                      )}
                    </CharacterEditor>
                  </fieldset>
                </form>
                {section === "knowledge" && (
                  <div className="form">
                    <h3>{t("characters.knowledge")}</h3>
                    <p>{t("characters.shared")}</p>
                    {(config.dictionaries ?? []).map((d) => (
                      <p key={d.id}>
                        {d.name} ·{" "}
                        {t(
                          d.enabled
                            ? "characters.enabled"
                            : "characters.disabled",
                        )}
                      </p>
                    ))}
                    <Link to="/interactive/dictionaries">
                      {t("interactive.dictionaries")} ↗
                    </Link>
                  </div>
                )}
                {section === "testing" &&
                  (dirty ? (
                    <p className="notice">{t("characters.saveFirst")}</p>
                  ) : (
                    <CharacterPreview
                      images={character.images}
                      key={JSON.stringify(character)}
                      characterID={character.id}
                      limit={config.limits.input_max_chars}
                    />
                  ))}
                {section === "usage" && (
                  <div className="form">
                    <h3>{t("characters.usage")}</h3>
                    <p>
                      {t(
                        character.speech_disabled
                          ? "characters.speechOff"
                          : "characters.speechOn",
                      )}
                    </p>
                    {enabled && <p>{t("host.chatName")} · {[primary, otherNames].filter(Boolean).join(", ")}</p>}
                    {linkedCommands.length ? (
                      bindings(character.id).map((cmd) => (
                        <p key={cmd.trigger}>
                          !{cmd.trigger} · {t("characters.deprecated")} ·{" "}
                          {t(
                            cmd.enabled
                              ? "characters.enabled"
                              : "characters.disabled",
                          )}
                        </p>
                      ))
                    ) : (
                      <p>{t("characters.noCommands")}</p>
                    )}
                    <p>
                      {t("characters.characterID")} <code>{character.id}</code>
                    </p>
                    <Button
                      type="button"
                      disabled={
                        dirty || busy || config.host_id === character.id
                      }
                      onClick={() =>
                        void run(async () => {
                          await runtime.updateConfig(
                            (latest) => ({
                              ...latest,
                              ai_messages: {
                                ...latest.ai_messages!,
                                host_id: character.id,
                              },
                            }),
                            "host",
                          );
                          setFeedback(t("ai.saved"));
                        })
                      }
                    >
                      {t(
                        config.host_id === character.id
                          ? "host.title"
                          : "host.assign",
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      disabled={
                        dirty || busy || config.host_id === character.id
                      }
                      onClick={(event) => {
                        event.currentTarget.focus();
                        setError("");
                        setDeleting(true);
                      }}
                    >
                      {t("ai.removeCharacter")}
                    </Button>
                  </div>
                )}
              </div>
              <footer className="pult-actions">
                {error && !deleting ? (
                  <p
                    className="field-error"
                    role="alert"
                    tabIndex={-1}
                    ref={errorRef}
                  >
                    {error}
                  </p>
                ) : (
                  <span
                    role="status"
                    className={dirty ? "pult-dirty" : "pult-success"}
                  >
                    {dirty ? t("pult.unsaved") : feedback}
                  </span>
                )}
                <Button
                  type="button"
                  disabled={busy || !dirty}
                  onClick={guard.cancel}
                >
                  {t("pult.undo")}
                </Button>
                <Button
                  form="character-fields"
                  type="submit"
                  variant="primary"
                  disabled={busy || !dirty}
                >
                  {t(busy ? "characters.saving" : "ai.save")}
                </Button>
              </footer>
            </div>
          </div>
        </>
      )}
      {guard.dialog}
      <Dialog
        id="character-delete"
        open={deleting}
        title={t("ai.removeCharacter")}
        onClose={() => {
          if (!busy) setDeleting(false);
        }}
        actions={
          <>
            <Button
              type="button"
              disabled={busy}
              onClick={() => setDeleting(false)}
            >
              {t("characters.cancel")}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={busy || !character || config.host_id === character.id}
              onClick={() => {
                if (character) void run(() => deleteCharacter(character.id));
              }}
            >
              {t("ai.removeCharacter")}
            </Button>
          </>
        }
      >
        <p>
          <strong>{character?.label}</strong>
        </p>
        <p>{t("characters.deleteHint")}</p>
        {linkedCommands.length > 0 && (
          <p>
            {t("characters.deleteCommands")} {linkedCommands.join(", ")}
          </p>
        )}
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
      </Dialog>
    </div>
  );
}
