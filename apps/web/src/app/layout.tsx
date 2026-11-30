import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Instrument_Sans } from 'next/font/google';
import { NavigationProvider } from '@/components/navigation-memory';
import { ToastProvider } from '@/components/ui/toast';
import './globals.css';

// Instrument Sans for interface text; Bricolage Grotesque for display moments
// (headings, token numbers, totals) where QFast should sound like itself.
const sans = Instrument_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});
const display = Bricolage_Grotesque({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-display',
  weight: ['500', '600', '700'],
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FAF7F2',
};

export const metadata: Metadata = {
  title: {
    default: 'Qfast — Queues, table ordering, and stamp cards',
    template: '%s | Qfast',
  },
  description:
    'Qfast gives restaurants, cafes, salons, clinics, labs, and service desks a live queue. Guests join from a QR code. Restaurants can also take table orders, print a bill, and collect stamps.',
  openGraph: {
    title: 'Qfast — The wait should be obvious',
    description: 'A live queue for service businesses, with table ordering, bills, and stamp cards for restaurants and cafes.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className="font-sans antialiased">
        <ToastProvider>
          <NavigationProvider>{children}</NavigationProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
