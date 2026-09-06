// marketing/roam-landing/api/places/photo.js
// Server-side Google Places photo proxy for native clients.

/* global process */

import { authenticateProviderCaller, consumeProviderBudget, requireGet } from '../../lib/provider-access.js';

const GOOGLE_DETAILS_BASE_URL = 'https://places.googleapis.com/v1/places';
const GOOGLE_PHOTO_MEDIA_BASE_URL = 'https://places.googleapis.com/v1';
const JSON_CONTENT_TYPE = 'application/json; charset=utf-8';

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

function sendJson(res, status, body) {
  res.setHeader('Content-Type', JSON_CONTENT_TYPE);
  return res.status(status).send(JSON.stringify(body ?? null));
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

export async function placePhoto(req, res) {
  if (!requireGet(req, res)) return;
  const providerCaller = await authenticateProviderCaller(req, res);
  if (!providerCaller) return;

  const apiKey = getGooglePlacesKey();
  const provider = String(firstQueryValue(req.query.provider) ?? 'google').trim();
  const providerPlaceId = normalizeProviderPlaceId(
    firstQueryValue(req.query.providerPlaceId ?? req.query.place_id ?? req.query.placeId ?? req.query.id),
  );

  if (!apiKey) {
    return sendJson(res, 500, {
      photoUri: null,
      source: null,
      error: 'Missing server-side Google Places API key',
      reason: 'google_error',
    });
  }

  if (!providerPlaceId) {
    return sendJson(res, 400, {
      photoUri: null,
      source: null,
      error: 'Google providerPlaceId is required',
      reason: 'google_error',
    });
  }

  if (provider && !['google', 'googlePlaces', 'auto'].includes(provider)) {
    return sendJson(res, 400, {
      photoUri: null,
      source: null,
      error: 'Unsupported photo provider for this endpoint',
      reason: 'google_error',
    });
  }

  if (!await consumeProviderBudget(res, providerCaller.userId, 'detail', 2)) return;

  const detailsFieldMask = 'id,displayName,formattedAddress,location,types,photos';
  const detailsUrl = `${GOOGLE_DETAILS_BASE_URL}/${encodeURIComponent(providerPlaceId)}`;

  try {
    const detailsResponse = await fetch(detailsUrl, {
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': detailsFieldMask,
      },
    });
    const detailsData = await readJsonResponse(detailsResponse);

    if (!detailsResponse.ok) {
      return sendJson(res, detailsResponse.status, {
        photoUri: null,
        source: null,
        error: detailsData?.error?.message || 'Google Places details request failed',
        reason: 'google_error',
      });
    }

    const firstPhoto = Array.isArray(detailsData.photos) ? detailsData.photos[0] : null;
    const photoName = typeof firstPhoto?.name === 'string' ? firstPhoto.name : null;

    if (!photoName) {
      return sendJson(res, 200, { photoUri: null, source: null, reason: 'no_photo' });
    }

    const mediaUrl = `${GOOGLE_PHOTO_MEDIA_BASE_URL}/${photoName}/media?maxWidthPx=600&maxHeightPx=400&skipHttpRedirect=true`;
    const mediaResponse = await fetch(mediaUrl, {
      headers: { 'X-Goog-Api-Key': apiKey },
    });
    const mediaData = await readJsonResponse(mediaResponse);

    if (!mediaResponse.ok) {
      return sendJson(res, mediaResponse.status, {
        photoUri: null,
        source: null,
        error: mediaData?.error?.message || 'Google Places photo request failed',
        reason: 'google_error',
      });
    }

    if (!mediaData.photoUri) {
      return sendJson(res, 200, { photoUri: null, source: null, reason: 'no_photo' });
    }

    return sendJson(res, 200, { photoUri: mediaData.photoUri, source: 'google' });
  } catch (error) {
    return sendJson(res, 502, {
      photoUri: null,
      source: null,
      error: error instanceof Error ? error.message : 'Google Places photo request failed',
      reason: 'google_error',
    });
  }
}

export default placePhoto;
