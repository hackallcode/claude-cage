import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("the Russian mobile catalog covers mobile labels and preserves interpolation", () => {
  const mobile = JSON.parse(read("./mobile-cli/ru.json"));
  const desktop = JSON.parse(read("./locales/ru.json"));
  const runtime = JSON.parse(read("./russian-runtime.json"));
  const catalog = { ...runtime, ...desktop, ...mobile };
  const args = message => (message.match(/\{\d+\}/g) || []).sort();
  for (const [source, value] of Object.entries({ ...runtime, ...mobile })) {
    assert.ok(value.trim(), source);
    assert.doesNotMatch(value, /\p{Script=Han}/u, source);
    assert.deepEqual(args(value), args(source), source);
  }
  for (const source of ["主机服务重新启动。请检查本轮结果后再发送消息。", "本轮结果未能保存，请检查主机磁盘后重新读取会话"]) {
    assert.ok(catalog[source], source);
  }
  for (const file of readdirSync(new URL("./mobile-cli/", import.meta.url)).filter(file => /\.(jsx|mjs)$/.test(file))) {
    for (const [, literal] of read("./mobile-cli/" + file).matchAll(/\bmobileText\(("(?:[^"\\]|\\.)*")/g)) {
      const source = JSON.parse(literal);
      assert.ok(catalog[source], `${file}: ${source}`);
    }
  }
});
