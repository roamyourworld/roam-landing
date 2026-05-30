// marketing/roam-landing/api/city-scaffold.js
// Server-side Google Places city scaffold proxy.

/* global process */

const GOOGLE_TEXT_URL = 'https://places.googleapis.com/v1/places:searchText';
const DEFAULT_LIMIT = 8;
const DEFAULT_RADIUS = 12000;

const EMPTY_PLACES = {
  landmarks: [],
  attractions: [],
  coffee: [],
  food: [],
  bars: [],
};

function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function parseNumber(value) {
  const n = Number.parseFloat(firstQueryValue(value) ?? '');
  return Number.isFinite(n) ? n : null;
}

function getGooglePlacesKey() {
  return process.env.GOOGLE_PLACES_API_KEY || '';
}

function isDev() {
  return process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV === 'development';
}

function logDev(message) {
  if (isDev()) console.info(`[city-scaffold:diag] ${message}`);
}

function emptyScaffold(slug, city) {
  return {
    slug,
    city,
    generatedAt: new Date().toISOString(),
    places: { ...EMPTY_PLACES },
    landmarks: [],
    attractions: [],
    coffee: [],
    food: [],
    bars: [],
  };
}

function normalizePlace(place, category) {
  const providerPlaceId = place.id || String(place.name ?? '').replace(/^places\//, '');
  const lat = place.location?.latitude;
  const lng = place.location?.longitude;
  if (!providerPlaceId || typeof lat !== 'number' || typeof lng !== 'number') return null;

  return {
    id: `google:${providerPlaceId}`,
    provider: 'google',
    providerPlaceId,
    name: place.displayName?.text || providerPlaceId,
    category,
    categories: [category],
    primaryCategory: category,
    latitude: lat,
    longitude: lng,
    lat,
    lng,
    coordinates: { lat, lng },
    address: place.formattedAddress ?? null,
    formattedAddress: place.formattedAddress ?? null,
    types: Array.isArray(place.types) ? place.types : [],
    primaryType: place.primaryType ?? null,
  };
}

function searchBody(textQuery, lat, lng) {
  return {
    textQuery,
    pageSize: DEFAULT_LIMIT,
    locationBias: {
      circle: {
        center: { latitude: lat, longitude: lng },
        radius: DEFAULT_RADIUS,
      },
    },
  };
}

async function searchPlaces({ apiKey, query, lat, lng, category }) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': apiKey,
    'X-Goog-FieldMask': [
      'places.id',
      'places.name',
      'places.displayName',
      'places.formattedAddress',
      'places.location',
      'places.types',
      'places.primaryType',
    ].join(','),
  };

  const response = await fetch(GOOGLE_TEXT_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(searchBody(query, lat, lng)),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};

  if (!response.ok) {
    console.warn(`[city-scaffold:diag] googleCategory=${category};googleStatus=${response.status};googleError=${String(data?.error?.message ?? 'unknown')}`);
    return [];
  }

  return (data.places ?? [])
    .map((place) => normalizePlace(place, category))
    .filter(Boolean);
}

export async function cityScaffold(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const query = req.query ?? {};
  const slug = String(firstQueryValue(query.slug) ?? '').trim();
  const city = String(firstQueryValue(query.city) ?? '').trim();
  const lat = parseNumber(query.lat);
  const lng = parseNumber(query.lng);
  const apiKey = getGooglePlacesKey();
  const scaffold = emptyScaffold(slug, city);

  logDev(`apiKeyPresent=${Boolean(apiKey)}`);

  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ ...scaffold, error: 'Method not allowed' });
  }

  if (!apiKey) {
    logDev('finalCounts=landmarks:0;attractions:0;coffee:0;food:0;bars:0');
    return res.status(500).json({ ...scaffold, error: 'Missing server-side Google Places API key' });
  }

  if (!slug || !city || lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    logDev('finalCounts=landmarks:0;attractions:0;coffee:0;food:0;bars:0');
    return res.status(400).json({ ...scaffold, error: 'slug, city, valid lat, and valid lng are required' });
  }

  const searches = [
    ['landmarks', `famous landmarks in ${city}`, 'Landmark'],
    ['attractions', `top attractions in ${city}`, 'Attraction'],
    ['coffee', `coffee shops in ${city}`, 'Coffee'],
    ['food', `restaurants in ${city}`, 'Food'],
    ['bars', `bars in ${city}`, 'Bar'],
  ];

  try {
    const results = await Promise.all(searches.map(async ([key, query, category]) => {
      const places = await searchPlaces({ apiKey, query, lat, lng, category });
      return [key, places];
    }));
    const places = Object.fromEntries(results);
    const response = {
      ...scaffold,
      places,
      landmarks: places.landmarks,
      attractions: places.attractions,
      coffee: places.coffee,
      food: places.food,
      bars: places.bars,
    };

    logDev(`finalCounts=landmarks:${response.landmarks.length};attractions:${response.attractions.length};coffee:${response.coffee.length};food:${response.food.length};bars:${response.bars.length}`);

    return res.status(200).json(response);
  } catch (error) {
    console.warn(`[city-scaffold:diag] scaffoldThrown=${String(error?.message ?? error)}`);
    logDev('finalCounts=landmarks:0;attractions:0;coffee:0;food:0;bars:0');
    return res.status(502).json({ ...scaffold, error: 'Google Places city scaffold request failed' });
  }
}

export default cityScaffold;
