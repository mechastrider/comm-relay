//go:build wails && (linux || darwin)

package main

/*
#cgo linux pkg-config: gtk+-3.0
#cgo darwin LDFLAGS: -framework Cocoa
#include <stdlib.h>
#include "placement.h"
*/
import "C"

import (
	"runtime"
	"unsafe"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
)

func restoreWindow(saved config.DesktopWindow) error {
	var frame C.DesktopFrame
	if saved.Platform == runtime.GOOS && saved.Valid() {
		frame.x, frame.y = C.int(saved.X), C.int(saved.Y)
		frame.width, frame.height = C.int(saved.Width), C.int(saved.Height)
		if saved.Maximized {
			frame.maximized = 1
		}
	}
	title := C.CString(desktopWindowTitle())
	defer C.free(unsafe.Pointer(title))
	if C.restoreDesktopFrame(frame, title) == 0 {
		return errors.New("CommRelay main window unavailable")
	}
	return nil
}

func captureWindow() (config.DesktopWindow, error) {
	var f C.DesktopFrame
	if C.captureDesktopFrame(&f) == 0 {
		return config.DesktopWindow{}, errors.New("CommRelay main window unavailable")
	}
	return config.DesktopWindow{Platform: runtime.GOOS, X: int32(f.x), Y: int32(f.y), Width: int32(f.width), Height: int32(f.height), Maximized: f.maximized != 0}, nil
}
