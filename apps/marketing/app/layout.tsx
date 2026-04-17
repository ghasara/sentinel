import type { Metadata } from 'next';
import Script from 'next/script';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_MARKETING_URL ?? 'https://sentinel.example'),
  title: {
    default: 'Sentinel — Interview integrity for remote technical interviews',
    template: '%s · Sentinel',
  },
  description:
    'Sentinel runs during scheduled remote interviews to flag third-party AI-assistance tools. Metadata-only. Candidate-transparent. Open detection logic.',
  openGraph: {
    type: 'website',
    siteName: 'Sentinel',
  },
  twitter: {
    card: 'summary_large_image',
  },
};

const plausibleDomain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-neutral-900 antialiased">
        <Header />
        {children}
        <Footer />
        {plausibleDomain ? (
          <Script
            defer
            data-domain={plausibleDomain}
            src="https://plausible.io/js/script.js"
            strategy="afterInteractive"
          />
        ) : null}
      </body>
    </html>
  );
}

function Header() {
  return (
    <header className="border-b border-neutral-200">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <Link href="/" className="text-base font-semibold">
          Sentinel
        </Link>
        <nav className="flex items-center gap-6 text-sm text-neutral-600">
          <Link href="/how-it-works" className="hover:text-neutral-900">
            How it works
          </Link>
          <Link href="/security" className="hover:text-neutral-900">
            Security
          </Link>
          <Link href="/pricing" className="hover:text-neutral-900">
            Pricing
          </Link>
          <a
            href="https://app.sentinel.example"
            className="rounded border border-neutral-300 px-3 py-1 hover:bg-neutral-50"
          >
            Sign in
          </a>
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-neutral-50">
      <div className="mx-auto max-w-5xl px-6 py-10 text-xs text-neutral-500">
        <div className="flex flex-wrap justify-between gap-6">
          <div>
            <div className="text-sm font-semibold text-neutral-900">Sentinel</div>
            <p className="mt-1 max-w-xs">
              Interview integrity — metadata only, candidate-transparent, open detection.
            </p>
          </div>
          <nav className="grid grid-cols-2 gap-x-12 gap-y-1">
            <Link href="/how-it-works" className="hover:underline">
              How it works
            </Link>
            <Link href="/security" className="hover:underline">
              Security
            </Link>
            <Link href="/pricing" className="hover:underline">
              Pricing
            </Link>
            <a
              href="https://github.com/"
              className="hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              Source
            </a>
          </nav>
        </div>
        <div className="mt-8 border-t border-neutral-200 pt-4">
          © {new Date().getFullYear()} Sentinel. Released under the Apache 2.0 license.
        </div>
      </div>
    </footer>
  );
}
