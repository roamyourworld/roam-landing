#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const marketingRoot = resolve(scriptDir, "..");
const workspaceRoot = resolve(marketingRoot, "..", "..");
const roamRoot = resolve(workspaceRoot, "roam-your-world");
const reportPath =
  process.env.FOURSQUARE_AUDIT_REPORT_PATH ||
  resolve(marketingRoot, "foursquare-proxy-audit-report.md");
const SHOW_SECRETS = process.env.FOURSQUARE_AUDIT_SHOW_SECRETS === "1";
const SKIP_NETWORK = process.env.FOURSQUARE_AUDIT_SKIP_NETWORK === "1";
const DEPLOYED_PROXY_URL =
  process.env.FOURSQUARE_AUDIT_PROXY_URL ||
  "https://roamyourworld.io/api/places/search";
const DIRECT_URL = "https://api.foursquare.com/v3/places/search";
const PLACES_VERSION = "20230622";

const testCases = [
  {
    id: "lisbon-food",
    description: "Lisbon restaurants",
    params: { lat: "38.7223", lng: "-9.1393", radius: "4500", category: "13000", limit: "12" },
  },
  {
    id: "nyc-coffee",
    description: "New York coffee",
    params: { lat: "40.7128", lng: "-74.0060", radius: "2500", category: "13034", limit: "8" },
  },
  {
    id: "tokyo-coworking",
    description: "Tokyo coworking",
    params: { lat: "35.6762", lng: "139.6503", radius: "5000", category: "12053", limit: "8" },
  },
  {
    id: "san-francisco-viewpoints",
    description: "San Francisco viewpoints",
    params: { lat: "37.7749", lng: "-122.4194", radius: "6000", category: "16038", limit: "8" },
  },
];

