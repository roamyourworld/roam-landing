// marketing/roam-landing/api/places/details.js
// Server-side Google Places Details (New) proxy.
// This endpoint intentionally performs one explicit details lookup only. It
// does not call routing/directions APIs or perform background enrichment.

/* global process */

import { authenticateProviderCaller, consumeProviderBudget, requireGet } from '../../lib/provider-access.js';

const GOOGLE_DETAILS_BASE_URL = 'https://places.googleapis.com/v1/places';

function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function getGooglePlacesKey() {
  return process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
}

function normalizeProviderPlaceId(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return raw.replace(/^google:/i, '').replace(/^places\//i, '');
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

function normalizeDetails(data) {
  const providerPlaceId = data.id || normalizeProviderPlaceId(data.name);
  const types = Array.isArray(data.types) ? data.types : [];
  const primaryCategory = normalizeCategory([data.primaryType, ...types].filter(Boolean));
  const lat = typeof data.location?.latitude === 'number' ? data.location.latitude : null;
  const lng = typeof data.location?.longitude === 'number' ? data.location.longitude : null;
  const photos = Array.isArray(data.photos)
    ? data.photos.map((photo) => ({
      name: photo.name ?? null,
      widthPx: photo.widthPx ?? null,
      heightPx: photo.heightPx ?? null,
      authorAttributions: photo.authorAttributions ?? [],
    }))
    : [];

  return {
    id: `google:${providerPlaceId}`,
    provider: 'google',
    providerPlaceId,
    name: data.displayName?.text || providerPlaceId,
    formattedAddress: data.formattedAddress ?? null,
    address: data.formattedAddress ?? null,
    addressComponents: Array.isArray(data.addressComponents) ? data.addressComponents : null,
    lat,
    lng,
    latitude: lat,
    longitude: lng,
    coordinates: lat != null && lng != null ? { lat, lng } : null,
    categories: [primaryCategory],
    primaryCategory,
    category: primaryCategory,
    photoUrl: null,
    photos,
    rating: typeof data.rating === 'number' ? data.rating : null,
  };
}

export async function placeDetails(req, res) {
  if (!requireGet(req, res)) return;
  const providerCaller = await authenticateProviderCaller(req, res);
  if (!providerCaller) return;
  const apiKey = getGooglePlacesKey();
  const provider = String(firstQueryValue(req.query.provider) ?? 'google').trim();
  const providerPlaceId = normalizeProviderPlaceId(
    firstQueryValue(req.query.providerPlaceId ?? req.query.place_id ?? req.query.placeId ?? req.query.id),
  );
  const sessionToken = String(firstQueryValue(req.query.sessionToken) ?? '').trim();

  const requestDebug = {
    provider: 'google',
    requestedProvider: provider || 'google',
    endpoint: 'details',
    query: { hasProviderPlaceId: Boolean(providerPlaceId), hasSessionToken: Boolean(sessionToken) },
    apiKey: { present: Boolean(apiKey), source: process.env.GOOGLE_PLACES_API_KEY ? 'GOOGLE_PLACES_API_KEY' : process.env.GOOGLE_MAPS_API_KEY ? 'GOOGLE_MAPS_API_KEY' : null },
  };
  console.info(`[places:diag] serverEndpoint=details`);
  console.info(`[places:diag] serverKeyPresent=${Boolean(apiKey)}`);
  console.info(`[places:diag] serverKeySource=${requestDebug.apiKey.source ?? 'none'}`);
  console.info(`[places:diag] serverParams=hasProviderPlaceId:${Boolean(providerPlaceId)};hasSessionToken:${Boolean(sessionToken)};provider:${provider || 'google'}`);

  if (!apiKey) {
    return res.status(500).json({ place: null, error: 'Missing server-side Google Places API key', requestDebug });
  }

  if (!providerPlaceId) {
    return res.status(400).json({ place: null, error: 'Google providerPlaceId is required', requestDebug });
  }

  if (provider && !['google', 'googlePlaces', 'auto'].includes(provider)) {
    return res.status(400).json({ place: null, error: 'Unsupported details provider for this endpoint', requestDebug });
  }

  if (!await consumeProviderBudget(res, providerCaller.userId, 'detail', 1)) return;

  const googleUrl = `${GOOGLE_DETAILS_BASE_URL}/${encodeURIComponent(providerPlaceId)}${sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : ''}`;
  const headers = {
    'X-Goog-Api-Key': apiKey,
    'X-Goog-FieldMask': [
      'id',
      'name',
      'displayName',
      'formattedAddress',
      'addressComponents',
      'location',
      'types',
      'primaryType',
      'rating',
      'photos',
    ].join(','),
  };

  try {
    const response = await fetch(googleUrl, { headers });
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    console.info(`[places:diag] googleEndpoint=places:details`);
    console.info(`[places:diag] googleStatus=${response.status}`);

    if (!response.ok) {
      console.warn(`[places:diag] googleErrorStatus=${String(data?.error?.status ?? 'unknown')}`);
      console.warn(`[places:diag] googleErrorMessage=${String(data?.error?.message ?? 'unknown')}`);
      return res.status(response.status).json({
        place: null,
        error: 'Place details temporarily unavailable',
        requestDebug: {
          ...requestDebug,
          googleStatus: response.status,
          googleError: data?.error ?? null,
          googleUrl,
          googleHeaders: { ...headers, 'X-Goog-Api-Key': '[redacted]' },
        },
      });
    }

    return res.status(200).json({
      place: normalizeDetails(data),
      requestDebug: { ...requestDebug, googleUrl, fieldMask: headers['X-Goog-FieldMask'] },
    });
  } catch (error) {
    console.warn(`[places:diag] detailsThrown=${String(error?.message ?? error)}`);
    return res.status(502).json({
      place: null,
      error: 'Google Places details request failed',
      requestDebug: {
        ...requestDebug,
        googleUrl,
      },
    });
  }
}

export default placeDetails;
