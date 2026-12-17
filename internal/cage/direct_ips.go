package cage

import (
	"errors"
	"net/netip"
	"slices"
	"strings"
	"unicode"
)

var errDirectIPs = errors.New("直连列表最多支持 128 个 IPv4 地址或 CIDR 网段。回环、链路本地和环境保留地址不可直连")

type directIPRule struct {
	prefix netip.Prefix
	port   uint16 // Existing rules can retain their original port restriction.
}

type directIPRules []directIPRule

const DirectIPSubscriptionMaxBytes = 1 << 20

var errDirectIPSubscriptionRules = errors.New("直连订阅必须包含有效的 IPv4 地址或 CIDR 网段，每行一条")

type directIPNetworks map[netip.Prefix]struct{}

func parseDirectIPNetworks(value string) (directIPNetworks, error) {
	if len(value) > DirectIPSubscriptionMaxBytes {
		return nil, errDirectIPSubscriptionRules
	}
	networks := make(directIPNetworks)
	for line := range strings.SplitSeq(strings.TrimPrefix(value, "\uFEFF"), "\n") {
		entry, _, _ := strings.Cut(line, "#")
		entry = strings.TrimSpace(entry)
		if entry == "" {
			continue
		}
		prefix, err := netip.ParsePrefix(entry)
		if err != nil {
			addr, addrErr := netip.ParseAddr(entry)
			if addrErr != nil || addr.Zone() != "" {
				return nil, errDirectIPSubscriptionRules
			}
			prefix = netip.PrefixFrom(addr, addr.BitLen())
		}
		if prefix.Addr().Is4() {
			networks[prefix.Masked()] = struct{}{}
		}
	}
	if len(networks) == 0 || len(networks) > 32768 {
		return nil, errDirectIPSubscriptionRules
	}
	return networks, nil
}

func NormalizeDirectIPSubscription(value string) (string, error) {
	networks, err := parseDirectIPNetworks(value)
	if err != nil {
		return "", err
	}
	lines := make([]string, 0, len(networks))
	for prefix := range networks {
		lines = append(lines, prefix.String())
	}
	slices.Sort(lines)
	return strings.Join(lines, "\n"), nil
}

func (networks directIPNetworks) allows(dst netip.AddrPort) bool {
	if len(networks) == 0 || dst.Port() == 0 || !validDirectIPv4(dst.Addr()) {
		return false
	}
	for bits := 32; bits >= 0; bits-- {
		if _, ok := networks[netip.PrefixFrom(dst.Addr(), bits).Masked()]; ok {
			return true
		}
	}
	return false
}

func parseDirectIPs(value string) (directIPRules, error) {
	if len(value) > 4096 {
		return nil, errDirectIPs
	}
	fields := strings.FieldsFunc(value, func(r rune) bool { return r == ',' || unicode.IsSpace(r) })
	if len(fields) > 128 {
		return nil, errDirectIPs
	}
	rules := make(directIPRules, 0, len(fields))
	for _, field := range fields {
		rule, ok := parseDirectIP(field)
		if !ok {
			return nil, errDirectIPs
		}
		rules = append(rules, rule)
	}
	return rules, nil
}

func parseDirectIP(field string) (directIPRule, bool) {
	if prefix, err := netip.ParsePrefix(field); err == nil {
		return directIPRule{prefix: prefix.Masked()}, prefix.Addr().Is4() &&
			(prefix.Bits() < 32 || validDirectIPv4(prefix.Addr()))
	}
	if addr, err := netip.ParseAddr(field); err == nil {
		return directIPRule{prefix: netip.PrefixFrom(addr, 32)}, validDirectIPv4(addr)
	}
	dst, err := netip.ParseAddrPort(field)
	return directIPRule{prefix: netip.PrefixFrom(dst.Addr(), 32), port: dst.Port()},
		err == nil && dst.Port() != 0 && validDirectIPv4(dst.Addr())
}

func validDirectIPv4(addr netip.Addr) bool {
	if !addr.Is4() || !addr.IsGlobalUnicast() || addr.As4()[0] == 0 {
		return false
	}
	switch addr.String() {
	case "192.168.5.2", "192.168.64.1", DiagnosticHost:
		// Lima and container gateways and the synthetic diagnostic server
		// belong to Cage, even if the host can route these same addresses.
		return false
	}
	return true
}

func NormalizeDirectIPs(value string) (string, error) {
	rules, err := parseDirectIPs(value)
	if err != nil {
		return "", err
	}
	return rules.normalized(), nil
}

// NormalizeDirectIPUpdate accepts port restrictions already saved for this profile.
func NormalizeDirectIPUpdate(value, previous string) (string, error) {
	rules, err := parseDirectIPs(value)
	if err != nil {
		return "", err
	}
	saved, err := parseDirectIPs(previous)
	if err != nil {
		return "", err
	}
	for _, rule := range rules {
		if rule.port != 0 && !slices.Contains(saved, rule) {
			return "", errDirectIPs
		}
	}
	return rules.normalized(), nil
}

func (rules directIPRules) normalized() string {
	lines := make([]string, 0, len(rules))
	for _, rule := range rules {
		switch {
		case rule.port != 0:
			lines = append(lines, netip.AddrPortFrom(rule.prefix.Addr(), rule.port).String())
		case rule.prefix.Bits() == 32:
			lines = append(lines, rule.prefix.Addr().String())
		default:
			lines = append(lines, rule.prefix.String())
		}
	}
	slices.Sort(lines)
	return strings.Join(slices.Compact(lines), "\n")
}

func (rules directIPRules) allows(dst netip.AddrPort) bool {
	if len(rules) == 0 || dst.Port() == 0 || !validDirectIPv4(dst.Addr()) {
		return false
	}
	for _, rule := range rules {
		if rule.prefix.Contains(dst.Addr()) && (rule.port == 0 || rule.port == dst.Port()) {
			return true
		}
	}
	return false
}
