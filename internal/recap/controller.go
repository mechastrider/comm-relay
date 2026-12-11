package recap

import (
	"context"
	"log/slog"
	"sync"

	"github.com/muonsoft/clog"
)

// State is the ephemeral runtime visibility state for production clients.
type State struct {
	Visible  bool
	Window   *string
	Snapshot *Snapshot
	AllTime  *Presentation
}

// Publisher receives authoritative state after visibility transitions.
type Publisher func(State)

// Controller owns ephemeral hidden/visible recap presentation state.
type Controller struct {
	mu             sync.Mutex
	transitionMu   sync.Mutex
	publishMu      sync.Mutex
	visible        bool
	window         *string
	snapshot       *Snapshot
	allTime        *Presentation
	publish        Publisher
	transitionHook func(string)
	stateHook      func(string)
}

// NewController constructs a controller that starts hidden.
func NewController(publish Publisher) *Controller {
	return &Controller{publish: publish}
}

// Current returns the latest runtime state.
func (c *Controller) Current() State {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.stateLocked()
}

// Show marks a committed snapshot visible and broadcasts the resulting state.
func (c *Controller) Show(snapshot *Snapshot) State {
	state, err := c.ShowAfter(func() (*Snapshot, error) {
		return snapshot, nil
	})
	if err != nil {
		return State{}
	}
	return state
}

// Hide clears runtime visibility without deleting the durable snapshot.
func (c *Controller) Hide() State {
	state, err := c.HideAfter(func() error { return nil })
	if err != nil {
		return State{}
	}
	return state
}

// ShowAfter serializes snapshot capture and runtime visibility. Publication is
// ordered with other completed transitions after storage has released its lock.
func (c *Controller) ShowAfter(capture func() (*Snapshot, error)) (State, error) {
	c.beforeTransition("show")
	c.transitionMu.Lock()
	snapshot, err := capture()
	if err != nil {
		c.transitionMu.Unlock()
		return State{}, err
	}
	state := c.showLocked(snapshot)
	c.afterStateTransition("show")
	c.publishMu.Lock()
	c.transitionMu.Unlock()
	c.emit(state)
	c.publishMu.Unlock()
	return state, nil
}

// ShowAllAfter serializes all-time presentation compute and runtime visibility.
func (c *Controller) ShowAllAfter(compute func() (*Presentation, error)) (State, error) {
	c.beforeTransition("show-all")
	c.transitionMu.Lock()
	presentation, err := compute()
	if err != nil {
		c.transitionMu.Unlock()
		return State{}, err
	}
	state := c.showAllLocked(presentation)
	c.afterStateTransition("show-all")
	c.publishMu.Lock()
	c.transitionMu.Unlock()
	c.emit(state)
	c.publishMu.Unlock()
	return state, nil
}

// HideAfter serializes a successful external transition, such as committing a
// new stream session, with the resulting hidden recap state.
func (c *Controller) HideAfter(commit func() error) (State, error) {
	return c.HideIfAfter(func() (bool, error) { return true, commit() })
}

// HideIfAfter publishes a hidden state only when the external transition took place.
func (c *Controller) HideIfAfter(commit func() (bool, error)) (State, error) {
	c.beforeTransition("hide")
	c.transitionMu.Lock()
	changed, err := commit()
	if err != nil {
		c.transitionMu.Unlock()
		return State{}, err
	}
	if !changed {
		state := c.Current()
		c.transitionMu.Unlock()
		return state, nil
	}
	state := c.hideLocked()
	c.afterStateTransition("hide")
	c.publishMu.Lock()
	c.transitionMu.Unlock()
	c.emit(state)
	c.publishMu.Unlock()
	return state, nil
}

func (c *Controller) showLocked(snapshot *Snapshot) State {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.visible = true
	window := WindowSession
	c.window = &window
	c.allTime = nil
	if snapshot != nil {
		cloned := *snapshot
		c.snapshot = &cloned
	} else {
		c.snapshot = nil
	}
	return c.stateLocked()
}

func (c *Controller) showAllLocked(presentation *Presentation) State {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.visible = true
	window := WindowAll
	c.window = &window
	c.snapshot = nil
	if presentation != nil {
		cloned := *presentation
		c.allTime = &cloned
	} else {
		c.allTime = nil
	}
	return c.stateLocked()
}

func (c *Controller) hideLocked() State {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.visible = false
	c.window = nil
	c.snapshot = nil
	c.allTime = nil
	return c.stateLocked()
}

// SetTransitionHookForTest installs a deterministic synchronization hook for
// transition-race tests. It must be configured before concurrent use.
func (c *Controller) SetTransitionHookForTest(hook func(string)) {
	c.transitionHook = hook
}

// SetPublisherForTest replaces the publisher for deterministic controller
// tests. It must be configured before concurrent use.
func (c *Controller) SetPublisherForTest(publish Publisher) {
	c.publish = publish
}

// SetStateHookForTest installs a hook after state changes and before
// publication. It must be configured before concurrent use.
func (c *Controller) SetStateHookForTest(hook func(string)) {
	c.stateHook = hook
}

func (c *Controller) beforeTransition(kind string) {
	if c.transitionHook != nil {
		c.transitionHook(kind)
	}
}

func (c *Controller) afterStateTransition(kind string) {
	if c.stateHook != nil {
		c.stateHook(kind)
	}
}

// HideOnNewStream hides recap after a new session commits.
func (c *Controller) HideOnNewStream() State {
	return c.Hide()
}

func (c *Controller) stateLocked() State {
	state := State{Visible: c.visible}
	if !c.visible {
		return state
	}
	if c.window != nil {
		window := *c.window
		state.Window = &window
	}
	if c.window != nil && *c.window == WindowSession && c.snapshot != nil {
		cloned := *c.snapshot
		state.Snapshot = &cloned
	}
	if c.window != nil && *c.window == WindowAll && c.allTime != nil {
		cloned := *c.allTime
		state.AllTime = &cloned
	}
	return state
}

func (c *Controller) emit(state State) {
	if c.publish != nil {
		c.publish(state)
	}
	sessionID := ""
	snapshotID := ""
	if state.Snapshot != nil {
		sessionID = state.Snapshot.SessionID
		snapshotID = state.Snapshot.ID
	}
	window := ""
	if state.Window != nil {
		window = *state.Window
	}
	clog.Info(context.Background(), "stream recap visibility changed",
		slog.String("session_id", sessionID),
		slog.String("snapshot_id", snapshotID),
		slog.String("window", window),
		slog.Bool("visible", state.Visible),
	)
}
