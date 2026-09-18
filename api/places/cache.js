// marketing/roam-landing/api/places/cache.js
// Authenticated canonical place cache endpoint used by the Roam app wizard.

/* global process */

import { createClient } from '@supabase/supabase-js';

const PLACE_PROVIDERS = new Set(['google', 'foursquare', 'manual', 'roam']);

function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function firstHeaderValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function cleanString(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function cleanNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeProvider(value) {
  return typeof value === 'string' && PLACE_PROVIDERS.has(value) ? value : null;
}

function normalizeProviderPlaceId(value) {
  const trimmed = cleanString(value);
  if (!trimmed) return null;
  return trimmed.replace(/^google:/i, '').replace(/^foursquare:/i, '').replace(/^fsq:/i, '');
}

function readAddress(place) {
  const objectAddress = place.address && typeof place.address === 'object' ? place.address : {};
  return {
    formattedAddress:
      cleanString(place.formattedAddress)
      ?? cleanString(typeof place.address === 'string' ? place.address : null)
      ?? cleanString(objectAddress.formattedAddress),
    city: cleanString(place.city) ?? cleanString(objectAddress.city),
    region: cleanString(place.region) ?? cleanString(objectAddress.region),
    country: cleanString(place.country) ?? cleanString(objectAddress.country),
    postalCode:
      cleanString(place.postalCode)
      ?? cleanString(place.postal_code)
      ?? cleanString(objectAddress.postalCode),
  };
}

function readCategories(categories, primaryCategory) {
  return Array.from(
    new Set(
      [
        ...(Array.isArray(categories) ? categories : []),
        primaryCategory,
      ]
        .map((item) => cleanString(item))
        .filter(Boolean),
    ),
  );
}

function normalizePlaceRow(row) {
  const categories = Array.isArray(row.categories) ? row.categories : [];
  const coordinates = row.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng } : null;
  return {
    id: row.id,
    provider: row.provider,
    providerPlaceId: row.provider_place_id,
    name: row.name,
    coordinates,
    address: {
      formattedAddress: row.formatted_address,
      city: row.city,
      region: row.region,
      country: row.country,
      postalCode: row.postal_code,
    },
    formattedAddress: row.formatted_address,
    city: row.city,
    region: row.region,
    country: row.country,
    postalCode: row.postal_code,
    lat: row.lat,
    lng: row.lng,
    latitude: row.lat,
    longitude: row.lng,
    categories,
    primaryCategory: categories[0] ?? null,
    photoUrl: row.photo_url,
    rating: row.rating,
    sourcePayload: row.source_payload,
  };
}

function readSupabaseUrl() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error('Missing SUPABASE_URL/VITE_SUPABASE_URL');
  }
  return supabaseUrl;
}

function createSupabaseAuthClient() {
  const supabaseUrl = readSupabaseUrl();
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!anonKey) {
    throw new Error('Missing SUPABASE_ANON_KEY/VITE_SUPABASE_ANON_KEY');
  }
  return createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function createSupabaseServiceClient() {
  const supabaseUrl = readSupabaseUrl();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    },
  });
}

async function verifyBearer(req, authClient) {
  const authHeader = firstHeaderValue(req.headers?.authorization ?? req.headers?.Authorization);
  if (!authHeader?.toLowerCase().startsWith('bearer ')) return false;
  const token = authHeader.slice(7).trim();
  if (!token) return false;
  const { data, error } = await authClient.auth.getUser(token);
  return Boolean(!error && data.user?.id);
}

function validatePlaceInput(place) {
  if (!normalizeProvider(place.provider)) return 'provider must be google, foursquare, manual, or roam';
  if (!cleanString(place.name)) return 'name is required';
  const lat = cleanNumber(place.coordinates?.lat ?? place.lat ?? place.latitude);
  const lng = cleanNumber(place.coordinates?.lng ?? place.lng ?? place.longitude);
  if (lat != null && (lat < -90 || lat > 90)) return 'lat must be between -90 and 90';
  if (lng != null && (lng < -180 || lng > 180)) return 'lng must be between -180 and 180';
  return null;
}

