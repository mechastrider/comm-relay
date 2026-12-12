// Command pack-import preserves the v1 automation entry point.
package main

import (
	"os"

	"github.com/mechastrider/comm-relay/internal/packcli"
)

func main() { os.Exit(packcli.Run(os.Args[1:], os.Stdout, os.Stderr)) }
