// Command mksite builds the static website of the Ombrine Library
// (apps.ombrine.org) from the app sources in apps/ and the signed
// catalogue in catalog/. It verifies the catalogue signature with the key
// in catalog/trust.json before publishing anything, re-encodes every
// icon, and escapes all text (html/template). The site has no scripts,
// no cookies and no analytics; no contributed code runs on it.
//
//	go run ./tools/mksite -o _site
package main

import (
	"bytes"
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/sha512"
	"crypto/x509"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"html/template"
	"image"
	"image/draw"
	"image/jpeg"
	"image/png"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"sort"
	"strings"
	"time"
)

//go:embed templates/*.html
var templateFS embed.FS

const (
	catalogDomain = "Ombrine Library catalog v1\n"
	baseURL       = "https://apps.ombrine.org/catalog/"
	sourceURL     = "https://github.com/ombrine/apps/tree/main/apps/"
)

type appMeta struct {
	Name        string   `json:"name"`
	Release     int      `json:"release"`
	Category    string   `json:"category"`
	Publisher   string   `json:"publisher"`
	Description string   `json:"description"`
	Kind        string   `json:"kind,omitempty"`
	Servers     []string `json:"servers,omitempty"`
}

type entry struct {
	Slug        string   `json:"slug"`
	Category    string   `json:"category"`
	Publisher   string   `json:"publisher"`
	Description string   `json:"description"`
	Name        string   `json:"name"`
	SigningID   string   `json:"signingID"`
	Release     int      `json:"release"`
	Size        int      `json:"size"`
	Digest      string   `json:"sha256"`
	Kind        string   `json:"kind,omitempty"`
	Servers     []string `json:"servers,omitempty"`
}

type catalog struct {
	Schema   int       `json:"schema"`
	Sequence uint64    `json:"sequence"`
	Issued   time.Time `json:"issued"`
	Expires  time.Time `json:"expires"`
	Apps     []entry   `json:"apps"`
}

// App is what the templates see of one app.
type App struct {
	SourceRelease                                               int
	Slug, Name, Description, Publisher, Category, CategoryLabel string
	Kind, KindLabel                                             string
	Servers                                                     []string
	Source                                                      string
	Files                                                       int
	Published                                                   *entry
}

// Size is the published package size for people.
func (a App) Size() string {
	if a.Published == nil {
		return ""
	}
	n := float64(a.Published.Size)
	switch {
	case n >= 1<<20:
		return fmt.Sprintf("%.1f MB", n/(1<<20))
	case n >= 1<<10:
		return fmt.Sprintf("%.0f KB", n/(1<<10))
	}
	return fmt.Sprintf("%d bytes", a.Published.Size)
}

type Category struct {
	ID, Label string
	Apps      []App
}

type page struct {
	Title, Path, Root string
	Apps              []App
	Categories        []Category
	App               App
	Catalog           *catalog
}

var categories = []Category{{ID: "creative", Label: "Creative"}, {ID: "productivity", Label: "Productivity"}, {ID: "games", Label: "Games"}, {ID: "", Label: "Other"}}

func main() {
	out := flag.String("o", "_site", "new output directory")
	flag.Parse()
	if err := run(".", *out, time.Now()); err != nil {
		fmt.Fprintln(os.Stderr, "mksite:", err)
		os.Exit(1)
	}
}

