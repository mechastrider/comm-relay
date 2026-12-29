package api

import (
	"context"
	"encoding/json"
	"log/slog"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/muonsoft/clog"

	"github.com/mechastrider/comm-relay/internal/aimessage"
	"github.com/mechastrider/comm-relay/internal/bus"
	"github.com/mechastrider/comm-relay/internal/command"
	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/leaderboard"
	"github.com/mechastrider/comm-relay/internal/observability"
	"github.com/mechastrider/comm-relay/internal/recap"
	"github.com/mechastrider/comm-relay/internal/store"
)

// ViewerIngest applies chat messages to the viewer store and schedules leaderboard updates.
type ViewerIngest struct {
	phraseUntil  map[string]time.Time // Shared across viewers, keyed by effect kind.
	effectsUntil map[string]time.Time // Owned by the serial ingest loop.
	recap        *recap.Controller
	ai           *aimessage.Service
	history      *MessageHistory
	viewerStore  *store.Store
	cfgStore     *config.Store
	publisher    *LeaderboardPublisher
	matcher      *command.Matcher
	hub          *Hub
	avatarWorker AvatarCacheEnqueuer
	visibility   *leaderboard.Controller
}

// AvatarCacheEnqueuer schedules asynchronous portrait cache fetches.
type AvatarCacheEnqueuer interface {
	Enqueue(platform, userID string)
	DeleteOrphanedCache(filename string)
}

func newViewerIngest(
	viewerStore *store.Store,
	cfgStore *config.Store,
	publisher *LeaderboardPublisher,
	matcher *command.Matcher,
	hub *Hub,
	avatarWorker AvatarCacheEnqueuer,
	visibility *leaderboard.Controller,
) *ViewerIngest {
	return &ViewerIngest{
		viewerStore:  viewerStore,
		cfgStore:     cfgStore,
		publisher:    publisher,
		matcher:      matcher,
		hub:          hub,
		avatarWorker: avatarWorker,
		visibility:   visibility,
	}
}

// Run subscribes to chat events until the context is cancelled.
func (v *ViewerIngest) Run(ctx context.Context, b *bus.Bus) {
	if v == nil || v.viewerStore == nil || v.cfgStore == nil {
		return
	}

	events, unsub := b.Subscribe("viewer-ingest")
	defer unsub()

	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-events:
			if !ok {
				return
			}
			if ev.Type != bus.EventChatMessageReceived {
				continue
			}
			v.ingestMessage(ctx, ev.Message)
		}
	}
}

func (v *ViewerIngest) ingestMessage(ctx context.Context, msg bus.ChatMessage) {
	if v.history != nil {
		if msg.Platform == "simulator" {
			v.history.simulationMu.Lock()
			defer v.history.simulationMu.Unlock()
			if msg.Timestamp.Before(v.history.resetAt[msg.UserID]) {
				return
			}
		}
		v.history.record(msg)
	}
	if !msg.Hidden {
		v.handleMessage(ctx, msg)
	}
}

func eligibleStreamActivity(msg bus.ChatMessage) bool {
	return !msg.Hidden && !msg.ServiceMessage && !msg.IsAIMessage && !hasBotBadge(msg.Badges) &&
		strings.TrimSpace(msg.Platform) != "" && strings.TrimSpace(msg.UserID) != ""
}

func hasBotBadge(badges []string) bool {
	return slices.ContainsFunc(badges, func(b string) bool { return strings.EqualFold(strings.SplitN(b, "/", 2)[0], "bot") })
}

// SetRecapController connects automatic stream changes to recap visibility.
func (v *ViewerIngest) SetRecapController(controller *recap.Controller) { v.recap = controller }

func (v *ViewerIngest) startStreamOnNewDay(ctx context.Context, now time.Time, resetHour int) error {
	var started bool
	start := func() (bool, error) {
		var err error
		started, err = v.viewerStore.StartSessionOnNewDay(now, resetHour)
		return started, err
	}
	var err error
	if v.recap != nil {
		_, err = v.recap.HideIfAfter(start)
	} else {
		_, err = start()
	}
	if started {
		v.hub.timerChanged()
		clog.Info(ctx, "stream started on first activity of new stats day", slog.String("stats_day", store.DayKey(now, resetHour)))
		if v.ai != nil {
			v.ai.CancelAll(ctx, "new_stream")
		}
		if v.publisher != nil {
			v.publisher.FlushNow()
		}
	}
	return err
}

