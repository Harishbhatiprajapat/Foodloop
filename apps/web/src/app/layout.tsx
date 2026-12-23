import type { Metadata } from 'next';
import { AppProviders } from '@/components/providers/AppProviders';
import './globals.css';

export const metadata: Metadata = {
  title: 'FOODLOOP | Zero-Waste Food Sharing & Redistribution Platform',
  description:
    'A closed-loop environmental technology platform orchestrating real-time edible food rescue between commercial donors, certified NGOs, and rapid volunteer dispatch.',
  keywords: [
    'food waste reduction',
    'surplus food donation',
    'zero waste',
    'food redistribution',
    'environmental tech',
    'sustainability',
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="min-h-screen bg-cream-50 text-forest-950 font-sans selection:bg-forest-200">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

