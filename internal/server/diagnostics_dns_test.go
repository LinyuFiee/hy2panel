package server

import (
	"context"
	"errors"
	"net"
	"slices"
	"strings"
	"testing"
)

func TestDNSChecksEveryAddressAgainstHost(t *testing.T) {
	for _, tt := range []struct {
		name       string
		publicHost string
		actual     []string
		reference  []string
		local      []string
		status     string
		message    []string
	}{
		{
			name: "matching IPv4", publicHost: "192.0.2.10", actual: []string{"192.0.2.10"},
			status: "pass", message: []string{"192.0.2.10", "均匹配"},
		},
		{
			name: "normalized IPv6", publicHost: "2001:db8::10", actual: []string{"2001:0db8:0:0:0:0:0:10"},
			status: "pass", message: []string{"2001:db8::10", "均匹配"},
		},
		{
			name: "IPv4 mapped DNS result", publicHost: "192.0.2.10", actual: []string{"::ffff:192.0.2.10", "192.0.2.10"},
			status: "pass", message: []string{"192.0.2.10 均匹配"},
		},
		{
			name: "IPv4 mapped host", publicHost: "::ffff:192.0.2.10", actual: []string{"192.0.2.10"},
			status: "pass", message: []string{"192.0.2.10", "均匹配"},
		},
		{
			name: "wrong IPv4", publicHost: "192.0.2.10", actual: []string{"203.0.113.24"},
			status: "warn", message: []string{"203.0.113.24", "192.0.2.10", "不匹配"},
		},
		{
			name: "matching and wrong records", publicHost: "192.0.2.10", actual: []string{"192.0.2.10", "203.0.113.24"},
			status: "warn", message: []string{"203.0.113.24", "其他记录匹配", "客户端仍可能连到错误地址"},
		},
		{
			name: "unverified AAAA record", publicHost: "192.0.2.10", actual: []string{"192.0.2.10", "2001:db8::20"},
			status: "warn", message: []string{"2001:db8::20", "其他记录匹配"},
		},
		{
			name: "local public IPv6 verifies dual stack", publicHost: "192.0.2.10",
			actual: []string{"192.0.2.10", "2606:4700:4700::1111"}, local: []string{"2606:4700:4700::1111"},
			status: "pass", message: []string{"192.0.2.10", "2606:4700:4700::1111", "均匹配"},
		},
		{
			name: "different hostnames with matching address sets", publicHost: "vps.example.test",
			actual: []string{"192.0.2.10", "2001:db8::10"}, reference: []string{"2001:db8::10", "192.0.2.10"},
			status: "pass", message: []string{"192.0.2.10", "2001:db8::10", "均匹配"},
		},
		{
			name: "different hostnames with partially matching address sets", publicHost: "vps.example.test",
			actual: []string{"192.0.2.10", "2001:db8::20"}, reference: []string{"192.0.2.10", "2001:db8::10"},
			status: "warn", message: []string{"2001:db8::20", "其他记录匹配"},
		},
		{
			name: "domain may use a subset of host addresses", publicHost: "vps.example.test",
			actual: []string{"192.0.2.10"}, reference: []string{"192.0.2.10", "2001:db8::10"},
			status: "pass", message: []string{"192.0.2.10", "均匹配"},
		},
		{
			name: "same domain cannot prove itself", publicHost: "hy2.example.test", actual: []string{"192.0.2.10"},
			status: "warn", message: []string{"缺少独立的主机 IP 参照"},
		},
		{
			name: "case and root dot do not bypass independent comparison", publicHost: "HY2.EXAMPLE.TEST.", actual: []string{"192.0.2.10"},
			status: "warn", message: []string{"缺少独立的主机 IP 参照"},
		},
		{
			name: "same domain verified by local public IPv4", publicHost: "hy2.example.test",
			actual: []string{"8.8.8.8"}, local: []string{"8.8.8.8", "127.0.0.1", "10.0.0.2"},
			status: "pass", message: []string{"8.8.8.8", "均匹配"},
		},
		{
			name: "same domain still warns for wrong extra address", publicHost: "hy2.example.test",
			actual: []string{"8.8.8.8", "8.8.4.4"}, local: []string{"8.8.8.8"},
			status: "warn", message: []string{"8.8.4.4", "其他记录匹配"},
		},
		{
			name: "private interfaces are not independent public references", publicHost: "hy2.example.test",
			actual: []string{"10.0.0.2"}, local: []string{"10.0.0.2", "127.0.0.1", "::1", "fe80::1", "fd00::1"},
			status: "warn", message: []string{"缺少独立的主机 IP 参照"},
		},
		{
			name: "empty domain answer", publicHost: "192.0.2.10",
			status: "warn", message: []string{"没有可用的 A/AAAA 地址"},
		},
		{
			name: "invalid domain answer", publicHost: "192.0.2.10", actual: []string{"invalid"},
			status: "warn", message: []string{"没有可用的 A/AAAA 地址"},
		},
		{
			name: "empty reference answer", publicHost: "vps.example.test", actual: []string{"192.0.2.10"},
			status: "warn", message: []string{"节点公网地址 vps.example.test 没有可用的 A/AAAA 地址"},
		},
		{
			name: "missing host reference", publicHost: "", actual: []string{"192.0.2.10"},
			status: "warn", message: []string{"未设置节点公网地址"},
		},
	} {
		t.Run(tt.name, func(t *testing.T) {
			calls := []string{}
			lookup := func(_ context.Context, host string) ([]net.IPAddr, error) {
				calls = append(calls, host)
				if host == "hy2.example.test" {
					return testDNSIPs(tt.actual), nil
				}
				if host == tt.publicHost && host != "" {
					return testDNSIPs(tt.reference), nil
				}
				t.Fatalf("unexpected lookup of %q", host)
				return nil, nil
			}
			local := func() ([]net.Addr, error) { return testInterfaceIPs(tt.local), nil }
			got := checkDNSWith(context.Background(), "hy2.example.test", tt.publicHost, lookup, local)
			if got.ID != "dns" || got.Name != "域名解析" || got.Status != tt.status {
				t.Fatalf("got %#v, want status %s", got, tt.status)
			}
			for _, message := range tt.message {
				if !strings.Contains(got.Message, message) {
					t.Errorf("message %q does not contain %q", got.Message, message)
				}
			}
			if (got.Suggestion == "") != (got.Status == "pass") {
				t.Errorf("status %s has unexpected suggestion %q", got.Status, got.Suggestion)
			}
			wantCalls := []string{"hy2.example.test"}
			if tt.publicHost == "vps.example.test" {
				wantCalls = append(wantCalls, tt.publicHost)
			}
			if !slices.Equal(calls, wantCalls) {
				t.Errorf("looked up %v, want %v", calls, wantCalls)
			}
		})
	}
}

