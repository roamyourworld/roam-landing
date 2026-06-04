# Foursquare Proxy Audit Report

Generated: 2026-05-16T09:08:17.406Z

## Executive Summary

- No FOURSQUARE_API_KEY was found in the local process, so direct validation could not prove the key.
- Local FOURSQUARE_API_KEY shape looks suspicious: inspect whitespace, quotes, Bearer prefix, and length.
- Deployed proxy has a FOURSQUARE_API_KEY, but Foursquare returned upstream 401 Invalid request token. The Vercel Production key is present but rejected by Foursquare; rotate/check the key, project, API product entitlement, or required auth scheme.
- Local proxy correctly ignores VITE_FOURSQUARE_API_KEY when FOURSQUARE_API_KEY is absent.

## Official API Expectations

- Endpoint: `https://api.foursquare.com/v3/places/search`.
- Required auth: `Authorization` header containing the Places API key.
- Required/expected response headers for our calls: `Accept: application/json`.
- Version header used by Roam diagnostics: `X-Places-Api-Version: 20230622`.
- Location params: `ll=<lat>,<lng>`, plus `radius`, `limit`, `sort=DISTANCE`, and optional `categories`.

## Environment Key Diagnostics

```json
{
  "found": false,
  "rawLength": 0,
  "trimmedLength": 0,
  "hasWhitespace": false,
  "preview": "",
  "startsWithBearer": false,
  "hasQuoteChars": false,
  "looksShort": false,
  "looksMalformed": true
}
```


## Source Audit

### marketing/roam-landing/api/places/search.js
- Role: server
- Exists: true
- INFO [server-key] line 30: Uses server FOURSQUARE_API_KEY.
  - `const API_KEY = process.env.FOURSQUARE_API_KEY;`
- INFO [direct-foursquare] line 71: Direct Foursquare v3 endpoint referenced.
  - `const fsqUrl = \`https://api.foursquare.com/v3/places/search?${params.toString()}\`;`
- INFO [places-version] line 78: Includes X-Places-Api-Version header.
  - `'X-Places-Api-Version': '20230622',`

### roam-your-world/src/routes/api/places/search.ts
- Role: server
- Exists: true
- INFO [direct-foursquare] line 83: Direct Foursquare v3 endpoint referenced.
  - `const fsq = new URL("https://api.foursquare.com/v3/places/search");`
- INFO [places-version] line 94: Includes X-Places-Api-Version header.
  - `"X-Places-Api-Version": "20230622",`
- INFO [server-key] line 131: Uses server FOURSQUARE_API_KEY.
  - `processKey: !!process.env.FOURSQUARE_API_KEY,`
- ERROR [vite-foursquare] line 133: VITE_FOURSQUARE_API_KEY referenced.
  - `if (process.env.VITE_FOURSQUARE_API_KEY) {`
- ERROR [vite-foursquare] line 134: VITE_FOURSQUARE_API_KEY referenced.
  - `console.warn("[places/search] ignoring VITE_FOURSQUARE_API_KEY in server route; use process.env.FOURSQUARE_API_KEY only");`
- INFO [server-key] line 134: Uses server FOURSQUARE_API_KEY.
  - `console.warn("[places/search] ignoring VITE_FOURSQUARE_API_KEY in server route; use process.env.FOURSQUARE_API_KEY only");`
- INFO [server-key] line 136: Uses server FOURSQUARE_API_KEY.
  - `const key = process.env.FOURSQUARE_API_KEY;`

### roam-your-world/src/lib/foursquare.ts
- Role: client
- Exists: true
- Findings: none

### roam-your-world/src/components/map-mode.tsx
- Role: client
- Exists: true
- Findings: none

### roam-your-world/src/routes/add.tsx
- Role: client
- Exists: true
- Findings: none

### roam-your-world/.env.example
- Role: client-config
- Exists: true
- Findings: none

## Direct Foursquare API Tests

```json
[
  {
    "id": "direct-skipped",
    "skipped": true,
    "reason": "FOURSQUARE_API_KEY is not present in this process."
  }
]
```

## Local Backend Proxy Tests