func (v *ViewerIngest) admitChatInteraction(ctx context.Context, msg bus.ChatMessage, viewerID, text, target string) {
	if _, err := v.ai.AdmitInteraction(ctx, msg.Platform, msg.ID, viewerID, command.DisplayName(msg.Username, msg.DisplayName), text, target); err != nil {
		kind := "speech"
		if target != "" {
			kind = "character_reply"
		}
		v.ai.ReportAdmission(ctx, msg.Platform, msg.ID, command.DisplayName(msg.Username, msg.DisplayName), kind, err)
	}
}

func (v *ViewerIngest) handleMessage(ctx context.Context, msg bus.ChatMessage) {
	cfg := v.cfgStore.Snapshot()
	now := msg.Timestamp.Local()
	if now.IsZero() {
		now = time.Now()
	}
	if cfg.AutoStartStream && eligibleStreamActivity(msg) {
		if err := v.startStreamOnNewDay(ctx, now, cfg.DayResetHour); err != nil {
			clog.Errorf(ctx, "start stream on new stats day: %w", err)
			return
		}
	}
	event := hostCommand(msg.Message, cfg)
	var addressText, addressTarget string
	priority := v.ai != nil && priorityReaction(msg, cfg)
	if v.ai != nil && event == "" && !priority {
		text, target, matched, natural := classifyChatInteraction(msg, cfg, v.viewerStore)
		if natural {
			addressText, addressTarget = text, target
			observability.Default.RecordAIMessage("address_name")
		} else if matched {
			if target != "" {
				observability.Default.RecordAIMessage("address_legacy")
			}
			viewerID := ""
			if msg.Platform != "" && msg.UserID != "" {
				viewerID = msg.Platform + ":" + msg.UserID
				if id, found := v.viewerStore.ViewerIDForIdentity(msg.Platform, msg.UserID); found {
					viewerID = id
				}
			}
			v.admitChatInteraction(ctx, msg, viewerID, text, target)
			return
		}
	}
	var matchedCmd *store.Command
	if !priority && addressTarget == "" && v.matcher != nil {
		match, parsed := v.matcher.LookupMatch(msg.Message)
		if parsed && match.AmbiguousTypo {
			clog.Debug(ctx, "command match skipped: ambiguous typo",
				slog.String("token", match.Token),
			)
		}
		if match.Command != nil {
			matchedCmd = match.Command
			clog.Debug(ctx, "command matched",
				slog.String("match", match.Kind),
				slog.String("trigger", matchedCmd.Trigger),
			)
		}
	}

	if strings.TrimSpace(msg.Platform) == "" || strings.TrimSpace(msg.UserID) == "" {
		if matchedCmd != nil {
			observability.Default.RecordCommandSuppressed("empty_identity")
			clog.Warn(ctx, "command skipped: empty identity",
				slog.String("trigger", matchedCmd.Trigger),
				slog.String("platform", strings.TrimSpace(msg.Platform)),
				slog.String("message_id", strings.TrimSpace(msg.ID)),
			)
		}
		return
	}

	activity := store.ActivitySettings{
		IntervalSeconds: cfg.ActivityIntervalSeconds,
		SessionLimit:    cfg.ActivitySessionLimit,
		XP:              cfg.ActivityXP,
	}

	result, err := v.viewerStore.ApplyClassifiedChatMutationResult(store.ChatIdentity{
		Platform:    msg.Platform,
		UserID:      msg.UserID,
		Username:    msg.Username,
		DisplayName: msg.DisplayName,
		AvatarURL:   msg.AvatarURL,
	}, activity, cfg.DayResetHour, now, matchedCmd == nil && !fixedHostCommand(msg.Message))
	if err != nil {
		clog.Errorf(ctx, "apply chat to viewer store: %w", err)
		return
	}
	if store.IdentityIsChannelOwner(msg.Platform, msg.Username, msg.DisplayName, msg.UserID, msg.Badges, channelAccounts(cfg)) {
		marked, markErr := v.viewerStore.MarkChannelOwner(msg.Platform, msg.UserID)
		if markErr != nil {
			clog.Errorf(ctx, "mark channel owner: %w", markErr)
		} else if marked {
			clog.Info(ctx, "channel account omitted from leaderboard",
				slog.String("platform", msg.Platform),
				slog.String("user_id", msg.UserID),
			)
		}
	}
	chatViewerID, _ := v.viewerStore.ViewerIDForIdentity(msg.Platform, msg.UserID)

	if v.avatarWorker != nil {
		if result.ReplacedAvatarCache != "" {
			v.avatarWorker.DeleteOrphanedCache(result.ReplacedAvatarCache)
		}
		v.avatarWorker.Enqueue(msg.Platform, msg.UserID)
	}

	if v.publisher != nil {
		v.publisher.Schedule()
	}
	if result.XPChanged && v.visibility != nil {
		if result.MeaningfulRankChange {
			v.visibility.SubmitTrigger(leaderboard.ReasonRankChange)
		} else {
			v.visibility.MarkDirty()
		}
	}

	if priority {
		clog.Debug(ctx, "priority keyword matched", "platform", msg.Platform, "message_id", msg.ID)
		v.tryKeywordReaction(ctx, msg, cfg.AIMessages, chatViewerID, result.SessionID)
		v.publishProgression(ctx, result.Progression, chatViewerID, cfg.DayResetHour, 0)
		return
	}
	if addressTarget != "" {
		v.admitChatInteraction(ctx, msg, chatViewerID, addressText, addressTarget)
		v.publishProgression(ctx, result.Progression, chatViewerID, cfg.DayResetHour, 0)
		return
	}
	if event == "" && result.GreetingKind != "" && result.GreetingSuppressed != "excluded" && cfg.AIMessages.Reactions[string(result.GreetingKind)].Enabled {
		event = string(result.GreetingKind)
	}
	if event != "" && v.ai != nil {
		name := command.DisplayName(msg.Username, msg.DisplayName)
		if _, admitErr := v.ai.AdmitReaction(ctx, msg.Platform, msg.ID, chatViewerID, name, msg.Message, event, result.SessionID); admitErr != nil {
			v.ai.ReportAdmission(ctx, msg.Platform, msg.ID, name, event, admitErr)
		}
	}
	if event == "" && matchedCmd == nil && v.ai != nil && cfg.AIEnabled() && len(cfg.AIMessages.KeywordRules) > 0 {
		v.tryKeywordReaction(ctx, msg, cfg.AIMessages, chatViewerID, result.SessionID)
	}
	v.publishProgression(ctx, result.Progression, chatViewerID, cfg.DayResetHour, 0)

	if matchedCmd == nil && v.matcher != nil && eligibleStreamActivity(msg) && !strings.HasPrefix(strings.TrimSpace(msg.Message), "!") {
		v.tryPhraseEffect(ctx, msg)
	}
	if matchedCmd == nil || v.matcher == nil {
		return
	}

	if store.IsScreenEffect(matchedCmd.Action) && time.Now().Before(v.effectsUntil[matchedCmd.Action]) {
		label := "effect active"
		if strings.HasPrefix(strings.ToLower(cfg.Admin.TimeLocale), "ru") {
			label = "эффект уже идёт"
		}
		outcome := v.matcher.RecordRejectedOutcome(msg.Platform, msg.ID, msg.Platform, msg.UserID, matchedCmd, "effect_active", label)
		v.broadcastCommandOutcome(ctx, msg, outcome)
		observability.Default.RecordCommandSuppressed("effect_active")
		return
	}
	passedCooldown := v.matcher.TryFire(msg.Platform, msg.UserID, matchedCmd)
	if !passedCooldown {
		outcome := v.matcher.RecordMessageOutcome(
			msg.Platform, msg.ID,
			msg.Platform, msg.UserID,
			matchedCmd, false,
		)
		v.broadcastCommandOutcome(ctx, msg, outcome)
		observability.Default.RecordCommandSuppressed("cooldown")
		clog.Debug(ctx, "command suppressed: cooldown",
			slog.String("trigger", matchedCmd.Trigger),
			slog.String("platform", msg.Platform),
			slog.String("user_id", msg.UserID),
		)
		return
	}

	match, _ := v.matcher.LookupMatch(msg.Message)
	operatorLocale := cfg.Admin.TimeLocale

	if command.IsSocialAction(matchedCmd.Action) {
		v.handleSocialCommand(ctx, msg, matchedCmd, match.Remainder, cfg, operatorLocale, now)
		return
	}

	outcome := v.matcher.RecordMessageOutcome(
		msg.Platform, msg.ID,
		msg.Platform, msg.UserID,
		matchedCmd, true,
	)
	v.broadcastCommandOutcome(ctx, msg, outcome)

	observability.Default.RecordCommandFired()
	clog.Info(ctx, "command fired",
		slog.String("trigger", matchedCmd.Trigger),
		slog.String("platform", msg.Platform),
		slog.String("user_id", msg.UserID),
		slog.String("message_id", strings.TrimSpace(msg.ID)),
		slog.String("action", string(matchedCmd.Action)),
	)

	viewerID, ok := v.viewerStore.ViewerIDForIdentity(msg.Platform, msg.UserID)
	if !ok {
		clog.Errorf(ctx, "viewer id for command event: identity not found after apply chat")
		return
	}

	interaction := store.AppendInteractionEventInput{
		Kind:           store.InteractionEventCommand,
		ViewerID:       viewerID,
		CommandID:      matchedCmd.ID,
		CommandTrigger: matchedCmd.Trigger,
		Points:         0,
		Now:            now,
	}
	commandProgression, err := v.viewerStore.AppendInteractionEventResult(interaction)
	if err != nil {
		clog.Errorf(ctx, "append command interaction event: %w", err)
	}
	if store.IsScreenEffect(matchedCmd.Action) {
		v.playEffect(ctx, matchedCmd)
		v.publishProgression(ctx, commandProgression, viewerID, cfg.DayResetHour, 0)
		return
	}
	if matchedCmd.Action == store.CommandActionShowLeaderboard {
		if v.visibility == nil {
			clog.Errorf(ctx, "show leaderboard command: visibility controller unavailable")
			return
		}
		if _, err := v.visibility.Request(ctx, leaderboard.ReasonCommand); err != nil {
			clog.Errorf(ctx, "show leaderboard command: %w", err)
		}
		v.publishProgression(ctx, commandProgression, viewerID, cfg.DayResetHour, 0)
		return
	}

}

