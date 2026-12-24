import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { I18nRuntime } from "@/lib/i18n/I18nProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nanikiru Trainer",
  description: "Entrenador de eficiencia de tiles (何切る) para riichi mahjong.",
  appleWebApp: { capable: true, title: "Nanikiru", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3ecdf" },
    { media: "(prefers-color-scheme: dark)", color: "#121512" },
  ],
  viewportFit: "cover",
};

// Before the first paint: with English or Japanese chosen, hide the (Spanish, prerendered) page until
// I18nRuntime has rendered it in that language. A timeout shows it anyway if the scripts fail.
const LANG_SCRIPT = `try{var l=localStorage.getItem("nanikiru-ui-lang");if(l==="en"||l==="ja"){var d=document.documentElement;d.lang=l;d.setAttribute("data-i18n-pending","");setTimeout(function(){d.removeAttribute("data-i18n-pending")},3000)}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANG_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <ServiceWorkerRegister />
        <I18nRuntime />
      </body>
    </html>
  );
}
