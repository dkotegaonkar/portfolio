import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { AgentProvider } from "@/components/agent/AgentProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { Nav } from "@/components/Nav";
import { ProFooter, StatusBar } from "@/components/StatusBar";
import { VIEW_BOOT_SCRIPT } from "@/lib/view";
import { identity } from "@/content/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.dhruvkotegaonkar.me";

const title = `${identity.name}: ${identity.role}, ${identity.focus}`;
const description =
  "Full-stack engineer building real-time voice AI at Mple.AI. Talk to an AI version of me, with my face, right on the page.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: title,
    template: `%s · ${identity.name}`,
  },
  description,
  openGraph: {
    title,
    description,
    url: siteUrl,
    siteName: identity.name,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} h-full antialiased`}
      // The boot script sets data-view before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: VIEW_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {/* Reveal animations start at opacity 0 and are driven by JS, so force
            them visible when scripting is unavailable. */}
        <noscript>
          <style>{`.reveal { opacity: 1 !important; }`}</style>
        </noscript>

        <a
          href="#experience"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-full focus:bg-accent focus:px-5 focus:py-2 focus:text-sm focus:text-on-accent"
        >
          Skip to content
        </a>

        {/* Flow (1): every page sits inside AgentProvider, so the hero button and the agent panel share one conversation. */}
        <AgentProvider>
          <Nav />
          <main className="flex-1 dev:pb-8">{children}</main>
          <StatusBar />
          <ProFooter />
          <CommandPalette />
        </AgentProvider>
      </body>
    </html>
  );
}
