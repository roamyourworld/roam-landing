// marketing/roam-landing/api/places/nearby.js
// Server-side Google Places map search proxy.
// Uses Nearby Search for category pins and Text Search for explicit queries.

/* global process */

const GOOGLE_NEARBY_URL = 'https://places.googleapis.com/v1/places:searchNearby';
const GOOGLE_TEXT_URL = 'https://places.googleapis.com/v1/places:searchText';
const DEFAULT_RADIUS = 4500;
const DEFAULT_LIMIT = 20;

function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function parseNumber(value) {
  const n = Number.parseFloat(firstQueryValue(value) ?? '');
  return Number.isFinite(n) ? n : null;
}

function parseIntClamped(value, fallback, min, max) {
  const parsed = Number.parseInt(firstQueryValue(value) ?? '', 10);
  const n = Number.isFinite(parsed) ? parsed : fallback;
  return Math.min(Math.max(n, min), max);
}

function getGooglePlacesKey() {
  return process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
}

function categoryKey(category) {
  const key = String(category ?? '').trim().toLowerCase();
  if (key === 'coffee' || key === 'cafe' || key === 'cafes') return 'coffee';
  if (key === 'food' || key === 'restaurant' || key === 'restaurants') return 'food';
  if (key === 'drinks' || key === 'drink' || key === 'bar' || key === 'bars') return 'drinks';
  if (key === 'attractions' || key === 'attraction') return 'viewpoints';
  if (key === 'coworking' || key === 'coworking_space') return 'coworking';
  if (key === 'viewpoints' || key === 'viewpoint' || key === 'views') return 'viewpoints';
  if (key === 'hotel' || key === 'hotels' || key === 'stay' || key === 'stays') return 'stay';
  return key;
}

function categorySearchLabel(key) {
  switch (key) {
    case 'coffee':
      return 'coffee';
    case 'food':
      return 'food';
    case 'drinks':
      return 'drinks';
    case 'coworking':
      return 'coworking';
    case 'viewpoints':
      return 'viewpoints';
    case 'stay':
      return 'hotels';
    default:
      return 'places';
  }
}

function nearbyTypesForCategory(category) {
  switch (categoryKey(category)) {
    case 'coffee':
      return ['cafe', 'coffee_shop'];
    case 'food':
      return ['restaurant', 'meal_takeaway', 'bakery', 'cafe'];
    case 'drinks':
      return ['bar', 'pub', 'wine_bar'];
    case 'coworking':
      return ['coworking_space'];
    case 'viewpoints':
      return ['tourist_attraction', 'museum', 'art_gallery', 'historical_landmark', 'observation_deck'];
    case 'stay':
      return ['lodging', 'hotel'];
    default:
      return ['cafe', 'restaurant', 'tourist_attraction'];
  }
}

function textQueryForCategory(category, lat, lng) {
  return `${categorySearchLabel(categoryKey(category))} near ${lat},${lng}`;
}

function shouldFallbackToTextSearch(response, data) {
  if (response.ok) return false;
  const status = String(data?.error?.status ?? '').toUpperCase();
  const message = String(data?.error?.message ?? '').toLowerCase();
  return response.status === 400
    || status === 'INVALID_ARGUMENT'
    || message.includes('includedtypes')
    || message.includes('included types')
    || message.includes('unsupported')
    || message.includes('invalid');
}

function normalizeCategory(types = [], fallback = 'Food') {
  const joined = types.join(' ').toLowerCase();
  if (joined.includes('cafe') || joined.includes('coffee')) return 'Coffee';
  if (joined.includes('bar') || joined.includes('pub') || joined.includes('wine_bar')) return 'Drinks';
  if (joined.includes('restaurant') || joined.includes('meal_takeaway') || joined.includes('bakery') || joined.includes('food') || joined.includes('fast_food')) return 'Food';
  if (joined.includes('cowork')) return 'Coworking';
  if (joined.includes('hotel') || joined.includes('lodging')) return 'Stay';
  if (joined.includes('tourist_attraction') || joined.includes('museum') || joined.includes('art_gallery') || joined.includes('historical_landmark') || joined.includes('observation_deck') || joined.includes('landmark') || joined.includes('viewpoint')) return 'Viewpoints';
  return fallback;
}

