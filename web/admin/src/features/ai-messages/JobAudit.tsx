import { useEffect, useState } from "react";
import { useLocale } from "../../app/locale";
import { request } from "../../services/api";

import { ProviderCalls, type ProviderCall } from "./ProviderCalls";

type ChatLine = { platform?:string; author: string; text: string };

interface JobAuditDetail {
  dialogue?: {
    references?: {id:string;dictionary:string;title:string;text:string;match?:string}[];
    history: { question: string; answer: string }[];
    estimated_tokens?: number;
    omitted: number;
    role: string;
    streamer_role?:string;
    relationship?:string;
    stream: string;
    chat?: { quote?: ChatLine; recent?: ChatLine[] };
  };
  calls?: ProviderCall[];
  traces?: unknown[];
}

export function JobAudit({
  id,
  revision,
  dock,
  addressed,
  history = false,
}: {
  id: string;
  revision: number;
  dock: boolean;
  addressed: boolean;
  history?: boolean;
}) {
  const { t } = useLocale();
  const [detail, setDetail] = useState<JobAuditDetail>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void request<JobAuditDetail>(
      "/api/ai-messages/detail?id=" +
        encodeURIComponent(id) +
        (dock ? "" : "&traces=true"),
      { signal: controller.signal },
    )
      .then((value) => {
        if (!controller.signal.aborted) {
          setDetail(value);
          setError("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(t("ai.auditError"));
      });
    return () => controller.abort();
  }, [id, revision, dock, t]);
  if (error) return <p role="alert">{error}</p>;
  if (!detail) return <p role="status">{t("state.loading")}</p>;
  const d = detail.dialogue;
  return (
    <>
      {history && <ProviderCalls calls={detail.calls ?? []} traces={dock ? [] : detail.traces ?? []} />}
      {addressed && !d && <p>{t("ai.auditUnavailable")}</p>}
      {d && (
        <details open={!history}>
          <summary>{t("ai.memory")}</summary>
          {!d.history.length && !d.omitted && <p>{t("ai.noMemory")}</p>}
          <ol>
            {d.history.map((pair, i) => (
              <li key={i}>
                <p>{pair.question}</p>
                <p>{pair.answer}</p>
              </li>
            ))}
          </ol>
          {d.estimated_tokens !== undefined && (
            <p>
              {t("ai.estimatedTokens")} {d.estimated_tokens}
            </p>
          )}
          {d.omitted > 0 && (
            <p>
              {t("ai.omitted")} {d.omitted}
            </p>
          )}
          {d.references?.map(ref=><p key={ref.id}><strong>{ref.dictionary} · {ref.title}</strong> ({ref.match || t("dict.previous")})<br/>{ref.text}</p>)}
          {d.chat?.quote && (
            <section>
              <strong>{t("ai.chatContext.quote")}</strong>
              <p>{d.chat.quote.author} · {d.chat.quote.text}</p>
            </section>
          )}
          {!!d.chat?.recent?.length && (
            <section>
              <strong>{t("ai.chatContext.recent")}</strong>
              <ol>
                {d.chat.recent.map((line, index) => (
                  <li key={index}>{line.platform && line.platform+" · "}{line.author} · {line.text}</li>
                ))}
              </ol>
            </section>
          )}
          <details>
            <summary>{t("ai.contextSnapshot")}</summary>
            <p>{d.role}</p>
            <p>{d.stream}</p>
            {d.streamer_role && <p>{t("external.role")} · {d.streamer_role}</p>}
            {d.relationship && <p>{t("external.relationship")} · {d.relationship}</p>}
          </details>
        </details>
      )}
      {!history && detail.calls?.map((call, i) => (
        <section key={i}>
          <strong>{t("ai.call." + call.stage)}</strong>
          <p>
            {call.provider} · {call.model} · {call.elapsed_ms} ms ·{" "}
            {t("ai.call." + call.outcome)}
          </p>
          {call.stage !== "synthesize" && (
            <p>
              {t("ai.tokens")}: {call.usage?.prompt_tokens ?? t("ai.unknown")} /{" "}
              {call.usage?.completion_tokens ?? t("ai.unknown")}
            </p>
          )}
          <p>
            {t("ai.cost")}: {call.usage?.cost ?? t("ai.unknown")}
          </p>
        </section>
      ))}
      {!history && !dock && !!detail.traces?.length && (
        <details>
          <summary>{t("ai.traces")}</summary>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {JSON.stringify(detail.traces, null, 2)}
          </pre>
        </details>
      )}
    </>
  );
}
