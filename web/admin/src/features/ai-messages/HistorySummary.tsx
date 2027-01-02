import { Link } from "react-router";
import { useLocale } from "../../app/locale";
import { describeFailure, describeReason } from "./errors";
import type { AIJob } from "./types";

function HistoryLink({ dock, to, children }: { dock: boolean; to: string; children: string }) {
  return dock
    ? <a href={"/#" + to} target="_top">{children}</a>
    : <Link to={to}>{children}</Link>;
}

export function HistorySummary({ job, dock = false }: { job: AIJob; dock?: boolean }) {
  const { t, locale } = useLocale();
  const character =
    job.character_name || job.prepared?.character_id || job.target_id;
  const spoken = job.prepared?.segments
    ?.map((segment) => segment.text)
    .join(" ");
  const banner = job.prepared?.display_text;
  return (
    <section className="ai-history">
      <header className="ai-history__identity">
        {job.presentation?.image_asset && (
          <img
            alt=""
            src={
              "/overlay/assets/" +
              encodeURIComponent(job.presentation.image_asset)
            }
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
        <div>
          {character && <strong>{character}</strong>}
          {job.keyword && (
            <HistoryLink dock={dock}
              to={
                "/interactive/reactions?rule=" +
                encodeURIComponent(job.keyword.id)
              }
            >
              {job.keyword.name}
            </HistoryLink>
          )}
          {job.keyword && job.message_id && (
            <HistoryLink dock={dock}
              to={
                "/live?source=" +
                encodeURIComponent(job.platform + "|" + job.message_id)
              }
            >
              {t("ai.original")}
            </HistoryLink>
          )}
          <time dateTime={job.created_at}>
            {new Date(job.created_at).toLocaleString(locale)}
          </time>
        </div>
        <strong className="ai-history__status" data-state={job.state}>
          {t("ai.state." + job.state)}
        </strong>
      </header>
      {job.error_code && (
        <div role="alert" className="field-error">
          {describeFailure(job, t)}{" "}
          <small>{t("ai.jobId", { id: job.id })}</small>
        </div>
      )}
      {job.moderation_profile && (
        <small>
          {t("mod." + job.moderation_profile)} ·{" "}
          {job.streamer ? "MechComm" : job.platform}
          {job.moderation_stage && " · " + t("mod." + job.moderation_stage)}
        </small>
      )}
      {job.keyword_candidates?.map((c) => (
        <p key={c.rule_id}>
          {c.rule_id === job.keyword?.id ? "✓ " : ""}
          {c.name} {c.approximate ? "≈" : "="} {c.words.join(" ")}
        </p>
      ))}
      {job.reason && <p>{describeReason(job, t)}</p>}
      <div className="ai-history__texts">
        <section>
          <h3>{t("ai.original")}</h3>
          <small>{job.name}</small>
          <p>{job.original_text}</p>
        </section>
        {(banner || spoken) && (
          <section>
            {banner && (
              <>
                <h3>{t("ai.display")}</h3>
                <p>{banner}</p>
              </>
            )}
            {spoken && spoken !== banner && (
              <>
                <h3>{t("ai.spoken")}</h3>
                <p>{spoken}</p>
              </>
            )}
          </section>
        )}
      </div>
    </section>
  );
}
