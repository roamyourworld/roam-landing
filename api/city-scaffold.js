// marketing/roam-landing/api/city-scaffold.js
// Server-side Google Places city scaffold proxy.

/* global process */

import { authenticateProviderCaller, consumeProviderBudget, requireGet } from '../lib/provider-access.js';

const GOOGLE_TEXT_URL = 'https://places.googleapis.com/v1/places:searchText';
const GOOGLE_PHOTO_MEDIA_BASE_URL = 'https://places.googleapis.com/v1';
const DEFAULT_LIMIT = 8;
const DEFAULT_RADIUS = 12000;
const SUPPLEMENT_RADIUS = 50000;
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CACHE_VERSION = 'v6';
const serverCache = new Map();

const EMPTY_PLACES = {
  landmarks: [],
  attractions: [],
  coffee: [],
  food: [],
  bars: [],
};

const CITY_SCAFFOLD_SUPPLEMENTS = {
  cairo: [
    {
      id: 'pyramids-of-giza',
      name: 'Pyramids of Giza',
      query: 'Pyramids of Giza Cairo Egypt',
      placeCategory: 'Landmark',
      sectionKey: 'landmarks',
    },
    {
      id: 'saqqara',
      name: 'Saqqara',
      query: 'Saqqara Cairo Egypt',
      placeCategory: 'Landmark',
      sectionKey: 'landmarks',
    },
  ],
};

function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function parseNumber(value) {
  const n = Number.parseFloat(firstQueryValue(value) ?? '');
  return Number.isFinite(n) ? n : null;
}

function parseBoolean(value) {
  const raw = String(firstQueryValue(value) ?? '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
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

function logSupplement(label, payload) {
  console.info(`[city-scaffold:diag] ${label}=${JSON.stringify(payload)}`);
}

function cacheKey({ slug, city, lat, lng }) {
  return `${CACHE_VERSION}:${slug}:${city}:${lat}:${lng}`.toLowerCase();
}

function emptyScaffold(slug, city) {
  return {
    slug,
    city,
    generatedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + TTL_MS).toISOString(),
    source: 'empty',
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
    photoName: Array.isArray(place.photos) ? place.photos[0]?.name ?? null : null,
    photoUri: null,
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

function supplementSearchBody(textQuery, lat, lng) {
  return {
    textQuery,
    pageSize: 1,
    locationBias: {
      circle: {
        center: { latitude: lat, longitude: lng },
        radius: SUPPLEMENT_RADIUS,
      },
    },
  };
}

async function readJsonResponse(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { error: { message: text } };
  }
}

async function resolvePhotoUri(apiKey, photoName) {
  if (!photoName) return null;
  try {
    const mediaUrl = `${GOOGLE_PHOTO_MEDIA_BASE_URL}/${photoName}/media?maxWidthPx=620&maxHeightPx=420&skipHttpRedirect=true`;
    const response = await fetch(mediaUrl, { headers: { 'X-Goog-Api-Key': apiKey } });
    if (!response.ok) return null;
    const data = await readJsonResponse(response);
    return typeof data.photoUri === 'string' ? data.photoUri : null;
  } catch {
    return null;
  }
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
      'places.photos',
    ].join(','),
  };

  const response = await fetch(GOOGLE_TEXT_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(searchBody(query, lat, lng)),
  });
  const data = await readJsonResponse(response);

  if (!response.ok) {
    console.warn(`[city-scaffold:diag] googleCategory=${category};googleStatus=${response.status};googleError=${String(data?.error?.message ?? 'unknown')}`);
    return [];
  }

  const places = (data.places ?? [])
    .map((place) => normalizePlace(place, category))
    .filter(Boolean);
  return Promise.all(
    places.map(async (place) => ({
      ...place,
      photoUri: await resolvePhotoUri(apiKey, place.photoName),
    })),
  );
}

async function fetchSupplement({ apiKey, supplement, lat, lng }) {
  const debug = {
    supplement: supplement.name,
    query: supplement.query,
    status: null,
    resultCount: 0,
    matchedGooglePlaceName: null,
    matchedProviderPlaceId: null,
    matchedPhotoName: null,
    matchedPhotoUri: null,
    errorBody: null,
  };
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
      'places.photos',
    ].join(','),
  };

  const response = await fetch(GOOGLE_TEXT_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(supplementSearchBody(supplement.query, lat, lng)),
  });
  const data = await readJsonResponse(response);
  debug.status = response.status;
  debug.resultCount = Array.isArray(data.places) ? data.places.length : 0;

  if (!response.ok) {
    debug.errorBody = String(data?.error?.message ?? JSON.stringify(data)).slice(0, 1000);
    logSupplement('supplementResult', {
      supplement: supplement.name,
      query: supplement.query,
      status: response.status,
      resultCount: 0,
      errorBody: debug.errorBody,
    });
    return { place: null, debug };
  }

  const rawPlace = data.places?.[0] ?? null;
  const place = rawPlace ? normalizePlace(rawPlace, supplement.placeCategory) : null;
  debug.matchedGooglePlaceName = rawPlace?.displayName?.text ?? null;
  debug.matchedProviderPlaceId = rawPlace?.id ?? null;
  if (!place) {
    debug.errorBody = JSON.stringify(data).slice(0, 1000);
    logSupplement('supplementResult', {
      supplement: supplement.name,
      query: supplement.query,
      status: response.status,
      resultCount: Array.isArray(data.places) ? data.places.length : 0,
      matchedGooglePlaceName: rawPlace?.displayName?.text ?? null,
      matchedProviderPlaceId: rawPlace?.id ?? null,
      errorBody: debug.errorBody,
    });
    return { place: null, debug };
  }

  const photoUri = await resolvePhotoUri(apiKey, place.photoName);
  debug.matchedProviderPlaceId = place.providerPlaceId;
  debug.matchedPhotoName = place.photoName;
  debug.matchedPhotoUri = photoUri;
  logSupplement('supplementHydration', {
    supplement: supplement.name,
    query: supplement.query,
    matchedGooglePlaceName: rawPlace?.displayName?.text ?? place.name,
    matchedProviderPlaceId: place.providerPlaceId,
    matchedPhotoName: place.photoName,
    matchedPhotoUri: photoUri,
  });

  return {
    debug,
    place: {
    ...place,
    id: `google-supplement:${supplement.id}:${place.providerPlaceId}`,
    name: supplement.name,
    photoUri,
    sectionKey: supplement.sectionKey,
    },
  };
}

