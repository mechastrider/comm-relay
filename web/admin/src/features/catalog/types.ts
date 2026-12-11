export interface CatalogRecord {
  id: string;
  name?: string;
  points?: number;
  trigger?: string;
  aliases?: string[];
  action?: string;
  enabled?: boolean;
  cooldown_seconds?: number;
  award_id?: string;
  splash_template?: string;
  sound?: string;
  duration_ms?: number;
  phrase_rule?: { enabled: boolean; allow_typo: boolean; groups: string[][]; pause_seconds?: number };
  effect_density_pct?: number;
  image_asset?: string;
  sound_file?: string;
  image_fit?: string;
  image_size_pct?: number;
  sound_volume?: number;
  layout?: string;
}
export interface CatalogDraft {
  name: string;
  points: string;
  trigger: string;
  aliases: string;
  action: string;
  enabled: boolean;
  cooldown_seconds: string;
  award_id: string;
  splash_template: string;
  sound: string;
  duration_ms: string;
  phrase_enabled: boolean;
  phrase_groups: string;
  phrase_typo: boolean;
  phrase_pause: string;
  effect_density_pct: string;
  image_asset: string;
  sound_file: string;
  image_fit: string;
  image_size_pct: string;
  sound_volume: string;
  layout: string;
}
