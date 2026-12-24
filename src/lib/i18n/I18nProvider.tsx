"use client";

import { Fragment, createElement, useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { getUiLang, localeOf, lookup, setUiLang, subscribeUiLang, translate, type UiLang, type Vars } from "./core";

const serverLang = (): UiLang => "es";

/** The interface language. Spanish while hydrating (the prerendered HTML), then the device's choice. */
export function useUiLang(): UiLang {
  return useSyncExternalStore(subscribeUiLang, getUiLang, serverLang);
}

export type RichVars = Record<string, ReactNode>;

export interface Translator {
  (key: string, vars?: Vars): string;
  /** Like `t`, but placeholders can be elements: `t.rich("Abre {link}", { link: <Link …/> })`. */
  rich(key: string, vars: RichVars): ReactNode;
}

export function richText(text: string, vars: RichVars): ReactNode {
  const parts = text.split(/\{(\w+)\}/);
  return createElement(
    Fragment,
    null,
    ...parts.map((part, i) => (i % 2 === 1 ? createElement(Fragment, { key: i }, part in vars ? vars[part] : `{${part}}`) : part)),
  );
}

export function useT(): { t: Translator; lang: UiLang; locale: string; setLang: (lang: UiLang) => void } {
  const lang = useUiLang();
  const base = useCallback((key: string, vars?: Vars) => translate(lang, key, vars), [lang]);
  const t = useMemo(() => Object.assign(base, { rich: (key: string, vars: RichVars) => richText(lookup(lang, key), vars) }), [base, lang]);
  return { t, lang, locale: localeOf(lang), setLang: setUiLang };
}

/** Keeps <html lang> in sync and reveals the page once it shows the chosen language. */
export function I18nRuntime(): ReactNode {
  const lang = useUiLang();
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.removeAttribute("data-i18n-pending");
  }, [lang]);
  return null;
}