func run(root, out string, now time.Time) error {
	if _, err := os.Lstat(out); !os.IsNotExist(err) {
		return fmt.Errorf("%s exists: give a new output directory", out)
	}
	cat, files, err := readCatalog(filepath.Join(root, "catalog"), now)
	if err != nil {
		return err
	}
	apps, err := readApps(filepath.Join(root, "apps"), cat)
	if err != nil {
		return err
	}
	if err = os.MkdirAll(filepath.Join(out, "icons"), 0755); err != nil {
		return err
	}
	t, err := template.New("").Funcs(template.FuncMap{"date": func(t time.Time) string { return t.UTC().Format("2 January 2006") }}).ParseFS(templateFS, "templates/*.html")
	if err != nil {
		return err
	}
	cats := []Category{}
	for _, c := range categories {
		for _, a := range apps {
			if a.Category == c.ID {
				c.Apps = append(c.Apps, a)
			}
		}
		if len(c.Apps) > 0 {
			cats = append(cats, c)
		}
	}
	render := func(path, name string, p page) error {
		p.Path = path
		p.Root = strings.Repeat("../", strings.Count(path, "/"))
		if path == "404.html" {
			p.Root = "/" // served for any missing path
		}
		var buf bytes.Buffer
		if err := t.ExecuteTemplate(&buf, name, p); err != nil {
			return err
		}
		full := filepath.Join(out, filepath.FromSlash(path))
		if err := os.MkdirAll(filepath.Dir(full), 0755); err != nil {
			return err
		}
		return os.WriteFile(full, buf.Bytes(), 0644)
	}
	if err = render("index.html", "home.html", page{Title: "The Ombrine Library", Apps: apps, Categories: cats, Catalog: cat}); err != nil {
		return err
	}
	if err = render("use/index.html", "use.html", page{Title: "How to add apps", Catalog: cat}); err != nil {
		return err
	}
	if err = render("404.html", "notfound.html", page{Title: "Not found"}); err != nil {
		return err
	}
	for _, a := range apps {
		if err = render("apps/"+a.Slug+"/index.html", "app.html", page{Title: a.Name, App: a, Catalog: cat}); err != nil {
			return err
		}
		if err = writeIcon(filepath.Join(root, "apps", a.Slug), filepath.Join(out, "icons", a.Slug+".png")); err != nil {
			return fmt.Errorf("%s: %w", a.Slug, err)
		}
	}
	// The catalogue files, byte for byte, at the base URL in trust.json.
	if len(files) > 0 {
		if err = os.MkdirAll(filepath.Join(out, "catalog"), 0755); err != nil {
			return err
		}
		for name, b := range files {
			if err = os.WriteFile(filepath.Join(out, "catalog", name), b, 0644); err != nil {
				return err
			}
		}
	}
	for _, name := range []string{"style.css", "favicon.svg", "favicon-32.png", "lockup.svg", "lockup-dark.svg"} {
		b, err := os.ReadFile(filepath.Join(root, "site", name))
		if err != nil {
			return err
		}
		if err = os.WriteFile(filepath.Join(out, name), b, 0644); err != nil {
			return err
		}
	}
	return nil
}

// readCatalog verifies catalog/ (catalog.json, catalog.json.sig,
// trust.json and the packages it lists) and returns its files. A missing
// catalog/ is allowed: the site then lists the apps as not published.
func readCatalog(dir string, now time.Time) (*catalog, map[string][]byte, error) {
	data, err := readLimited(filepath.Join(dir, "catalog.json"), 1<<20)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	sig, err := readLimited(filepath.Join(dir, "catalog.json.sig"), 64<<10)
	if err != nil {
		return nil, nil, err
	}
	trustRaw, err := readLimited(filepath.Join(dir, "trust.json"), 64<<10)
	if err != nil {
		return nil, nil, err
	}
	var trust struct {
		Base string `json:"base"`
		RSA  []byte `json:"rsa"`
		ML   []byte `json:"ml"`
	}
	if err = json.Unmarshal(trustRaw, &trust); err != nil {
		return nil, nil, fmt.Errorf("trust.json: %w", err)
	}
	if len(trust.ML) > 0 {
		// browsers would require an ML-DSA signature this check skips
		return nil, nil, errors.New("trust.json pins an ML-DSA key, which mksite does not verify yet")
	}
	if trust.Base != baseURL {
		return nil, nil, fmt.Errorf("trust.json: base is %q, want %q", trust.Base, baseURL)
	}
	key, err := x509.ParsePKCS1PublicKey(trust.RSA)
	if err != nil || key.N.BitLen() != 4096 {
		return nil, nil, errors.New("trust.json: not an RSA-4096 key")
	}
	var env struct {
		Signatures []struct {
			Algorithm string `json:"algorithm"`
			Value     []byte `json:"signature"`
		} `json:"signatures"`
	}
	if err = json.Unmarshal(sig, &env); err != nil {
		return nil, nil, fmt.Errorf("catalog.json.sig: %w", err)
	}
	h := sha512.Sum384(append([]byte(catalogDomain), data...))
	ok := false
	for _, s := range env.Signatures {
		if s.Algorithm == "rsa-pss-sha384" && rsa.VerifyPSS(key, crypto.SHA384, h[:], s.Value, &rsa.PSSOptions{SaltLength: rsa.PSSSaltLengthEqualsHash}) == nil {
			ok = true
		}
	}
	if !ok {
		return nil, nil, errors.New("catalog.json: the signature does not verify with trust.json")
	}
	var c catalog
	if err = json.Unmarshal(data, &c); err != nil {
		return nil, nil, err
	}
	if c.Schema != 1 || c.Sequence == 0 || len(c.Apps) == 0 {
		return nil, nil, errors.New("catalog.json: unexpected schema, sequence or no apps")
	}
	if !now.Before(c.Expires) {
		return nil, nil, fmt.Errorf("the catalogue expired on %s: sign a new one", c.Expires.Format(time.DateOnly))
	}
	if c.Expires.Sub(now) < 14*24*time.Hour {
		fmt.Fprintf(os.Stderr, "mksite: warning: the catalogue expires on %s\n", c.Expires.Format(time.DateOnly))
	}
	files := map[string][]byte{"catalog.json": data, "catalog.json.sig": sig, "trust.json": trustRaw}
	for _, e := range c.Apps {
		if !validDigest(e.Digest) || e.Size <= 0 || e.Size > maxPackageBytes {
			return nil, nil, fmt.Errorf("%s: bad digest or size in the catalogue", e.Slug)
		}
		b, err := readLimited(filepath.Join(dir, e.Digest+".ombrine"), int64(e.Size))
		if err != nil {
			return nil, nil, fmt.Errorf("%s: %w", e.Slug, err)
		}
		// publish only the exact bytes the signed catalogue names
		if sum := sha256.Sum256(b); len(b) != e.Size || hex.EncodeToString(sum[:]) != e.Digest {
			return nil, nil, fmt.Errorf("%s: package differs from the signed catalogue", e.Slug)
		}
		files[e.Digest+".ombrine"] = b
	}
	return &c, files, nil
}

