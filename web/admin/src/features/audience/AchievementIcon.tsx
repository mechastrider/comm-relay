import { AlertEmblem } from "../../components/AlertEmblem";

export function AchievementIcon({ asset }: { asset?: string }) {
  return (
    <div className="achievement-icon" aria-hidden="true">
      {asset ? (
        <img src={"/overlay/assets/" + encodeURIComponent(asset)} alt="" />
      ) : (
        <AlertEmblem
          kind="award"
          identifier="progression"
          label="progression"
        />
      )}
    </div>
  );
}
