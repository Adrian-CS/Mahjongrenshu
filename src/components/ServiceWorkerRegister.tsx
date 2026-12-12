"use client";

import { useEffect } from "react";

/**
 * Registers the offline service worker (production builds only) and keeps the
 * installed app current: an app brought back from the background checks for a
 * new deploy, and once the new worker takes over the page reloads into it.
 * Games and matches are saved in localStorage, so the reload loses nothing.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    // A page opened before any worker existed must not reload when the first one claims it.
    const hadController = !!sw.controller;
    let reloading = false;
    const onControllerChange = () => {
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    };
    sw.addEventListener("controllerchange", onControllerChange);

    let registration: ServiceWorkerRegistration | undefined;
    sw.register("/sw.js")
      .then((r) => (registration = r))
      .catch((err) => console.warn("Service worker registration failed", err));
    const onVisible = () => {
      if (document.visibilityState === "visible") registration?.update().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      sw.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
