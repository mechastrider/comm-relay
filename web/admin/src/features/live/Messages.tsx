import { forceSpeech, remainingLabel, isSpeechCooldown } from "../../../../shared/speech-cooldown";
import { aiSeverity } from "../../../../shared/ai-status";
import { createAIReview } from "../../../../shared/ai-review";
import { Button } from "../../components/Button";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useLocale } from "../../app/locale";
import { useRuntime } from "../../app/runtime";
import { useResource } from "../../services/resource";
import { useMessages } from "./MessagesProvider";
import { MessageActions, type Award } from "./MessageActions";
import {
  Avatar,
  MessageContent,
  OutcomeBadge,
  displayName,
  messageStyle,
  outcomeLabel,
  commandOutcomeChromeKind,
  type PreviewSettings,
} from "./RichMessage";
import { messageKey, type ChatMessage } from "./message-model";

function MessageRow({
  message,
  targeted,
  awards,
  previews,
  now,
}: {
  message: ChatMessage;
  targeted: boolean;
  awards: Award[];
  previews: PreviewSettings;
  now: number;
}) {
  const { t, locale } = useLocale();
  const [feedback, setFeedback] = useState({ text: "", error: false });
  const reviewHost = useRef<HTMLDivElement>(null);
  const focusSource = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!targeted) return;
    focusSource.current?.scrollIntoView({ block: "center" });
    focusSource.current?.focus({ preventScroll: true });
  }, [targeted]);
  const pendingReview = message.is_ai_message && ["review_pending", "failed", "rejected"].includes(message.ai_state || "");
  useEffect(() => {
    const host = reviewHost.current;
    if (!host || !pendingReview) return;
    host.replaceChildren(createAIReview(message.platform, message.id, t, message.ai_state));
    return () => host.replaceChildren();
  }, [pendingReview, message.platform, message.id, message.ai_state, t]);
  const kind = commandOutcomeChromeKind(message.command_outcome, now);
  const date = new Date(message.timestamp);
  const time = Number.isNaN(date.valueOf())
    ? ""
    : new Intl.DateTimeFormat(locale, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(date);
  return (
    <li ref={focusSource} tabIndex={-1}
      className={`message-list__item${kind ? " message-list__item--command-" + kind : ""}`}
      data-ai-severity={message.is_ai_message ? aiSeverity(message.ai_state) : undefined}
      data-message-key={messageKey(message)}
      data-message-platform={message.platform}
      data-message-id={message.id || undefined}
      style={messageStyle(message)}
      aria-label={outcomeLabel(message, now, t) || undefined}
    >
      <Avatar message={message} />
      <div className="message-list__content">
        <div className="message-list__meta">
          <span className="message-list__user">{displayName(message)}</span>
          <span className="message-list__platform">{message.platform}</span>
          <time className="message-list__time" dateTime={message.timestamp}>
            {time}
          </time>
          {!message.is_ai_message && <OutcomeBadge message={message} now={now} />}
          {message.hidden && <span>{t("chat.hiddenMark")}</span>}
          <MessageActions
            message={message}
            awards={awards}
            report={(text, error = false) => setFeedback({ text, error })}
          />
        </div>
        <MessageContent message={message} previews={previews} />
        {message.is_ai_message && (
          <p className="message-list__ai-status" role="status">
            {isSpeechCooldown(message.ai_state) ? t("ai.skip." + message.ai_state) + remainingLabel(message.ai_status?.cooldown_until_ms, now, t) : t("ai.state." + (message.ai_status?.cancellation_reason||message.ai_state || "queued"))}
            {isSpeechCooldown(message.ai_state) && message.ai_status?.kind !== "host_reaction" && <Button type="button" onClick={async () => {
              try { setFeedback({text: await forceSpeech(message.platform, message.id, t), error: false}); }
              catch (err) { setFeedback({text: String(err), error: true}); }
            }}>{t("ai.force")}</Button>}
          </p>
        )}
        {pendingReview && <div ref={reviewHost} />}
        <p
          className="message-list__grant-feedback"
          hidden={!feedback.text}
          role={feedback.error ? "alert" : "status"}
          aria-live={feedback.error ? undefined : "polite"}
        >
          {feedback.text}
        </p>
      </div>
    </li>
  );
}
export function Messages() {
  const { t } = useLocale();
  const { config } = useRuntime();
  const { showHidden,messages, loading, error, refresh } = useMessages();
  const [params] = useSearchParams();
  const source = params.get("source");
  const visible = messages.filter(message => showHidden || !message.hidden);
  const target = source && visible.find(message => message.platform + "|" + message.id === source);
  const missing = !!source && !target && !loading && !error;
  const missingNotice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (missing) missingNotice.current?.scrollIntoView({ block: "nearest" });
  }, [missing, source]);
  const needsSetup =
    !!config &&
    !config.twitch.enabled &&
    !config.youtube.enabled &&
    !config.vk.enabled &&
    !config.goodgame?.enabled;
  const { data: catalog } = useResource<{ awards: Award[] }>("/api/awards");
  const [now, setNow] = useState(Date.now);
  const panel = useRef<HTMLDivElement>(null);
  const scroll = useRef({ bottom: true, top: 0, height: 0 });
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    if (scroll.current.bottom) node.scrollTop = node.scrollHeight;
    else
      node.scrollTop = Math.max(
        0,
        scroll.current.top + node.scrollHeight - scroll.current.height,
      );
    scroll.current = {
      bottom: node.scrollHeight - node.scrollTop - node.clientHeight <= 48,
      top: node.scrollTop,
      height: node.scrollHeight,
    };
  }, [messages]);
  const previews = (config?.overlay.image_previews ?? {
    enabled: false,
    allowed_hosts: [],
  }) as unknown as PreviewSettings;
  return (
    <div
      id="live-messages-region"
      className="live-region message-panel"
      ref={panel}
      aria-busy={loading}
      onScroll={(event) => {
        const node = event.currentTarget;
        scroll.current = {
          bottom: node.scrollHeight - node.scrollTop - node.clientHeight <= 48,
          top: node.scrollTop,
          height: node.scrollHeight,
        };
      }}
    >

      <ul id="recent-messages" className="message-list" aria-live="polite">
        {visible.map((message) => (
          <MessageRow
            key={messageKey(message)}
            message={message}
            targeted={message === target}
            awards={catalog?.awards ?? []}
            previews={previews}
            now={now}
          />
        ))}
      </ul>
      {missing && (
        <p role="status" className="empty-state" ref={missingNotice}>{t("ai.sourceMissing")}</p>
      )}
      {!missing && !loading && !error && messages.length === 0 && (
        <div
          id="recent-messages-empty"
          className="empty-state live-region-empty"
        >
          <p>
            {t(needsSetup ? "shell.connectChatHint" : "shell.noMessagesYet")}
          </p>
          {needsSetup && (
            <Link className="btn-physical btn-small" to="/settings/platforms">
              {t("shell.connectPlatform")}
            </Link>
          )}
        </div>
      )}
      {loading && (
        <p id="live-messages-loading" className="empty-state">
          {t("state.loading")}
        </p>
      )}
      {error && (
        <div
          id="live-messages-error"
          className="notice notice--error live-region-error"
        >
          <p className="notice__body">{error}</p>
          <Button
            type="button"
            className="state-retry btn-small"
            onClick={() => void refresh()}
          >
            {t("state.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