func (v *ViewerIngest) handleSocialCommand(
	ctx context.Context,
	msg bus.ChatMessage,
	matchedCmd *store.Command,
	remainder string,
	cfg config.Config,
	operatorLocale string,
	now time.Time,
) {
	result, err := v.viewerStore.ExecuteSocialCommand(store.SocialCommandInput{
		GiverIdentity: store.ChatIdentity{
			Platform:    msg.Platform,
			UserID:      msg.UserID,
			Username:    msg.Username,
			DisplayName: msg.DisplayName,
			AvatarURL:   msg.AvatarURL,
		},
		Command:                *matchedCmd,
		Remainder:              remainder,
		MessagePlatform:        msg.Platform,
		MessageID:              msg.ID,
		DayResetHour:           cfg.DayResetHour,
		BuffsPerAwardPerViewer: cfg.BuffsPerAwardPerViewer,
		BuffMaxUniqueViewers:   cfg.BuffMaxUniqueViewers,
		Now:                    now,
	})
	if err != nil {
		clog.Errorf(ctx, "execute social command: %w", err)
		return
	}

	giverID, _ := v.viewerStore.ViewerIDForIdentity(msg.Platform, msg.UserID)

	if result.Status == command.OutcomeStatusRejected {
		reason := command.RejectReason(result.RejectReason)
		label := command.ReasonLabel(reason, operatorLocale)
		outcome := v.matcher.RecordRejectedOutcome(
			msg.Platform, msg.ID,
			msg.Platform, msg.UserID,
			matchedCmd, string(reason), label,
		)
		v.broadcastCommandOutcome(ctx, msg, outcome)
		observability.Default.RecordCommandSuppressed(string(reason))
		logArgs := []any{
			slog.String("trigger", matchedCmd.Trigger),
			slog.String("reason", string(reason)),
			slog.String("giver_viewer_id", giverID),
		}
		if result.RecipientViewerID != "" {
			logArgs = append(logArgs, slog.String("recipient_viewer_id", result.RecipientViewerID))
		}
		clog.Info(ctx, "command rejected", logArgs...)
		return
	}

	outcome := v.matcher.RecordMessageOutcome(
		msg.Platform, msg.ID,
		msg.Platform, msg.UserID,
		matchedCmd, true,
	)
	v.broadcastCommandOutcome(ctx, msg, outcome)
	observability.Default.RecordCommandFired()
	clog.Info(ctx, "command fired",
		slog.String("trigger", matchedCmd.Trigger),
		slog.String("giver_viewer_id", giverID),
		slog.String("recipient_viewer_id", result.RecipientViewerID),
		slog.String("action", matchedCmd.Action),
	)

	if v.publisher != nil {
		v.publisher.Schedule()
	}
	if result.MeaningfulRankChange && v.visibility != nil {
		v.visibility.SubmitTrigger(leaderboard.ReasonRankChange)
	} else if v.visibility != nil {
		v.visibility.MarkDirty()
	}

	var precedingAwardMs int
	if matchedCmd.Action == store.CommandActionLike && v.hub != nil && result.LikeGrant != nil {
		award, awardErr := v.viewerStore.GetAward(matchedCmd.AwardID)
		if awardErr != nil {
			clog.Errorf(ctx, "load like award for alert: %w", awardErr)
		} else {
			recipientName := command.DisplayName(result.RecipientIdentity.Username, result.RecipientIdentity.DisplayName)
			text := command.SubstituteTemplate(award.SplashTemplate, command.TemplateVars{
				Viewer:   recipientName,
				Streamer: cfg.StreamerDisplayName,
				Points:   award.Points,
				Message:  msg.Message,
			})
			alertPayload, alertErr := awardAlertWirePayload(award, recipientName, result.LikeGrant.AvatarURL, text, award.Points, now, awardAlertContext{
				MessagePlatform: msg.Platform,
				MessageID:       msg.ID,
			})
			if alertErr != nil {
				clog.Errorf(ctx, "like award alert wire payload: %w", alertErr)
			} else {
				v.hub.Broadcast(alertPayload)
				precedingAwardMs = award.DurationMs
				observability.Default.RecordAwardGranted()
			}
		}
	}

	v.publishProgression(ctx, result.GiverProgression, giverID, cfg.DayResetHour, precedingAwardMs)
	if result.RecipientViewerID != "" {
		v.publishProgression(ctx, result.RecipientProgression, result.RecipientViewerID, cfg.DayResetHour, precedingAwardMs)
	}
}

