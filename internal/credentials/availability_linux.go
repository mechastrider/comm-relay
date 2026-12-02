package credentials

import (
	"context"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/godbus/dbus/v5"
)

// Use the same collection, attributes and wire format as go-keyring v0.2.8.
// Never invoke Unlock or Prompt. Closing the private connection releases any
// session and unhandled prompt when the operation finishes or times out.
const (
	busName             = "org.freedesktop.secrets"
	servicePath         = "/org/freedesktop/secrets"
	collectionInterface = "org.freedesktop.Secret.Collection"
	itemInterface       = "org.freedesktop.Secret.Item"
)

type wireSecret struct {
	Session           dbus.ObjectPath
	Parameters, Value []byte
	ContentType       string
}

func platformBackend() nativeBackend {
	return nativeBackend{
		get:    func(service, slot string) (string, error) { return operate(service, slot, "read", "") },
		set:    func(service, slot, value string) error { _, err := operate(service, slot, "write", value); return err },
		remove: func(service, slot string) error { _, err := operate(service, slot, "delete", ""); return err },
	}
}

// sessionSocket accepts local Unix bus addresses used by desktop sessions.
func sessionSocket() string {
	address := os.Getenv("DBUS_SESSION_BUS_ADDRESS")
	if address == "" {
		if dir := os.Getenv("XDG_RUNTIME_DIR"); dir != "" {
			return filepath.Join(dir, "bus")
		}
		return ""
	}
	for _, candidate := range strings.Split(address, ";") {
		fields, ok := strings.CutPrefix(candidate, "unix:")
		if !ok {
			continue
		}
		for _, field := range strings.Split(fields, ",") {
			key, encoded, _ := strings.Cut(field, "=")
			v, err := url.PathUnescape(encoded)
			if err != nil || v == "" {
				continue
			}
			if key == "path" {
				return v
			}
			if key == "abstract" {
				return "@" + v
			}
		}
	}
	return ""
}

func operate(service, slot, action, value string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	socket := sessionSocket()
	if socket == "" {
		return "", ErrUnavailable
	}
	var dial net.Dialer
	stream, err := dial.DialContext(ctx, "unix", socket)
	if err != nil {
		return "", ErrUnavailable
	}
	defer func() { _ = stream.Close() }()
	deadline, _ := ctx.Deadline()
	if err = stream.SetDeadline(deadline); err != nil {
		return "", ErrUnavailable
	}
	conn, err := dbus.NewConn(stream, dbus.WithContext(ctx))
	if err != nil {
		return "", ErrUnavailable
	}
	defer func() { _ = conn.Close() }()
	if conn.Auth(nil) != nil || conn.Hello() != nil {
		return "", ErrUnavailable
	}
	object := func(path dbus.ObjectPath) dbus.BusObject { return conn.Object(busName, path) }
	const property = "org.freedesktop.DBus.Properties.Get"
	var collections dbus.Variant
	if err = object(servicePath).CallWithContext(ctx, property, 0, "org.freedesktop.Secret.Service", "Collections").Store(&collections); err != nil {
		return "", ErrUnavailable
	}
	paths, ok := collections.Value().([]dbus.ObjectPath)
	if !ok {
		return "", ErrUnavailable
	}
	const login = dbus.ObjectPath(servicePath + "/collection/login")
	collection := object(servicePath + "/aliases/default")
	if slices.Contains(paths, login) {
		collection = object(login)
	}
	var locked dbus.Variant
	err = collection.CallWithContext(ctx, property, 0, collectionInterface, "Locked").Store(&locked)
	if err != nil || locked.Value() != false {
		return "", ErrUnavailable
	}
	attrs := map[string]string{"service": service, "username": slot}
	var items []dbus.ObjectPath
	if err = collection.CallWithContext(ctx, collectionInterface+".SearchItems", 0, attrs).Store(&items); err != nil || len(items) > 1 {
		return "", ErrUnavailable
	}
	if len(items) == 0 && action != "write" {
		return "", ErrMissing
	}
	var prompt dbus.ObjectPath
	if action == "delete" {
		err = object(items[0]).CallWithContext(ctx, itemInterface+".Delete", 0).Store(&prompt)
		if err != nil || prompt != "/" {
			return "", ErrUnavailable
		}
		return "", nil
	}
	var session dbus.ObjectPath
	var output dbus.Variant
	err = object(servicePath).CallWithContext(ctx, "org.freedesktop.Secret.Service.OpenSession", 0, "plain", dbus.MakeVariant("")).Store(&output, &session)
	if err != nil {
		return "", ErrUnavailable
	}
	if action == "read" {
		var secret wireSecret
		if err = object(items[0]).CallWithContext(ctx, itemInterface+".GetSecret", 0, session).Store(&secret); err != nil {
			return "", ErrUnavailable
		}
		return string(secret.Value), nil
	}
	props := map[string]dbus.Variant{itemInterface + ".Attributes": dbus.MakeVariant(attrs), itemInterface + ".Label": dbus.MakeVariant("CommRelay " + slot)}
	var item dbus.ObjectPath
	err = collection.CallWithContext(ctx, collectionInterface+".CreateItem", 0, props, wireSecret{session, []byte{}, []byte(value), "text/plain; charset=utf8"}, true).Store(&item, &prompt)
	if err != nil || prompt != "/" || item == "/" {
		return "", ErrUnavailable
	}
	return "", nil
}
