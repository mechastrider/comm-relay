package config

// DesktopWindow holds the last normal native frame in platform coordinates.
type DesktopWindow struct {
	Platform  string `json:"platform"`
	X         int32  `json:"x"`
	Y         int32  `json:"y"`
	Width     int32  `json:"width"`
	Height    int32  `json:"height"`
	Maximized bool   `json:"maximized"`
}

// Valid checks that the frame can be converted to native rectangle coordinates.
func (w DesktopWindow) Valid() bool {
	const limit = 1 << 24
	return w.Width > 0 && w.Width < limit && w.Height > 0 && w.Height < limit &&
		w.X > -limit && w.X < limit && w.Y > -limit && w.Y < limit
}