func (v *ViewerIngest) broadcastCommandOutcome(ctx context.Context, msg bus.ChatMessage, outcome command.MessageOutcome) {
	if v.hub == nil || outcome.Trigger == "" {
		return
	}
	platform := strings.TrimSpace(msg.Platform)
	messageID := strings.TrimSpace(msg.ID)
	if platform == "" || messageID == "" {
		return
	}

	payload, err := commandOutcomeWirePayload(
		platform, messageID,
		outcome.Trigger, outcome.Status, outcome.CooldownRemainingMs,
		outcome.Reason, outcome.ReasonLabel,
	)
	if err != nil {
		clog.Errorf(ctx, "command outcome wire payload: %w", err)
		return
	}
	v.hub.Broadcast(payload)
}

func (v *ViewerIngest) publishProgression(ctx context.Context, bundle store.ProgressionResultBundle, viewerID string, dayResetHour, precedingAwardMs int) {
	if v.hub == nil {
		return
	}
	if strings.TrimSpace(viewerID) == "" {
		return
	}
	customAvatarsEnabled := true
	if v.cfgStore != nil {
		customAvatarsEnabled = v.cfgStore.Snapshot().CustomAvatarsEnabled
	}
	if err := publishLiveProgression(ctx, v.hub, v.ai, v.viewerStore, viewerID, dayResetHour, customAvatarsEnabled, bundle, precedingAwardMs); err != nil {
		clog.Errorf(ctx, "publish viewer progression: %w", err)
	}
}

