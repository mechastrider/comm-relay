package contentpack

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/muonsoft/errors"
	"gopkg.in/yaml.v3"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/packimport"
)

var validID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)

type manifest struct {
	Version int                 `yaml:"schema_version"`
	Pack    packimport.PackMeta `yaml:"pack"`
}
type bundle struct {
	legacyAI *config.AIMessages
	manifest manifest
	rows     records
	media    map[string]string
	raw      map[key]string
	// Each record can fail independently, including unresolved local media.
	issues map[key]string
}

func newBundle() *bundle {
	return &bundle{raw: map[key]string{}, rows: records{}, media: map[string]string{}, issues: map[key]string{}}
}
func digest(b []byte) string { return fmt.Sprintf("%x", sha256.Sum256(b)) }
func hashRecord(x any) string {
	if x == nil {
		return ""
	}
	return digest(bytesOf(x))
}
func readLimited(path string, limit int) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer func() { _ = f.Close() }()
	stat, err := f.Stat()
	if err != nil {
		return nil, err
	}
	if !stat.Mode().IsRegular() {
		return nil, errors.Errorf("expected a regular file: %s", path)
	}
	return overlayassets.ReadLimited(f, limit)
}

// safePath rejects symlinks in application-managed names, including links inside the repository.
func safePath(dir string, parts ...string) (string, error) {
	path := dir
	for _, p := range parts {
		if !filepath.IsLocal(p) || filepath.Base(p) != p {
			return "", errors.Errorf("invalid file name %q", p)
		}
		path = filepath.Join(path, p)
		s, err := os.Lstat(path)
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return "", err
		}
		if s.Mode()&fs.ModeSymlink != 0 {
			return "", errors.Errorf("symbolic link in managed path: %s", path)
		}
	}
	return path, nil
}
func atomicWrite(path string, data []byte) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	tmp := filepath.Join(dir, ".pack-"+uuid.NewString())
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	defer func() { _ = os.Remove(tmp) }()
	_, err = f.Write(data)
	if e := errors.Join(err, f.Close()); e != nil {
		return e
	}
	return os.Rename(tmp, path)
}
func decode(raw []byte, out any) error {
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if err := d.Decode(out); err != nil {
		return err
	}
	if d.Decode(new(any)) != io.EOF {
		return errors.Errorf("expected one JSON document")
	}
	return nil
}
func loadBundle(dir string, create bool, scratch string) (*bundle, error) {
	b := newBundle()
	path, err := safePath(dir, "pack.yaml")
	if err != nil {
		return nil, err
	}
	data, err := readLimited(path, 2<<20)
	if os.IsNotExist(err) && create {
		items, e := os.ReadDir(dir)
		if e != nil && !os.IsNotExist(e) {
			return nil, e
		}
		if len(items) > 0 {
			return nil, errors.Errorf("choose an empty directory or an existing v2 pack")
		}
		b.manifest = manifest{2, packimport.PackMeta{Slug: filepath.Base(dir), Title: filepath.Base(dir)}}
		return b, nil
	}
	if err != nil {
		return nil, err
	}
	if err = yaml.Unmarshal(data, &b.manifest); err != nil {
		return nil, err
	}
	if b.manifest.Pack.Slug == "" {
		return nil, errors.Errorf("missing pack.slug")
	}
	if b.manifest.Version == 1 {
		if create {
			return nil, errors.Errorf("export v2 to a new directory to preserve v1 authoring files")
		}
		return loadLegacy(dir, scratch, b)
	}
	if b.manifest.Version != 2 {
		return nil, errors.Errorf("unsupported schema version %d", b.manifest.Version)
	}
	for _, section := range sections {
		folder, e := safePath(dir, section)
		if e != nil {
			return nil, e
		}
		files, e := os.ReadDir(folder)
		if os.IsNotExist(e) {
			continue
		}
		if e != nil {
			return nil, e
		}
		for _, f := range files {
			if !strings.HasSuffix(f.Name(), ".json") {
				continue
			}
			id := strings.TrimSuffix(f.Name(), ".json")
			k := key{section, id}
			if !validID.MatchString(id) {
				b.issues[k] = "invalid record filename"
				b.rows[k] = blank(section)
				continue
			}
			v := blank(section)
			b.rows[k] = v
			path, e := safePath(folder, f.Name())
			if e == nil {
				var raw []byte
				raw, e = readLimited(path, 2<<20)
				if e == nil {
					b.raw[k] = digest(raw)
					e = decode(raw, v)
					if a, ok := v.(*achievement); ok && a.SubjectIDs != nil {
						slices.Sort(a.SubjectIDs)
						if a.Target == 0 {
							a.Target = len(a.SubjectIDs)
						}
					}
				}
			}
			if e == nil && recordID(v) != id {
				e = errors.Errorf("id must match filename %s", f.Name())
			}
			if e != nil {
				b.issues[k] = e.Error()
			}
		}
	}
	media, err := safePath(dir, "media")
	if err != nil {
		return nil, err
	}
	b.normalizeMedia(media)
	return b, nil
}

type assetRef struct {
	name *string
	kind overlayassets.AssetKind
}