async function lookupPlaceByProvider(supabase, provider, providerPlaceId) {
  const { data, error } = await supabase
    .from('places')
    .select('*')
    .eq('provider', provider)
    .eq('provider_place_id', providerPlaceId)
    .maybeSingle();
  if (error) throw error;
  return data ? normalizePlaceRow(data) : null;
}

async function resolveProviderPlace(provider, providerPlaceId) {
  if (provider === 'google') {
    const apiKey = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) return null;
    const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(providerPlaceId)}`, {
      headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'id,displayName,formattedAddress,addressComponents,location,types,primaryType,rating,photos' },
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data.id !== providerPlaceId) return null;
    const components = Array.isArray(data.addressComponents) ? data.addressComponents : [];
    const component = (type) => components.find((item) => Array.isArray(item.types) && item.types.includes(type))?.longText ?? null;
    const lat = typeof data.location?.latitude === 'number' ? data.location.latitude : null;
    const lng = typeof data.location?.longitude === 'number' ? data.location.longitude : null;
    return {
      provider: 'google', providerPlaceId, name: data.displayName?.text ?? providerPlaceId,
      formattedAddress: data.formattedAddress ?? null,
      address: { formattedAddress: data.formattedAddress ?? null, city: component('locality'), region: component('administrative_area_level_1'), country: component('country'), postalCode: component('postal_code') },
      coordinates: lat != null && lng != null ? { lat, lng } : null,
      categories: Array.isArray(data.types) ? data.types : [],
      primaryCategory: typeof data.primaryType === 'string' ? data.primaryType : null,
      photoUrl: Array.isArray(data.photos) ? data.photos[0]?.name ?? null : null,
      rating: typeof data.rating === 'number' ? data.rating : null,
      sourcePayload: data,
    };
  }
  if (provider === 'foursquare') {
    const apiKey = process.env.FOURSQUARE_API_KEY;
    if (!apiKey) return null;
    const response = await fetch(`https://api.foursquare.com/v3/places/${encodeURIComponent(providerPlaceId)}`, {
      headers: { Authorization: apiKey, Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data.fsq_id !== providerPlaceId) return null;
    const lat = typeof data.geocodes?.main?.latitude === 'number' ? data.geocodes.main.latitude : null;
    const lng = typeof data.geocodes?.main?.longitude === 'number' ? data.geocodes.main.longitude : null;
    return {
      provider: 'foursquare', providerPlaceId, name: typeof data.name === 'string' ? data.name : providerPlaceId,
      formattedAddress: data.location?.formatted_address ?? null,
      address: { formattedAddress: data.location?.formatted_address ?? null, city: data.location?.locality ?? null, region: data.location?.region ?? null, country: data.location?.country ?? null, postalCode: data.location?.postcode ?? null },
      coordinates: lat != null && lng != null ? { lat, lng } : null,
      categories: Array.isArray(data.categories) ? data.categories.map((item) => item.name).filter(Boolean) : [],
      primaryCategory: data.categories?.[0]?.name ?? null,
      photoUrl: null, rating: typeof data.rating === 'number' ? data.rating : null, sourcePayload: data,
    };
  }
  return null;
}

