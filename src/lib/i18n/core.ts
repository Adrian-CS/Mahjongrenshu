/**
 * Interface language (es / en / ja), chosen per device (selector in the header).
 *
 * The Spanish text is the key: `t("Mis palabras")` shows it as is in Spanish and looks it up in
 * `messages/` for English and Japanese, falling back to Spanish when an entry is missing.
 * `{name}` placeholders are filled from `vars`. Every literal `t("…")`, `tr("…")`, `msg("…")` and
 * `.rich("…")` in the code must have both translations: `messages.test.ts` checks it.
 *
 * The page is prerendered in Spanish (a static export, cached by the offline service worker); the
 * chosen language is applied on the client right after hydration, with the page hidden meanwhile
 * (`data-i18n-pending`, set by the inline script in the root layout).
 */
import { MESSAGES } from "./messages";

export type UiLang = "es" | "en" | "ja";
export const UI_LANGS: readonly UiLang[] = ["es", "en", "ja"];
export const UI_LANG_NAMES: Record<UiLang, string> = { es: "Español", en: "English", ja: "日本語" };
export const UI_LANG_KEY = "nanikiru-ui-lang";

export type Vars = Record<string, string | number>;

export function isUiLang(v: unknown): v is UiLang {
  return v === "es" || v === "en" || v === "ja";
}

/** BCP 47 locale for dates and numbers. */
export function localeOf(lang: UiLang): string {
  return lang === "en" ? "en-GB" : lang === "ja" ? "ja-JP" : "es-ES";
}

export function lookup(lang: UiLang, key: string): string {
  if (lang === "es") return key;
  return MESSAGES[key]?.[lang] || key;
}

export function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

export function translate(lang: UiLang, key: string, vars?: Vars): string {
  return fill(lookup(lang, key), vars);
}

export { msg } from "./msg";

// --- Current language (client) -------------------------------------------------------------------

let current: UiLang = "es";
const listeners = new Set<() => void>();

// Typed without the DOM lib: the mahjong lib (and this file through it) is also type-checked for the
// Cloudflare functions, which have no DOM. Absent on the server and during the static export.
// Reading it can throw where storage is blocked.
type KeyValueStore = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const storage = (() => {
  try {
    return (globalThis as { localStorage?: KeyValueStore }).localStorage;
  } catch {
    return undefined;
  }
})();

if (storage) {
  try {
    const stored = storage.getItem(UI_LANG_KEY);
    if (isUiLang(stored)) current = stored;
  } catch {
    // Private mode: Spanish.
  }
}

export function getUiLang(): UiLang {
  return current;
}

export function setUiLang(lang: UiLang): void {
  current = lang;
  try {
    storage?.setItem(UI_LANG_KEY, lang);
  } catch {
    // Not persisted; still applied now.
  }
  for (const l of listeners) l();
}

export function subscribeUiLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Translation outside React (client lib code, event handlers) with the current language. */
export function tr(key: string, vars?: Vars): string {
  return translate(current, key, vars);
}
