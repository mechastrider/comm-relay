export const defaultDecisionsModel = "gpt-6-luna";

export interface AIProvider {
  speech_mode?: "" | "stream" | "turbo" | "flash";
  buffer_ms?: number;
  wait_for_complete?: boolean;
  decisions_model?: string;
  disable_decisions_fallback?: boolean;
  preset: string;
  base_url: string;
  model: string;
  service_tier?: string;
  reasoning_effort?: string;
  output_mode: string;
  output_format: string;
  timeout_seconds: number;
}
export interface AIImage {
  voice_id?: string;
  delivery?: string;
  asset?: string;
  id: string;
  command_id: string;
  description: string;
}
export interface AICharacter {
  external?: {enabled:boolean;voice_names:string;relationship:string};
  chat_name?: string;
  chat_address?: { enabled: boolean; names: string[] };
  use_when?: string;
  speech_disabled?: boolean;
  id: string;
  label: string;
  description: string;
  voice_id: string;
  default_delivery: string;
  images: AIImage[];
}
export interface KeywordRule {
 id:string; name:string; groups:string[][]; enabled:boolean; instruction:string;
 character_id?:string; image_ids?:string[]; allow_typo:boolean; exact_match?:boolean; priority_over_names?:boolean;
}
export interface AIChatContextSettings {
  dialogue_pairs: number;
  dialogue_bytes: number;
  twitch_quote: boolean;
  recent_messages: number;
  recent_window_seconds: number;
}
export interface DictionaryArticle { id:string; dictionary_id:string; title:string; aliases:string[]; text:string }
export interface AISettings {
 moderation?: {profile:string;custom_instructions:string};
 dialogue?: {disabled:boolean;no_followup:boolean;window_seconds:number;warn_seconds:number};
  secondary_check?: boolean;
  external?: {enabled:boolean;name:string;role:string;recent_chat:boolean;hide_question:boolean;cooldown_seconds:number;requests_per_hour:number};
 dictionaries?:{ id:string; name:string; enabled:boolean }[];
 articles?:DictionaryArticle[];
 keyword_rules?:KeywordRule[];
  host_id?: string;
  reactions?: Record<string, {enabled: boolean; instruction: string; use_history?:boolean}>;
  paused?: boolean;
  commands?: { trigger: string; character_id: string; enabled: boolean }[];
  llm: AIProvider;
  tts: AIProvider;
  stream_context: string;
  denylist: string[];
  limits: Record<string, number>;
  chat_context?: AIChatContextSettings;
  characters: AICharacter[];
}
export interface AIJob {
 moderation_profile?:string; moderation_stage?:string;
 keyword_candidates?: {rule_id:string;name:string;words:string[];approximate:boolean}[];
  streamer?:boolean;
  platform?: string;
  message_id?: string;
 keyword?:KeywordRule;
  reaction?: string;
  character_name?: string;
  updated_at?: string;
  kind?: string;
  target_id?: string;
  id: string;
  revision: number;
  state: string;
  name: string;
  original_text: string;
  reason_code?: string;
  reason?: string;
  error_code?: string;
  retryable?: boolean;
  failure?: { stage: string; queue: string; wait_seconds?: number; field?: string; rule?: string };
  created_at: string;
  expires_at: string;
  review_expires_at?: string;
  usage: unknown[] | null;
  stage_timings: Record<string, number>;
  prepared?: {
    display_text: string;
    segments: { text: string; delivery: string }[];
    character_id: string;
    image_id: string;
  };
  presentation: { image_asset: string };
}
export interface AIPage {
  capture?: boolean;
  items: AIJob[];
  next_cursor?: string;
  service_state: string;
  speech_state?: string;
  credentials: Record<string, boolean>;
}
export const deliveries = [
  "neutral",
  "warm",
  "excited",
  "dry",
  "urgent",
  "whisper",
];
export const presets: Record<string, { url: string }> = {
  openai: { url: "https://api.openai.com/v1" },
  openrouter: {
    url: "https://openrouter.ai/api/v1",
  },
  routerai: { url: "https://routerai.ru/api/v1" },
  polza: { url: "https://polza.ai/api/v1" },
};
