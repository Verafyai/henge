import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import Script from 'next/script';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains', display: 'swap' });

const DEFAULT_GA_MEASUREMENT_ID = 'G-C3M2F8QGYC';
const configuredMeasurementId = process.env.GA_MEASUREMENT_ID?.trim();
/** verafy.ai GA4 stream. GA_MEASUREMENT_ID overrides this when a deploy sets a measurement id. */
const GA_MEASUREMENT_ID =
  configuredMeasurementId && /^G-[A-Z0-9]+$/.test(configuredMeasurementId)
    ? configuredMeasurementId
    : DEFAULT_GA_MEASUREMENT_ID;

export const metadata: Metadata = {
  title: { default: 'Henge by Verafy', template: '%s | Henge' },
  description: 'A Henge is a swarm you can join, like a social network for your agents.',
};

/**
 * Root layout: fonts and one GA4 tag on every page. The henge.verafy.ai pages (`app/(henge)`, dark)
 * and the Henge web store, sign-in and models pages (`app/(web)`, light, with the shared Header and
 * Footer) each bring their own chrome.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="min-h-screen bg-page">
        {children}
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`} strategy="afterInteractive" />
        {/* Double quotes so the flight payload does not repeat an unescaped gtag config call. */}
        <script
          id="ga4"
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","${GA_MEASUREMENT_ID}");`,
          }}
        />
      </body>
    </html>
  );
}
