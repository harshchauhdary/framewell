import type { Metadata } from 'next';
import './fonts.css';
import './globals.css';


export const metadata: Metadata = {
  title: 'Framewell — Passport & visa photo studio',
  description:
    'An ad-free photo studio with country-specific passport and visa sizes. Crop, straighten, and change backgrounds entirely on your device.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className="antialiased"
      >
        {children}
      </body>
    </html>
  );
}
