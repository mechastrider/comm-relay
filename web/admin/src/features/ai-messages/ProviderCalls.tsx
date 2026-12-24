import { useLocale } from "../../app/locale";

export interface ProviderCall {
  stage: string;
  model: string;
  provider: string;
  elapsed_ms: number;
  outcome: string;
  service_tier?: string;
  usage?: { cached_tokens?: number; reasoning_tokens?: number; prompt_tokens?: number; completion_tokens?: number; cost?: number };
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function Json({ value }: { value: unknown }) {
  return <pre>{JSON.stringify(value, null, 2)}</pre>;
}

const promptLabels: Record<string, string> = {
  viewer_text: "ai.original", original: "ai.original", display_text: "ai.display",
  spoken_text: "ai.spoken", viewer_name: "ai.banner.viewer", catalog: "ai.characters",
  history: "ai.memory", stream_context: "ai.context", recent_chat: "ai.chatContext.recent",
  quoted_chat_message: "ai.chatContext.quote", keyword_candidates: "keywords.title",
  operator_instruction: "keywords.instruction", lore_references: "ai.loreReferences",
};

function MessageBody({ content }: { content: unknown }) {
  const { t } = useLocale();
  if (typeof content !== "string") return <Json value={content} />;
  let parsed: unknown;
  try { parsed = JSON.parse(content); } catch { /* Plain-text prompt. */ }
  if (!object(parsed)) return <p>{content}</p>;
  return <div>{Object.entries(parsed).map(([field, value]) => {
    const label = Object.hasOwn(promptLabels, field) ? t(promptLabels[field]) : field;
    if (value === null || value === "" || (Array.isArray(value) && !value.length)) return null;
    if (typeof value === "string") return <div key={field}><small>{label}</small><p>{value}</p></div>;
    return <details key={field}><summary>{label}</summary><Json value={value} /></details>;
  })}</div>;
}

function Trace({ trace }: { trace: unknown }) {
  const { t } = useLocale();
  const { request, result } = object(trace) ? trace : {};
  const messages = object(request) && Array.isArray(request.messages) ? request.messages : [];
  return <>
    {messages.length > 0 && <section><h4>{t("ai.auditRequest")}</h4>
      {messages.map((message: unknown, index: number) => {
        if (!object(message)) return <Json key={index} value={message} />;
        const role = String(message.role ?? "");
        const label = ["system", "user", "assistant"].includes(role) ? t("ai.role." + role) : role;
        return role === "system"
          ? <details key={index}><summary>{label}</summary><MessageBody content={message.content} /></details>
          : <div key={index}><strong>{label}</strong><MessageBody content={message.content} /></div>;
      })}
    </section>}
    {object(request) && typeof request.text === "string" && <section><h4>{t("ai.auditRequest")}</h4><p>{request.text}</p></section>}
    {result != null && <section><h4>{t("ai.auditResponse")}</h4>
      {object(result) && (result.display_text || result.decision || result.input_decision)
        ? <><p>{String(result.display_text || result.decision || result.input_decision)}</p>
          {typeof result.reason === "string" && result.reason && <p>{result.reason}</p>}</>
        : <Json value={result} />}
    </section>}
    <details><summary>{t("ai.auditJson")}</summary><Json value={trace} /></details>
  </>;
}

export function ProviderCalls({ calls, traces }: { calls: ProviderCall[]; traces: unknown[] }) {
  const { t } = useLocale();
  if (!calls.length && !traces.length) return null;
  // Partial capture can omit any attempt. Only pair unambiguous stage groups.
  const paired = new Set<number>();
  const firstFailed = calls.findIndex(call => call.outcome === "failed");
  return <section className="ai-call-list"><h3>{t("ai.traces")}</h3>
    {calls.length > 0 && <small>{t("ai.providerTotal")}: {calls.reduce((sum, call) => sum + call.elapsed_ms, 0)} ms</small>}
    {calls.map((call, index) => {
      const group = calls.filter(item => item.stage === call.stage);
      const matching = traces.map((trace, i) => object(trace) && trace.stage === call.stage ? i : -1).filter(i => i >= 0);
      const traceIndex = group.length === matching.length ? matching[group.indexOf(call)] : undefined;
      if (traceIndex !== undefined) paired.add(traceIndex);
      return <details className="ai-call" key={index} open={index === Math.max(0, firstFailed)}>
        <summary><span className="ai-call__summary">
          <strong>{t("ai.call." + call.stage)}</strong><span>{call.provider} · {call.model}</span>
          <span>{call.elapsed_ms} ms</span><span data-outcome={call.outcome}>{t("ai.call." + call.outcome)}</span>
        </span></summary>
        <div className="ai-call__body">
          {traceIndex !== undefined && <Trace trace={traces[traceIndex]} />}
          <small>{call.stage !== "synthesize" && <>{t("ai.tokens")}: {call.usage?.prompt_tokens ?? t("ai.unknown")} / {call.usage?.completion_tokens ?? t("ai.unknown")} · </>}
            {call.service_tier && <>{t("ai.serviceTier")}: {call.service_tier} · </>}
            {call.usage?.cached_tokens != null && <>{t("ai.cachedTokens")}: {call.usage.cached_tokens} · </>}
            {call.usage?.reasoning_tokens != null && <>{t("ai.reasoningTokens")}: {call.usage.reasoning_tokens} · </>}
            {t("ai.cost")}: {call.usage?.cost ?? t("ai.unknown")}</small>
        </div>
      </details>;
    })}
    {traces.map((trace, i) => !paired.has(i) && <details className="ai-call" key={i}>
      <summary>{object(trace) && typeof trace.stage === "string" ? t("ai.call." + trace.stage) : t("ai.auditRequest")}</summary>
      <div className="ai-call__body"><Trace trace={trace} /></div>
    </details>)}
  </section>;
}
