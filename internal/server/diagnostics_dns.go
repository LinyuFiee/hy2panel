package server

import (
	"context"
	"fmt"
	"net"
	"net/netip"
	"slices"
	"strings"
)

func checkDNS(ctx context.Context, domain, publicHost string) DiagnosticCheck {
	return checkDNSWith(ctx, domain, publicHost, net.DefaultResolver.LookupIPAddr, net.InterfaceAddrs)
}

func checkDNSWith(ctx context.Context, domain, publicHost string, lookup func(context.Context, string) ([]net.IPAddr, error), interfaceAddrs func() ([]net.Addr, error)) DiagnosticCheck {
	check := DiagnosticCheck{
		ID: "dns", Name: "域名解析", Status: "warn",
		Suggestion: "将 HY2 域名的 A/AAAA 记录指向节点公网 IP，并核对节点公网地址。",
	}
	domain, publicHost = strings.TrimSpace(domain), strings.TrimSpace(publicHost)
	if domain == "" {
		check.Message = "未设置 HY2 域名，无法检查解析"
		return check
	}
	resolved, err := lookup(ctx, domain)
	if err != nil {
		check.Message = fmt.Sprintf("HY2 域名 %s 解析失败: %v", domain, err)
		check.Suggestion = "检查 HY2 域名的 A/AAAA 记录和本机 DNS。"
		return check
	}
	actual := dnsIPSet(resolved)
	if len(actual) == 0 {
		check.Message = fmt.Sprintf("HY2 域名 %s 没有可用的 A/AAAA 地址", domain)
		return check
	}

	// An interface address supplies an independent reference and also covers a
	// dual-stack VPS whose configured public host contains only its IPv4 address.
	expected := localPublicIPSet(interfaceAddrs)
	if address, err := netip.ParseAddr(publicHost); err == nil {
		expected[address.Unmap()] = struct{}{}
	} else if sameDNSHost(domain, publicHost) {
		// Comparing one hostname's DNS result with itself cannot prove that it
		// points to this VPS. Do not turn that circular comparison into a pass.
		if len(expected) == 0 {
			check.Message = "HY2 域名与节点公网地址相同，缺少独立的主机 IP 参照"
			check.Suggestion = "将节点公网地址设为主机 IP；当前无法从本机网卡确认公网 IP。"
			return check
		}
	} else {
		if publicHost == "" {
			check.Message = "未设置节点公网地址，无法比对 HY2 域名解析"
			return check
		}
		reference, err := lookup(ctx, publicHost)
		if err != nil {
			check.Message = fmt.Sprintf("节点公网地址 %s 解析失败，无法比对 HY2 域名: %v", publicHost, err)
			return check
		}
		referenceIPs := dnsIPSet(reference)
		if len(referenceIPs) == 0 {
			check.Message = fmt.Sprintf("节点公网地址 %s 没有可用的 A/AAAA 地址，无法比对 HY2 域名", publicHost)
			return check
		}
		for address := range referenceIPs {
			expected[address] = struct{}{}
		}
	}

	unmatched := make(map[netip.Addr]struct{})
	for address := range actual {
		if _, ok := expected[address]; !ok {
			unmatched[address] = struct{}{}
		}
	}
	if len(unmatched) > 0 {
		check.Message = fmt.Sprintf("HY2 域名解析到 %s，与主机 IP %s 不匹配", formatDNSIPs(unmatched), formatDNSIPs(expected))
		if len(unmatched) < len(actual) {
			check.Message += "；其他记录匹配，但客户端仍可能连到错误地址"
		}
		return check
	}
	check.Status = "pass"
	check.Message = fmt.Sprintf("HY2 域名的解析地址 %s 均匹配主机 IP", formatDNSIPs(actual))
	check.Suggestion = ""
	return check
}

func sameDNSHost(a, b string) bool {
	return strings.EqualFold(strings.TrimSuffix(a, "."), strings.TrimSuffix(b, "."))
}

func dnsIPSet(addresses []net.IPAddr) map[netip.Addr]struct{} {
	result := make(map[netip.Addr]struct{}, len(addresses))
	for _, item := range addresses {
		if address, ok := netip.AddrFromSlice(item.IP); ok {
			result[address.Unmap()] = struct{}{}
		}
	}
	return result
}

func localPublicIPSet(interfaceAddrs func() ([]net.Addr, error)) map[netip.Addr]struct{} {
	result := make(map[netip.Addr]struct{})
	addresses, err := interfaceAddrs()
	if err != nil {
		return result
	}
	for _, item := range addresses {
		var ip net.IP
		switch address := item.(type) {
		case *net.IPNet:
			ip = address.IP
		case *net.IPAddr:
			ip = address.IP
		}
		if address, ok := netip.AddrFromSlice(ip); ok && validatePublicAddress(address) == nil {
			result[address.Unmap()] = struct{}{}
		}
	}
	return result
}

func formatDNSIPs(addresses map[netip.Addr]struct{}) string {
	values := make([]string, 0, len(addresses))
	for address := range addresses {
		values = append(values, address.String())
	}
	slices.Sort(values)
	return strings.Join(values, "、")
}
