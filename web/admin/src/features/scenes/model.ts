import { ApiError, request } from "../../services/api";
import type { Translate } from "../../app/locale";
export type Cue = {
  id: string;
  kind: "line" | "streamer" | "wait" | "pause";
  character?: string;
  image?: string;
  audio?: string;
  take?: string;
  hint?: string;
  millis?: number;
  text?: string;
};
export type Scene = {
  id: string;
  title: string;
  description?: string;
  context?: string;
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
  episodes: Episode[];
  policy: { drop_awards: boolean; drop_progress: boolean };
  ready?: Record<string, boolean>;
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