func assets(v any) []assetRef {
	switch x := v.(type) {
	case *achievement:
		if x.IconAsset != nil {
			return []assetRef{{x.IconAsset, overlayassets.KindAchievementIcon}}
		}
	case *award:
		return []assetRef{{&x.ImageAsset, overlayassets.KindAlertImage}, {&x.SoundFile, overlayassets.KindAlertSound}}
	case *command:
		return []assetRef{{&x.ImageAsset, overlayassets.KindAlertImage}, {&x.SoundFile, overlayassets.KindAlertSound}}
	case *greeting:
		return []assetRef{{&x.ImageAsset, overlayassets.KindAlertImage}, {&x.SoundFile, overlayassets.KindAlertSound}}
	case *config.Episode:
		var refs []assetRef
		for _, sc := range x.Scenes {
			for i := range sc.Cues {
				if sc.Cues[i].Audio != "" {
					refs = append(refs, assetRef{&sc.Cues[i].Audio, overlayassets.KindSceneSound})
				}
			}
		}
		return refs
	case *character:
		r := make([]assetRef, 0, len(x.Images))
		for i := range x.Images {
			r = append(r, assetRef{&x.Images[i].Asset, overlayassets.KindAlertImage})
		}
		return r
	}
	return nil
}
func mediaData(path string, kind overlayassets.AssetKind) ([]byte, string, error) {
	limit := overlayassets.MaxAlertImageBytes
	if kind == overlayassets.KindAchievementIcon {
		limit = overlayassets.MaxPanelBytes
	}
	if kind == overlayassets.KindAlertSound || kind == overlayassets.KindSceneSound {
		limit = overlayassets.MaxAlertSoundBytes
	}
	data, err := readLimited(path, limit)
	if err != nil {
		return nil, "", err
	}
	ext, err := overlayassets.AlertAssetExtension(kind, data)
	if err != nil {
		return nil, "", err
	}
	return data, digest(data) + ext, nil
}
func (b *bundle) normalizeMedia(dir string) {
	names := map[string]key{}
	for k := range b.rows {
		folded := strings.ToLower(k.String())
		if previous, ok := names[folded]; ok && previous != k {
			b.issues[k] = "case-insensitive filename collision"
			b.issues[previous] = b.issues[k]
		}
		names[folded] = k
	}
	cache := map[string]string{}
	for k, v := range b.rows {
		if ch, ok := v.(*character); ok {
			for _, im := range ch.Images {
				if im.CommandID != "" || im.Asset == "" {
					b.issues[k] = "missing portable portrait: " + im.ID
				}
			}
		}
		for _, ref := range assets(v) {
			n := *ref.name
			if n == "" {
				continue
			}
			if !config.ValidOverlayAssetName(n) {
				b.issues[k] = "invalid media name"
				break
			}
			cacheKey := fmt.Sprintf("%s/%s", ref.kind, n)
			if name, ok := cache[cacheKey]; ok {
				*ref.name = name
				continue
			}
			path, err := safePath(dir, n)
			if err == nil {
				var name string
				_, name, err = mediaData(path, ref.kind)
				if err == nil {
					cache[cacheKey] = name
					b.media[name] = path
					*ref.name = name
				}
			}
			if err != nil {
				b.issues[k] = err.Error()
				break
			}
		}
	}
}
func (b *bundle) copyMedia(v any, dir string) error {
	for _, r := range assets(v) {
		name := *r.name
		if name == "" {
			continue
		}
		path, err := safePath(dir, name)
		if err != nil {
			return err
		}
		if _, err = os.Stat(path); err == nil {
			_, hash, e := mediaData(path, r.kind)
			if e != nil {
				return e
			}
			if hash != name {
				return errors.Errorf("conflicting media %s", name)
			}
			continue
		} else if !os.IsNotExist(err) {
			return err
		}
		data, hash, err := mediaData(b.media[name], r.kind)
		if err != nil {
			return err
		}
		if hash != name {
			return errors.Errorf("media changed: %s", name)
		}
		if err = atomicWrite(path, data); err != nil {
			return err
		}
	}
	return nil
}

// Write only the selected object and verify that an editor has not replaced its file since inspection.
func (b *bundle) writeRecord(dir string, k key, v any, source *bundle, mediaDir string) error {
	path, err := safePath(dir, k.Section, k.ID+".json")
	if err != nil {
		return err
	}
	if err = source.copyMedia(v, mediaDir); err != nil {
		return err
	}
	raw, err := readLimited(path, 2<<20)
	switch {
	case err == nil:
		if b.raw[k] != digest(raw) {
			return errors.Errorf("file changed during export")
		}
	case os.IsNotExist(err):
		if b.raw[k] != "" {
			return errors.Errorf("file removed during export")
		}
	default:
		return err
	}
	return atomicWrite(path, bytesOf(v))
}

func (b *bundle) ensureManifest(dir string) error {
	path, err := safePath(dir, "pack.yaml")
	if err != nil {
		return err
	}
	_, err = os.Stat(path)
	if !os.IsNotExist(err) {
		return err
	}
	data, err := yaml.Marshal(b.manifest)
	if err != nil {
		return err
	}
	return atomicWrite(path, data)
}