func readApps(dir string, cat *catalog) ([]App, error) {
	published := map[string]*entry{}
	if cat != nil {
		for i := range cat.Apps {
			published[cat.Apps[i].Slug] = &cat.Apps[i]
		}
	}
	dirs, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var apps []App
	for _, d := range dirs {
		if !d.IsDir() {
			continue
		}
		if !validSlug(d.Name()) {
			return nil, fmt.Errorf("apps/%s: folder names are 3-30 of a-z 0-9 and single hyphens, starting with a letter", d.Name())
		}
		raw, err := readLimited(filepath.Join(dir, d.Name(), "app.json"), 64<<10)
		if err != nil {
			return nil, err
		}
		var m appMeta
		dec := json.NewDecoder(bytes.NewReader(raw))
		dec.DisallowUnknownFields()
		if err = dec.Decode(&m); err != nil {
			return nil, fmt.Errorf("%s/app.json: %w", d.Name(), err)
		}
		kind := m.Kind
		if kind == "" {
			kind = "offline"
		}
		if kind != "offline" && kind != "online" {
			return nil, fmt.Errorf("%s: unknown kind %q", d.Name(), m.Kind)
		}
		if kind == "offline" && len(m.Servers) > 0 {
			return nil, fmt.Errorf("%s: offline apps list no servers", d.Name())
		}
		if kind == "online" && (len(m.Servers) == 0 || len(m.Servers) > 8) {
			return nil, fmt.Errorf("%s: online apps list 1 to 8 servers", d.Name())
		}
		// Describe the download using signed permissions. A newer source
		// version can be awaiting review while the prior release is live.
		e := published[d.Name()]
		if e != nil {
			if e.Release == m.Release && ((e.Kind == "online") != (kind == "online") || !slices.Equal(e.Servers, m.Servers)) {
				return nil, fmt.Errorf("%s: catalogue and source permissions differ for release %d", d.Name(), e.Release)
			}
			kind = e.Kind
			if kind == "" {
				kind = "offline"
			}
			m.Servers = e.Servers
			m.Name, m.Publisher, m.Description, m.Category = e.Name, e.Publisher, e.Description, e.Category
		}
		label := "Offline. Data stays on this device."
		if kind == "online" {
			label = "Online. Only the servers below can be contacted."
		} else if kind != "offline" || len(m.Servers) != 0 {
			return nil, fmt.Errorf("%s: inconsistent catalogue permissions", d.Name())
		}
		a := App{Slug: d.Name(), SourceRelease: m.Release, Name: m.Name, Description: m.Description, Publisher: m.Publisher,
			Category: m.Category, Kind: kind, KindLabel: label, Servers: m.Servers,
			Source: sourceURL + d.Name() + "/files", Published: e}
		for _, c := range categories {
			if c.ID == a.Category {
				a.CategoryLabel = c.Label
			}
		}
		if a.CategoryLabel == "" {
			return nil, fmt.Errorf("%s: unknown category %q", a.Slug, a.Category)
		}
		_ = filepath.WalkDir(filepath.Join(dir, d.Name(), "files"), func(_ string, e fs.DirEntry, err error) error {
			if err == nil && !e.IsDir() {
				a.Files++
			}
			return nil
		})
		apps = append(apps, a)
	}
	sort.Slice(apps, func(i, j int) bool { return strings.ToLower(apps[i].Name) < strings.ToLower(apps[j].Name) })
	return apps, nil
}

