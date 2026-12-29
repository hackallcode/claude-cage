import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { backendMessageKeys } from "./backend-message.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("Cage's desktop language list and first-run translations match the README", () => {
  const readme = read("../../README.md");
  const documented = [...readme.matchAll(/\[([^\]]+)\]\(README(?:\.([\w-]+))?\.md\)/g)]
    .map(([, name, id]) => [id ?? "zh-CN", name]);
  const languages = JSON.parse(read("../../internal/uilocale/languages.json"));
  assert.deepEqual(languages.map(({ id, name }) => [id, name]), [...documented, ["en", "English"]]);
  const native = JSON.parse(read("../../internal/uilocale/native.json"));
  for (const { id } of languages.slice(1)) {
    const catalog = JSON.parse(read(`./locales/${id}.json`));
    for (const source of ["界面语言", "跟随系统", "注册 Cage 账户", "为 Cage 准备独立环境", "连接你的网络代理"]) {
      assert.ok(catalog[source] && catalog[source] !== source, `${id} is missing "${source}"`);
    }
    assert.ok(native[id]?.["正在启动 Cage 工作台…"], `${id} is missing the startup message`);
    for (const [source, value] of Object.entries(catalog)) {
      const placeholders = text => (text.match(/\{\d+\}/g) ?? []).sort();
      assert.deepEqual(placeholders(value), placeholders(source), `${id}: interpolation for "${source}"`);
      if (id !== "zh-TW") {
        assert.doesNotMatch(value, /\p{Script=Han}/u, `${id}: untranslated Han text in "${source}" => "${value}"`);
      }
    }
  }
});