```json
[
  {
    "id": "local-proxy:missing-server-key",
    "ok": true,
    "status": 400,
    "response": {
      "places": [],
      "error": "Missing server-side FOURSQUARE_API_KEY",
      "requestDebug": {
        "origin": "local-audit",
        "query": {
          "lat": "38.7223",
          "lng": "-9.1393",
          "radius": "4500",
          "category": "13000",
          "limit": "12"
        },
        "apiKey": {
          "present": false
        }
      }
    },
    "diagnosis": "Correctly rejects missing process.env.FOURSQUARE_API_KEY and ignores VITE_FOURSQUARE_API_KEY."
  },
  {
    "id": "local-proxy:with-server-key",
    "skipped": true,
    "reason": "FOURSQUARE_API_KEY is not present in this process."
  }
]
```

## Deployed Backend Proxy Tests

```json
[
  {
    "id": "deployed-proxy:lisbon-food",
    "ok": false,
    "startedAt": "2026-05-16T09:08:16.948Z",
    "endedAt": "2026-05-16T09:08:17.213Z",
    "request": {
      "url": "https://roamyourworld.io/api/places/search?lat=38.7223&lng=-9.1393&radius=4500&category=13000&limit=12",
      "method": "GET",
      "headers": {
        "Accept": "application/json"
      }
    },
    "response": {
      "status": 502,
      "statusText": "Bad Gateway",
      "headers": {
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-origin": "*",
        "age": "0",
        "cache-control": "public, max-age=0, must-revalidate",
        "content-length": "593",
        "content-type": "application/json; charset=utf-8",
        "date": "Sat, 16 May 2026 09:08:17 GMT",
        "etag": "W/\"251-00Q4PYCnyD+YgPxPjPGFdJLzNRI\"",
        "server": "Vercel",
        "strict-transport-security": "max-age=63072000",
        "vary": "Origin",
        "x-vercel-cache": "MISS",
        "x-vercel-enable-rewrite-caching": "1",
        "x-vercel-id": "lhr1::iad1::kwpdt-1778922497094-ef4311a5ede3"
      },
      "bodyText": "{\"places\":[],\"error\":\"Foursquare Places API request failed\",\"requestDebug\":{\"origin\":\"unknown\",\"query\":{\"lat\":\"38.7223\",\"lng\":\"-9.1393\",\"radius\":4500,\"category\":\"13000\",\"limit\":12},\"foursquareUrl\":\"https://api.foursquare.com/v3/places/search?ll=38.7223%2C-9.1393&radius=4500&limit=12&sort=DISTANCE&categories=13000\",\"headers\":{\"Accept\":\"application/json\",\"Authorization\":\"ZOR4...JSCK\",\"X-Places-Api-Version\":\"20230622\"},\"apiKey\":{\"present\":true,\"length\":48,\"preview\":\"ZOR4...JSCK\"},\"upstreamStatus\":401,\"upstreamStatusText\":\"Unauthorized\",\"upstreamError\":{\"message\":\"Invalid request token.\"}}}",
      "bodyJson": {
        "places": [],
        "error": "Foursquare Places API request failed",
        "requestDebug": {
          "origin": "unknown",
          "query": {
            "lat": "38.7223",
            "lng": "-9.1393",
            "radius": 4500,
            "category": "13000",
            "limit": 12
          },
          "foursquareUrl": "https://api.foursquare.com/v3/places/search?ll=38.7223%2C-9.1393&radius=4500&limit=12&sort=DISTANCE&categories=13000",
          "headers": {
            "Accept": "application/json",
            "Authorization": "ZOR4...JSCK",
            "X-Places-Api-Version": "20230622"
          },
          "apiKey": {
            "present": true,
            "length": 48,
            "preview": "ZOR4...JSCK"
          },
          "upstreamStatus": 401,
          "upstreamStatusText": "Unauthorized",
          "upstreamError": {
            "message": "Invalid request token."
          }
        }
      }
    },
    "diagnosis": "Proxy reached Foursquare, but upstream returned 401 Unauthorized: {\"message\":\"Invalid request token.\"}"
  },
  {
    "id": "deployed-proxy:nyc-coffee",
    "ok": false,
    "startedAt": "2026-05-16T09:08:17.213Z",
    "endedAt": "2026-05-16T09:08:17.406Z",
    "request": {
      "url": "https://roamyourworld.io/api/places/search?lat=40.7128&lng=-74.0060&radius=2500&category=13034&limit=8",
      "method": "GET",
      "headers": {
        "Accept": "application/json"
      }
    },
    "response": {
      "status": 502,
      "statusText": "Bad Gateway",
      "headers": {
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-origin": "*",
        "age": "0",
        "cache-control": "public, max-age=0, must-revalidate",
        "content-length": "592",
        "content-type": "application/json; charset=utf-8",
        "date": "Sat, 16 May 2026 09:08:17 GMT",
        "etag": "W/\"250-GTRZ15J77Y67IbU3vy3FXGlSh98\"",
        "server": "Vercel",
        "strict-transport-security": "max-age=63072000",
        "vary": "Origin",
        "x-vercel-cache": "MISS",
        "x-vercel-enable-rewrite-caching": "1",
        "x-vercel-id": "lhr1::iad1::z8txh-1778922497297-d2f7777ee4da"
      },
      "bodyText": "{\"places\":[],\"error\":\"Foursquare Places API request failed\",\"requestDebug\":{\"origin\":\"unknown\",\"query\":{\"lat\":\"40.7128\",\"lng\":\"-74.0060\",\"radius\":2500,\"category\":\"13034\",\"limit\":8},\"foursquareUrl\":\"https://api.foursquare.com/v3/places/search?ll=40.7128%2C-74.006&radius=2500&limit=8&sort=DISTANCE&categories=13034\",\"headers\":{\"Accept\":\"application/json\",\"Authorization\":\"ZOR4...JSCK\",\"X-Places-Api-Version\":\"20230622\"},\"apiKey\":{\"present\":true,\"length\":48,\"preview\":\"ZOR4...JSCK\"},\"upstreamStatus\":401,\"upstreamStatusText\":\"Unauthorized\",\"upstreamError\":{\"message\":\"Invalid request token.\"}}}",
      "bodyJson": {
        "places": [],
        "error": "Foursquare Places API request failed",
        "requestDebug": {
          "origin": "unknown",
          "query": {
            "lat": "40.7128",
            "lng": "-74.0060",
            "radius": 2500,
            "category": "13034",
            "limit": 8
          },
          "foursquareUrl": "https://api.foursquare.com/v3/places/search?ll=40.7128%2C-74.006&radius=2500&limit=8&sort=DISTANCE&categories=13034",
          "headers": {
            "Accept": "application/json",
            "Authorization": "ZOR4...JSCK",
            "X-Places-Api-Version": "20230622"
          },
          "apiKey": {
            "present": true,
            "length": 48,
            "preview": "ZOR4...JSCK"
          },
          "upstreamStatus": 401,
          "upstreamStatusText": "Unauthorized",
          "upstreamError": {
            "message": "Invalid request token."
          }
        }
      }
    },
    "diagnosis": "Proxy reached Foursquare, but upstream returned 401 Unauthorized: {\"message\":\"Invalid request token.\"}"
  }
]
```

