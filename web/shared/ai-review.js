// Operator surfaces fetch the exact review revision separately from public status frames.
export function createAIReview(platform, messageID, t, state = "review_pending", onDecision) {
  const panel = document.createElement("div");
  panel.className = "ai-inline-review";
  const feedback = document.createElement("p");
  feedback.setAttribute("role", "status");

  function button(label, action) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "btn-physical btn-small";
    node.textContent = t(label);
    node.addEventListener("click", action);
    return node;
  }

  async function load(errorKey = "") {
    if (!errorKey) {
      panel.replaceChildren(feedback);
      feedback.textContent = t("state.loading");
    } else {
      feedback.textContent = t(errorKey);
    }
    try {
      const response = await fetch(state === "review_pending" ? "/api/ai-messages?state=review_pending&limit=100" : "/api/ai-messages?limit=100", { cache: "no-store" });
      if (!response.ok) throw new Error("review list unavailable");
      const page = await response.json();
      const job = page.items.find(item => item.platform === platform && item.message_id === messageID);
      if (job && state !== "review_pending") {
        const reason = document.createElement("p");
        reason.textContent = job.reason || (job.error_code ? t("ai.error." + job.error_code) : t("ai.state." + job.state));
        const recovery = document.createElement("a");
        recovery.href = "/#/interactive/queue";
        recovery.textContent = t("interactive.queue");
        if (location.pathname.startsWith("/dock/")) {
          recovery.addEventListener("click", event => {
            const toggle = document.querySelector("#open-queue");
            if (toggle) { event.preventDefault(); toggle.click(); }
          });
        }
        panel.replaceChildren(reason, recovery);
        return;
      }
      if (!job?.prepared) {
        panel.replaceChildren(feedback);
        feedback.textContent = t("ai.reviewClosed");
        return;
      }
      const spoken = document.createElement("p");
      spoken.textContent = t("ai.spoken") + ": " + job.prepared.segments.map(segment => segment.text).join(" ");
      const reason = document.createElement("p");
      reason.textContent = ["decision_review", "decision_reject", "verification_unavailable"].includes(job.reason_code)
        ? t("ai." + job.reason_code) : job.reason || "";
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = t("ai.display");
      const display = document.createElement("p");
      display.textContent = job.prepared.display_text;
      const character = document.createElement("p");
      character.textContent = [job.keyword?.name || t(job.reaction ? "host."+job.reaction : job.kind==="character_reply" ? "ai.direct" : "interactive.speech"),job.name,job.character_name || job.prepared.character_id, job.prepared.image_id].filter(Boolean).join(" / ");
      details.append(summary, display);
      if (job.kind === "character_reply") {
        const memory = document.createElement("details");
        const title = document.createElement("summary");
        title.textContent = t("ai.memory");
        const content = document.createElement("div");
        content.setAttribute("role", "status");
        memory.append(title, content);
        let loaded = false;
        memory.addEventListener("toggle", async () => {
          if (!memory.open || loaded) return;
          loaded = true;
          content.textContent = t("state.loading");
          try {
            const response = await fetch("/api/ai-messages/detail?id=" + encodeURIComponent(job.id), {cache: "no-store"});
            if (!response.ok) throw new Error("job detail unavailable");
            const {dialogue} = await response.json();
            content.replaceChildren();
            if (!dialogue) {
              content.textContent = t("ai.auditUnavailable");
              return;
            }
            if (!dialogue.history.length && !dialogue.omitted) content.textContent = t("ai.noMemory");
            for (const pair of dialogue.history) {
              const question = document.createElement("p");
              const answer = document.createElement("p");
              question.textContent = pair.question;
              answer.textContent = pair.answer;
              content.append(question, answer);
            }
            if (dialogue.omitted) content.append(t("ai.omitted") + " " + dialogue.omitted);
            for (const ref of dialogue.references || []) {
              const line = document.createElement("p");
              line.textContent = ref.dictionary + " · " + ref.title + " (" + (ref.match || t("dict.previous")) + ") — " + ref.text;
              content.append(line);
            }
            const quote = dialogue.chat?.quote;
            const recent = dialogue.chat?.recent;
            if (quote || recent?.length) {
              const label = document.createElement("strong");
              label.textContent = t(quote ? "ai.chatContext.quote" : "ai.chatContext.recent");
              content.append(label);
              for (const line of quote ? [quote] : recent) {
                const text = document.createElement("p");
                text.textContent = line.author + " · " + line.text;
                content.append(text);
              }
            }
          } catch {
            content.textContent = t("ai.auditError");
            loaded = false;
          }
        });
        details.append(memory);
      }
      if (job.presentation?.image_asset) {
        const image = document.createElement("img");
        image.src = "/overlay/assets/" + encodeURIComponent(job.presentation.image_asset);
        image.alt = job.prepared.image_id;
        details.append(image);
      }
      const actions = document.createElement("div");
      actions.className = "ai-inline-review__actions";
      for (const action of ["approve", "reject"]) {
        actions.append(button("ai." + action, async () => {
          for (const control of actions.children) control.disabled = true;
          try {
            const response = await fetch("/api/ai-messages/" + action, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ job_id: job.id, expected_revision: job.revision }),
            });
            if (!response.ok) {
              await load(response.status === 409 ? "ai.error.conflict" : "ai.error.operation");
              return;
            }
            const updated = await response.json();
            feedback.textContent = t("ai.state." + updated.state);
            panel.replaceChildren(feedback);
            onDecision?.(updated);
          } catch {
            await load("ai.error.network");
          }
        }));
      }
      feedback.textContent = errorKey ? t(errorKey) : "";
      panel.replaceChildren(character, spoken, reason, details, actions, feedback);
    } catch {
      feedback.textContent = t("ai.error.network");
      const retry = button("state.retry", () => {
        retry.disabled = true;
        void load(errorKey);
      });
      if (errorKey) feedback.append(retry);
      else panel.replaceChildren(feedback, retry);
    }
  }

  void load();
  return panel;
}
