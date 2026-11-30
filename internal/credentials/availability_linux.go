package credentials

import ss "github.com/zalando/go-keyring/secret_service"

// checkNativeStore avoids an interactive unlock prompt in a server goroutine.
func checkNativeStore() error {
	service, err := ss.NewSecretService()
	if err != nil {
		return ErrUnavailable
	}
	locked, err := service.GetLoginCollection().GetProperty("org.freedesktop.Secret.Collection.Locked")
	if err != nil || locked.Value() != false {
		return ErrUnavailable
	}
	return nil
}
