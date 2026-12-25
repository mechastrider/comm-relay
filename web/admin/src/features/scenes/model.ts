import { ApiError, request } from "../../services/api";
import type { Translate } from "../../app/locale";
export type Cue = {
  id: string;
  kind: "line" | "streamer" | "wait" | "pause";
  character?: string;
  image?: string;
  audio?: string;
  take?: string;
  take_inputs?: {
    character: string;
    text: string;
    image: string;
    voice_id: string;
    delivery: string;
  };
  hint?: string;
  millis?: number;
  text?: string;
};
export type Scene = {
  id: string;
  title: string;
  description?: string;
  context?: string;
  script_only?: string[];
  cast: Record<string, string>;
  cues: Cue[];
};
export type Episode = {
  id: string;
  title: string;
  description?: string;
  context?: string;
  streamer?: string;
  viewers?: string;
  scenes: Scene[];
};
export type Library = {
  revision: string;
  edit_revision: string;
  episodes: Episode[];
  policy: { drop_awards: boolean; drop_progress: boolean };
  ready?: Record<string, boolean>;
  sounds?: Record<
    string,
    {
      available: boolean;
      compatible: boolean;
      portrait: boolean;
      expected: string;
    }
  >;
  portraits?: Record<string, string>;
};
export const normalize = (l: Library): Library => ({
  ...l,
  episodes: (l.episodes ?? []).map((e) => ({
    ...e,
    scenes: (e.scenes ?? []).map((sc) => ({
      ...sc,
      cast: sc.cast ?? {},
      cues: sc.cues ?? [],
    })),
  })),
});
export const loadLibrary = () =>
  request<Library>("/api/scenes").then(normalize);
export const message = (e: unknown, t: Translate) =>
  e instanceof ApiError && e.status === 409
    ? t("scenes.conflict")
    : t("scenes.failed") + (e instanceof ApiError ? " " + e.message : "");
export const ready = (sc: Scene, l: Library) =>
  sc.cues.every((q) => q.kind !== "line" || l.ready?.[q.id]);

// A scene owns its cues. Editing an episode never replaces its child records.
export type Draft =
  | { kind: "settings"; value: Library["policy"] }
  | { kind: "episode"; value: Episode; position: number; remove?: boolean }
  | {
      kind: "scene";
      parent: string;
      value: Scene;
      position: number;
      remove?: boolean;
    };

function place<T extends { id: string }>(
  list: T[],
  record: T,
  position: number,
  remove = false,
) {
  const result = list.filter((item) => item.id !== record.id);
  if (!remove) result.splice(position, 0, record);
  return result;
}

export function project(library: Library, draft?: Draft): Library {
  if (!draft) return library;
  if (draft.kind === "settings") return { ...library, policy: draft.value };
  if (draft.kind === "episode") {
    const previous = library.episodes.find((e) => e.id === draft.value.id);
    return {
      ...library,
      episodes: place(
        library.episodes,
        { ...draft.value, scenes: previous?.scenes ?? [] },
        draft.position,
        draft.remove,
      ),
    };
  }
  const previous = library.episodes
    .find((e) => e.id === draft.parent)
    ?.scenes.find((s) => s.id === draft.value.id);
  const takes = new Map(previous?.cues.map((q) => [q.id, q]));
  const scene = {
    ...draft.value,
    cues: draft.value.cues.map((q) => {
      const current = takes.get(q.id);
      return current && q.kind === "line"
        ? {
            ...q,
            audio: current.audio,
            take: current.take,
            take_inputs: current.take_inputs,
          }
        : q;
    }),
  };
  return {
    ...library,
    episodes: library.episodes.map((e) =>
      e.id === draft.parent
        ? {
            ...e,
            scenes: place(e.scenes, scene, draft.position, draft.remove),
          }
        : e,
    ),
  };
}
