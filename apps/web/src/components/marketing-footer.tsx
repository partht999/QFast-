import Link from 'next/link';
import { BrandMark } from './brand-mark';

const columns: Array<{ title: string; links: Array<[string, string]> }> = [
  {
    title: 'Product',
    links: [
      ['Point of sale', '/#tour'],
      ['Kitchen display', '/#tour'],
      ['QR ordering', '/#guests'],
      ['Waitlist', '/#guests'],
      ['Inventory', '/#tour'],
      ['Pricing', '/pricing'],
    ],
  },
  {
    title: 'Restaurants',
    links: [
      ['Casual dining', '/restaurants'],
      ['Cafés', '/cafes'],
      ['Quick service', '/restaurants'],
      ['Features', '/features'],
    ],
  },
  {
    title: 'Company',
    links: [
      ['About', '/about'],
      ['Contact & support', '/contact'],
      ['Log in', '/auth/login'],
    ],
  },
];

export function MarketingFooter() {
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@qfast.in';

  return (
    <footer className="border-t border-ink-200 bg-ink-50 px-5 pb-10 pt-16 sm:px-8">
      <div className="mx-auto grid max-w-7xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <BrandMark href="/" />
          <p className="mt-4 max-w-xs text-sm leading-6 text-ink-600">
            The restaurant operating system for India: billing, kitchen, tables, QR ordering, waitlist and stock in one place.
          </p>
          <a href={`mailto:${supportEmail}`} className="mt-5 inline-flex text-sm font-medium text-ink-900 underline decoration-ink-300 underline-offset-4 hover:decoration-ink-900">
            {supportEmail}
          </a>
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <h2 className="text-sm font-medium text-ink-900">{column.title}</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-ink-600">
              {column.links.map(([label, href]) => (
                <li key={label}>
                  <Link href={href} className="hover:text-ink-900">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-14 flex max-w-7xl flex-col gap-3 border-t border-ink-200 pt-6 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} QFast</p>
        <p>Made for the people who run the pass on a Saturday night.</p>
      </div>
    </footer>
  );
}