function normalizePlace(place, fallbackCategory) {
  const providerPlaceId = place.id || String(place.name ?? '').replace(/^places\//, '');
  const lat = place.location?.latitude;
  const lng = place.location?.longitude;
  if (!providerPlaceId || typeof lat !== 'number' || typeof lng !== 'number') return null;
  const category = normalizeCategory([place.primaryType, ...(place.types ?? [])].filter(Boolean), fallbackCategory);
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
    addressComponents: Array.isArray(place.addressComponents) ? place.addressComponents : null,
    distance: typeof place.distanceMeters === 'number' ? place.distanceMeters : null,
    distanceMeters: typeof place.distanceMeters === 'number' ? place.distanceMeters : null,
  };
}

export async function nearbyPlaces(req, res) {
  const apiKey = getGooglePlacesKey();
  const lat = parseNumber(req.query.lat);
  const lng = parseNumber(req.query.lng);
  const radius = parseIntClamped(req.query.radius, DEFAULT_RADIUS, 1, 50000);
  const limit = parseIntClamped(req.query.limit, DEFAULT_LIMIT, 1, 20);
  const category = String(firstQueryValue(req.query.category) ?? '').trim();
  const query = String(firstQueryValue(req.query.query) ?? '').trim();
  const normalizedCategory = categoryKey(category);
  const endpointType = query.length >= 3 || normalizedCategory === 'food' ? 'text' : 'nearby';
  const selectedIncludedTypes = nearbyTypesForCategory(normalizedCategory);
  const fallbackCategory = category || 'Food';

  const requestDebug = {
    provider: 'google',
    endpoint: endpointType === 'text' ? 'textSearch' : 'nearbySearch',
    query: { lat, lng, radius, limit, category: category || null, normalizedCategory: normalizedCategory || null, queryLength: query.length },
    apiKey: { present: Boolean(apiKey), source: process.env.GOOGLE_PLACES_API_KEY ? 'GOOGLE_PLACES_API_KEY' : process.env.GOOGLE_MAPS_API_KEY ? 'GOOGLE_MAPS_API_KEY' : null },
  };

  console.info(`[places:diag] serverEndpoint=${requestDebug.endpoint}`);
  console.info(`[places:diag] serverKeyPresent=${Boolean(apiKey)}`);
  console.info(`[places:diag] serverParams=lat:${lat ?? 'none'};lng:${lng ?? 'none'};radius:${radius};limit:${limit};category:${category || 'none'};queryLength:${query.length}`);
  console.info(`[places:diag] googleIncludedPrimaryTypes=${endpointType === 'nearby' ? selectedIncludedTypes.join(',') : 'none'}`);
  console.info(`[places:diag] googleTextQuery=${endpointType === 'text' ? query || textQueryForCategory(normalizedCategory, lat ?? 0, lng ?? 0) : 'none'}`);
  console.info(`[places:diag] googleTextLocationBias=${endpointType === 'text' ? `lat:${lat ?? 'none'};lng:${lng ?? 'none'};radius:${radius}` : 'none'}`);

  if (!apiKey) return res.status(500).json({ places: [], error: 'Missing server-side Google Places API key', requestDebug });
  if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ places: [], error: 'valid lat and lng required', requestDebug });
  }

  const fieldMask = [
    'places.id',
    'places.name',
    'places.displayName',
      'places.formattedAddress',
      'places.addressComponents',
      'places.location',
    'places.types',
    'places.primaryType',
  ].join(',');
  const headers = {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': apiKey,
    'X-Goog-FieldMask': fieldMask,
  };
  const makeTextBody = (textQuery) => ({
    textQuery,
    pageSize: limit,
    locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius } },
  });
  const body = endpointType === 'text'
    ? makeTextBody(query || textQueryForCategory(normalizedCategory, lat, lng))
    : {
        maxResultCount: limit,
        locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } },
        includedPrimaryTypes: selectedIncludedTypes,
      };
  const googleUrl = endpointType === 'text' ? GOOGLE_TEXT_URL : GOOGLE_NEARBY_URL;

  async function callGoogle(url, requestBody, endpointName) {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    console.info(`[places:diag] googleEndpoint=${endpointName}`);
    console.info(`[places:diag] googleStatus=${response.status}`);
    return { response, data };
  }

  try {
    let activeEndpoint = requestDebug.endpoint;
    let activeUrl = googleUrl;
    let result = await callGoogle(googleUrl, body, activeEndpoint);

    if (endpointType === 'nearby' && shouldFallbackToTextSearch(result.response, result.data)) {
      const fallbackQuery = textQueryForCategory(normalizedCategory, lat, lng);
      activeEndpoint = 'textSearchFallback';
      activeUrl = GOOGLE_TEXT_URL;
      console.warn(`[places:diag] nearbyFallback=textSearch`);
      console.info(`[places:diag] googleTextQuery=${fallbackQuery}`);
      result = await callGoogle(GOOGLE_TEXT_URL, makeTextBody(fallbackQuery), activeEndpoint);
    }

    if (
      endpointType === 'nearby'
      && normalizedCategory === 'coffee'
      && result.response.ok
      && Array.isArray(result.data?.places)
      && result.data.places.length < 5
    ) {
      const fallbackQuery = textQueryForCategory(normalizedCategory, lat, lng);
      activeEndpoint = 'textSearchLowDensityFallback';
      activeUrl = GOOGLE_TEXT_URL;
      console.warn(`[places:diag] nearbyFallback=textSearchLowDensity`);
      console.info(`[places:diag] googleTextQuery=${fallbackQuery}`);
      result = await callGoogle(GOOGLE_TEXT_URL, makeTextBody(fallbackQuery), activeEndpoint);
    }

    const { response, data } = result;

    if (!response.ok) {
      console.warn(`[places:diag] googleErrorStatus=${String(data?.error?.status ?? 'unknown')}`);
      console.warn(`[places:diag] googleErrorMessage=${String(data?.error?.message ?? 'unknown')}`);
      return res.status(response.status).json({
        places: [],
        error: data?.error?.message || 'Google Places map search request failed',
        requestDebug: {
          ...requestDebug,
          endpoint: activeEndpoint,
          includedTypes: endpointType === 'nearby' ? selectedIncludedTypes : [],
          typeFilter: endpointType === 'nearby' ? 'includedPrimaryTypes' : null,
          googleStatus: response.status,
          googleError: data?.error ?? null,
          googleUrl: activeUrl,
          googleHeaders: { ...headers, 'X-Goog-Api-Key': '[redacted]' },
        },
      });
    }

    const normalizedPlaces = (data.places ?? []).map((place) => normalizePlace(place, fallbackCategory)).filter(Boolean);
    const places = normalizedCategory === 'viewpoints'
      ? normalizedPlaces.filter((place) => place.category === 'Viewpoints')
      : normalizedPlaces;
    console.info(`[places:diag] nearbyParsed=${places.length}`);
    console.info(`[places:diag] firstResult=${places[0] ? `${places[0].name} | ${places[0].formattedAddress ?? places[0].address ?? ''}` : 'none'}`);
    return res.status(200).json({
      places,
      requestDebug: {
        ...requestDebug,
        endpoint: activeEndpoint,
        endpointType: activeEndpoint,
        locationBias: endpointType === 'text' ? { lat, lng, radius } : null,
        includedTypes: endpointType === 'nearby' ? selectedIncludedTypes : [],
        typeFilter: endpointType === 'nearby' ? 'includedPrimaryTypes' : null,
        count: places.length,
        firstResult: places[0] ? { name: places[0].name, address: places[0].formattedAddress ?? places[0].address ?? null } : null,
      },
    });
  } catch (error) {
    console.warn(`[places:diag] nearbyThrown=${String(error?.message ?? error)}`);
    return res.status(502).json({
      places: [],
      error: 'Google Places map search request failed',
      requestDebug: {
        ...requestDebug,
        googleUrl,
        thrownError: { name: error?.name, message: error?.message, stack: error?.stack },
      },
    });
  }
}

export default nearbyPlaces;
