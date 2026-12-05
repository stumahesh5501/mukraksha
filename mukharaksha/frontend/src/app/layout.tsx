import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MukhaRaksha — Privacy-First Oral Pre-Cancer & Trismus Triage',
  description:
    'Offline-capable oral pre-cancer, OSMF trismus, and smokeless tobacco triage platform for India (HackBites 4.0).',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#0F4C5C',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen antialiased selection:bg-[#0F4C5C] selection:text-white">
        {children}
      </body>
    </html>
  );
}
