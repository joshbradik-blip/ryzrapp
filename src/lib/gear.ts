// Amazon affiliate links for the gear in the `gear_products` Supabase table
// (Store > Gear tab, and the "Refuel" card after a workout).

import { Alert, Linking } from 'react-native';

// Amazon Associates tracking tag. Links without a valid tag still open, they
// just don't earn commission.
export const AMAZON_ASSOCIATE_TAG = 'valenversary-20';

/** `gear_products.section` for the post-workout supplement/recovery picks. */
export const REFUEL_SECTION = 'Recovery & Fuel';

/** The product the daily Today tab pop-up starts with; the rest follow in Store order. */
export const FIRST_POPUP_ASIN = 'B00GL2HMES'; // Creatine Monohydrate

// Links made in Amazon Associates (SiteStripe) for a specific product, used in
// place of the generated one. They already carry the tag above.
const AFFILIATE_LINKS: Readonly<Record<string, string>> = {
  B00GL2HMES: 'https://link.amazon/A0boNdgob',
};

export function amazonUrl(asin: string): string {
  return AFFILIATE_LINKS[asin] ?? `https://www.amazon.com/dp/${asin}?tag=${AMAZON_ASSOCIATE_TAG}`;
}

export function openAmazonProduct(asin: string): void {
  Linking.openURL(amazonUrl(asin)).catch(() =>
    Alert.alert('Could not open link', 'Please try again in a moment.')
  );
}