## Minimal Fix Recommendations

- Server code must use only `process.env.FOURSQUARE_API_KEY`; never `import.meta.env.VITE_FOURSQUARE_API_KEY` or `process.env.VITE_FOURSQUARE_API_KEY` as a fallback.
- Server Foursquare calls should use `https://api.foursquare.com/v3/places/search` with `Authorization: <key>`, `Accept: application/json`, and `X-Places-Api-Version: 20230622`.
- If direct tests show 401 for raw key and success for Bearer, switch both proxy implementations to the Bearer scheme for this specific key type. If both return 401, rotate/check the Foursquare key and project entitlement.
- If direct local tests pass but deployed proxy fails, re-save `FOURSQUARE_API_KEY` in Vercel Production and redeploy the `roam-landing` project.
- Native iOS should keep using only `VITE_PLACES_API_URL` or `VITE_ROAM_API_ORIGIN` and should never bundle a Foursquare key.

## Example Curl Commands

Direct Foursquare:
```sh
curl "https://api.foursquare.com/v3/places/search?ll=38.7223,-9.1393&radius=4500&limit=12&sort=DISTANCE&categories=13000" \
  -H "Accept: application/json" \
  -H "Authorization: $FOURSQUARE_API_KEY" \
  -H "X-Places-Api-Version: 20230622"
```

Deployed Roam proxy:
```sh
curl "https://roamyourworld.io/api/places/search?lat=38.7223&lng=-9.1393&radius=4500&category=13000&limit=12"
```

## iOS Native Recommendation

- Keep `VITE_PLACES_API_URL=https://roamyourworld.io/api/places/search` or `VITE_ROAM_API_ORIGIN=https://roamyourworld.io` in the native build.
- Confirm the built app bundle does not contain `VITE_FOURSQUARE_API_KEY`, `FOURSQUARE_API_KEY`, or a direct Foursquare endpoint.
- Once the proxy returns `places`, verify `/discover` Mapbox markers and `/add` Nearby places render from the proxy response.

