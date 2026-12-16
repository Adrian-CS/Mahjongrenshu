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

    // The installed app asks for persistent storage, so the offline copy and the saved
    // match aren't cleared when the device runs low on space. Only when installed: some
    // browsers (Firefox) show a prompt for it, which a passing visit shouldn't get.
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (installed && navigator.storage?.persist) {
      navigator.storage
        .persisted()
        .then((persisted) => persisted || navigator.storage.persist())
        .catch(() => {});
    }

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
