//go:build wails && windows

package main

import (
	"os"
	"unsafe"

	"github.com/muonsoft/errors"
	"golang.org/x/sys/windows"

	"github.com/mechastrider/comm-relay/internal/config"
)

var (
	user32       = windows.NewLazySystemDLL("user32.dll")
	findWindow   = user32.NewProc("FindWindowW")
	getPlacement = user32.NewProc("GetWindowPlacement")
	setPlacement = user32.NewProc("SetWindowPlacement")
)

// WINDOWPLACEMENT uses workspace coordinates and retains normal bounds while zoomed.
type windowPlacement struct {
	Length, Flags, ShowCmd   uint32
	MinPosition, MaxPosition struct{ X, Y int32 }
	Normal                   windows.Rect
}

func currentPlacement() (uintptr, windowPlacement, error) {
	var p windowPlacement
	class, err := windows.UTF16PtrFromString("CommRelayMainWindow")
	if err != nil {
		return 0, p, err
	}
	hwnd, _, _ := findWindow.Call(uintptr(unsafe.Pointer(class)), 0)
	var pid uint32
	if _, err := windows.GetWindowThreadProcessId(windows.HWND(hwnd), &pid); err != nil || pid != uint32(os.Getpid()) {
		return 0, p, errors.New("CommRelay main window unavailable")
	}
	p.Length = uint32(unsafe.Sizeof(p))
	if ok, _, err := getPlacement.Call(hwnd, uintptr(unsafe.Pointer(&p))); ok == 0 {
		return 0, p, err
	}
	return hwnd, p, nil
}

func captureWindow() (config.DesktopWindow, error) {
	_, p, err := currentPlacement()
	r := p.Normal
	return config.DesktopWindow{Platform: "windows", X: r.Left, Y: r.Top, Width: r.Right - r.Left, Height: r.Bottom - r.Top,
		Maximized: p.ShowCmd == windows.SW_SHOWMAXIMIZED || (p.ShowCmd == windows.SW_SHOWMINIMIZED && p.Flags&2 != 0)}, err
}

func restoreWindow(frame config.DesktopWindow) error {
	if frame.Platform != "windows" || !frame.Valid() {
		return nil
	}
	hwnd, p, err := currentPlacement()
	if err != nil {
		return err
	}
	p.Normal = windows.Rect{Left: frame.X, Top: frame.Y, Right: frame.X + frame.Width, Bottom: frame.Y + frame.Height}
	p.ShowCmd = windows.SW_SHOWNORMAL
	if frame.Maximized {
		p.ShowCmd = windows.SW_SHOWMAXIMIZED
	}
	// SetWindowPlacement adjusts coordinates when the saved monitor is gone.
	if ok, _, err := setPlacement.Call(hwnd, uintptr(unsafe.Pointer(&p))); ok == 0 {
		return err
	}
	return nil
}
