import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  authenticateProviderCaller,
  consumeProviderBudget,
  requireGet,
} from '../lib/provider-access.js';
import autocompletePlaces from '../api/places/autocomplete.js';
import placesSearch, { searchNearby } from '../api/places/search.js';

/* global process */

process.env.SUPABASE_URL = 'https://project.invalid';
process.env.SUPABASE_ANON_KEY = 'public-anon-test-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'server-service-test-key';
process.env.GOOGLE_PLACES_API_KEY = 'provider-secret-test-key';
process.env.FOURSQUARE_API_KEY = 'foursquare-secret-test-key';

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; },
  };
}

test('method rejection is bounded before authentication or provider work', () => {
  const res = response();
  assert.equal(requireGet({ method: 'POST' }, res), false);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});

test('missing bearer fails closed without network activity', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error('unexpected'); };
  const res = response();
  assert.equal(await authenticateProviderCaller({ headers: {} }, res), null);
  assert.equal(res.statusCode, 401);
  assert.equal(calls, 0);
});

test('validated bearer derives the server-side user identity', async () => {
  globalThis.fetch = async (url) => {
    assert.match(String(url), /\/auth\/v1\/user/);
    return new Response(JSON.stringify({ id: '10000000-0000-0000-0000-000000000001', aud: 'authenticated' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const res = response();
  const caller = await authenticateProviderCaller({ headers: { authorization: 'Bearer valid-token' } }, res);
  assert.equal(caller?.userId, '10000000-0000-0000-0000-000000000001');
});

test('budget denial returns 429 and a bounded retry hint', async () => {
  let rpcBody = null;
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /\/rest\/v1\/rpc\/consume_provider_budget/);
    rpcBody = JSON.parse(init.body);
    return new Response(JSON.stringify({ allowed: false, remaining: 0, retry_after_seconds: 42 }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const res = response();
  assert.equal(await consumeProviderBudget(res, 'server-derived-user', 'detail', 2), false);
  assert.deepEqual(rpcBody, { p_user_id: 'server-derived-user', p_route_class: 'detail', p_cost: 2 });
  assert.equal(res.statusCode, 429);
  assert.equal(res.headers['Retry-After'], '42');
});

test('allowed budget returns only authority to continue', async () => {
  globalThis.fetch = async () => new Response(
    JSON.stringify({ allowed: true, remaining: 119, retry_after_seconds: 300 }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
  assert.equal(await consumeProviderBudget(response(), 'user-a', 'interactive', 1), true);
});

test('route costs and all protected handlers are server-owned', () => {
  const routes = [
    ['../api/places/autocomplete.js', "'interactive', 1"],
    ['../api/places/search.js', "'interactive', 1"],
    ['../api/places/nearby.js', "'interactive', providerCost"],
    ['../api/places/details.js', "'detail', 1"],
    ['../api/places/photo.js', "'detail', 2"],
    ['../api/location/reverse-geocode.js', "'detail', 1"],
    ['../api/city-scaffold.js', "'scaffold', 1"],
  ];
  for (const [file, cost] of routes) {
    const source = requireSource(file);
    assert.match(source, /requireGet\(req, res\)/);
    assert.match(source, /authenticateProviderCaller\(req, res\)/);
    assert.ok(source.includes(cost));
  }
});

test('places search exposes the named helper and a callable default Vercel handler', () => {
  assert.equal(typeof searchNearby, 'function');
  assert.equal(typeof placesSearch, 'function');
  assert.equal(placesSearch, searchNearby);
});

test('places search rejects method, auth, and budget before Foursquare', async () => {
  for (const mode of ['method', 'missing', 'invalid', 'limited']) {
    let foursquareCalls = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('/auth/v1/user')) {
        if (mode === 'invalid') {
          return new Response(JSON.stringify({ message: 'invalid token' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ id: '10000000-0000-0000-0000-000000000009', aud: 'authenticated' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (String(url).includes('/rest/v1/rpc/consume_provider_budget')) {
        return new Response(JSON.stringify({ allowed: false, remaining: 0, retry_after_seconds: 60 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      foursquareCalls += 1;
      throw new Error('Foursquare must not be called');
    };
    const res = response();
    await placesSearch({
      method: mode === 'method' ? 'POST' : 'GET',
      headers: mode === 'missing' ? {} : {
        authorization: 'Bearer rejected-session',
        'x-user-id': 'caller-controlled-uuid',
      },
      query: { lat: '53.48', lng: '-2.24' },
    }, res);
    assert.equal(res.statusCode, mode === 'method' ? 405 : mode === 'limited' ? 429 : 401);
    assert.equal(foursquareCalls, 0);
  }
});

test('valid places search charges one server-derived unit and calls Foursquare once', async () => {
  const userId = '10000000-0000-0000-0000-000000000010';
  let providerCalls = 0;
  let budgetBody = null;
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: userId, aud: 'authenticated' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (String(url).includes('/rest/v1/rpc/consume_provider_budget')) {
      budgetBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ allowed: true, remaining: 119, retry_after_seconds: 300 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    providerCalls += 1;
    assert.match(String(url), /^https:\/\/api\.foursquare\.com\/v3\/places\/search\?/);
    assert.equal(init.headers.Authorization, 'foursquare-secret-test-key');
    return new Response(JSON.stringify({
      results: [{
        fsq_id: 'fsq-test',
        name: 'Test Café',
        geocodes: { main: { latitude: 53.48, longitude: -2.24 } },
        categories: [{ id: 13032, icon: null }],
        location: { formatted_address: 'Manchester' },
      }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const res = response();
  await placesSearch({
    method: 'GET',
    headers: { authorization: 'Bearer valid-session', 'x-user-id': 'forged-user' },
    query: { lat: '53.48', lng: '-2.24', radius: '1500', category: '13032', limit: '5' },
  }, res);
  assert.deepEqual(budgetBody, {
    p_user_id: userId,
    p_route_class: 'interactive',
    p_cost: 1,
  });
  assert.equal(providerCalls, 1);
  assert.equal(res.body.places.length, 1);
  assert.doesNotMatch(JSON.stringify(res.body), /foursquare-secret-test-key/);
});

test('authenticated route consumes budget before its single provider call', async () => {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push(String(url));
    if (String(url).includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: '10000000-0000-0000-0000-000000000007', aud: 'authenticated' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (String(url).includes('/rest/v1/rpc/consume_provider_budget')) {
      const body = JSON.parse(init.body);
      assert.equal(body.p_user_id, '10000000-0000-0000-0000-000000000007');
      assert.equal(body.p_cost, 1);
      return new Response(JSON.stringify({ allowed: true, remaining: 119, retry_after_seconds: 300 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    assert.equal(String(url), 'https://places.googleapis.com/v1/places:autocomplete');
    return new Response(JSON.stringify({ suggestions: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const res = response();
  await autocompletePlaces({
    method: 'GET',
    headers: { authorization: 'Bearer app-session' },
    query: { input: 'coffee' },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls.map((url) => new URL(url).pathname), [
    '/auth/v1/user',
    '/rest/v1/rpc/consume_provider_budget',
    '/v1/places:autocomplete',
  ]);
  assert.doesNotMatch(JSON.stringify(res.body), /provider-secret-test-key/);
});

test('invalid bearer and exhausted budget make zero provider calls', async () => {
  for (const mode of ['invalid', 'limited']) {
    let providerCalls = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('/auth/v1/user')) {
        if (mode === 'invalid') {
          return new Response(JSON.stringify({ message: 'invalid token' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ id: '10000000-0000-0000-0000-000000000008', aud: 'authenticated' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (String(url).includes('/rest/v1/rpc/consume_provider_budget')) {
        return new Response(JSON.stringify({ allowed: false, remaining: 0, retry_after_seconds: 60 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      providerCalls += 1;
      throw new Error('provider must not be called');
    };
    const res = response();
    await autocompletePlaces({
      method: 'GET',
      headers: { authorization: 'Bearer rejected-session' },
      query: { input: 'coffee' },
    }, res);
    assert.equal(res.statusCode, mode === 'invalid' ? 401 : 429);
    assert.equal(providerCalls, 0);
  }
});

function requireSource(relative) {
  return readFileSync(new URL(relative, import.meta.url), 'utf8');
}
