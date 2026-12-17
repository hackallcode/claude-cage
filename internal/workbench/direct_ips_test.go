package workbench

import (
	"bytes"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/Lee-xeo/Claude-Cage/internal/cage"
	"github.com/Lee-xeo/Claude-Cage/internal/managedproxy"
)

func TestDirectIPSettingsSavePreserveAndClear(t *testing.T) {
	s := testServer(t)
	s.mu.Lock()
	s.safety.pauseVersion++
	err := s.saveNetworkIntentLocked(true)
	s.mu.Unlock()
	if err != nil {
		t.Fatal(err)
	}
	old, err := cage.Load(s.configPath)
	if err != nil {
		t.Fatal(err)
	}
	propose := func(body map[string]any) (savedProfile, int) {
		t.Helper()
		data, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		w := httptest.NewRecorder()
		r := httptest.NewRequest(http.MethodPost, "/api/settings", bytes.NewReader(data))
		r.Header.Set("Content-Type", "application/json")
		update, ok := s.proposed(w, r)
		if !ok && w.Code == http.StatusOK {
			t.Fatalf("invalid proposed response: %s", w.Body.String())
		}
		return update, w.Code
	}
	body := map[string]any{
		"keyboard": "mac", "dns_url": old.DNSURL, "timezone": old.Timezone,
		"locale": old.Locale, "browser_language": old.BrowserLanguage,
		"direct_ips": " 192.168.1.20/24 , 1.1.1.1 ",
	}
	const want = "1.1.1.1\n192.168.1.0/24"
	next, status := propose(body)
	if status != http.StatusOK || next.Config.DirectIPs != want || next.Preferences.DirectIPs != want {
		t.Fatalf("proposed list = %q / %q, HTTP %d", next.Config.DirectIPs, next.Preferences.DirectIPs, status)
	}
	if err := s.apply(next, true); err != nil {
		t.Fatal(err)
	}
	loaded, err := cage.Load(s.configPath)
	if err != nil || loaded.DirectIPs != want || old.Fingerprint() == loaded.Fingerprint() {
		t.Fatalf("loaded list = %q, err = %v", loaded.DirectIPs, err)
	}
	reloaded := reloadedIntentServer(t, s)
	if err := reloaded.restoreNetworkIntent(); err != nil || !reloaded.networkPaused || !s.networkPaused {
		t.Fatalf("saving direct IPs cleared the pause: in memory=%v, on disk=%v, err=%v", s.networkPaused, reloaded.networkPaused, err)
	}

	delete(body, "direct_ips")
	legacy, status := propose(body)
	if status != http.StatusOK || legacy.Config.DirectIPs != want {
		t.Fatalf("legacy request lost the list: %q, HTTP %d", legacy.Config.DirectIPs, status)
	}
	body["direct_ips"] = "192.168.1.20:443"
	if _, status := propose(body); status != http.StatusBadRequest {
		t.Fatalf("invalid list returned HTTP %d", status)
	}
	body["direct_ips"] = ""
	clear, status := propose(body)
	if status != http.StatusOK || clear.Config.DirectIPs != "" {
		t.Fatalf("list was not cleared: %q, HTTP %d", clear.Config.DirectIPs, status)
	}
	if err := s.apply(clear, true); err != nil {
		t.Fatal(err)
	}
	loaded, err = cage.Load(s.configPath)
	if err != nil || loaded.DirectIPs != "" {
		t.Fatalf("saved list = %q after clearing, err = %v", loaded.DirectIPs, err)
	}
	if err := reloaded.restoreNetworkIntent(); err != nil || !reloaded.networkPaused || !s.networkPaused {
		t.Fatalf("clearing direct IPs cleared the pause: in memory=%v, on disk=%v, err=%v", s.networkPaused, reloaded.networkPaused, err)
	}
}

func TestFailedDirectIPSubscriptionRefreshKeepsSavedRules(t *testing.T) {
	s := testServer(t)
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	dialed := make(chan struct{}, 1)
	go func() {
		if conn, err := listener.Accept(); err == nil {
			dialed <- struct{}{}
			_ = conn.Close()
		}
	}()
	cfg, err := cage.Load(s.configPath)
	if err != nil {
		t.Fatal(err)
	}
	proxy, err := managedproxy.Load(s.profile)
	if err != nil {
		t.Fatal(err)
	}
	proxy.Port = listener.Addr().(*net.TCPAddr).Port
	if err := proxy.Save(s.profile); err != nil {
		t.Fatal(err)
	}
	cfg.ProxyURL = proxy.Endpoint()
	if err := writePrivate(s.configPath, cfg); err != nil {
		t.Fatal(err)
	}
	prefs := s.preferences
	prefs.DirectIPs = "192.168.1.20"
	prefs.DirectIPSubscription = "https://example.com/networks.lst"
	prefs.DirectIPSubscriptionRules = "10.42.0.0/16"
	if err := writePrivate(filepath.Join(s.profile, "workbench.json"), prefs); err != nil {
		t.Fatal(err)
	}
	old, err := cage.Load(s.configPath)
	if err != nil || old.DirectIPSubscriptionRules != prefs.DirectIPSubscriptionRules {
		t.Fatalf("load subscription: %v", err)
	}
	view := settingsView(old, prefs)
	if view.DirectIPSubscription != prefs.DirectIPSubscription || view.DirectIPSubscriptionRules != "" {
		t.Fatal("settings did not expose only the subscription URL")
	}
	next, proposed, err := proposedSettings(view, old, s.profile)
	if err != nil || next.DirectIPSubscriptionRules != old.DirectIPSubscriptionRules {
		t.Fatalf("unrelated save lost the cached rules: %v", err)
	}
	next.DirectIPSubscriptionRules, proposed.DirectIPSubscriptionRules = "", ""
	if err := s.apply(savedProfile{Config: next, Preferences: proposed}, true); !errors.Is(err, errDirectIPSubscriptionDownload) {
		t.Fatalf("refresh returned %v", err)
	}
	select {
	case <-dialed:
	default:
		t.Fatal("subscription refresh did not use the configured proxy")
	}
	loaded, err := cage.Load(s.configPath)
	if err != nil || loaded.Fingerprint() != old.Fingerprint() {
		t.Fatalf("failed refresh replaced the saved rules: %v", err)
	}
}
