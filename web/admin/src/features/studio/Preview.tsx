import {useToast} from "../../components/Toasts";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "../../app/locale";
import { previewURL, type Preset, type Surface } from "./model";
import { PreviewView } from "./PreviewView";
import { readPreference, writePreference, copyText } from "./preferences";
import { useRuntime } from "../../app/runtime";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { CharacterPreview, type CharacterPreviewResult } from "../ai-messages/CharacterPreview";
import { useResource } from "../../services/resource";
const prefix = "commRelay.overlayPreview.";
export function Preview({
  effectPreview,
  preset,
  surface,
  follow,
  pinned,
  period,
}: {
  effectPreview?: { loaded: (frame: HTMLIFrameElement) => void; url: string; revision: number; play: () => void; canPlay: boolean };
  preset: Preset;
  surface: Surface;
  follow: string;
  pinned: string;
  period: string;
}) {
  const toast=useToast();
  const { t, locale } = useLocale();
  const ai = useRuntime().config?.ai_messages;
  const [scenario, setScenario] = useState("alert");
  const [editing, setEditing] = useState(false);
  const [characterID, setCharacterID] = useState("");
  const character = ai?.characters?.find(ch => ch.id === characterID) ?? ai?.characters?.[0];
  const [generated, setGenerated] = useState<{ result: CharacterPreviewResult; address: string; name: string } | null>(null);
  const catalog = useResource<{achievements: {id: string; name: string; icon_asset?: string}[]}>(
    surface === "alerts" ? "/api/progression/achievements" : null);
  const items = catalog.data?.achievements ?? [];
  const achievement = items.find(item => scenario === "achievement/" + item.id);
  const settings = useResource<{layout: string; sound: string; sound_volume: number; duration_ms: number}>(
    surface === "alerts" ? "/api/progression/settings" : null);
  const dialogue = surface === "alerts" && (scenario === "reply" || scenario === "custom");
  const [options, setOptions] = useState(() => ({
    mode: readPreference(prefix + "mode", "sample"),
    width: readPreference(prefix + "width", "640"),
    height: readPreference(prefix + "height", "360"),
    background: readPreference(prefix + "background", "scene"),
  }));
  const [overflow, setOverflow] = useState(false),
    [replay, setReplay] = useState(0),
    [failedCopyURL, setFailedCopyURL] = useState("");
  const [readyURL, setReadyURL] = useState(""),
    [failedURL, setFailedURL] = useState("");
  const width = Math.max(240, Math.min(3840, Number(options.width) || 640)),
    height = Math.max(180, Math.min(2160, Number(options.height) || 360));
  const size = `${width}x${height}`;
  const desired =
    previewURL(
      preset,
      surface,
      options.mode,
      options.background,
      locale,
      period,
    ) + (dialogue ? "&scenario=character_reply" : surface === "alerts" ? "&scenario=achievement" : "");
  // Debounce edits within a surface. When switching sources, mounting the
  // previous URL even briefly starts a request that the new frame cancels.
  const [sample, setSample] = useState({ surface, url: desired });
  const presetURL = sample.surface === surface ? sample.url : desired;
  const url = effectPreview ? effectPreview.url + "&preview_background=" + encodeURIComponent(options.background) : presetURL;
  useEffect(() => {
    const timer = setTimeout(() => setSample({ surface, url: desired }), 120);
    return () => clearTimeout(timer);
  }, [desired, surface]);
  const identity = scenario + (settings.data ? ":configured" : "") + url + ":" + (effectPreview?.revision ?? replay);
  useEffect(() => {
    const timer = setTimeout(() => setFailedURL(identity), 8000);
    return () => clearTimeout(timer);
  }, [identity]);
  const stage = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!stage.current) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      setBounds({ width: rect.width, height: rect.height });
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(
    1,
    Math.max(0, bounds.width - 20) / width,
    Math.max(0, bounds.height - 20) / height,
  );
  const change = (id: string, value: string) => {
    const key = id.replace("overlay-preview-", "");
    if (key === "size") {
      if (value === "custom") return;
      const [width, height] = value.split("x");
      setOptions((current) => ({ ...current, width, height }));
      writePreference(prefix + "width", width);
      writePreference(prefix + "height", height);
    } else {
      setOptions((current) => ({ ...current, [key]: value }));
      writePreference(prefix + key, value);
    }
  };
  const values = {
    ...Object.fromEntries(
      Object.entries(options).map(([key, value]) => [
        "overlay-preview-" + key,
        value,
      ]),
    ),
    "overlay-preview-size": [
      "640x360",
      "800x600",
      "1280x720",
      "480x720",
    ].includes(size)
      ? size
      : "custom",
    "studio-follow-url": follow,
    "studio-follow-url-compact": follow,
    "studio-pinned-url": pinned,
  };
  useEffect(() => {
    if (!overflow) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOverflow(false);
        document.getElementById("overlay-preview-overflow-toggle")?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [overflow]);
  return (
    <PreviewView
      values={values}
      change={change}
      surface={effectPreview ? "effects" : surface}
      replayDisabled={effectPreview && !effectPreview.canPlay}
      overflow={overflow}
      action={(id) => {
        if (id === "overlay-preview-overflow-toggle")
          setOverflow((value) => !value);
        else if (effectPreview) effectPreview.play();
        else setReplay((value) => value + 1);
      }}
      url={url}
      frameKey={identity}
      loaded={(event) => {
        setReadyURL(identity);
        effectPreview?.loaded(event.currentTarget);
        if (!dialogue && settings.data && url.includes("scenario=achievement")) {
          const content = scenario === "level"
            ? {level: {title: t("studio.sampleLevelTitle"), emblem: "chevron_3"}}
            : {achievements: [achievement ?? {name: t("studio.sampleAchievementName")}]};
          event.currentTarget.contentWindow?.postMessage({type: "studio_achievement_preview",
            frame: {...settings.data, type: "viewer_progression", display_name: t("studio.sampleViewer"), ...content}}, location.origin);
        }
        if (!dialogue || !url.includes("scenario=character_reply")) return;
        const custom = scenario === "custom" ? generated : null;
        const result = custom?.result;
        event.currentTarget.contentWindow?.postMessage({
          type: "studio_character_preview",
          alert: {
            ...result?.presentation,
            name: t("studio.sampleViewer"),
            character_name: custom?.name ?? t("studio.sampleCharacter"),
            viewer_text: custom?.address ?? t("studio.sampleAddress"),
            response_text: result?.prepared.display_text ?? t("studio.sampleReply"),
            duration_ms: ((result?.duration_seconds ?? 2) + (ai?.limits.banner_hold_seconds ?? 4)) * 1000,
          },
          audio: result?.audio && `data:${result.audio_mime};base64,${result.audio}`,
        }, location.origin);
      }}
      stageRef={stage}
      viewportStyle={{
        width,
        height,
        transform: `translate(-50%, -50%) scale(${scale})`,
      }}
      state={
        readyURL === identity
          ? "ready"
          : failedURL === identity
            ? "error"
            : "loading"
      }
      copyStatus={failedCopyURL && (failedCopyURL === follow || failedCopyURL === pinned) ? t("obs.copyManual") : ""}
      copy={(id) => {
        const input = document.getElementById(id) as HTMLInputElement | null;
        const value = input?.value ?? follow;
        void copyText(value, input).then((ok) => {
          setFailedCopyURL(ok ? "" : value);
          if (ok) toast(t("obs.copyCopied"));
        });
      }}
    >
      {surface === "alerts" && <div className="ai-actions">
        <label>{t("studio.alertScenario")} <select value={scenario} onChange={event => {
          setScenario(event.target.value);
          setReplay(value => value + 1);
        }}>
          <option value="alert">{t("studio.sampleAlert")}</option>
          <option value="level">{t("studio.sampleLevel")}</option>
          <optgroup label={t("studio.achievement")}>
            {items.map(item => <option key={item.id} value={"achievement/" + item.id}>{item.name}</option>)}
          </optgroup>
          <option value="reply">{t("studio.characterReply")}</option>
          {generated && <option value="custom">{generated.name}</option>}
        </select></label>
        {(catalog.error || settings.error) && <p role="alert">{(catalog.error || settings.error)?.message}</p>}
        <Button type="button" onClick={() => setEditing(true)}>{t("studio.tryCharacter")}</Button>
        {editing && <Dialog open id="studio-character-preview" title={t("studio.tryCharacter")} onClose={() => setEditing(false)}
          actions={<Button type="button" onClick={() => setEditing(false)}>{t("characters.cancel")}</Button>}>
          {character && ai ? <>
            <label>{t("studio.character")} <select value={character.id} onChange={event => setCharacterID(event.target.value)}>
              {ai.characters.map(ch => <option key={ch.id} value={ch.id}>{ch.label}</option>)}
            </select></label>
            <CharacterPreview key={character.id} characterID={character.id} limit={ai.limits.input_max_chars} onAllowed={(result, address) => {
              setGenerated({result, address, name: character.label});
              setScenario("custom");
              setEditing(false);
              setReplay(value => value + 1);
            }} />
          </> : <p>{t("characters.empty")}</p>}
        </Dialog>}
      </div>}
    </PreviewView>
  );
}
