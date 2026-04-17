import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sentinel — Interview integrity for remote technical interviews',
  description:
    'Sentinel runs during scheduled remote interviews to check for third-party AI-assistance tools. Transparent to the candidate. Useful to the reviewer.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
