// marketing/roam-landing/api/location/reverse-geocode.js
// Server-side Google reverse geocoding proxy for native app current-location lookup.

/* global process */

import { authenticateProviderCaller, consumeProviderBudget, requireGet } from '../../lib/provider-access.js';

const GOOGLE_GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
const KNOWN_LOCATION_FALLBACKS = [
  { city: 'Budapest', country: 'Hungary', lat: 47.4979, lng: 19.0402, radiusKm: 55 },
  { city: 'Vecsés', country: 'Hungary', lat: 47.4071, lng: 19.2865, radiusKm: 12 },
];

function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function parseNumber(value) {
  const n = Number.parseFloat(firstQueryValue(value) ?? '');
  return Number.isFinite(n) ? n : null;
}

function getGoogleKey() {
  return process.env.GOOGLE_GEOCODING_API_KEY || process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY || '';
}

function componentName(result, type) {
  const components = Array.isArray(result?.address_components) ? result.address_components : [];
  const match = components.find((component) => Array.isArray(component?.types) && component.types.includes(type));
  return typeof match?.long_name === 'string' && match.long_name.trim() ? match.long_name.trim() : null;
}

function pickCity(result) {
  return (
    componentName(result, 'locality') ||
    componentName(result, 'postal_town') ||
    componentName(result, 'administrative_area_level_2') ||
    componentName(result, 'administrative_area_level_1')
  );
}

function fallbackLocationFromCoordinates(lat, lng) {
  const match = KNOWN_LOCATION_FALLBACKS
    .map((location) => ({ location, distanceKm: distanceKm(lat, lng, location.lat, location.lng) }))
    .filter(({ location, distanceKm }) => distanceKm <= location.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)[0];
  return match ? { city: match.location.city, country: match.location.country } : null;
}

function distanceKm(latA, lngA, latB, lngB) {
  const earthRadiusKm = 6371;
  const dLat = toRad(latB - latA);
  const dLng = toRad(lngB - lngA);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(latA)) * Math.cos(toRad(latB)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRad(value) {
  return (value * Math.PI) / 180;
}

function safeGoogleBodySummary(data) {
  return {
    status: typeof data?.status === 'string' ? data.status : null,
    errorMessage: typeof data?.error_message === 'string' ? data.error_message.slice(0, 240) : null,
    resultCount: Array.isArray(data?.results) ? data.results.length : null,
    firstTypes: Array.isArray(data?.results?.[0]?.types) ? data.results[0].types : null,
  };
}

export async function reverseGeocode(req, res) {
  if (!requireGet(req, res)) return;
  const providerCaller = await authenticateProviderCaller(req, res);
  if (!providerCaller) return;

  const lat = parseNumber(req.query.lat);
  const lng = parseNumber(req.query.lng);
  const apiKey = getGoogleKey();

  if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ location: null, error: 'valid lat and lng required' });
  }

  const coordinateFallback = fallbackLocationFromCoordinates(lat, lng);
  if (!apiKey) {
    console.warn('[reverse-geocode] missing google key', { fallbackUsed: Boolean(coordinateFallback) });
    return res.status(coordinateFallback ? 200 : 500).json({
      location: coordinateFallback ? { ...coordinateFallback, lat, lng } : null,
      error: coordinateFallback ? undefined : 'Missing Google geocoding key',
    });
  }

  if (!await consumeProviderBudget(res, providerCaller.userId, 'detail', 1)) return;

  const googleUrl = new URL(GOOGLE_GEOCODE_URL);
  googleUrl.searchParams.set('latlng', `${lat},${lng}`);
  googleUrl.searchParams.set('result_type', 'locality|postal_town|administrative_area_level_2|administrative_area_level_1|country');
  googleUrl.searchParams.set('key', apiKey);

  try {
    const response = await fetch(googleUrl);
    const data = await response.json();
    if (!response.ok || data.status === 'REQUEST_DENIED' || data.status === 'INVALID_REQUEST') {
      console.warn('[reverse-geocode] google failed', {
        status: response.status,
        body: safeGoogleBodySummary(data),
        fallbackUsed: Boolean(coordinateFallback),
      });
      return res.status(coordinateFallback ? 200 : response.ok ? 502 : response.status).json({
        location: coordinateFallback ? { ...coordinateFallback, lat, lng } : null,
        error: coordinateFallback ? undefined : data.error_message || 'Reverse geocode failed',
      });
    }

    const results = Array.isArray(data.results) ? data.results : [];
    const cityResult = results.find((result) => pickCity(result)) ?? results[0] ?? null;
    const city = pickCity(cityResult) ?? coordinateFallback?.city ?? null;
    const country = componentName(cityResult, 'country') ?? coordinateFallback?.country ?? null;

    if (!city || !country || data.status !== 'OK') {
      console.warn('[reverse-geocode] weak result', {
        status: response.status,
        body: safeGoogleBodySummary(data),
        fallbackUsed: Boolean(coordinateFallback),
      });
    }

    return res.status(200).json({
      location: city || country ? { city, country, lat, lng } : null,
    });
  } catch (error) {
    return res.status(502).json({ location: null, error: error?.message ?? 'Reverse geocode failed' });
  }
}

export default reverseGeocode;
