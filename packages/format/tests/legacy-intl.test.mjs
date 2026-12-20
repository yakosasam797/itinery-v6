import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

test("all exact-money vectors also pass when Intl coerces strings to floating numbers", () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const output = execFileSync(process.execPath, ["--test-reporter=tap", "--input-type=module", "-e", `
    const original = Intl.NumberFormat.prototype.formatToParts;
    Intl.NumberFormat.prototype.formatToParts = function (value) {
      return original.call(this, typeof value === "string" ? Number(value) : value);
    };
    await import("./tests/exact-money.test.mjs");
  `], { cwd: new URL("..", import.meta.url), env, encoding: "utf8" });
  assert.match(output, /# pass 7/);
  assert.match(output, /# fail 0/);
});