func TestDNSLookupErrorsRemainWarnings(t *testing.T) {
	for _, failingHost := range []string{"hy2.example.test", "vps.example.test"} {
		t.Run(failingHost, func(t *testing.T) {
			lookup := func(_ context.Context, host string) ([]net.IPAddr, error) {
				if host == failingHost {
					return nil, errors.New("resolver unavailable")
				}
				return testDNSIPs([]string{"192.0.2.10"}), nil
			}
			got := checkDNSWith(context.Background(), "hy2.example.test", "vps.example.test", lookup, noInterfaceIPs)
			if got.Status != "warn" || !strings.Contains(got.Message, failingHost) || !strings.Contains(got.Message, "resolver unavailable") {
				t.Fatalf("unexpected lookup failure result: %#v", got)
			}
		})
	}
}

func TestDNSLookupHonorsContextCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	lookup := func(got context.Context, _ string) ([]net.IPAddr, error) {
		if got != ctx {
			t.Fatal("resolver did not receive diagnostic context")
		}
		return nil, got.Err()
	}
	got := checkDNSWith(ctx, "hy2.example.test", "192.0.2.10", lookup, noInterfaceIPs)
	if got.Status != "warn" || !strings.Contains(got.Message, "context canceled") {
		t.Fatalf("canceled lookup must not pass: %#v", got)
	}
}

func TestDNSCanUseConfiguredIPWhenInterfaceLookupFails(t *testing.T) {
	lookup := func(context.Context, string) ([]net.IPAddr, error) { return testDNSIPs([]string{"192.0.2.10"}), nil }
	local := func() ([]net.Addr, error) { return nil, errors.New("interface access unavailable") }
	got := checkDNSWith(context.Background(), "hy2.example.test", "192.0.2.10", lookup, local)
	if got.Status != "pass" {
		t.Fatalf("configured IP remains usable when interfaces are unavailable: %#v", got)
	}
	got = checkDNSWith(context.Background(), "hy2.example.test", "hy2.example.test", lookup, local)
	if got.Status != "warn" || !strings.Contains(got.Message, "缺少独立") {
		t.Fatalf("same hostname must not prove itself when interfaces are unavailable: %#v", got)
	}
}

func TestDNSMissingDomainDoesNotQueryResolver(t *testing.T) {
	lookup := func(context.Context, string) ([]net.IPAddr, error) {
		t.Fatal("must not query an empty hostname")
		return nil, nil
	}
	got := checkDNSWith(context.Background(), "", "192.0.2.10", lookup, noInterfaceIPs)
	if got.Status != "warn" || !strings.Contains(got.Message, "未设置 HY2 域名") {
		t.Fatalf("unexpected missing-domain result: %#v", got)
	}
}

func testDNSIPs(addresses []string) []net.IPAddr {
	result := make([]net.IPAddr, 0, len(addresses))
	for _, address := range addresses {
		result = append(result, net.IPAddr{IP: net.ParseIP(address)})
	}
	return result
}

func testInterfaceIPs(addresses []string) []net.Addr {
	result := make([]net.Addr, 0, len(addresses))
	for _, address := range addresses {
		result = append(result, &net.IPNet{IP: net.ParseIP(address)})
	}
	return result
}

func noInterfaceIPs() ([]net.Addr, error) { return nil, nil }
