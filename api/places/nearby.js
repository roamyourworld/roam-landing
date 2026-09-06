import { categoryForGoogleTypes } from '../../lib/google-place-category.js';

// marketing/roam-landing/api/places/nearby.js
// Server-side Google Places map search proxy.
// Uses Nearby Search for category pins and Text Search for explicit queries.

/* global process */

import { authenticateProviderCaller, consumeProviderBudget, requireGet } from '../../lib/provider-access.js';

const GOOGLE_NEARBY_URL = 'https://places.googleapis.com/v1/places:searchNearby';
const GOOGLE_TEXT_URL = 'https://places.googleapis.com/v1/places:searchText';
const DEFAULT_RADIUS = 4500;
const DEFAULT_LIMIT = 20;
const DRINKS_RECALL_QUERIES = ['bars', 'pubs', 'bars nearby', 'pubs nearby'];
const DRINKS_EVIDENCE_TYPES = [
  'bar',
  'pub',
  'wine_bar',
  'night_club',
  'bar_and_grill',
  'brewery',
  'brewpub',
  'beer_garden',
  'sports_bar',
  'live_music_venue',
];
const DRINKS_EVIDENCE_TERMS = ['bar', 'pub', 'beer', 'wine', 'cocktail'];
const BATH_RECALL_QUERIES = [
  'thermal bath',
  'thermal baths',
  'public bath',
  'budapest baths',
  'rudas bath',
  'gellert bath',
  'széchenyi bath',
  'spa',
];

const PLACE_CATEGORY_CONFIG = {
  Coffee: {
    query: 'coffee',
    types: ['cafe', 'coffee_shop'],
    evidence: ['coffee', 'coffee shop', 'cafe', 'espresso'],
  },
  Food: {
    query: 'food',
    types: ['restaurant', 'brunch_restaurant', 'bakery'],
    evidence: ['restaurant', 'food', 'brunch', 'bakery', 'meal takeaway', 'fast food', 'pizza', 'burger'],
  },
  Bars: {
    query: 'bars nightlife',
    types: ['bar', 'pub', 'night_club', 'brewery', 'cocktail_bar'],
    evidence: ['bar', 'pub', 'nightclub', 'night club', 'brewery', 'cocktail bar', 'nightlife', 'taproom', 'beer garden', 'wine bar'],
  },
  Shopping: {
    query: 'shopping',
    types: ['shopping_mall', 'clothing_store', 'store', 'book_store', 'farmers_market', 'flea_market'],
    evidence: ['shop', 'store', 'shopping', 'shopping mall', 'retail', 'retail market', 'boutique'],
  },
  Attractions: {
    query: 'tourist attraction landmark',
    types: ['historical_landmark', 'cultural_landmark', 'historical_place', 'monument', 'tourist_attraction'],
    evidence: ['landmark', 'historical landmark', 'monument', 'tourist attraction', 'attraction'],
  },
  'Culture & Entertainment': {
    query: 'museum theatre live music comedy',
    types: ['museum', 'art_gallery', 'performing_arts_theater', 'concert_hall', 'comedy_club', 'live_music_venue'],
    evidence: ['comedy', 'comedy club', 'theatre', 'theater', 'live music', 'music venue', 'museum', 'gallery', 'art gallery', 'performing arts'],
  },
  'Nature & Outdoors': {
    query: 'park nature outdoors',
    types: ['park', 'garden', 'botanical_garden', 'beach', 'hiking_area', 'national_park', 'mountain_peak', 'nature_preserve', 'state_park'],
    evidence: ['park', 'garden', 'beach', 'trail', 'mountain', 'national park', 'nature reserve', 'hiking area'],
  },
  Coworking: {
    query: 'coworking',
    types: ['coworking_space'],
    evidence: ['coworking', 'coworking space', 'workspace'],
  },
  Viewpoints: {
    query: 'viewpoint',
    types: ['observation_deck', 'scenic_spot'],
    evidence: ['viewpoint', 'lookout', 'observation deck', 'scenic viewpoint', 'vista point'],
  },
};
const CANONICAL_CATEGORY_KEYS = Object.keys(PLACE_CATEGORY_CONFIG);
const CATEGORY_PRIORITY = ['Food', 'Bars', 'Coffee', 'Culture & Entertainment', 'Nature & Outdoors', 'Coworking', 'Viewpoints', 'Shopping', 'Attractions'];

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
  if (key === 'shopping' || key === 'shop' || key === 'shops' || key === 'store' || key === 'stores') return 'shopping';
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
    case 'shopping':
      return 'shopping';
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
      return ['bar', 'pub', 'night_club', 'wine_bar', 'bar_and_grill', 'brewery', 'live_music_venue'];
    case 'coworking':
      return ['coworking_space'];
    case 'viewpoints':
      return ['tourist_attraction', 'museum', 'art_gallery', 'historical_landmark', 'observation_deck'];
    case 'stay':
      return ['lodging', 'hotel'];
    case 'shopping':
      return ['store', 'shopping_mall'];
    default:
      return ['cafe', 'restaurant', 'tourist_attraction'];
  }
}

