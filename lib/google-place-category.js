// B6-DISCOVER-COFFEE-001: Google type evidence contract (mirrored in both repos).
// Specific Google types precede broad food/store umbrella evidence. A supported
// primary type wins; otherwise Bars, Coffee, Food, then the existing non-food
// specificity order. Generic food/store are considered last. Names/legacy and
// Foursquare evidence remain the caller's existing fallback, not this resolver.
const GOOGLE_CATEGORY_TYPES = {
  "Coffee": ['cafe', 'coffee_shop'],
  "Food": ['restaurant', 'brunch_restaurant', 'bakery'],
  "Bars": ['bar', 'pub', 'night_club', 'brewery', 'cocktail_bar'],
  "Shopping": ['shopping_mall', 'clothing_store', 'store', 'book_store', 'farmers_market', 'flea_market'],
  "Attractions": ['historical_landmark', 'cultural_landmark', 'historical_place', 'monument', 'tourist_attraction'],
  "Culture & Entertainment": ['museum', 'art_gallery', 'performing_arts_theater', 'concert_hall', 'comedy_club', 'live_music_venue'],
  "Nature & Outdoors": ['park', 'garden', 'botanical_garden', 'beach', 'hiking_area', 'national_park', 'mountain_peak', 'nature_preserve', 'state_park'],
  "Coworking": ['coworking_space'],
  "Viewpoints": ['observation_deck', 'scenic_spot'],
};

const SPECIFIC_ORDER = ['Bars', 'Coffee', 'Food', 'Culture & Entertainment', 'Nature & Outdoors', 'Coworking', 'Viewpoints', 'Shopping', 'Attractions'];

export function categoryForGoogleTypes(values, primaryType) {
  const normalize = value => String(value ?? '').trim().toLowerCase().replace(/[_\s]+/g, '_');
  const specific = value => {
    const type = normalize(value);
    if (type === 'food' || type === 'store') return null;
    // Restaurant subtypes already belong to the existing restaurant family.
    if (type.endsWith('_restaurant')) return 'Food';
    return SPECIFIC_ORDER.find(category => GOOGLE_CATEGORY_TYPES[category].includes(type)) ?? null;
  };
  const primary = specific(primaryType);
  if (primary) return primary;
  const types = values.map(normalize);
  for (const category of SPECIFIC_ORDER) {
    if (types.some(type => type !== 'store' && GOOGLE_CATEGORY_TYPES[category].includes(type))) return category;
  }
  // food is a response umbrella, not the canonical label Food.
  if (types.includes('food')) return 'Food';
  if (types.includes('store')) return 'Shopping';
  return null;
}