// PublishReplyProgression announces committed reply unlocks. A reply cannot
// cause a level transition, so this path never calls back into the AI worker.
func (v *ViewerIngest) PublishReplyProgression(ctx context.Context, result store.ReplyProgression) {
	cfg := v.cfgStore.Snapshot()
	if err := publishLiveProgression(ctx, v.hub, nil, v.viewerStore, result.ViewerID, cfg.DayResetHour, cfg.CustomAvatarsEnabled, result.Bundle, 0); err != nil {
		clog.Errorf(ctx, "publish character reply progression: %w", err)
	}
}

// SetAIMessages connects experimental command admission before ordinary chat effects.
func (v *ViewerIngest) SetAIMessages(service *aimessage.Service) { v.ai = service }

// SetMessageHistory records chat before it can trigger AI work.
func (v *ViewerIngest) SetMessageHistory(history *MessageHistory) { v.history = history }

// tryKeywordReaction leaves ordinary chat and activity intact when the background job is skipped.
func (v *ViewerIngest) tryKeywordReaction(ctx context.Context, msg bus.ChatMessage, c config.AIMessages, viewer, session string) {
	if msg.Hidden || msg.IsAIMessage || msg.ServiceMessage || hasBotBadge(msg.Badges) || utf8.RuneCountInString(msg.Message) > c.Limits.InputMaxChars {
		return
	}
	if len(c.KeywordRules) == 0 {
		return
	}
	if len(aimessage.MatchKeywords(msg.Message, c.KeywordRules, c.HostID)) == 0 {
		observability.Default.RecordAIMessage("keyword_no_match")
		return
	}
	_, err := v.ai.AdmitKeyword(ctx, msg.Platform, msg.ID, viewer, command.DisplayName(msg.Username, msg.DisplayName), msg.Message, session)
	if err != nil {
		clog.Debug(ctx, "keyword reaction skipped", "reason", err)
	}
}

