package main

import (
	"bytes"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/sha512"
	"crypto/x509"
	"encoding/hex"
	"encoding/json"
	"image"
	"image/jpeg"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// signedCatalog writes catalog/ with one package and a valid signature.
func signedCatalog(t *testing.T, dir string, pkg []byte) {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 4096)
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(pkg)
	digest := hex.EncodeToString(sum[:])
	now := time.Now().UTC()
	c := catalog{Schema: 1, Sequence: 1, Issued: now, Expires: now.Add(90 * 24 * time.Hour), Apps: []entry{{Slug: "tide", Name: "Tide", Release: 1, Size: len(pkg), Digest: digest}}}
	data, _ := json.Marshal(c)
	h := sha512.Sum384(append([]byte(catalogDomain), data...))
	s, err := rsa.SignPSS(rand.Reader, key, crypto.SHA384, h[:], &rsa.PSSOptions{SaltLength: 48})
	if err != nil {
		t.Fatal(err)
	}
	sig, _ := json.Marshal(map[string]any{"signatures": []map[string]any{{"algorithm": "rsa-pss-sha384", "signature": s}}})
	trust, _ := json.Marshal(map[string]any{"base": baseURL, "rsa": x509.MarshalPKCS1PublicKey(&key.PublicKey)})
	for name, b := range map[string][]byte{"catalog.json": data, "catalog.json.sig": sig, "trust.json": trust, digest + ".ombrine": pkg} {
		if err := os.WriteFile(filepath.Join(dir, name), b, 0644); err != nil {
			t.Fatal(err)
		}
	}
}

// Only the exact package bytes the signed catalogue names are published.
// Adapted from the reproduction by Codex (GPT-6.1 Sol) in the review.
func TestCatalogPackageDigest(t *testing.T) {
	dir := t.TempDir()
	signedCatalog(t, dir, []byte("original"))
	if _, files, err := readCatalog(dir, time.Now()); err != nil || len(files) != 4 {
		t.Fatal("valid catalogue refused:", err)
	}
	sum := sha256.Sum256([]byte("original"))
	if err := os.WriteFile(filepath.Join(dir, hex.EncodeToString(sum[:])+".ombrine"), []byte("tampered"), 0644); err != nil {
		t.Fatal(err)
	}
	if _, _, err := readCatalog(dir, time.Now()); err == nil {
		t.Fatal("published a package that differs from the catalogue")
	}
	if err := os.WriteFile(filepath.Join(dir, "catalog.json"), []byte(`{"schema":1}`), 0644); err != nil {
		t.Fatal(err)
	}
	if _, _, err := readCatalog(dir, time.Now()); err == nil {
		t.Fatal("published an unsigned catalogue")
	}
}

// An icon declaring a huge image is refused before decoding.
func TestIconBounded(t *testing.T) {
	dir := t.TempDir()
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewGray(image.Rect(0, 0, 4096, 4096))); err != nil {
		t.Fatal(err)
	}
	src := filepath.Join(dir, "icon.png")
	if err := os.WriteFile(src, buf.Bytes(), 0644); err != nil {
		t.Fatal(err)
	}
	if writeIcon(dir, filepath.Join(dir, "out.png")) == nil {
		t.Fatal("accepted a 4096x4096 icon")
	}
}

// listing.jpg, when there is one, becomes the site icon; a bad one fails.
func TestListingIcon(t *testing.T) {
	dir := t.TempDir()
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 80, 80)), nil); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "listing.jpg"), buf.Bytes(), 0644); err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(dir, "out.png")
	if err := writeIcon(dir, out); err != nil {
		t.Fatal(err)
	}
	f, _ := os.Open(out)
	cfg, err := png.DecodeConfig(f)
	f.Close()
	if err != nil || cfg.Width != 80 {
		t.Fatal("site icon not made from listing.jpg", err, cfg.Width)
	}
	buf.Reset()
	if err := jpeg.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 80, 40)), nil); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "listing.jpg"), buf.Bytes(), 0644); err != nil {
		t.Fatal(err)
	}
	if writeIcon(dir, out) == nil {
		t.Fatal("accepted a non-square listing.jpg")
	}
}