const (
	maxPackageBytes = 24 << 20
	maxIconBytes    = 64 << 10
)

// validSlug is widgetid.ValidShortName of the browser: what pack accepts.
func validSlug(s string) bool {
	if len(s) < 3 || len(s) > 30 || s[0] < 'a' || s[0] > 'z' || s[len(s)-1] == '-' || strings.Contains(s, "--") {
		return false
	}
	for _, c := range s {
		if !(c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-') {
			return false
		}
	}
	return true
}

func validDigest(s string) bool {
	if len(s) != 64 {
		return false
	}
	_, err := hex.DecodeString(s)
	return err == nil && strings.ToLower(s) == s
}

// readLimited reads a regular file of at most limit bytes, never through
// a symbolic link (apps/ and catalog/ come from pull requests).
func readLimited(path string, limit int64) ([]byte, error) {
	if st, err := os.Lstat(path); err != nil {
		return nil, err
	} else if !st.Mode().IsRegular() {
		return nil, fmt.Errorf("%s is not a regular file", path)
	}
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil {
		return nil, err
	}
	if !st.Mode().IsRegular() || st.Size() > limit {
		return nil, fmt.Errorf("%s: not a regular file of at most %d bytes", path, limit)
	}
	return io.ReadAll(io.LimitReader(f, limit))
}

// writeIcon writes an app's site icon: its listing.jpg (the icon
// Discover shows) as a PNG, or else its 32x32 icon.png at 64x64 (pixel
// doubled). The
// size is checked before decoding: a small file can declare a huge image.
func writeIcon(dir, dst string) error {
	if raw, err := readLimited(filepath.Join(dir, "listing.jpg"), 4096); err == nil {
		cfg, err := jpeg.DecodeConfig(bytes.NewReader(raw))
		if err != nil {
			return err
		}
		if cfg.Width != cfg.Height || cfg.Width < 32 || cfg.Width > 128 {
			return errors.New("listing.jpg must be a square of 32 to 128 pixels")
		}
		img, err := jpeg.Decode(bytes.NewReader(raw))
		if err != nil {
			return err
		}
		var buf bytes.Buffer
		if err = png.Encode(&buf, img); err != nil {
			return err
		}
		return os.WriteFile(dst, buf.Bytes(), 0644)
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	src := filepath.Join(dir, "icon.png")
	raw, err := readLimited(src, maxIconBytes)
	if err != nil {
		return err
	}
	cfg, err := png.DecodeConfig(bytes.NewReader(raw))
	if err != nil {
		return err
	}
	if cfg.Width != 32 || cfg.Height != 32 {
		return errors.New("icon.png must be 32x32 pixels")
	}
	img, err := png.Decode(bytes.NewReader(raw))
	if err != nil {
		return err
	}
	small := image.NewNRGBA(image.Rect(0, 0, 32, 32))
	draw.Draw(small, small.Bounds(), img, img.Bounds().Min, draw.Src)
	big := image.NewNRGBA(image.Rect(0, 0, 64, 64))
	for y := 0; y < 64; y++ {
		for x := 0; x < 64; x++ {
			big.SetNRGBA(x, y, small.NRGBAAt(x/2, y/2))
		}
	}
	var buf bytes.Buffer
	if err = png.Encode(&buf, big); err != nil {
		return err
	}
	return os.WriteFile(dst, buf.Bytes(), 0644)
}
