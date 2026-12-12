package overlayassets

import (
	"bytes"
	"encoding/xml"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
)

// SVG icons use a static subset. Only presentation attributes and local paint
// references are accepted. Embedded CSS, resources and animation are excluded.
var iconElements = strings.Fields("svg g defs title desc path rect circle ellipse line polyline polygon linearGradient radialGradient stop clipPath")
var iconAttributes = strings.Fields("id viewBox version width height preserveAspectRatio x y x1 y1 x2 y2 cx cy r rx ry fx fy d points transform fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-dasharray stroke-dashoffset opacity offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod clip-path clip-rule clipPathUnits")
var iconPaintReference = regexp.MustCompile(`^url\(#[a-zA-Z_][a-zA-Z0-9_.-]*\)$`)

func achievementIconExtension(data []byte) (string, error) {
	if len(data) > MaxPanelBytes {
		return "", ErrImageDimensions
	}
	trimmed := trimAssetPrefix(data)
	if len(trimmed) == 0 || trimmed[0] != '<' {
		if err := ValidateAlertImage(data); err != nil {
			return "", err
		}
		ext, err := detectStaticImageExt(data)
		if ext != ".jpg" && ext != ".png" {
			return "", ErrUnsupportedType
		}
		return ext, err
	}
	decoder := xml.NewDecoder(bytes.NewReader(trimmed))
	depth := 0
	seen := false
	for {
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) && depth == 0 && seen {
			return ".svg", nil
		}
		if err != nil {
			return "", ErrUnsafeSVG
		}
		switch t := token.(type) {
		case xml.StartElement:
			if depth == 0 && (seen || t.Name.Local != "svg") {
				return "", ErrUnsafeSVG
			}
			seen = true
			depth++
			if (t.Name.Space != "" && t.Name.Space != "http://www.w3.org/2000/svg") || !slices.Contains(iconElements, t.Name.Local) {
				return "", ErrUnsafeSVG
			}
			for _, a := range t.Attr {
				if a.Name.Local == "xmlns" && a.Name.Space == "" && a.Value == "http://www.w3.org/2000/svg" {
					continue
				}
				if a.Name.Space != "" || !slices.Contains(iconAttributes, a.Name.Local) {
					return "", ErrUnsafeSVG
				}
				if strings.ContainsAny(a.Value, "\\/:;@!\"'&<>*") || (strings.Contains(strings.ToLower(a.Value), "url") && !iconPaintReference.MatchString(a.Value)) {
					return "", ErrUnsafeSVG
				}
			}
		case xml.EndElement:
			depth--
		case xml.Directive:
			return "", ErrUnsafeSVG
		case xml.ProcInst:
			if t.Target != "xml" || seen {
				return "", ErrUnsafeSVG
			}
		case xml.CharData:
			if depth == 0 && len(bytes.TrimSpace(t)) != 0 {
				return "", ErrUnsafeSVG
			}
		}
	}
}

// ValidStoredAchievementIcon also checks files uploaded for other purposes.
func ValidStoredAchievementIcon(dir, name string) bool {
	if !config.ValidOverlayAssetName(name) {
		return false
	}
	file, err := os.Open(filepath.Join(dir, name))
	if err != nil {
		return false
	}
	defer func() { _ = file.Close() }()
	data, err := ReadLimited(file, MaxPanelBytes)
	if err != nil {
		return false
	}
	ext, err := achievementIconExtension(data)
	return err == nil && ext == filepath.Ext(name)
}
