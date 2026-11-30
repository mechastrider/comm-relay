//go:build !linux

package credentials

// Other native providers report availability from the credential operation.
func checkNativeStore() error { return nil }
