package cage

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"
)

func TestNormalizeDirectIPs(t *testing.T) {
	got, err := NormalizeDirectIPs(" 192.168.1.20/24, 8.8.8.8:443\r\n192.168.1.0/24, 100.64.0.72/32 100.64.0.72 ")
	if err != nil || got != "100.64.0.72\n192.168.1.0/24\n8.8.8.8:443" {
		t.Fatalf("normalized rules = %q, err = %v", got, err)
	}
	for _, invalid := range []string{"192.168.0.0/33", "192.168.0.0/16:443", "example.org", "1.1.1.1:0", "1.1.1.1:65536",
		"::1", "127.0.0.1:22", "169.254.169.254", "224.0.0.1", "192.168.5.2", "192.168.64.1",
		"2001:db8::/32", "192.168.5.2/32", DiagnosticHost, strings.Repeat("1.1.1.1\n", 129)} {
		if _, err := NormalizeDirectIPs(invalid); err == nil {
			t.Errorf("accepted invalid rule %q", invalid)
		}
	}
}

func TestDirectIPUpdatePreservesSavedPorts(t *testing.T) {
	const previous = "1.1.1.1:443"
	got, err := NormalizeDirectIPUpdate(previous+"\n10.0.0.42/24", previous)
	if err != nil || got != previous+"\n10.0.0.0/24" {
		t.Fatalf("updated rules = %q, err = %v", got, err)
	}
	if _, err := NormalizeDirectIPUpdate("1.1.1.1:8443", previous); err == nil {
		t.Fatal("accepted a new port restriction")
	}
}

func TestDirectIPSubnetsExcludeProtectedDestinations(t *testing.T) {
	rules, err := parseDirectIPs("0.0.0.0/0")
	if err != nil {
		t.Fatal(err)
	}
	for _, address := range []string{"127.42.0.1", "169.254.169.254", "224.0.0.1", "0.0.0.1", "255.255.255.255",
		"192.168.5.2", "192.168.64.1", DiagnosticHost, "::1"} {
		if rules.allows(netip.AddrPortFrom(netip.MustParseAddr(address), 443)) {
			t.Errorf("broad subnet matched protected destination %s", address)
		}
	}
	if !rules.allows(netip.MustParseAddrPort("192.168.64.2:22")) {
		t.Fatal("broad subnet did not match an adjacent usable address")
	}
}

func TestDirectIPSubscriptionAddsItsIPv4Rules(t *testing.T) {
	var list strings.Builder
	list.WriteString("\uFEFF# IPv4 and IPv6\r\n2001:db8::/32\n192.168.5.10/24 # LAN\n192.168.5.0/24\n")
	for n := 0; n < 14000; n++ {
		fmt.Fprintln(&list, netip.AddrFrom4([4]byte{203, 0, byte(n >> 8), byte(n)}))
	}
	rules, err := NormalizeDirectIPSubscription(list.String())
	if err != nil || strings.Count(rules, "\n") != 14000 || !strings.HasPrefix(rules, "192.168.5.0/24\n") {
		t.Fatalf("subscription parsing failed: %v", err)
	}
	for _, invalid := range []string{"2001:db8::/32", "192.168.5.10:22", "8.8.8.0/24\n<html>", strings.Repeat("#", DirectIPSubscriptionMaxBytes+1)} {
		if _, err := NormalizeDirectIPSubscription(invalid); err == nil {
			t.Fatal("accepted invalid subscription")
		}
	}
	cfg := DefaultConfig()
	cfg.DirectIPs = "192.168.1.20"
	cfg.DirectIPSubscription = "https://example.com/list"
	cfg.DirectIPSubscriptionRules = rules
	egress, err := NewEgress(cfg)
	if err != nil {
		t.Fatal(err)
	}
	for _, entry := range []struct {
		address string
		allow   bool
	}{
		{"192.168.5.10:22", true},
		{"203.0.15.3:8080", true},
		{"192.168.5.2:22", false},
		{"192.168.1.20:22", true},
		{"192.168.6.10:22", false},
	} {
		if got := egress.allowsDirect(netip.MustParseAddrPort(entry.address)); got != entry.allow {
			t.Errorf("direct route to %s = %t, want %t", entry.address, got, entry.allow)
		}
	}
	if egress.allowsGuest("udp", netip.MustParseAddrPort("192.168.5.10:22")) {
		t.Fatal("subscription enabled UDP")
	}
}

type directTestDialer func(context.Context, string, string) (net.Conn, error)

func (dial directTestDialer) DialContext(ctx context.Context, network, address string) (net.Conn, error) {
	return dial(ctx, network, address)
}

