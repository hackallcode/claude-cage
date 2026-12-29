<div align="center">

<h1>Claude Cage</h1>

**An isolated workspace for Claude Code and Claude Desktop**

<img src="assets/claude-cage-character.png" alt="Claude Cage" width="320" />

[![Release](https://img.shields.io/github/v/release/Lee-xeo/Claude-Cage?include_prereleases)](https://github.com/Lee-xeo/Claude-Cage/releases) [![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Project website](https://claude-cage.com/) · [Downloads](https://claude-cage.com/#download) · [Plugin marketplace](https://claude-cage.com/plugins/) · [Documentation](docs/README.md) · [Troubleshooting](docs/troubleshooting.md)

[简体中文](README.md) · [繁體中文](README.zh-TW.md) · [English](./README.en.md) · [Русский](README.ru.md) · [العربية](README.ar.md) · [فارسی](README.fa.md) · [한국어](README.ko.md) · [Español](README.es.md) · [မြန်မာဘာသာ](README.my.md) · [Беларуская](README.be.md) · [پښتو](README.ps.md) · [دری](README.prs.md) · [አማርኛ](README.am.md) · [Soomaali](README.so.md) · [ትግርኛ](README.ti.md) · [Français](README.fr.md)

</div>

## Design

Claude Cage runs the official Claude Code and Claude Desktop inside a lightweight Debian 13 environment on macOS, Windows, and Linux. It brings the terminal, browser, editor, Claude Desktop, and plugin marketplace into one workbench.

Claude's tools interact with files, websites, and email. Cage runs those tools in an isolated environment and gives Claude controlled access to host capabilities through MCP plugins. Each action that crosses the isolation boundary has a permission scope and a user confirmation step. The project favors this model over direct host access through SSH.

The environment has its own network settings and routes traffic through your proxy. It can synchronize its time zone and language with the proxy's exit IP. Cage checks the network and isolation before granting internet access. Supplementary browser checks are available from the community and third parties.

| Network and isolation checks | Community browser check |
| :---: | :---: |
| <a href="assets/network-checks.png"><img src="assets/network-checks.png" alt="Network and isolation checks" width="400" /></a> | <a href="assets/community-browser-check.png"><img src="assets/community-browser-check-cropped.png" alt="Community browser check" width="400" /></a> |

[Community browser check](https://fuck-claude.vercel.app/) · [Source on GitHub](https://github.com/LinXiaoTao/FuckClaude)

![Cage workbench](www/public/workbench-2026-11.jpg)

## What you can do

- **Run Claude Code from your host terminal.** Run `cage login` to sign in through the Cage browser. Run `cage claude` from your project directory to share the folder and start a session with the default account. Claude Code arguments and pipes work as usual. Use `cage sarah` to select an account named `sarah` for one invocation. Run `cage` for help, `cage start` to start the service and VM in the background, `cage up` to open the workbench, or `cage update` to update from the terminal. The npm install command is `npm install -g claude-cage`. [Commands and examples](docs/guide/workbench.md#在本机终端使用-claude-code)
- **Work in one window.** Run Claude Code in the terminal, review changes in the editor, and use the Cage browser to preview services and sign in.
- **Add tools and panels with plugins.** Plugins can expose host capabilities such as desktop controls, Office documents, Blender, and command-line tools through MCP. Sandboxed pages can add workbench panels. Host plugins declare permissions and prompt for confirmation. [Plugin marketplace](https://github.com/Lee-xeo/cage-plugins) · [Plugin guide](docs/guide/plugins.md) · [Developer specification](docs/plugins.md)
- **Choose which files to share.** Cage shares the default workspace and project folders you explicitly open. Host Claude sign-ins, browser profiles, and SSH keys stay on the host unless you import them yourself.
- **Manage and check the network.** Import proxy subscriptions, select nodes, and check your exit IP. The environment stays offline if critical checks fail. If the proxy becomes unavailable, Cage blocks internet access.
- **Resume work later.** Tools, files, and sign-ins stay on the virtual disk. Background tasks can continue after you close the window.
- **Manage multiple Claude Code accounts.** Check usage, assign accounts to new sessions, and switch accounts with explicit authorization while keeping conversation history. [Accounts and usage](docs/guide/accounts.md)
- **Continue from your phone.** Pair an Android phone or iPhone to resume conversations, approve tool requests, and control the remote browser or Claude Desktop. [Mobile pairing](docs/guide/mobile.md)
- **Deploy on your own server.** Deploy or connect to Cage over SSH on a Linux VPS. Tools, tasks, and data stay on the server. KVM is optional. [Cloud deployment and SSH](docs/guide/cloud.md)
- **Connect over a private network.** Sign in to Tailscale inside Cage to access devices and reach SSH, web, and other TCP services. [Tailscale](docs/guide/tailscale.md)

See the [user documentation](https://claude-cage.com/docs/) for bookmarks, private browsing, cookies, extensions, the password vault, appearance, resource limits, storage, and updates.

## Quick start with an agent

Send your coding agent this prompt.

```markdown
Install and configure Cage using https://claude-cage.com/agent.md. First look for
the installed Cage CLI in the platform's default location. Run its
`agent capabilities` command and check the protocol and operations fields in
the returned JSON. If the CLI is unavailable, install or upgrade from an
official GitHub Release, verify SHA256SUMS, and check capabilities again. Ask me
before building from source. Import my upstream proxy configuration from
[file path]. If the configuration uses a proxy chain, set up the relay node
first and the exit node second. Verify the public exit IP against [expected IP].
Preserve existing accounts, projects, and VM data. Ask me before requesting
system permissions or filing an issue. If you encounter a problem, explain what
failed and how to recover.
```

The `cage agent` commands were introduced in the v0.1.7 series. Run `agent capabilities` to see which operations your build supports. [Agent guide](docs/guide/agent.md)

Local Clash/Mihomo or sing-box listener addresses such as `127.0.0.1:7890` cannot be used as upstream nodes. [Migrate an existing proxy chain](docs/guide/network.md#把原客户端的代理链迁到-cage)

## Download and install

| Platform | Requirements |
|---|---|
| macOS | macOS 14 or later on Apple Silicon or Intel |
| Windows | Windows 10 22H2 or Windows 11 on x64 |
| Linux | Debian 12, Ubuntu 22.04, or Ubuntu 24.04 on x86_64 |

On Ubuntu 24.04 ARM64, build the desktop package from source using the [Linux guide](docs/linux.md). Windows ARM64 is currently unsupported.

1. Choose a package from [official releases](https://github.com/Lee-xeo/Claude-Cage/releases), which include release notes and checksums.
2. On macOS, open the disk image, drag **Cage** into **Applications**, and launch it from there. For other platforms, see the [Windows](docs/windows.md#安装并开始工作) or [Linux](docs/linux.md#安装并开始工作) instructions.
3. Follow the in-app setup to configure your proxy, start the environment, and open a project.

Packages include the workbench and the proxy core. When you first create an environment, choose its storage location and let Cage download the Debian image and developer tools. Bring your own proxy and Claude account.

This fork adds English to the desktop interface. Choose **English** on the first screen or under **Settings → General → Interface language**. The official upstream release has its own supported language list. To create a local Apple Silicon disk image from this fork, run `bash scripts/package-macos-local.sh` on an Apple Silicon Mac with the [build prerequisites](.github/CONTRIBUTING.md#工作台构建), including Xcode command-line tools, Go, Node.js, and `uv`. The output is an ad-hoc-signed DMG in `_output/`.

macOS and signed Windows releases can update through the selected proxy. Windows unsigned preview builds and Linux packages are updated manually. Save your work and stop running tasks before updating. See the [release notes](https://github.com/Lee-xeo/Claude-Cage/releases) for capabilities and test coverage, the [Intel Mac guide](docs/intel-macos-development.md) for Intel builds, and [Maintenance](docs/guide/maintenance.md) for upgrade and removal instructions.

## Three steps to start working

1. **Choose a proxy.** Import a Clash/Mihomo YAML subscription or local configuration, select a node, and click **Apply proxy**. Configure a proxy chain if you need a relay. [Network and proxies](docs/guide/network.md)
2. **Start the environment.** Choose a storage location the first time, click **Start Cage environment**, and follow the instructions. **Operation details** shows progress and errors. Later starts reuse the existing environment. [Debian environment](docs/guide/guest-systems.md)
3. **Open a project and run Claude.** Click **Open project**, choose a local folder, open a terminal, and run `claude`. Authorize your account in the Cage browser. You can also use the default workspace. [Getting started](docs/getting-started.md)

## Network and data boundaries

- Edits and deletions in shared projects, including Git operations, affect the original files on the host. Use version control or backups and review your changes.
- Projects in the same Cage configuration share a Debian environment, its tools, accounts, and filesystem.
- Public outbound access uses IPv4 TCP by default, with DNS through the same proxy. Public UDP, IPv6, ICMP, and direct access to the host and local network are restricted. If you enable Tailscale, private network access follows your Tailscale permissions.
- Network checks show current settings and sampled evidence. Account restrictions remain possible. A complete virtualization security audit is outside the scope of these checks.

[Network and data boundaries](docs/getting-started.md#网络与数据边界)

## Documentation and contributions

| Task | Guide |
|---|---|
| Install, set up, and troubleshoot with an agent | [Agent guide](docs/guide/agent.md) |
| Choose storage and understand what data is kept | [Debian environment](docs/guide/guest-systems.md) |
| Install plugins and manage host permissions | [Plugins and the marketplace](docs/guide/plugins.md) |
| Develop MCP tools and sandboxed pages | [Plugin developer specification](docs/plugins.md) |
| Manage accounts and usage | [Accounts](docs/guide/accounts.md) |
| Pair a phone and continue a session | [Mobile pairing](docs/guide/mobile.md) |
| Deploy on your own VPS | [Cloud deployment and SSH](docs/guide/cloud.md) |
| Change settings | [Settings reference](docs/guide/settings.md) |
| Maintain, update, and back up Cage | [Maintenance](docs/guide/maintenance.md) |
| Fix download, startup, network, or login problems | [Troubleshooting](docs/troubleshooting.md) |
| Use projects, terminals, and files | [Workbench](docs/guide/workbench.md) |
| Report a reproducible issue | [GitHub Issues](https://github.com/Lee-xeo/Claude-Cage/issues) |
| Contribute a fix, feature, or documentation change | [Contribution guide](.github/CONTRIBUTING.md) |

Use the [cage-plugins repository](https://github.com/Lee-xeo/cage-plugins) to propose MCP tools and custom pages for the marketplace. For Cage core or documentation changes, submit a [contribution proposal](https://github.com/Lee-xeo/Claude-Cage/issues/new?template=05-contribution.yml). Once maintainers accept the proposal, GitHub sends a collaborator invitation. Accept it before opening your pull request for review.

Join the [Telegram community](https://t.me/claude_cage) or use the QQ or WeChat codes below to share feedback.

| QQ group · 710792821 | WeChat |
| :---: | :---: |
| <a href="assets/community-qq.png"><img src="assets/community-qq.png" alt="QQ group 710792821" width="240" /></a> | <a href="www/src/assets/community-wechat.png"><img src="www/src/assets/community-wechat.png" alt="WeChat" width="240" /></a> |

## Origin and license

Cage builds on [agent-vm](https://github.com/sylvinus/agent-vm). It is an independent community project with no affiliation with Anthropic.

The project is under the [MIT license](LICENSE). Bundled components retain their own licenses. Mihomo is distributed as a separate executable under GPL-3.0. See the [NOTICE](NOTICE), [third-party licenses](THIRD_PARTY_LICENSES), and [noVNC license](ui/vendor/novnc/LICENSE.txt).

## Acknowledgments

- [agent-vm](https://github.com/sylvinus/agent-vm) provides the foundation for Cage.
- [Lima](https://github.com/lima-vm/lima) provides VM management and the Linux environment.
- [gvisor-tap-vsock](https://github.com/containers/gvisor-tap-vsock) provides VM networking.
- [sshocker](https://github.com/lima-vm/sshocker) and [SFTP](https://github.com/pkg/sftp) provide file sharing between the VM and host.
- [noVNC](https://github.com/novnc/noVNC) provides the browser-based remote display and input.
- [Mihomo](https://github.com/MetaCubeX/mihomo) provides the bundled proxy core.
- [code-server](https://github.com/coder/code-server) provides the browser-based editor.
- [AIO Sandbox](https://github.com/agent-infra/sandbox) informed the environment and interaction design.
- [claude-switcher](https://github.com/YOURSJEYO/claude-switcher) and [Claude-Guardian](https://github.com/DUNHKpcc/Claude-Guardian) provided references for network checks and diagnostics.
- [claude-post-ban-cleanup](https://github.com/l2461090/claude-post-ban-cleanup) provided a reference for inventory, data protection, and recoverable cache cleanup. Cage has its own implementation.
