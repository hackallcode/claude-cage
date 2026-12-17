import messages from './english-runtime.json' with { type: 'json' };
import { runtimeTemplateLookup } from "./runtime-templates.mjs";

const lookup = runtimeTemplateLookup(messages);

// A device check can wrap a driver observation in several diagnostic messages.
const rendererWarnings = ["未观测到请求的 VirGL 渲染器：", "驱动报告未能确认所选 API：", "所选软件后端与实际渲染器不一致："];

export function englishRuntimeMessage(source) {
  if (Object.hasOwn(messages, source)) return messages[source];
  if (!/\p{Script=Han}/u.test(source)) return source;
  const networkCheck = source.match(/^联网检查未通过：(.+?)(未能确认|未通过)。(.+?)。(.+)。外网保持关闭。$/u);
  if (networkCheck) {
    const [, name, state, evidence, remedy] = networkCheck;
    const result = state === "未能确认" ? "was inconclusive" : "failed";
    return `The “${englishRuntimeMessage(name)}” check ${result}. ${englishRuntimeMessage(evidence)} ${englishRuntimeMessage(remedy)} Internet access is blocked.`;
  }
  for (const prefix of rendererWarnings) {
    if (!source.startsWith(prefix)) continue;
    const detail = source.slice(prefix.length);
    if (detail.startsWith("虚拟 GPU 驱动：") || rendererWarnings.some(warning => detail.startsWith(warning))) {
      return messages[prefix + "%s"].replace("%s", () => englishRuntimeMessage(detail));
    }
  }
  for (const prefix of ["浏览器配置检查未通过：", "系统读回结果与已应用配置不一致："]) {
    if (source.startsWith(prefix)) {
      const details = source.slice(prefix.length).split("；").map(englishRuntimeMessage);
      return [messages[prefix], ...details].join(" ");
    }
  }
  return lookup(source);
}