async function fetchSupplements({ apiKey, slug, lat, lng }) {
  const supplementKey = String(slug ?? '').trim().toLowerCase();
  const supplements = CITY_SCAFFOLD_SUPPLEMENTS[supplementKey] ?? [];
  if (!supplements.length) return { places: [], debug: [] };
  const results = await Promise.all(
    supplements.map((supplement) => fetchSupplement({ apiKey, supplement, lat, lng })),
  );
  return {
    places: results.map((result) => result?.place).filter(Boolean),
    debug: results.map((result) => result?.debug).filter(Boolean),
  };
}

function dedupePlaces(places) {
  const seen = new Set();
  return places.filter((place) => {
    const key = String(place.providerPlaceId || place.name || '').trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mergeSupplements(places, supplements) {
  if (!supplements.length) return places;
  const next = { ...places };
  const sectionKeys = new Set(supplements.map((supplement) => supplement.sectionKey));
  for (const sectionKey of sectionKeys) {
    const sectionSupplements = supplements
      .filter((supplement) => supplement.sectionKey === sectionKey)
      .map((supplement) => {
        const cleanSupplement = { ...supplement };
        delete cleanSupplement.sectionKey;
        return cleanSupplement;
      });
    next[sectionKey] = dedupePlaces([
      ...sectionSupplements,
      ...(next[sectionKey] ?? []),
    ]).slice(0, DEFAULT_LIMIT + 4);
  }
  return next;
}

export async function cityScaffold(req, res) {
  if (!requireGet(req, res)) return;
  const providerCaller = await authenticateProviderCaller(req, res);
  if (!providerCaller) return;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const query = req.query ?? {};
  const slug = String(firstQueryValue(query.slug) ?? '').trim();
  const city = String(firstQueryValue(query.city) ?? '').trim();
  const lat = parseNumber(query.lat);
  const lng = parseNumber(query.lng);
  const debugScaffold = parseBoolean(query.debugScaffold);
  const apiKey = getGooglePlacesKey();
  const scaffold = emptyScaffold(slug, city);
  const key = cacheKey({ slug, city, lat, lng });
  const cached = serverCache.get(key);
  const cacheHit = Boolean(cached && Date.parse(cached.expiresAt) > Date.now());

  logDev(`apiKeyPresent=${Boolean(apiKey)}`);


  if (!apiKey) {
    logDev('finalCounts=landmarks:0;attractions:0;coffee:0;food:0;bars:0');
    return res.status(500).json({ ...scaffold, error: 'Missing server-side Google Places API key' });
  }

  if (!slug || !city || lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    logDev('finalCounts=landmarks:0;attractions:0;coffee:0;food:0;bars:0');
    return res.status(400).json({ ...scaffold, error: 'slug, city, valid lat, and valid lng are required' });
  }

  if (cacheHit && !debugScaffold) {
    const counts = cached.places ?? EMPTY_PLACES;
    logDev(`finalCounts=landmarks:${counts.landmarks?.length ?? 0};attractions:${counts.attractions?.length ?? 0};coffee:${counts.coffee?.length ?? 0};food:${counts.food?.length ?? 0};bars:${counts.bars?.length ?? 0}`);
    return res.status(200).json({ ...cached, source: 'cache' });
  }

  if (!await consumeProviderBudget(res, providerCaller.userId, 'scaffold', 1)) return;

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
    const supplements = await fetchSupplements({ apiKey, slug, lat, lng });
    const places = mergeSupplements(Object.fromEntries(results), supplements.places);
    const response = {
      ...scaffold,
      source: 'google',
      places,
      landmarks: places.landmarks,
      attractions: places.attractions,
      coffee: places.coffee,
      food: places.food,
      bars: places.bars,
      ...(debugScaffold ? { supplementDebug: supplements.debug } : {}),
    };

    logDev(`finalCounts=landmarks:${response.landmarks.length};attractions:${response.attractions.length};coffee:${response.coffee.length};food:${response.food.length};bars:${response.bars.length}`);
    if (!debugScaffold) serverCache.set(key, response);

    return res.status(200).json(response);
  } catch (error) {
    console.warn(`[city-scaffold:diag] scaffoldThrown=${String(error?.message ?? error)}`);
    logDev('finalCounts=landmarks:0;attractions:0;coffee:0;food:0;bars:0');
    return res.status(502).json({ ...scaffold, error: 'Google Places city scaffold request failed' });
  }
}

export default cityScaffold;
