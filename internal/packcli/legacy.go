package packcli

import (
	"fmt"
	"io"

	"github.com/mechastrider/comm-relay/internal/packimport"
	"github.com/mechastrider/comm-relay/internal/packlock"
)

// Preserve the v1 author's export-characters task until their repository moves to v2.
func exportCharacters(dir, profile string, out io.Writer) error {
	paths := packimport.ResolveConfigPaths(profile)
	lock, err := packlock.Profile(paths.ConfigDir, true)
	if err != nil {
		return err
	}
	if lock != nil {
		defer func() { _ = lock.Close() }()
	}
	packLock, err := packlock.Acquire(dir)
	if err != nil {
		return err
	}
	defer func() { _ = packLock.Close() }()
	pack, err := packimport.LoadPackDir(dir)
	if err != nil {
		return err
	}
	if pack.SchemaVersion != 1 {
		return fmt.Errorf("export-characters requires a v1 pack; use pack export for v2")
	}
	n, err := packimport.ExportCharacters(pack, paths)
	if err == nil {
		_, err = fmt.Fprintf(out, "exported %d characters\n", n)
	}
	return err
}