function redactSecret(value) {
  if (!value) return "";
  if (SHOW_SECRETS) return value;
  if (value.length <= 8) return `${value.slice(0, 2)}...${value.slice(-2)}`;
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

function redactHeaders(headers) {
  const copy = { ...headers };
  if (copy.Authorization) copy.Authorization = redactSecret(String(copy.Authorization));
  return copy;
}

function keyDiagnostics() {
  const raw = process.env.FOURSQUARE_API_KEY ?? "";
  const key = raw.trim();
  return {
    found: Boolean(key),
    rawLength: raw.length,
    trimmedLength: key.length,
    hasWhitespace: raw !== key,
    preview: redactSecret(key),
    startsWithBearer: /^bearer\s+/i.test(key),
    hasQuoteChars: /['"]/.test(key),
    looksShort: key.length > 0 && key.length < 20,
    looksMalformed:
      !key ||
      /^bearer\s+/i.test(key) ||
      /['"]/.test(key) ||
      key.length < 20,
  };
}

function proxyQueryUrl(baseUrl, params) {
  const url = new URL(baseUrl);
  url.searchParams.set("lat", params.lat);
  url.searchParams.set("lng", params.lng);
  url.searchParams.set("radius", params.radius);
  url.searchParams.set("category", params.category);
  url.searchParams.set("limit", params.limit);
  return url;
}

function directQueryUrl(params) {
  const url = new URL(DIRECT_URL);
  url.searchParams.set("ll", `${params.lat},${params.lng}`);
  url.searchParams.set("radius", params.radius);
  url.searchParams.set("limit", params.limit);
  url.searchParams.set("sort", "DISTANCE");
  if (params.category) url.searchParams.set("categories", params.category);
  return url;
}

async function readResponse(response) {
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  return {
    status: response.status,
    statusText: response.statusText,
    headers: Object.fromEntries(response.headers.entries()),
    bodyText: text,
    bodyJson: json,
  };
}

async function fetchWithCapture({ id, url, headers }) {
  const startedAt = new Date().toISOString();
  try {
    const response = await fetch(url.toString(), { method: "GET", headers });
    const raw = await readResponse(response);
    return {
      id,
      ok: response.ok,
      startedAt,
      endedAt: new Date().toISOString(),
      request: {
        url: url.toString(),
        method: "GET",
        headers: redactHeaders(headers),
      },
      response: raw,
      diagnosis: diagnoseResponse(raw),
    };
  } catch (error) {
    return {
      id,
      ok: false,
      startedAt,
      endedAt: new Date().toISOString(),
      request: {
        url: url.toString(),
        method: "GET",
        headers: redactHeaders(headers),
      },
      thrown: serializeError(error),
      diagnosis: diagnoseThrown(error),
    };
  }
}

function serializeError(error) {
  return {
    name: error?.name,
    message: error?.message ?? String(error),
    stack: error?.stack,
    cause: error?.cause ? String(error.cause) : undefined,
  };
}

function diagnoseResponse(raw) {
  const body = raw.bodyJson ?? raw.bodyText ?? "";
  const bodyString = typeof body === "string" ? body : JSON.stringify(body);
  const upstreamStatus = raw.bodyJson?.requestDebug?.upstreamStatus;
  const upstreamError = raw.bodyJson?.requestDebug?.upstreamError;
  if (upstreamStatus === 401) {
    return `Proxy reached Foursquare, but upstream returned 401 Unauthorized: ${JSON.stringify(upstreamError)}`;
  }
  if (upstreamStatus === 403) {
    return `Proxy reached Foursquare, but upstream returned 403 Forbidden: ${JSON.stringify(upstreamError)}`;
  }
  if (raw.status === 401) {
    if (/invalid request token|invalid.*token/i.test(bodyString)) {
      return "401 Invalid request token: Foursquare rejected the Authorization header value. The key may be invalid, from the wrong Foursquare product/project, inactive, copied with whitespace/quotes, or using the wrong auth scheme for this key.";
    }
    return "401 Unauthorized: Foursquare did not accept the API key or authorization scheme.";
  }
  if (raw.status === 403) return "403 Forbidden: key may be valid but not entitled to this Places API endpoint or billing/project access is not enabled.";
  if (raw.status === 429) return "429 Rate limited: key was accepted but quota/rate limits were reached.";
  if (raw.status >= 500) return "5xx from Foursquare/proxy: retry and inspect upstream body.";
  if (raw.status >= 400) return "4xx request error: inspect URL params and upstream body.";
  if (raw.status >= 200 && raw.status < 300) return "Success: request was accepted.";
  return "Unexpected status.";
}

function diagnoseThrown(error) {
  const message = error?.message ?? String(error);
  if (/ECONNRESET|socket hang up/i.test(message)) return "Network connection reset before response. This is transport-level, not an API-key validation result.";
  if (/ENOTFOUND|EAI_AGAIN|fetch failed/i.test(message)) return "Network/DNS/fetch failure. Verify local network and retry.";
  return "Unexpected thrown error before HTTP response.";
}

function auditFile(filePath, role) {
  const exists = existsSync(filePath);
  const rel = relative(workspaceRoot, filePath);
  if (!exists) return { file: rel, role, exists: false, findings: [] };
  const text = readFileSync(filePath, "utf8");
  const lines = text.split(/\r?\n/);
  const patterns = [
    { id: "vite-foursquare", re: /VITE_FOURSQUARE_API_KEY/g, severity: "error", message: "VITE_FOURSQUARE_API_KEY referenced." },
    { id: "server-key", re: /process\.env\.FOURSQUARE_API_KEY/g, severity: "info", message: "Uses server FOURSQUARE_API_KEY." },
    { id: "direct-foursquare", re: /https:\/\/api\.foursquare\.com\/v3\/places\/search/g, severity: role === "client" ? "error" : "info", message: "Direct Foursquare v3 endpoint referenced." },
    { id: "legacy-foursquare", re: /https:\/\/places-api\.foursquare\.com\/places\/search/g, severity: "error", message: "Legacy/new-host Foursquare endpoint referenced instead of v3 endpoint." },
    { id: "bearer-foursquare", re: /Authorization:\s*`Bearer\s*\$\{[^}]*key[^}]*\}`|Authorization:\s*["']Bearer/g, severity: "error", message: "Foursquare Authorization appears to use Bearer scheme." },
    { id: "places-version", re: /X-Places-Api-Version/g, severity: "info", message: "Includes X-Places-Api-Version header." },
  ];

  const findings = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    for (const pattern of patterns) {
      pattern.re.lastIndex = 0;
      if (pattern.re.test(line)) {
        findings.push({
          id: pattern.id,
          severity: pattern.severity,
          message: pattern.message,
          line: index + 1,
          text: line.trim(),
        });
      }
    }
  }
  return { file: rel, role, exists: true, findings };
}

function sourceAudit() {
  return [
    auditFile(resolve(marketingRoot, "api/places/search.js"), "server"),
    auditFile(resolve(roamRoot, "src/routes/api/places/search.ts"), "server"),
    auditFile(resolve(roamRoot, "src/lib/foursquare.ts"), "client"),
    auditFile(resolve(roamRoot, "src/components/map-mode.tsx"), "client"),
    auditFile(resolve(roamRoot, "src/routes/add.tsx"), "client"),
    auditFile(resolve(roamRoot, ".env.example"), "client-config"),
  ];
}

async function runDirectTests(key) {
  if (!key) return [{ id: "direct-skipped", skipped: true, reason: "FOURSQUARE_API_KEY is not present in this process." }];
  if (SKIP_NETWORK) return [{ id: "direct-skipped", skipped: true, reason: "FOURSQUARE_AUDIT_SKIP_NETWORK=1" }];

  const headers = {
    Accept: "application/json",
    Authorization: key,
    "X-Places-Api-Version": PLACES_VERSION,
  };
  const tests = [];
  for (const testCase of testCases) {
    tests.push(
      await fetchWithCapture({
        id: `direct:${testCase.id}:authorization-key`,
        url: directQueryUrl(testCase.params),
        headers,
      }),
    );
  }

  const bearerHeaders = {
    Accept: "application/json",
    Authorization: `Bearer ${key}`,
    "X-Places-Api-Version": PLACES_VERSION,
  };
  tests.push(
    await fetchWithCapture({
      id: "direct:lisbon-food:authorization-bearer-comparison",
      url: directQueryUrl(testCases[0].params),
      headers: bearerHeaders,
    }),
  );

  const noVersionHeaders = {
    Accept: "application/json",
    Authorization: key,
  };
  tests.push(
    await fetchWithCapture({
      id: "direct:lisbon-food:no-version-header-comparison",
      url: directQueryUrl(testCases[0].params),
      headers: noVersionHeaders,
    }),
  );

  return tests;
}

async function runDeployedProxyTests() {
  if (SKIP_NETWORK) return [{ id: "deployed-proxy-skipped", skipped: true, reason: "FOURSQUARE_AUDIT_SKIP_NETWORK=1" }];
  const tests = [];
  for (const testCase of testCases.slice(0, 2)) {
    tests.push(
      await fetchWithCapture({
        id: `deployed-proxy:${testCase.id}`,
        url: proxyQueryUrl(DEPLOYED_PROXY_URL, testCase.params),
        headers: { Accept: "application/json" },
      }),
    );
  }
  return tests;
}

function mockResponse() {
  const result = { statusCode: 200, body: undefined };
  const res = {
    status(code) {
      result.statusCode = code;
      return res;
    },
    json(body) {
      result.body = body;
      return res;
    },
  };
  return { res, result };
}

async function runLocalProxyTests(key) {
  const moduleUrl = pathToFileURL(resolve(marketingRoot, "api/places/search.js")).href;
  const mod = await import(`${moduleUrl}?audit=${Date.now()}`);
  const searchNearby = mod.searchNearby;
  if (typeof searchNearby !== "function") {
    return [{ id: "local-proxy-unavailable", ok: false, diagnosis: "marketing proxy does not export searchNearby(req,res)" }];
  }

  const originalKey = process.env.FOURSQUARE_API_KEY;
  const originalViteKey = process.env.VITE_FOURSQUARE_API_KEY;
  const tests = [];

  try {
    delete process.env.FOURSQUARE_API_KEY;
    process.env.VITE_FOURSQUARE_API_KEY = "audit-client-key-that-must-be-ignored";
    const missing = mockResponse();
    await searchNearby(
      { query: testCases[0].params, headers: { origin: "local-audit" } },
      missing.res,
    );
    tests.push({
      id: "local-proxy:missing-server-key",
      ok: missing.result.statusCode === 400,
      status: missing.result.statusCode,
      response: missing.result.body,
      diagnosis:
        missing.result.statusCode === 400
          ? "Correctly rejects missing process.env.FOURSQUARE_API_KEY and ignores VITE_FOURSQUARE_API_KEY."
          : "Unexpected missing-key behavior.",
    });

    if (key && !SKIP_NETWORK) {
      process.env.FOURSQUARE_API_KEY = key;
      delete process.env.VITE_FOURSQUARE_API_KEY;
      const withKey = mockResponse();
      await searchNearby(
        { query: testCases[0].params, headers: { origin: "local-audit" } },
        withKey.res,
      );
      tests.push({
        id: "local-proxy:with-server-key",
        ok: withKey.result.statusCode >= 200 && withKey.result.statusCode < 300,
        status: withKey.result.statusCode,
        response: withKey.result.body,
        diagnosis: diagnoseProxyBody(withKey.result.statusCode, withKey.result.body),
      });
    } else {
      tests.push({
        id: "local-proxy:with-server-key",
        skipped: true,
        reason: key ? "FOURSQUARE_AUDIT_SKIP_NETWORK=1" : "FOURSQUARE_API_KEY is not present in this process.",
      });
    }
  } finally {
    if (originalKey == null) delete process.env.FOURSQUARE_API_KEY;
    else process.env.FOURSQUARE_API_KEY = originalKey;
    if (originalViteKey == null) delete process.env.VITE_FOURSQUARE_API_KEY;
    else process.env.VITE_FOURSQUARE_API_KEY = originalViteKey;
  }

  return tests;
}

function diagnoseProxyBody(status, body) {
  if (status >= 200 && status < 300) return "Proxy returned success.";
  const text = typeof body === "string" ? body : JSON.stringify(body ?? {});
  if (/Invalid request token/i.test(text)) return "Proxy reached Foursquare, but Foursquare rejected the token.";
  if (/Missing.*FOURSQUARE_API_KEY/i.test(text)) return "Proxy environment is missing process.env.FOURSQUARE_API_KEY.";
  if (status === 401) return "Proxy returned 401; inspect whether this is auth middleware or Foursquare upstream.";
  if (status >= 500) return "Proxy/server/upstream failure.";
  return "Proxy returned non-success status; inspect raw body.";
}

function summarizeRootCause({ directTests, deployedProxyTests, localProxyTests, key }) {
  const directSuccess = directTests.some((t) => t.response?.status >= 200 && t.response?.status < 300);
  const primaryDirect401 = directTests.find((t) => t.id === "direct:lisbon-food:authorization-key")?.response?.status === 401;
  const bearerSuccess = directTests.find((t) => t.id.includes("authorization-bearer-comparison"))?.response?.status === 200;
  const deployed401 = deployedProxyTests.some((t) => t.response?.status === 401);
  const deployedUpstream401 = deployedProxyTests.some((t) => t.response?.bodyJson?.requestDebug?.upstreamStatus === 401);
  const deployedMissingKey = deployedProxyTests.some((t) => /Missing.*FOURSQUARE_API_KEY/i.test(JSON.stringify(t.response?.bodyJson ?? t.response?.bodyText ?? "")));
  const localMissingOk = localProxyTests.find((t) => t.id === "local-proxy:missing-server-key")?.ok;

  const findings = [];
  if (!key.found) findings.push("No FOURSQUARE_API_KEY was found in the local process, so direct validation could not prove the key.");
  if (key.looksMalformed) findings.push("Local FOURSQUARE_API_KEY shape looks suspicious: inspect whitespace, quotes, Bearer prefix, and length.");
  if (primaryDirect401 && !bearerSuccess) findings.push("Direct Foursquare call with Authorization:<key> returned 401, so the key itself or Foursquare project entitlement is the likely root cause.");
  if (primaryDirect401 && bearerSuccess) findings.push("Bearer comparison succeeded while raw key failed; this key may require Bearer scheme despite current proxy using raw key.");
  if (directSuccess && deployed401) findings.push("Direct Foursquare succeeded locally but deployed proxy returned 401; inspect Vercel Production FOURSQUARE_API_KEY value and deployment environment.");
  if (deployedUpstream401) findings.push("Deployed proxy has a FOURSQUARE_API_KEY, but Foursquare returned upstream 401 Invalid request token. The Vercel Production key is present but rejected by Foursquare; rotate/check the key, project, API product entitlement, or required auth scheme.");
  if (deployedMissingKey) findings.push("Deployed proxy response indicates missing server key in Vercel/environment.");
  if (localMissingOk) findings.push("Local proxy correctly ignores VITE_FOURSQUARE_API_KEY when FOURSQUARE_API_KEY is absent.");
  if (!findings.length) findings.push("No definitive root cause from skipped/successful tests; inspect raw result blocks below.");
  return findings;
}

function renderJsonBlock(value) {
  return `\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\`\n`;
}

function renderReport({ key, source, directTests, deployedProxyTests, localProxyTests, rootCause }) {
  const lines = [
    "# Foursquare Proxy Audit Report",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## Executive Summary",
    "",
    ...rootCause.map((item) => `- ${item}`),
    "",
    "## Official API Expectations",
    "",
    "- Endpoint: `https://api.foursquare.com/v3/places/search`.",
    "- Required auth: `Authorization` header containing the Places API key.",
    "- Required/expected response headers for our calls: `Accept: application/json`.",
    `- Version header used by Roam diagnostics: \`X-Places-Api-Version: ${PLACES_VERSION}\`.`,
    "- Location params: `ll=<lat>,<lng>`, plus `radius`, `limit`, `sort=DISTANCE`, and optional `categories`.",
    "",
    "## Environment Key Diagnostics",
    renderJsonBlock(key),
    "",
    "## Source Audit",
    "",
  ];

  for (const file of source) {
    lines.push(`### ${file.file}`);
    lines.push(`- Role: ${file.role}`);
    lines.push(`- Exists: ${file.exists}`);
    if (!file.findings.length) {
      lines.push("- Findings: none");
    } else {
      for (const finding of file.findings) {
        lines.push(`- ${finding.severity.toUpperCase()} [${finding.id}] line ${finding.line}: ${finding.message}`);
        lines.push(`  - \`${finding.text.replace(/`/g, "\\`")}\``);
      }
    }
    lines.push("");
  }

  lines.push("## Direct Foursquare API Tests");
  lines.push(renderJsonBlock(directTests));
  lines.push("## Local Backend Proxy Tests");
  lines.push(renderJsonBlock(localProxyTests));
  lines.push("## Deployed Backend Proxy Tests");
  lines.push(renderJsonBlock(deployedProxyTests));
  lines.push("## Minimal Fix Recommendations");
  lines.push("");
  lines.push("- Server code must use only `process.env.FOURSQUARE_API_KEY`; never `import.meta.env.VITE_FOURSQUARE_API_KEY` or `process.env.VITE_FOURSQUARE_API_KEY` as a fallback.");
  lines.push("- Server Foursquare calls should use `https://api.foursquare.com/v3/places/search` with `Authorization: <key>`, `Accept: application/json`, and `X-Places-Api-Version: 20230622`.");
  lines.push("- If direct tests show 401 for raw key and success for Bearer, switch both proxy implementations to the Bearer scheme for this specific key type. If both return 401, rotate/check the Foursquare key and project entitlement.");
  lines.push("- If direct local tests pass but deployed proxy fails, re-save `FOURSQUARE_API_KEY` in Vercel Production and redeploy the `roam-landing` project.");
  lines.push("- Native iOS should keep using only `VITE_PLACES_API_URL` or `VITE_ROAM_API_ORIGIN` and should never bundle a Foursquare key.");
  lines.push("");
  lines.push("## Example Curl Commands");
  lines.push("");
  lines.push("Direct Foursquare:");
  lines.push("```sh");
  lines.push('curl "https://api.foursquare.com/v3/places/search?ll=38.7223,-9.1393&radius=4500&limit=12&sort=DISTANCE&categories=13000" \\');
  lines.push('  -H "Accept: application/json" \\');
  lines.push('  -H "Authorization: $FOURSQUARE_API_KEY" \\');
  lines.push(`  -H "X-Places-Api-Version: ${PLACES_VERSION}"`);
  lines.push("```");
  lines.push("");
  lines.push("Deployed Roam proxy:");
  lines.push("```sh");
  lines.push('curl "https://roamyourworld.io/api/places/search?lat=38.7223&lng=-9.1393&radius=4500&category=13000&limit=12"');
  lines.push("```");
  lines.push("");
  lines.push("## iOS Native Recommendation");
  lines.push("");
  lines.push("- Keep `VITE_PLACES_API_URL=https://roamyourworld.io/api/places/search` or `VITE_ROAM_API_ORIGIN=https://roamyourworld.io` in the native build.");
  lines.push("- Confirm the built app bundle does not contain `VITE_FOURSQUARE_API_KEY`, `FOURSQUARE_API_KEY`, or a direct Foursquare endpoint.");
  lines.push("- Once the proxy returns `places`, verify `/discover` Mapbox markers and `/add` Nearby places render from the proxy response.");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

async function main() {
  const key = keyDiagnostics();
  const source = sourceAudit();
  const directTests = await runDirectTests((process.env.FOURSQUARE_API_KEY ?? "").trim());
  const localProxyTests = await runLocalProxyTests((process.env.FOURSQUARE_API_KEY ?? "").trim());
  const deployedProxyTests = await runDeployedProxyTests();
  const rootCause = summarizeRootCause({ directTests, deployedProxyTests, localProxyTests, key });
  const report = renderReport({ key, source, directTests, deployedProxyTests, localProxyTests, rootCause });
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, report);
  console.log(`Foursquare audit report written: ${reportPath}`);
  console.log(rootCause.map((item) => `- ${item}`).join("\n"));
}

main().catch((error) => {
  console.error("Foursquare audit crashed", error);
  process.exitCode = 1;
});