async function upsertNormalizedPlace(supabase, place, options = {}) {
  const provider = normalizeProvider(place.provider);
  const name = cleanString(place.name);
  if (!provider || !name) throw new Error('Invalid place');

  const providerPlaceId = normalizeProviderPlaceId(place.providerPlaceId ?? place.provider_place_id);
  const lat = cleanNumber(place.coordinates?.lat ?? place.lat ?? place.latitude);
  const lng = cleanNumber(place.coordinates?.lng ?? place.lng ?? place.longitude);
  const address = readAddress(place);
  const payload = {
    provider,
    provider_place_id: providerPlaceId,
    name,
    formatted_address: address.formattedAddress,
    lat,
    lng,
    city: address.city,
    region: address.region,
    country: address.country,
    postal_code: address.postalCode,
    categories: readCategories(place.categories, place.primaryCategory),
    photo_url: cleanString(place.photoUrl) ?? cleanString(place.photoUri) ?? cleanString(place.image),
    rating: cleanNumber(place.rating),
    source_payload: place.sourcePayload ?? null,
  };

  if (providerPlaceId) {
    const existing = await lookupPlaceByProvider(supabase, provider, providerPlaceId);
    if (existing) {
      if (!options.trustedProviderData && (provider === 'google' || provider === 'foursquare')) return existing;
      const { data, error } = await supabase
        .from('places')
        .update(payload)
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) throw error;
      return normalizePlaceRow(data);
    }
    if (!options.trustedProviderData && (provider === 'google' || provider === 'foursquare')) {
      const resolved = await resolveProviderPlace(provider, providerPlaceId);
      if (!resolved) throw new Error('Provider place could not be verified');
      return upsertNormalizedPlace(supabase, resolved, { trustedProviderData: true });
    }
  }

  const { data, error } = await supabase
    .from('places')
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    if (providerPlaceId && error.code === '23505') {
      const existing = await lookupPlaceByProvider(supabase, provider, providerPlaceId);
      if (existing) return existing;
    }
    throw error;
  }
  return normalizePlaceRow(data);
}

export async function cachePlace(req, res) {
  const method = req.method ?? 'GET';
  let authClient;
  let serviceClient;
  try {
    authClient = createSupabaseAuthClient();
    serviceClient = createSupabaseServiceClient();
  } catch (error) {
    console.error(`[places/cache] config failed: ${String(error?.message ?? error)}`);
    return res.status(500).json({ place: null, error: 'server misconfigured' });
  }

  const authorized = await verifyBearer(req, authClient);
  if (!authorized) return res.status(401).json({ place: null, error: 'unauthorized' });

  if (method === 'GET') {
    const id = String(firstQueryValue(req.query?.id) ?? '').trim();
    const provider = normalizeProvider(String(firstQueryValue(req.query?.provider) ?? '').trim());
    const providerPlaceId = normalizeProviderPlaceId(
      firstQueryValue(req.query?.providerPlaceId)
      ?? firstQueryValue(req.query?.place_id)
      ?? firstQueryValue(req.query?.placeId),
    );

    try {
      if (id) {
        const { data, error } = await serviceClient.from('places').select('*').eq('id', id).maybeSingle();
        if (error) throw error;
        const place = data ? normalizePlaceRow(data) : null;
        return res.status(200).json({
          place,
          found: Boolean(place),
          requestDebug: { cache: place ? 'hit' : 'miss', lookup: 'id' },
        });
      }
      if (!provider) {
        return res.status(400).json({ place: null, found: false, error: 'valid provider is required' });
      }
      if (!providerPlaceId) {
        return res.status(400).json({ place: null, found: false, error: 'providerPlaceId is required' });
      }
      const place = await lookupPlaceByProvider(serviceClient, provider, providerPlaceId);
      return res.status(200).json({
        place,
        found: Boolean(place),
        requestDebug: { cache: place ? 'hit' : 'miss', lookup: 'provider', provider },
      });
    } catch (error) {
      console.error(`[places/cache] lookup failed: ${String(error?.message ?? error)}`);
      return res.status(500).json({ place: null, found: false, error: 'place cache lookup failed' });
    }
  }

  if (method === 'POST') {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const place = body.place && typeof body.place === 'object' ? body.place : body;
    const validationError = validatePlaceInput(place);
    if (validationError) return res.status(400).json({ place: null, error: validationError });

    try {
      const cached = await upsertNormalizedPlace(serviceClient, place);
      return res.status(200).json({
        place: cached,
        requestDebug: { cache: 'upserted', provider: cached.provider },
      });
    } catch (error) {
      console.error(`[places/cache] upsert failed: ${String(error?.message ?? error)}`);
      return res.status(500).json({ place: null, error: 'place cache upsert failed' });
    }
  }

  return res.status(405).json({ place: null, error: 'method not allowed' });
}

export default cachePlace;