func TestDirectIPsUseTheSameGateForEnvironmentAndAccounts(t *testing.T) {
	cfg := DefaultConfig()
	cfg.ProxyURL = "http://127.0.0.1:17896"
	cfg.DirectIPs = "192.168.1.16/28\n8.8.8.8:8443"
	g, err := NewEgressGate(cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer g.Close("test complete")

	dials := make(chan string, 8)
	testDial := directTestDialer(func(_ context.Context, network, address string) (net.Conn, error) {
		dials <- network + " " + address
		client, server := net.Pipe()
		go func() {
			defer server.Close()
			if network == "tcp" {
				// Return a proxy refusal, which must not cause a direct dial.
				req, err := http.ReadRequest(bufio.NewReader(server))
				if err != nil {
					return
				}
				defer req.Body.Close()
				_, _ = io.WriteString(server, "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n")
				return
			}
			_, _ = io.Copy(server, server)
		}()
		return client, nil
	})
	g.raw.connect = testDial
	cfg.ProxyURL = "http://127.0.0.1:17897"
	account, err := NewEgress(cfg)
	if err != nil {
		t.Fatal(err)
	}
	account.connect = testDial
	h := &nodeHandler{parent: g, raw: account, life: t.Context(), fingerprint: g.Status().Configuration,
		verify: func(context.Context) error { return nil }}

	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	lan := netip.MustParseAddrPort("192.168.1.20:22")
	if g.Allows("tcp", lan) {
		t.Fatal("new gate allowed a direct connection")
	}
	if conn, err := g.DialContext(ctx, "tcp", lan.String()); !errors.Is(err, ErrGateClosed) {
		if conn != nil {
			conn.Close()
		}
		t.Fatalf("closed gate dial error = %v", err)
	}
	fixtureGrant(t, g)
	assertDial := func(want string) {
		t.Helper()
		select {
		case got := <-dials:
			if got != want {
				t.Fatalf("dial = %q, want %q", got, want)
			}
		default:
			t.Fatalf("missing dial to %s", want)
		}
	}
	for _, target := range []string{lan.String(), "192.168.1.21:8080", "8.8.8.8:8443"} {
		conn, err := g.DialContext(ctx, "tcp", target)
		if err != nil {
			t.Fatal(err)
		}
		conn.Close()
		assertDial("tcp4 " + target)
	}
	if g.Allows("udp", lan) || g.Allows("tcp", netip.MustParseAddrPort("192.168.1.32:22")) {
		t.Fatal("unlisted IP or UDP was allowed")
	}
	if _, err := g.DialContext(ctx, "tcp", "8.8.8.8:443"); err == nil {
		t.Fatal("unlisted port escaped the proxy")
	}
	assertDial("tcp 127.0.0.1:17896")
	if _, err := g.dialDNS(ctx, "tcp", "8.8.8.8:8443"); err == nil {
		t.Fatal("DNS transport used a direct rule")
	}
	assertDial("tcp 127.0.0.1:17896")

	server := httptest.NewServer(h)
	defer server.Close()
	for _, test := range []struct {
		target string
		code   int
		dial   string
	}{
		{lan.String(), http.StatusOK, "tcp4 " + lan.String()},
		{"192.168.1.21:8080", http.StatusOK, "tcp4 192.168.1.21:8080"},
		{"8.8.8.8:443", http.StatusBadGateway, "tcp 127.0.0.1:17897"},
		{"192.168.1.32:22", http.StatusForbidden, ""},
	} {
		conn, err := (&net.Dialer{}).DialContext(ctx, "tcp", server.Listener.Addr().String())
		if err != nil {
			t.Fatal(err)
		}
		deadline, _ := ctx.Deadline()
		_ = conn.SetDeadline(deadline)
		request := &http.Request{Method: http.MethodConnect, Host: test.target}
		if _, err := fmt.Fprintf(conn, "CONNECT %s HTTP/1.1\r\nHost: %s\r\n\r\n", test.target, test.target); err != nil {
			conn.Close()
			t.Fatal(err)
		}
		res, err := http.ReadResponse(bufio.NewReader(conn), request)
		conn.Close()
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != test.code {
			t.Fatalf("account CONNECT %s returned %d, want %d", test.target, res.StatusCode, test.code)
		}
		if test.dial != "" {
			assertDial(test.dial)
		}
	}
	conn, err := g.DialContext(ctx, "tcp", lan.String())
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	assertDial("tcp4 " + lan.String())
	g.Close("paused")
	if _, err := conn.Write([]byte("revoked")); err == nil {
		t.Fatal("a paused gate retained an established direct connection")
	}
	if len(dials) != 0 {
		t.Fatal("an unexpected connection was attempted")
	}
}