function textQueryForCategory(category, lat, lng) {
  return `${categorySearchLabel(categoryKey(category))} near ${lat},${lng}`;
}

function isBathTextQuery(query) {
  return /\b(baths?|thermal\s+baths?|public\s+baths?|spa|spas)\b/i.test(String(query ?? ''));
}

function textSearchQueriesForQuery(query) {
  const trimmed = String(query ?? '').trim();
  if (!isBathTextQuery(trimmed)) return [trimmed].filter(Boolean);
  const queries = [...BATH_RECALL_QUERIES, trimmed].filter(Boolean);
  return [...new Set(queries.map((item) => item.trim()).filter(Boolean))];
}

function placeDedupeKey(place) {
  return [
    place.providerPlaceId,
    String(place.name ?? '').trim().toLowerCase(),
    String(place.formattedAddress ?? place.address ?? '').trim().toLowerCase(),
  ].filter(Boolean).join('|');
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

function normalizeEvidence(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_/&-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsPhrase(text, phrase) {
  const normalizedPhrase = normalizeEvidence(phrase);
  return Boolean(normalizedPhrase) && ` ${text} `.includes(` ${normalizedPhrase} `);
}

export function categoryForProviderEvidence(values, primaryType) {
  const specific = categoryForGoogleTypes(values, primaryType);
  if (specific) return specific;
  const normalizedValues = values.map(normalizeEvidence).filter(Boolean);
  const combined = normalizedValues.join(' ');
  if (!combined) return null;
  for (const category of CANONICAL_CATEGORY_KEYS) {
    if (normalizedValues.includes(normalizeEvidence(category))) return category;
  }
  for (const category of CATEGORY_PRIORITY) {
    const config = PLACE_CATEGORY_CONFIG[category];
    if ([...config.evidence, ...config.types].some((value) => containsPhrase(combined, value))) {
      return category;
    }
  }
  return null;
}

export function hasPositiveCategoryEvidence(place, requestedCategory) {
  if (!requestedCategory) return true;
  return categoryForProviderEvidence([
    place.displayName?.text,
    place.primaryType,
    ...(Array.isArray(place.types) ? place.types : []),
  ], place.primaryType) === requestedCategory;
}

export function normalizePlace(place, fallbackCategory = 'Food') {
  const providerPlaceId = place.id || String(place.name ?? '').replace(/^places\//, '');
  const lat = place.location?.latitude;
  const lng = place.location?.longitude;
  if (!providerPlaceId || typeof lat !== 'number' || typeof lng !== 'number') return null;
  const rawTypes = Array.isArray(place.types) ? place.types.filter((type) => typeof type === 'string') : [];
  const googleTypes = [place.primaryType, ...rawTypes].filter(Boolean);
  const displayName = place.displayName?.text || providerPlaceId;
  const category = categoryForProviderEvidence([displayName, ...googleTypes], place.primaryType) ?? fallbackCategory;
  return {
    id: `google:${providerPlaceId}`,
    provider: 'google',
    providerPlaceId,
    name: displayName,
    category,
    categories: rawTypes,
    primaryCategory: category,
    primaryType: place.primaryType ?? null,
    types: rawTypes,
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
    _googlePrimaryType: place.primaryType ?? null,
    _googleTypes: Array.isArray(place.types) ? place.types : [],
  };
}

function hasDrinksEvidence(place) {
  const types = [place._googlePrimaryType, ...(place._googleTypes ?? [])].filter(Boolean);
  const typeSet = new Set(types.map((type) => String(type).toLowerCase()));
  if (DRINKS_EVIDENCE_TYPES.some((type) => typeSet.has(type))) return true;

  const searchableText = [
    place.name,
    place.formattedAddress,
    place.address,
  ].filter(Boolean).join(' ').toLowerCase();
  return DRINKS_EVIDENCE_TERMS.some((term) => searchableText.includes(term));
}

function publicPlace(place) {
  const { _googlePrimaryType, _googleTypes, ...rest } = place;
  return rest;
}

function asDrinksPlace(place) {
  return {
    ...place,
    category: 'Drinks',
    categories: ['Drinks'],
    primaryCategory: 'Drinks',
  };
}

function chooseDrinksResults(primaryPlaces, recalledPlaces, limit) {
  const primaryIds = new Set(primaryPlaces.map((place) => place.providerPlaceId));
  const recallOnly = recalledPlaces.filter((place) => !primaryIds.has(place.providerPlaceId));
  const primaryKeepCount = Math.max(0, limit - recallOnly.length);
  return [
    ...primaryPlaces.slice(0, primaryKeepCount),
    ...recallOnly,
    ...primaryPlaces.slice(primaryKeepCount),
  ].slice(0, limit);
}

export async function nearbyPlaces(req, res) {
  if (!requireGet(req, res)) return;
  const providerCaller = await authenticateProviderCaller(req, res);
  if (!providerCaller) return;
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

  const providerCost = endpointType === 'text'
    ? (isBathTextQuery(query) ? 10 : 1)
    : normalizedCategory === 'Bars' ? 6 : 2;
  if (!await consumeProviderBudget(res, providerCaller.userId, 'interactive', providerCost)) return;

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
    const recallDebug = {
      ran: false,
      queries: [],
      returned: 0,
      accepted: 0,
      added: 0,
      rejected: 0,
      errors: [],
    };
    let result = await callGoogle(googleUrl, body, activeEndpoint);

    if (endpointType === 'text' && isBathTextQuery(query)) {
      activeEndpoint = 'textSearchBathExpansion';
      activeUrl = GOOGLE_TEXT_URL;
      recallDebug.ran = true;
      const merged = new Map();
      let firstError = null;

      for (const textQuery of textSearchQueriesForQuery(query)) {
        recallDebug.queries.push(textQuery);
        console.info(`[places:diag] bathRecallQuery=${textQuery}`);
        const textResult = await callGoogle(GOOGLE_TEXT_URL, makeTextBody(textQuery), `bathRecall:${textQuery}`);

        if (!textResult.response.ok) {
          const errorInfo = {
            query: textQuery,
            status: textResult.response.status,
            googleStatus: textResult.data?.error?.status ?? null,
            message: textResult.data?.error?.message ?? null,
          };
          recallDebug.errors.push(errorInfo);
          firstError ??= textResult;
          continue;
        }

        const rawPlaces = Array.isArray(textResult.data?.places) ? textResult.data.places : [];
        recallDebug.returned += rawPlaces.length;
        for (const place of rawPlaces) {
          const normalized = normalizePlace(place, fallbackCategory);
          if (!normalized) {
            recallDebug.rejected += 1;
            continue;
          }
          const key = placeDedupeKey(normalized);
          if (!key || merged.has(key)) continue;
          merged.set(key, place);
          recallDebug.accepted += 1;
          if (merged.size >= limit) break;
        }
        if (merged.size >= limit) break;
      }

      const mergedPlaces = Array.from(merged.values()).slice(0, limit);
      recallDebug.added = mergedPlaces.length;
      result = mergedPlaces.length
        ? {
            response: { ok: true, status: 200 },
            data: { places: mergedPlaces },
          }
        : firstError ?? result;
    }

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
        error: 'Place search temporarily unavailable',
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
    let places = endpointType === 'nearby' && normalizedCategory === 'viewpoints'
      ? normalizedPlaces.filter((place) => place.category === 'Viewpoints')
      : normalizedPlaces;

    if (endpointType === 'nearby' && normalizedCategory === 'drinks') {
      recallDebug.ran = true;
      places = places.filter(hasDrinksEvidence).map(asDrinksPlace);
      const merged = new Map(places.map((place) => [place.providerPlaceId, place]));
      const recallAcceptedPlaces = [];

      for (const recallQuery of DRINKS_RECALL_QUERIES) {
        const textQuery = recallQuery;
        recallDebug.queries.push(textQuery);
        console.info(`[places:diag] drinksRecallQuery=${textQuery}`);
        const recallResult = await callGoogle(GOOGLE_TEXT_URL, makeTextBody(textQuery), `drinksRecall:${recallQuery}`);

        if (!recallResult.response.ok) {
          recallDebug.errors.push({
            query: recallQuery,
            status: recallResult.response.status,
            googleStatus: recallResult.data?.error?.status ?? null,
            message: recallResult.data?.error?.message ?? null,
          });
          continue;
        }

        const recalledPlaces = (recallResult.data.places ?? [])
          .map((place) => normalizePlace(place, fallbackCategory))
          .filter(Boolean);
        recallDebug.returned += recalledPlaces.length;

        for (const recalledPlace of recalledPlaces) {
          if (!hasDrinksEvidence(recalledPlace)) {
            recallDebug.rejected += 1;
            continue;
          }

          recallDebug.accepted += 1;
          if (!merged.has(recalledPlace.providerPlaceId)) {
            const drinksPlace = asDrinksPlace(recalledPlace);
            merged.set(drinksPlace.providerPlaceId, drinksPlace);
            recallAcceptedPlaces.push(drinksPlace);
            recallDebug.added += 1;
          }
        }
      }

      places = chooseDrinksResults(places, recallAcceptedPlaces, limit);
    }

    const responsePlaces = places.map(publicPlace);
    console.info(`[places:diag] nearbyParsed=${places.length}`);
    console.info(`[places:diag] firstResult=${responsePlaces[0] ? `${responsePlaces[0].name} | ${responsePlaces[0].formattedAddress ?? responsePlaces[0].address ?? ''}` : 'none'}`);
    return res.status(200).json({
      places: responsePlaces,
      requestDebug: {
        ...requestDebug,
        endpoint: activeEndpoint,
        endpointType: activeEndpoint,
        locationBias: endpointType === 'text' ? { lat, lng, radius } : null,
        includedTypes: endpointType === 'nearby' ? selectedIncludedTypes : [],
        typeFilter: endpointType === 'nearby' ? 'includedPrimaryTypes' : null,
        drinksRecall: recallDebug,
        count: responsePlaces.length,
        firstResult: responsePlaces[0] ? { name: responsePlaces[0].name, address: responsePlaces[0].formattedAddress ?? responsePlaces[0].address ?? null } : null,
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
      },
    });
  }
}

export default nearbyPlaces;