test("all locale catalogs have identical key sets and cover every translated UI and backend text", async () => {
  const { tailnetText } = await import("./tailscale-text.mjs");
  const { errorText } = await import("./error-message.mjs");
  const sources = new Set([...Object.values(tailnetText), ...Object.values(errorText), ...backendMessageKeys]);
  const files = readdirSync(new URL(".", import.meta.url), { recursive: true })
    .filter(name => /\.(jsx|js|mjs)$/.test(name) && !/\.test\.mjs$/.test(name));
  for (const name of files) {
    // Only double-quoted literals are catalog keys; template literals are not.
    for (const [, literal] of read(`./${name}`).matchAll(/\b(?:tr|translate)\(("(?:[^"\\\n]|\\.)*")/g)) {
      sources.add(JSON.parse(literal));
    }
  }
  assert.ok(sources.size > 1000, `found only ${sources.size} translated texts`);
  const languages = JSON.parse(read("../../internal/uilocale/languages.json")).slice(1);
  const referenceKeys = new Set(Object.keys(JSON.parse(read(`./locales/${languages[0].id}.json`))));
  const missing = [];
  const parityMismatch = [];
  for (const { id } of languages) {
    const catalog = JSON.parse(read(`./locales/${id}.json`));
    for (const source of sources) {
      if (typeof catalog[source] !== "string" || !catalog[source].trim()) missing.push(`${id}: ${source}`);
    }
    for (const key of referenceKeys) {
      if (!(key in catalog)) parityMismatch.push(`${id} missing key from ${languages[0].id}: ${key}`);
    }
    for (const key of Object.keys(catalog)) {
      if (!referenceKeys.has(key)) parityMismatch.push(`${id} has extra key not in ${languages[0].id}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
  assert.deepEqual(parityMismatch, []);
});

test("all non-zh-CN languages localize Tailscale, proxy intervals, API failures and generated tab names", async () => {
  const { tailnetText } = await import("./tailscale-text.mjs");
  const { formatMessage } = await import("./message-catalog.mjs");
  const { httpErrorMessage, connectionErrorMessage, nativeFailureMessage } = await import("./error-message.mjs");
  const { tabName } = await import("./workspace-state.mjs");
  const languages = JSON.parse(read("../../internal/uilocale/languages.json")).slice(1);
  const intervals = ["仅手动更新", "每小时", "每 6 小时", "每天", "每周"];

  for (const { id } of languages) {
    const catalog = JSON.parse(read(`./locales/${id}.json`));
    const localize = (source, ...values) => formatMessage(Object.hasOwn(catalog, source) ? catalog[source] : source, ...values);

    for (const source of Object.values(tailnetText)) {
      const value = catalog[source] ?? "";
      assert.ok(value.trim(), `${id}: missing Tailscale message: ${source}`);
      if (id !== "zh-TW") assert.doesNotMatch(value, /\p{Script=Han}/u, `${id}: Han leak in Tailscale message: ${source}`);
    }
    for (const label of intervals) {
      const value = localize(label);
      assert.ok(value.trim(), `${id}: missing interval label: ${label}`);
      if (id !== "zh-TW") assert.doesNotMatch(value, /\p{Script=Han}/u, `${id}: Han leak in interval "${label}" => "${value}"`);
    }

    const httpMsg = httpErrorMessage("/environment/device-reset", 409, "", "", "GET", localize);
    const connMsg = connectionErrorMessage("/client/notifications", "GET", localize);
    const nativeMsg = nativeFailureMessage("notificationStatus", "timeout", localize);
    const desktopOpMsg = httpErrorMessage("/desktop-instances", 500, "", "", "POST", localize);
    const tabLabel = tabName({ incognito: true, kind: "editor" }, {}, "demo", localize);
    const shell = { kind: "terminal", terminalKind: "shell", generation: 42, title: "终端 42" };
    const shellLabel = tabName(shell, {}, "", localize);
    assert.equal(shellLabel, formatMessage(catalog["终端 {0}"], shell.generation), id);
    const customTabLabel = tabName({ id: "custom", incognito: true }, { custom: { title: "我的项目" } }, undefined, localize);

    assert.ok(httpMsg.includes("409"), `${id}: missing HTTP status in "${httpMsg}"`);
    assert.ok(customTabLabel.includes("我的项目"), `${id}: user tab title should be preserved`);
    if (id !== "zh-TW") {
      for (const msg of [httpMsg, connMsg, nativeMsg, desktopOpMsg, tabLabel]) {
        assert.doesNotMatch(msg, /\p{Script=Han}/u, `${id}: Han leak in "${msg}"`);
      }
    }

    if (id === "ru") {
      assert.equal(localize("每天"), "Каждый день");
      assert.equal(localize(tailnetText.copyDeviceAddress, "laptop"), "Скопировать адрес устройства laptop");
      assert.equal(localize(tailnetText.onlineCount, 2), "В сети: 2");
      assert.match(httpMsg, /Чтение состояния переноса.*HTTP 409/u);
      assert.match(connMsg, /Чтение настроек уведомлений.*Соединение с Cage прервалось/u);
      assert.match(nativeMsg, /Проверка системных уведомлений/u);
      assert.equal(tabLabel, "Инкогнито · Файл · demo");
      assert.equal(shellLabel, "Терминал 42");
      assert.equal(customTabLabel, "Инкогнито · 我的项目");
    }
  }
});

test("desktop UI components do not hardcode zh-CN Intl formatters or raw proxy refresh interval labels", () => {
  const exitPolicy = read("./exit-policy.jsx");
  assert.match(exitPolicy, /new Intl\.DisplayNames\(\s*\[locale\]/);
  assert.doesNotMatch(exitPolicy, /const names = new Intl\.DisplayNames\(\s*\["zh-CN"\]/);
  assert.doesNotMatch(exitPolicy, /toLocaleTimeString\(\s*"zh-CN"\s*\)/);
  assert.doesNotMatch(read("./cli-sessions.jsx"), /new Intl\.DateTimeFormat\(\s*"zh-CN"/);
  assert.doesNotMatch(read("./safety.jsx"), /toLocaleString\(\s*"zh-CN"\s*\)/);
  assert.match(read("./proxy-settings.jsx"), /<option value=\{v\} key=\{v\}>\s*\{tr\(label\)\}\s*<\/option>/);
});

test("English translates controller diagnostics without changing explicit localizers", async () => {
  const { setMessages } = await import("./message-catalog.mjs");
  const { englishRuntimeMessage } = await import("./english-runtime.mjs");
  const { localizeBackendMessage } = await import("./backend-message.mjs");
  const report = "联网检查未通过：代理故障关闭未能确认。故障演练缺少终端、浏览器或 DNS 的失败记录。修复检测通道或浏览器组件后重试；未知不等于已验证安全。外网保持关闭。";

  setMessages(JSON.parse(read("./locales/en.json")), englishRuntimeMessage);
  try {
    const translated = localizeBackendMessage(report);
    assert.match(translated, /check was inconclusive/);
    assert.match(translated, /Internet access is blocked/);
    assert.doesNotMatch(translated, /\p{Script=Han}/u);
    assert.equal(localizeBackendMessage(report, key => key), report);
    assert.equal(
      localizeBackendMessage("环境已启动，但浏览器连接尚未就绪。请重试连接或查看操作详情。"),
      "The environment is running, but the browser connection is still unavailable. Reconnect or check the operation details.",
    );
    assert.equal(
      localizeBackendMessage("连接环境控制通道失败：读取环境连接信息超时。请重新连接；持续失败时保存工作后重启环境。（代码 environment.control.attach）"),
      "Reading the environment connection details timed out. Reconnect to the environment. If the problem persists, save your work and restart the environment. (environment.control.attach)",
    );
    const guestUpdateNotice = "环境组件需要更新，请先保存浏览器和编辑器中的修改。工作台终端与磁盘保留，编辑器内终端可能结束。";
    assert.equal(
      localizeBackendMessage(guestUpdateNotice),
      "Environment components need an update. Save your changes in the browser and editor first. Workbench terminal sessions and disk data are preserved. Terminal sessions inside the editor may end.",
    );
    assert.match(
      localizeBackendMessage("环境组件清单缺失或上次更新中断，请重新启动环境以重建组件清单；恢复期间外网保持关闭。"),
      /^The component manifest is missing or the last update was interrupted\./,
    );
    assert.match(
      localizeBackendMessage("正在更新环境组件，外网暂时关闭；失败时可以重试。"),
      /^Updating environment components\./,
    );
    assert.equal(
      localizeBackendMessage("所选出口网卡（项目网卡）不存在，外网保持关闭。请在设置中重新选择或改回自动；Cage 不会改用其他网卡"),
      "The selected outbound network interface (项目网卡) is missing. Internet access stays blocked. Choose another interface in Settings or switch to Automatic.",
    );
  } finally {
    setMessages({});
  }
  assert.equal(localizeBackendMessage(report), report);
});

test("English and Russian translate the full network report including nested proxy errors", async () => {
  const { setMessages } = await import("./message-catalog.mjs");
  const { englishRuntimeMessage } = await import("./english-runtime.mjs");
  const { runtimeTemplateLookup } = await import("./runtime-templates.mjs");
  const { localizeBackendMessage } = await import("./backend-message.mjs");
  const proxyEvidence = "环境未能完成代理出口查询（检测通道 HTTP 503，连接代理节点超时），尚不能确认代理连接可用";
  const summary = `联网检查未通过：终端检测通道未能确认。${proxyEvidence}。在网络与代理设置中确认节点已应用并能连接；再重新检测。外网保持关闭。`;
  const timeout = "连接代理节点失败：连接代理节点超时，它的端口没有应答；主检测服务、AWS 备用服务、Akamai 备用服务、IP 直连检测服务、ipify 备用服务、GeoJS 备用服务：通过所选代理查询出口 IP失败：连接在返回完整结果前中断。请检查网络与代理，再重新检测。本机到该节点的网络不通，或节点已下线；请检查本机网络以及该节点的地址和端口，或切换节点。外网保持关闭。（代码 node.connect.timeout）";
  const exitEvidence = `出口采样不完整，无法确认配置范围（宿主：${timeout}；虚拟机终端：检测通道返回 HTTP 503（连接代理节点超时），未取得出口地址；浏览器：检测通道返回 HTTP 503（连接代理节点超时），未取得出口地址）`;
  const dns = "DNS 检测通道没有返回响应";
  const dnsSummary = `联网检查未通过：DNS 与解析约束未能确认。终端已取得出口 IP。${dns}。检查 DNS 配置、代理连通性与环境组件。外网保持关闭。`;
  const localeEvidence = "客机进程与系统的时区和语言读回结果符合已应用配置；配置的语言环境已在客机中生成并可加载；进程与系统时区文件的实际 UTC 偏移均符合已应用时区";
  const truncated = `联网检查未通过：终端检测通道未能确认。${proxyEvidence}。在网络与`;
  const guestMismatch = '系统读回结果与已应用配置不一致：配置的语言环境 "en_US.UTF-8" 未在客机中生成（locale -a 中没有 en_US.utf8）；实际 UTC 偏移与时区不一致（期望 +3600 秒，实际 +0 秒）';
  const browserMismatch = '时区不一致（期望 "Europe/Paris"，实际 "UTC"）；语言不一致（期望 "fr-FR"，实际 "en-US"）';
  const samples = [summary, proxyEvidence, timeout, exitEvidence, dns, `终端已取得出口 IP。${dns}`, dnsSummary,
    localeEvidence, truncated, guestMismatch, browserMismatch, "正在通过固定检测通道检查代理与 DNS…",
    "正在读取隔离浏览器的实际配置…", "正在演练代理失败；现有代理进程保持运行…", "正在核对静态 IP 或动态地区范围…"];

  for (const id of ["en", "ru"]) {
    const locale = JSON.parse(read(`./locales/${id}.json`));
    const runtime = id === "ru" ? JSON.parse(read("./russian-runtime.json")) : {};
    setMessages({ ...runtime, ...locale }, id === "en" ? englishRuntimeMessage : runtimeTemplateLookup(runtime));
    try {
      for (const sample of samples) {
        assert.doesNotMatch(localizeBackendMessage(sample), /\p{Script=Han}/u, id);
      }
      assert.match(localizeBackendMessage(summary), /HTTP 503/, id);
      const detail = localizeBackendMessage(exitEvidence);
      assert.equal((detail.match(/HTTP 503/g) || []).length, 2, id);
      assert.match(detail, /AWS.*Akamai.*ipify.*GeoJS/, id);
      assert.match(detail, /\(node\.connect\.timeout\)/, id);
      assert.match(localizeBackendMessage(localeEvidence), /UTC/, id);
      assert.match(localizeBackendMessage(truncated), /HTTP 503/, id);
      assert.match(localizeBackendMessage(guestMismatch), /en_US\.UTF-8.*en_US\.utf8.*\+3600.*\+0/, id);
      assert.match(localizeBackendMessage(browserMismatch), /Europe\/Paris.*UTC.*fr-FR.*en-US/, id);
    } finally {
      setMessages({});
    }
  }
  for (const sample of samples) assert.equal(localizeBackendMessage(sample), sample);
});

test("English and Russian translate account, browser, and Desktop API errors", async () => {
  const { setMessages, translate } = await import("./message-catalog.mjs");
  const { englishRuntimeMessage } = await import("./english-runtime.mjs");
  const { httpErrorMessage } = await import("./error-message.mjs");
  const sources = {
    "/claude-accounts": ["claude_accounts", "claude_accounts_http", "claude_accounts_usage",
      "claude_accounts_discovery", "claude_account_identity", "account_network"],
    "/claude-account-browsers": ["account_browser"],
    "/desktop-instances": ["account_desktops", "desktop_registry", "claude_desktop"],
    "/cli/sessions/example/account": ["claude_switch"],
  };
  const invalidBrowser = "浏览器配置无效，请从备份恢复";
  const entries = Object.entries(sources).flatMap(([path, files]) =>
    files.flatMap(file => [...read(`../../internal/workbench/${file}.go`)
      .matchAll(/\b(?:errors\.New\(\s*|http\.Error\(w,\s*)("(?:[^"\\\n]|\\.)*")/g)]
      .map(([, literal]) => [path, JSON.parse(literal)]))
      .filter(([, message]) => /\p{Script=Han}/u.test(message)));
  assert.ok(entries.some(([path, message]) => path === "/claude-accounts" && message === invalidBrowser));

  const browserError = (message) => httpErrorMessage("/claude-accounts", 400, message + "\n", "text/plain; charset=utf-8", "GET", translate);
  const locales = [
    [JSON.parse(read("./locales/en.json")), englishRuntimeMessage,
      "The account’s browser configuration is invalid. Restore it from a backup."],
    [{ ...JSON.parse(read("./russian-runtime.json")), ...JSON.parse(read("./locales/ru.json")) }, undefined,
      "Некорректная конфигурация браузера аккаунта. Восстановите её из резервной копии."],
  ];
  try {
    for (const [catalog, runtime, expected] of locales) {
      setMessages(catalog, runtime);
      assert.equal(browserError(invalidBrowser), expected);
      for (const [path, message] of entries) {
        assert.doesNotMatch(httpErrorMessage(path, 400, message, "text/plain", "GET", translate),
          /\p{Script=Han}/u, `${path}: ${message}`);
      }
    }
  } finally {
    setMessages({});
  }
  assert.equal(browserError(invalidBrowser), invalidBrowser);
});

test("SSH host key warnings from the connector are translated in English and Russian", async () => {
  const { setMessages } = await import("./message-catalog.mjs");
  const { englishRuntimeMessage } = await import("./english-runtime.mjs");
  const { localizeBackendMessage } = await import("./backend-message.mjs");
  const source = read("../../internal/remotehost/connector.go");
  const warnings = [...source.matchAll(/Code: "host_key_(?:unknown|changed)", Message: ("[^"]+")/g)]
    .map(([, literal]) => JSON.parse(literal));
  assert.equal(warnings.length, 2);
  const russian = { ...JSON.parse(read("./russian-runtime.json")), ...JSON.parse(read("./locales/ru.json")) };
  try {
    setMessages(JSON.parse(read("./locales/en.json")), englishRuntimeMessage);
    assert.match(localizeBackendMessage(warnings[0]), /^Verify the SSH host key fingerprint/);
    assert.match(localizeBackendMessage(warnings[1]), /SSH host key has changed/);
    setMessages(russian);
    assert.match(localizeBackendMessage(warnings[0]), /Сверьте и подтвердите отпечаток ключа SSH-хоста/);
    assert.match(localizeBackendMessage(warnings[1]), /^Ключ SSH-хоста изменился/);
  } finally {
    setMessages({});
  }
});

test("English translates controller download labels and guest download messages", async () => {
  const { setMessages } = await import("./message-catalog.mjs");
  const { englishRuntimeMessage } = await import("./english-runtime.mjs");
  const { localizeBackendMessage } = await import("./backend-message.mjs");
  const guestMessages = [
    "../../internal/cage/browser-downloads.mjs",
    "../../internal/cage/desktop-downloads.py",
    "../../internal/cage/save-download.py",
  ].flatMap(path => [...read(path).matchAll(/(["'])([^"'\n]*\p{Script=Han}[^"'\n]*)\1/gu)].map(match => match[2]));
  const setupLabels = [...read("../../internal/workbench/setup_progress.go")
    .matchAll(/(?:Label:\s*|p\.Label\s*=\s*)(".*?")/g)].map(match => JSON.parse(match[1]));
  const imageMessages = ["Debian 12", "Debian 13"].flatMap(system => [
    `正在准备 ${system} 官方系统镜像…`,
    `正在下载 ${system} 系统镜像`,
    `正在校验 ${system} 系统镜像`,
  ]);

  setMessages(JSON.parse(read("./locales/en.json")), englishRuntimeMessage);
  try {
    assert.ok(guestMessages.length > 30 && setupLabels.length > 10);
    for (const message of new Set([...guestMessages, ...setupLabels, ...imageMessages])) {
      assert.doesNotMatch(localizeBackendMessage(message), /\p{Script=Han}/u, message);
    }
  } finally {
    setMessages({});
  }
});

test("English translates grouped proxy connection failures and each refusal reason", async () => {
  const { setMessages } = await import("./message-catalog.mjs");
  const { englishRuntimeMessage } = await import("./english-runtime.mjs");
  const { localizeBackendMessage } = await import("./backend-message.mjs");
  const hint = "未能通过所选代理建立连接，请检查代理核心与节点状态；外网保持关闭。";
  const refused = "连接指定 SOCKS5 代理失败：目标服务拒绝了连接。请检查代理；请求不会改为直连";
  const singleGroup = `代理连接失败：主检测服务、AWS 备用服务、Akamai 备用服务、IP 直连检测服务、ipify 备用服务、GeoJS 备用服务：${refused}。${hint}`;
  const multipleGroups = `代理连接失败：主检测服务：${refused}；AWS 备用服务：连接指定代理失败：等待响应超时。请检查代理；请求不会改为直连。${hint}`;

  setMessages(JSON.parse(read("./locales/en.json")), englishRuntimeMessage);
  try {
    const single = localizeBackendMessage(singleGroup);
    const multiple = localizeBackendMessage(multipleGroups);
    assert.doesNotMatch(single, /\p{Script=Han}/u);
    assert.doesNotMatch(multiple, /\p{Script=Han}/u);
    assert.match(single, /Primary check service, AWS fallback, Akamai fallback, IP-address check service, ipify fallback, GeoJS fallback/);
    assert.match(single, /The service refused the connection\./);
    assert.match(single, /Internet access stays blocked\.$/);
    assert.match(multiple, /direct connection\. AWS fallback: .*Timed out waiting for a response\./);
  } finally {
    setMessages({});
  }
  assert.equal(localizeBackendMessage(singleGroup), singleGroup);
});

test("English and Russian translate the first disconnect and nested host exit diagnostics", async () => {
  const { setMessages, translate } = await import("./message-catalog.mjs");
  const { englishRuntimeMessage } = await import("./english-runtime.mjs");
  const { runtimeTemplateLookup } = await import("./runtime-templates.mjs");
  const { localizeBackendMessage } = await import("./backend-message.mjs");
  const source = "宿主出口采样失败，外网已暂停：与代理节点握手失败：已向代理节点发出握手，但没有等到应答，隧道未建立";
  const truncated = source + "；主检测服务、AWS 备用服务、Akamai 备用";
  const complete = source + "；主检测服务、AWS 备用服务、Akamai 备用服务：连接指定代理失败：等待响应超时。外网保持关闭。（代码 node.handshake.timeout）";
  const russian = JSON.parse(read("./russian-runtime.json"));
  try {
    for (const [id, lookup, first, fallback] of [
      ["en", englishRuntimeMessage, /Initial disconnect: The host exit IP check failed/, /AWS fallback, Akamai fallback/],
      ["ru", runtimeTemplateLookup(russian), /Причина первого отключения: Не удалось проверить выходной IP хоста/, /Резервный сервис AWS, Резервный сервис Akamai/],
    ]) {
      setMessages(JSON.parse(read(`./locales/${id}.json`)), lookup);
      const firstDisconnect = reason => translate("首次关闭原因：{0}", localizeBackendMessage(reason));
      assert.match(firstDisconnect(truncated), first);
      assert.doesNotMatch(firstDisconnect(truncated), /\p{Script=Han}/u);
      const full = firstDisconnect(complete);
      assert.match(full, fallback);
      assert.match(full, /\(node\.handshake\.timeout\)$/);
      assert.doesNotMatch(full, /\p{Script=Han}/u);
    }
  } finally {
    setMessages({});
  }
});

test("English translates generated environment maintenance text from the API", async () => {
  const { setMessages } = await import("./message-catalog.mjs");
  const { englishRuntimeMessage } = await import("./english-runtime.mjs");
  const { localizeBackendMessage } = await import("./backend-message.mjs");
  const cache = read("../../internal/workbench/cache_maintenance.py");
  const reasons = [...cache.matchAll(/"\w+": "([^"\n]*\p{Script=Han}[^"\n]*)"/gu)]
    .map(match => match[1]);
  const targets = [...read("../../internal/workbench/device_reset.go")
    .matchAll(/\b(?:Title|Description):\s*"([^"\n]*\p{Script=Han}[^"\n]*)"/gu)].map(match => match[1]);
  const cacheLabels = [
    "Claude Code · 默认账户缓存",
    "Claude Code · 独立账户 2缓存",
    "浏览器 · Cache",
    "浏览器 · Code Cache",
    "浏览器 · GPUCache",
    "全局账户配置",
    "网站登录与会话存储",
    "账户、会话与自定义设置",
  ];

  setMessages(JSON.parse(read("./locales/en.json")), englishRuntimeMessage);
  try {
    assert.ok(reasons.length >= 9 && targets.length >= 10);
    for (const message of new Set([...reasons, ...targets, ...cacheLabels])) {
      assert.doesNotMatch(localizeBackendMessage(message), /\p{Script=Han}/u, message);
    }
    assert.equal(localizeBackendMessage("浏览器专用资料/缓存资料"), "Browser profile/缓存资料");
    assert.equal(localizeBackendMessage("~/项目/缓存资料"), "~/项目/缓存资料");
  } finally {
    setMessages({});
  }
});

test("desktop JSX localizes fixed titles and passes job statuses through the backend translator", () => {
  const jsx = readdirSync(new URL(".", import.meta.url)).filter(name => name.endsWith(".jsx"));
  const rawAttributes = jsx.flatMap(name => [...read(`./${name}`)
    .matchAll(/\b(?:title|aria-label|alt|placeholder|label)="[^"\n]*\p{Script=Han}[^"\n]*"/gu)]
    .map(([literal]) => `${name}: ${literal}`));
  assert.deepEqual(rawAttributes, []);

  for (const [file, field] of [
    ["initialization.jsx", "job.message"],
    ["project-dialog.jsx", "status.job?.message"],
    ["settings.jsx", "status.job.message"],
  ]) {
    assert.ok(read(`./${file}`).includes(`localizeBackendMessage(${field}, tr)`), file);
  }
});
