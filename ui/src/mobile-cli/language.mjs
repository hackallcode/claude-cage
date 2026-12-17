import { setMessages, translate } from "../message-catalog.mjs";
import { localizeBackendMessage } from "../backend-message.mjs";
import { runtimeTemplateLookup } from "../runtime-templates.mjs";

export const mobileLocale = typeof location !== "undefined" && location.pathname === "/" &&
  navigator.userAgent.endsWith(" CageMobile/1 CageLocale/ru") ? "ru" : "zh-CN";

if (mobileLocale === "ru") {
  const [{ default: desktopRussian }, { default: mobileRussian }, { default: russianRuntime }] = await Promise.all([
    import("../locales/ru.json"),
    import("./ru.json"),
    import("../russian-runtime.json"),
  ]);
  setMessages({ ...russianRuntime, ...desktopRussian, ...mobileRussian }, runtimeTemplateLookup(russianRuntime));
  document.documentElement.lang = mobileLocale;
}

export const mobileText = translate;

export function mobileBackendText(message) {
  return mobileLocale === "ru" ? localizeBackendMessage(message, mobileText) : message;
}
