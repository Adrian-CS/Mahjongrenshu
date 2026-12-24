import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fill, translate } from "./core";
import { AREAS, MESSAGES } from "./messages";

const SRC = join(__dirname, "..", "..");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return path === __dirname ? [] : sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const FILES = sources(SRC).map((path) => ({ path: path.slice(SRC.length + 1), text: readFileSync(path, "utf8") }));
// t("…"), tr("…"), msg("…"), t.rich("…"): the first argument, a plain string literal.
const CALL = /(?<![\w.])(?:t|tr|msg)(?:\.rich)?\(\s*"((?:[^"\\\n]|\\.)*)"/g;
const used = new Map<string, string>();
for (const { path, text } of FILES) for (const m of text.matchAll(CALL)) used.set(JSON.parse(`"${m[1]}"`) as string, path);

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("interface translations", () => {
  it("has English and Japanese for every key used in the code", () => {
    const missing = [...used].filter(([key]) => !MESSAGES[key]?.en || !MESSAGES[key]?.ja).map(([key, path]) => `${path}: ${key}`);
    expect(missing).toEqual([]);
  });

  it("has no entries the code no longer uses", () => {
    expect(Object.keys(MESSAGES).filter((key) => !used.has(key))).toEqual([]);
  });

  it("keeps the same placeholders in every language", () => {
    const wrong = Object.entries(MESSAGES).filter(
      ([key, v]) => placeholders(v.en).join() !== placeholders(key).join() || placeholders(v.ja).join() !== placeholders(key).join(),
    );
    expect(wrong.map(([key]) => key)).toEqual([]);
  });

  it("agrees when two areas translate the same key", () => {
    const seen = new Map<string, string>();
    const conflicts: string[] = [];
    for (const [area, messages] of Object.entries(AREAS)) {
      for (const [key, v] of Object.entries(messages)) {
        const value = `${v.en}|${v.ja}`;
        if (seen.has(key) && seen.get(key) !== value) conflicts.push(`${area}: ${key}`);
        seen.set(key, value);
      }
    }
    expect(conflicts).toEqual([]);
  });

  it("never translates with a template literal (the test could not check it)", () => {
    const bad = FILES.filter(({ text }) => /(?<![\w.])(?:t|tr|msg)(?:\.rich)?\(\s*`/.test(text)).map(({ path }) => path);
    expect(bad).toEqual([]);
  });

  it("fills placeholders and falls back to Spanish", () => {
    expect(fill("{n} de {total}", { n: 2, total: 5 })).toBe("2 de 5");
    expect(translate("en", "Texto sin traducir {x}", { x: 1 })).toBe("Texto sin traducir 1");
  });
});
