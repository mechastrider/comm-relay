import type { Translate } from "../../app/locale";

const reasons = new Map([
  ["source record is absent", "sourceAbsent"],
  ["explicit restore", "restore"],
  ["explicit selection", "selection"],
  ["deleted at destination", "deleted"],
  ["destination was edited", "edited"],
  ["existing ID has different content", "different"],
  ["both sides changed", "bothChanged"],
  ["using existing dependency by ID", "dependency"],
  ["existing command required", "commandRequired"],
  ["duration only", "duration"],
  ["unsupported portable ID", "invalidID"],
  ["resolve catalog conflicts before replacing shared settings", "shared"],
  ["invalid record filename", "filename"],
  ["case-insensitive filename collision", "collision"],
  ["invalid media name", "mediaName"],
  ["file changed during export", "changed"],
  ["file removed during export", "removed"],
  ["expected one JSON document", "document"],
]);

const reasonsWithDetail = new Map([
  ["unresolved dependency ", "unresolved"],
  ["missing portable portrait: ", "portrait"],
  ["id must match filename ", "matchFilename"],
  ["conflicting media ", "mediaConflict"],
  ["media changed: ", "mediaChanged"],
  ["expected a regular file: ", "regularFile"],
  ["invalid file name ", "invalidFilename"],
  ["symbolic link in managed path: ", "symlink"],
]);

const validationMessages = new Map([
  ["Use at most 32 keyword rules.", "ruleCount"],
  ["Use a valid, unique rule ID.", "ruleID"],
  ["Enter a rule name of 1–100 characters.", "ruleName"],
  ["Enter an instruction of 1–2000 characters.", "instruction"],
  ["Use 1–8 phrase groups.", "groupCount"],
  ["Choose at most 50 emotions.", "emotionCount"],
  ["Select an existing character or assign a host.", "performer"],
  ["Choose an emotion available on the selected character.", "emotion"],
  ["Use 1–32 alternatives per phrase group.", "phraseCount"],
  ["Use a phrase of at most 100 characters containing a letter or digit.", "phrase"],
]);

export function packValidationMessage(message: string, t: Translate): string {
  const key = validationMessages.get(message);
  return key ? t("packs.validation." + key) : message;
}

export function packReason(reason: string, t: Translate): string {
  const key = reasons.get(reason);
  if (key) return t("packs.reason." + key);
  for (const [prefix, detailKey] of reasonsWithDetail) {
    if (reason.startsWith(prefix)) {
      return t("packs.reason." + detailKey, { detail: reason.slice(prefix.length) });
    }
  }
  return reason;
}
