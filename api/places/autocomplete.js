// marketing/roam-landing/api/places/autocomplete.js
// Server-side Google Places Autocomplete (New) proxy.
// Frontend callers should debounce before hitting this endpoint; the server
// still enforces a 3-character minimum to control Google Places costs.

/* global process */

import { authenticateProviderCaller, consumeProviderBudget, requireGet } from '../../lib/provider-access.js';

const GOOGLE_AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete';
const MIN_QUERY_LENGTH = 3;

function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function parseNumber(value) {
  const n = Number.parseFloat(firstQueryValue(value) ?? '');
  return Number.isFinite(n) ? n : undefined;
}

function getGooglePlacesKey() {
  return process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
}

function normalizeCategory(types = []) {
  const joined = types.join(' ').toLowerCase();
  if (joined.includes('cafe') || joined.includes('coffee')) return 'Coffee';
  if (joined.includes('bar') || joined.includes('night_club')) return 'Drinks';
  if (joined.includes('bakery') || joined.includes('dessert')) return 'Dessert';
  if (joined.includes('lodging') || joined.includes('hotel')) return 'Lodging';
  if (joined.includes('tourist_attraction') || joined.includes('point_of_interest')) return 'Landmark';
  if (joined.includes('store') || joined.includes('market')) return 'Shopping';
  if (joined.includes('restaurant') || joined.includes('food')) return 'Food';
  return 'Other';
}

function includedPrimaryTypesForCategory(category) {
  switch (category) {
    case 'Coffee':
      return ['cafe'];
    case 'Drinks':
      return ['bar'];
    case 'Dessert':
      return ['bakery'];
    case 'Food':
      return ['restaurant'];
    case 'Lodging':
      return ['lodging'];
    case 'Landmark':
    case 'Viewpoints':
      return ['tourist_attraction'];
    case 'Shopping':
      return ['store'];
    default:
      return undefined;
  }
}

function normalizePrediction(suggestion, sessionToken) {
  const prediction = suggestion?.placePrediction;
  const providerPlaceId = prediction?.placeId;
  if (!providerPlaceId) return null;

  const types = Array.isArray(prediction.types) ? prediction.types : [];
  const category = normalizeCategory(types);
  const mainText = prediction.structuredFormat?.mainText?.text || prediction.text?.text || '';
  const secondaryText = prediction.structuredFormat?.secondaryText?.text || '';

  return {
    id: `google:${providerPlaceId}`,
    provider: 'google',
    providerPlaceId,
    name: mainText || prediction.text?.text || providerPlaceId,
    description: prediction.text?.text || [mainText, secondaryText].filter(Boolean).join(', '),
    mainText,
    secondaryText,
    categories: [category],
    primaryCategory: category,
    sessionToken: sessionToken || null,
  };
}

export async function autocompletePlaces(req, res) {
  if (!requireGet(req, res)) return;
  const providerCaller = await authenticateProviderCaller(req, res);
  if (!providerCaller) return;
  const apiKey = getGooglePlacesKey();
  const input = String(firstQueryValue(req.query.input ?? req.query.query) ?? '').trim();
  const sessionToken = String(firstQueryValue(req.query.sessionToken) ?? '').trim();
  const category = String(firstQueryValue(req.query.category) ?? '').trim();
  const lat = parseNumber(req.query.lat);
  const lng = parseNumber(req.query.lng);

  const requestDebug = {
    provider: 'google',
    endpoint: 'autocomplete',
    query: { inputLength: input.length, hasSessionToken: Boolean(sessionToken), category: category || null, lat, lng },
    apiKey: { present: Boolean(apiKey), source: process.env.GOOGLE_PLACES_API_KEY ? 'GOOGLE_PLACES_API_KEY' : process.env.GOOGLE_MAPS_API_KEY ? 'GOOGLE_MAPS_API_KEY' : null },
  };
  console.info(`[places:diag] serverEndpoint=autocomplete`);
  console.info(`[places:diag] serverKeyPresent=${Boolean(apiKey)}`);
  console.info(`[places:diag] serverKeySource=${requestDebug.apiKey.source ?? 'none'}`);
  console.info(`[places:diag] serverParams=inputLength:${input.length};hasSessionToken:${Boolean(sessionToken)};category:${category || 'none'};lat:${lat ?? 'none'};lng:${lng ?? 'none'}`);

  if (!apiKey) {
    return res.status(500).json({ predictions: [], error: 'Missing server-side Google Places API key', requestDebug });
  }

  if (input.length < MIN_QUERY_LENGTH) {
    return res.status(400).json({
      predictions: [],
      error: `Autocomplete query must be at least ${MIN_QUERY_LENGTH} characters`,
      requestDebug,
    });
  }

  if (!await consumeProviderBudget(res, providerCaller.userId, 'interactive', 1)) return;

  const body = {
    input,
    ...(sessionToken ? { sessionToken } : {}),
    ...(lat != null && lng != null ? { locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 5000 } } } : {}),
    ...(includedPrimaryTypesForCategory(category) ? { includedPrimaryTypes: includedPrimaryTypesForCategory(category) } : {}),
  };

  const headers = {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': apiKey,
    'X-Goog-FieldMask': [
      'suggestions.placePrediction.placeId',
      'suggestions.placePrediction.text.text',
      'suggestions.placePrediction.structuredFormat.mainText.text',
      'suggestions.placePrediction.structuredFormat.secondaryText.text',
      'suggestions.placePrediction.types',
    ].join(','),
  };

  try {
    const response = await fetch(GOOGLE_AUTOCOMPLETE_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    console.info(`[places:diag] googleEndpoint=places:autocomplete`);
    console.info(`[places:diag] googleStatus=${response.status}`);

    if (!response.ok) {
      console.warn(`[places:diag] googleErrorStatus=${String(data?.error?.status ?? 'unknown')}`);
      console.warn(`[places:diag] googleErrorMessage=${String(data?.error?.message ?? 'unknown')}`);
      return res.status(response.status).json({
        predictions: [],
        error: 'Place autocomplete temporarily unavailable',
        requestDebug: {
          ...requestDebug,
          googleStatus: response.status,
          googleError: data?.error ?? null,
          googleUrl: GOOGLE_AUTOCOMPLETE_URL,
          googleHeaders: { ...headers, 'X-Goog-Api-Key': '[redacted]' },
        },
      });
    }

    const predictions = (data.suggestions ?? [])
      .map((suggestion) => normalizePrediction(suggestion, sessionToken))
      .filter(Boolean);
    console.info(`[places:diag] autocompleteParsed=${predictions.length}`);

    return res.status(200).json({ predictions, requestDebug: { ...requestDebug, count: predictions.length } });
  } catch (error) {
    console.warn(`[places:diag] autocompleteThrown=${String(error?.message ?? error)}`);
    return res.status(502).json({
      predictions: [],
      error: 'Google Places autocomplete request failed',
      requestDebug: {
        ...requestDebug,
        googleUrl: GOOGLE_AUTOCOMPLETE_URL,
      },
    });
  }
}

export default autocompletePlaces;
