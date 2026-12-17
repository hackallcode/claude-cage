package workbench

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/Lee-xeo/Claude-Cage/internal/cage"
)

var errDirectIPSubscriptionURL = errors.New("请输入有效的 HTTPS 直连 IP 订阅地址")
var errDirectIPSubscriptionDownload = errors.New("无法通过当前代理下载直连 IP 订阅，请检查订阅地址和代理")

func directIPSubscriptionURL(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", nil
	}
	u, err := url.Parse(raw)
	if err != nil || len(raw) > 2048 || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.Fragment != "" {
		return "", errDirectIPSubscriptionURL
	}
	return raw, nil
}

func (s *Server) downloadDirectIPSubscription(ctx context.Context, source string) (string, error) {
	client, err := s.subscriptionClient(false)
	if err != nil {
		return "", errDirectIPSubscriptionDownload
	}
	defer client.CloseIdleConnections()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, source, nil)
	if err != nil {
		return "", errDirectIPSubscriptionURL
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", errDirectIPSubscriptionDownload
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", errDirectIPSubscriptionDownload
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, cage.DirectIPSubscriptionMaxBytes+1))
	if err != nil {
		return "", errDirectIPSubscriptionDownload
	}
	return cage.NormalizeDirectIPSubscription(string(data))
}
