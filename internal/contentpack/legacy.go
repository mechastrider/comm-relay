package contentpack

import (
	"encoding/json"
	"os"
	"path/filepath"

	"github.com/muonsoft/errors"
	"gopkg.in/yaml.v3"

	"github.com/mechastrider/comm-relay/internal/config"
	"github.com/mechastrider/comm-relay/internal/overlayassets"
	"github.com/mechastrider/comm-relay/internal/packimport"
	"github.com/mechastrider/comm-relay/internal/store"
)

// Stage only declared input files under a private root before invoking the v1 reader.
func loadLegacy(dir, scratch string, b *bundle) (*bundle, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	stage := filepath.Join(scratch, "legacy")
	copyInput := func(name string, maxBytes int) ([]byte, error) {
		if !filepath.IsLocal(name) {
			return nil, errors.Errorf("invalid v1 asset path %q", name)
		}
		f, e := root.Open(name)
		if e != nil {
			return nil, e
		}
		defer func() { _ = f.Close() }()
		st, e := f.Stat()
		if e != nil {
			return nil, e
		}
		if !st.Mode().IsRegular() {
			return nil, errors.Errorf("invalid v1 input %s", name)
		}
		data, e := overlayassets.ReadLimited(f, maxBytes)
		if e != nil {
			return nil, e
		}
		return data, atomicWrite(filepath.Join(stage, name), data)
	}
	raw, err := copyInput("pack.yaml", 2<<20)
	if err != nil {
		return nil, err
	}
	var spec packimport.Pack
	if err = yaml.Unmarshal(raw, &spec); err != nil {
		return nil, err
	}
	files := map[string]int{}
	for _, c := range spec.Commands {
		files[c.Image] = overlayassets.MaxAlertImageBytes
		files[c.Audio] = overlayassets.MaxAlertSoundBytes
	}
	for _, g := range spec.Greetings {
		files[g.Image] = overlayassets.MaxAlertImageBytes
		files[g.Audio] = overlayassets.MaxAlertSoundBytes
	}
	raw, err = copyInput("characters.json", 8<<20)
	var chars struct {
		Settings config.AIMessages `json:"ai_messages"`
	}
	if err == nil {
		if err = json.Unmarshal(raw, &chars); err != nil {
			return nil, err
		}
		for _, ch := range chars.Settings.Characters {
			for _, im := range ch.Images {
				if !config.ValidOverlayAssetName(im.Asset) {
					return nil, errors.Errorf("invalid v1 portrait")
				}
				files[filepath.Join("character-images", im.Asset)] = overlayassets.MaxAlertImageBytes
			}
		}
	} else if !os.IsNotExist(err) {
		return nil, err
	}
	for name, limit := range files {
		if name != "" {
			if _, err = copyInput(name, limit); err != nil {
				return nil, err
			}
		}
	}
	p, err := packimport.LoadPackDir(stage)
	if err != nil {
		return nil, err
	}
	db, err := store.Open(filepath.Join(scratch, "legacy.db"), store.OpenOptions{TimeLocale: p.Pack.Locale})
	if err != nil {
		return nil, err
	}
	defer func() { _ = db.Close() }()
	assetsDir := filepath.Join(scratch, "legacy-assets")
	if _, err = packimport.Apply(p, db, assetsDir, packimport.ApplyOptions{}); err != nil {
		return nil, err
	}
	cfg, err := db.LoadProfile()
	if err != nil {
		return nil, err
	}
	if cfg == nil {
		cfg = config.Default()
	}
	rows, err := readProfile(db, *cfg)
	if err != nil {
		return nil, err
	}
	for _, c := range p.ResolvedCommands() {
		for _, v := range rows {
			if x, ok := v.(*command); ok && x.Trigger == c.Trigger {
				x.ID = c.ID
				b.rows[key{"commands", c.ID}] = x
				break
			}
		}
	}
	for _, g := range p.Greetings {
		k := key{"greetings", g.ID}
		b.rows[k] = rows[k]
	}
	for _, ch := range chars.Settings.Characters {
		k := key{"characters", ch.ID}
		b.rows[k] = rows[k]
	}
	if p.HasCharacters() {
		b.legacyAI = &chars.Settings
		k := key{"host", "host"}
		b.rows[k] = rows[k]
	}
	b.normalizeMedia(assetsDir)
	return b, nil
}
