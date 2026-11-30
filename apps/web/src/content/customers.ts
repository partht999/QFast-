/**
 * Restaurants that use QFast, shown on the home page.
 *
 * Only add real customers who have agreed to be listed. The "Restaurants on
 * QFast" section stays hidden while this list is empty, so the site never shows
 * made-up names, logos or quotes.
 *
 * logo: a file in apps/web/public (e.g. '/customers/saffron.svg') or null to
 *       show the name as a wordmark.
 */
export type Customer = {
  name: string;
  city: string;
  format: string;
  logo?: string | null;
  quote?: string;
  person?: string;
};

export const customers: Customer[] = [];