func (v *ViewerIngest) playEffect(ctx context.Context, cmd *store.Command) {
	if v.effectsUntil == nil {
		v.effectsUntil = make(map[string]time.Time)
	}
	started := time.Now()
	v.effectsUntil[cmd.Action] = started.Add(time.Duration(cmd.DurationMs) * time.Millisecond)
	if v.hub != nil {
		payload, err := json.Marshal(struct {
			Type       string `json:"type"`
			Effect     string `json:"effect"`
			DurationMs int    `json:"duration_ms"`
			DensityPct *int   `json:"effect_density_pct,omitempty"`
			TimingSeed int64  `json:"timing_seed"`
		}{"screen_effect", cmd.Action, cmd.DurationMs, cmd.DensityPct, started.UnixMilli()})
		if err != nil {
			clog.Errorf(ctx, "encode screen effect: %w", err)
		} else {
			v.hub.Broadcast(payload)
		}
	}
}

func (v *ViewerIngest) tryPhraseEffect(ctx context.Context, msg bus.ChatMessage) {
	commands, err := v.viewerStore.ListPhraseEffects()
	if err != nil {
		clog.Errorf(ctx, "list phrase effects: %w", err)
		return
	}
	if len(commands) == 0 {
		return
	}
	message := aimessage.ParsePhraseMessage(msg.Message)
	now := time.Now()
	for _, cmd := range commands {
		rule := cmd.PhraseRule
		if message.Match(rule.Groups, rule.AllowTypo) == nil {
			continue
		}
		if now.Before(v.effectsUntil[cmd.Action]) || now.Before(v.phraseUntil[cmd.Action]) {
			observability.Default.RecordCommandSuppressed("phrase_effect_busy")
			continue
		}
		v.playEffect(ctx, &cmd)
		if v.phraseUntil == nil {
			v.phraseUntil = make(map[string]time.Time)
		}
		v.phraseUntil[cmd.Action] = now.Add(time.Duration(rule.Pause()) * time.Second)
		v.broadcastCommandOutcome(ctx, msg, v.matcher.RecordPhraseEffect(msg.Platform, msg.ID, &cmd))
		observability.Default.RecordCommandFired()
		clog.Info(ctx, "phrase effect fired", "action", cmd.Action, "trigger", cmd.Trigger, "message_id", msg.ID, "platform", msg.Platform)
		return
	}
}
