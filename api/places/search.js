// marketing/roam-landing/api/places/search.js
// Node 18+ or Node 25+ required

/* global process */

import { authenticateProviderCaller, consumeProviderBudget, requireGet } from '../../lib/provider-access.js';

import url from 'url';

// Default query parameters
const DEFAULT_LIMIT = 12;
const DEFAULT_RADIUS = 4500;

// Utility helpers
function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function parseFloatValue(value) {
  value = firstQueryValue(value);
  const f = Number.parseFloat(value ?? '');
  return Number.isNaN(f) ? undefined : f;
}

function parseIntValue(value, fallback) {
  value = firstQueryValue(value);
  const i = Number.parseInt(value ?? '', 10);
  return Number.isNaN(i) ? fallback : i;
}

export async function searchNearby(req, res) {
  if (!requireGet(req, res)) return;
  const providerCaller = await authenticateProviderCaller(req, res);
  if (!providerCaller) return;
  const API_KEY = process.env.FOURSQUARE_API_KEY;
  if (!API_KEY) {
    return res.status(400).json({
      places: [],
      error: 'Missing server-side FOURSQUARE_API_KEY',
      requestDebug: {
        origin: req.headers.origin || req.headers.referer || 'unknown',
        query: req.query,
        apiKey: { present: false },
      },
    });
  }

  // Extract query params
  const lat = parseFloatValue(req.query.lat);
  const lng = parseFloatValue(req.query.lng);
  const radius = parseIntValue(req.query.radius, DEFAULT_RADIUS);
  const category = firstQueryValue(req.query.category);
  const limit = parseIntValue(req.query.limit, DEFAULT_LIMIT);

  const requestDebug = {
    origin: req.headers.origin || req.headers.referer || 'unknown',
    query: { lat, lng, radius, category, limit },
    apiKey: { present: true },
  };

  if (!lat || !lng) {
    return res.status(400).json({
      places: [],
      error: 'Missing or invalid coordinates',
      requestDebug,
    });
  }

  if (!await consumeProviderBudget(res, providerCaller.userId, 'interactive', 1)) return;

  const params = new URLSearchParams();
  params.set('ll', `${lat},${lng}`);
  params.set('radius', radius);
  params.set('limit', limit);
  if (category) params.set('categories', category);
  params.set('sort', 'DISTANCE');

  const fsqUrl = `https://api.foursquare.com/v3/places/search?${params.toString()}`;

  try {
    const resp = await fetch(fsqUrl, {
      headers: {
        Accept: 'application/json',
        Authorization: API_KEY,
        'X-Places-Api-Version': '20230622',
      },
    });

    if (!resp.ok) {
      return res.status(resp.status).json({
        places: [],
        error: 'Place search temporarily unavailable',
        requestDebug,
      });
    }

    const data = await resp.json();

    const places = (data.results ?? []).map((p) => ({
      id: p.fsq_id,
      name: p.name,
      lat: p.geocodes.main.latitude,
      lng: p.geocodes.main.longitude,
      category: p.categories?.[0]?.id ?? null,
      icon: p.categories?.[0]?.icon ?? null,
      address: p.location?.formatted_address ?? null,
      latitude: p.geocodes.main.latitude,
      longitude: p.geocodes.main.longitude,
    }));

    return res.json({ places, requestDebug });
  } catch {
    return res.status(502).json({
      places: [],
      error: 'Foursquare Places API request failed',
      requestDebug,
    });
  }
}

// Local test harness
if (import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  const lat = process.env.TEST_LAT || '40.7128';
  const lng = process.env.TEST_LNG || '-74.0060';
  const radius = process.env.TEST_RADIUS || '1500';
  const category = process.env.TEST_CATEGORY || '13000';
  const limit = process.env.TEST_LIMIT || '5';

  const req = { query: { lat, lng, radius, category, limit }, headers: {} };
  const res = {
    status: (code) => {
      console.log('HTTP status:', code);
      return res;
    },
    json: (obj) => {
      console.log('POI response:', JSON.stringify(obj, null, 2));
    },
  };

  searchNearby(req, res);
}
