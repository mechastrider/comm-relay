package packcli

import (
	"os"

	"golang.org/x/sys/windows"
)

// Keep inherited pipes/redirection. A Windows GUI build may have no console handles.
func attachConsole() {
	stdout, stderr := os.Stdout, os.Stderr
	valid := func(f *os.File) bool {
		if f == nil {
			return false
		}
		_, err := windows.GetFileType(windows.Handle(f.Fd()))
		return err == nil
	}
	outOK, errOK := valid(stdout), valid(stderr)
	if outOK && errOK {
		return
	}
	proc := windows.NewLazySystemDLL("kernel32.dll").NewProc("AttachConsole")
	if r, _, _ := proc.Call(uintptr(uint32(0xffffffff))); r == 0 {
		return
	}
	if !outOK {
		if f, e := os.OpenFile("CONOUT$", os.O_WRONLY, 0); e == nil {
			os.Stdout = f
		}
	}
	if !errOK {
		if f, e := os.OpenFile("CONOUT$", os.O_WRONLY, 0); e == nil {
			os.Stderr = f
		}
	}
}
