import { useEffect, useState } from "react";
import { useLocale } from "../../app/locale";
import { useRuntime, useWire } from "../../app/runtime";
import { Button } from "../../components/Button";
import { post } from "../../services/api";
import { useResource } from "../../services/resource";
import {
  normalizeVisibilitySnapshot,
  visibilityControlState,
  visibilitySecondsRemaining,
} from "../../../../dock/leaderboard-controls.js";
import { normalizeViewerContractState } from "../../../../shared/viewer-contract-state.js";

type Visibility = NonNullable<ReturnType<typeof normalizeVisibilitySnapshot>>;
export type PresentationState = NonNullable<
  ReturnType<typeof normalizeViewerContractState>
>;

export function Presentation({
  current,
}: {
  current?: ReturnType<typeof useResource<PresentationState>>;
}) {
  const { t } = useLocale();
  const { config } = useRuntime();
  const board = useResource<Visibility>(
    current ? null : "/api/leaderboard/visibility",
  );
  const standalone = useResource<PresentationState>(
    current ? null : "/api/viewer-contracts/current",
  );
  const task = current ?? standalone;
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [now, setNow] = useState(Date.now);
  const snapshot = board.data;
  const active = task.data?.contract;
  const controls = visibilityControlState(
    snapshot,
    config?.leaderboard_visibility?.display_seconds,
  );

  function refresh() {
    void board.refresh();
    void task.refresh();
  }
  useWire((event) => {
    if (current) return;
    if (event.type === "reconnected") refresh();
    if (event.type === "leaderboard_visibility") {
      const state = normalizeVisibilitySnapshot(event);
      if (state) {
        setNow(Date.now());
        board.receive(state);
      }
    }
    const state = normalizeViewerContractState(event);
    if (state) task.receive(state);
  });
  useEffect(() => {
    if (snapshot?.state !== "timed") return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [snapshot]);

  async function change(action: string) {
    setBusy(true);
    setFailure("");
    const display = action === "contract" || action === "leaderboard";
    try {
      if (display && active) {
        task.receive(
          await post<PresentationState>("/api/viewer-contracts/display", {
            id: active.id,
            content: action,
            visible: task.data?.visible,
          }),
        );
      } else if (!display) {
        board.receive(await post<Visibility>("/api/leaderboard/" + action));
        setNow(Date.now());
      }
    } catch {
      setFailure(display ? "dock.contractActionFailed" : "dock.actionFailed");
      refresh();
    } finally {
      setBusy(false);
    }
  }

  const status =
    snapshot?.state === "timed"
      ? "visibilityTimed"
      : snapshot?.state !== "pinned"
        ? "visibilityHidden"
        : controls.mode === "always"
          ? "visibilityAlways"
          : "visibilityPinned";
  const failed = board.error || task.error;
  return (
    <div className="live-presentation" aria-busy={busy}>
      {snapshot && (
        <div
          className="live-control-row"
          role="group"
          aria-label={t("leaderboardVisibility.heading")}
        >
          <strong role="status">{t("dock." + status)}</strong>
          {snapshot.state === "timed" && (
            <span role="timer">
              {t("dock.secondsRemaining", {
                seconds: visibilitySecondsRemaining(snapshot, now),
              })}
            </span>
          )}
          {controls.mode === "always" ? (
            <Button
              role="switch"
              aria-checked={controls.alwaysChecked}
              disabled={busy}
              onClick={() => void change(controls.alwaysAction)}
            >
              {t("dock.alwaysVisible")}
            </Button>
          ) : (
            <>
              <Button
                disabled={busy || controls.showDisabled}
                onClick={() => void change("show")}
              >
                {t("dock.showFor", { seconds: controls.displaySeconds })}
              </Button>
              <Button
                disabled={busy}
                aria-pressed={controls.pinPressed}
                onClick={() => void change(controls.pinAction)}
              >
                {t(controls.pinPressed ? "dock.resume" : "dock.pin")}
              </Button>
              <Button
                disabled={busy || controls.hideDisabled}
                onClick={() => void change("hide")}
              >
                {t("dock.hide")}
              </Button>
            </>
          )}
        </div>
      )}
      {active && (
        <div
          className="live-control-row"
          role="group"
          aria-label={t("dock.contractMode")}
        >
          <strong>{current ? t("dock.contractMode") : active.title}</strong>
          {["contract", "leaderboard"].map((content) => (
            <Button
              key={content}
              disabled={busy}
              aria-pressed={task.data?.content === content}
              onClick={() => void change(content)}
            >
              {t(
                content === "contract"
                  ? "contracts.objective"
                  : "live.tabLeaderboard",
              )}
            </Button>
          ))}
        </div>
      )}
      {(failed || failure) && (
        <div role="alert" className="live-control-row field-error">
          {t(failure || "dock.visibilityUnavailable")}
          <Button
            onClick={() => {
              setFailure("");
              refresh();
            }}
          >
            {t("state.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
