/// <reference types="vitest" />
import { describe, it, expect } from "vitest";
import { SignJWT } from "jose";
import { createSecretKey } from "crypto";
import worker from "../src/index";
import { env } from "cloudflare:workers";

const BASE = env.BETTER_AUTH_URL;
const ctx = {
  waitUntil() {},
  passThroughOnException() {},
} as unknown as ExecutionContext;

interface McpResult {
  status: number;
  headers: Headers;
  data: any;
  text: string;
}

function parseSseBody(body: string): any {
  const dataLine = body.split("\n").find((line) => line.startsWith("data: "));
  if (dataLine) {
    return JSON.parse(dataLine.slice("data: ".length));
  }
  return JSON.parse(body);
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function pkceChallenge(codeVerifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier),
  );
  return base64url(new Uint8Array(digest));
}

async function signToken(claims: Record<string, unknown>): Promise<string> {
  const secretKey = createSecretKey(new TextEncoder().encode(env.BETTER_AUTH_SECRET));
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(secretKey);
}

function api(path: string, init: RequestInit = {}): Promise<Response> {
  return worker.fetch(new Request(new URL(path, BASE), init), env, ctx);
}

function getSetCookies(response: Response): string[] {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  const raw = response.headers.get("set-cookie");
  if (!raw) return [];
  return raw.split(/,(?=\s*[!#$%&'*+\-.^_`|~0-9A-Za-z]+\s*=)/);
}

function cookieHeader(cookies: string[]): string {
  return cookies
    .map((cookie) => cookie.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join("; ");
}

async function readRedirect(response: Response): Promise<URL> {
  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (!location) {
      throw new Error(`Redirect ${response.status} without a Location header`);
    }
    return new URL(location, BASE);
  }
  const text = await response.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Expected JSON redirect, got ${response.status}: ${text}`);
  }
  if (typeof data?.url === "string" && data.url) {
    return new URL(data.url, BASE);
  }
  throw new Error(`No redirect URL in ${response.status}: ${text}`);
}

async function mcpCallWithAuth(authorization?: string): Promise<McpResult> {
  const request = new Request(`${BASE}/mcp`, {
    method: "POST",
    headers: {
      Host: new URL(BASE).host,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": "tools/list",
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "test-client", version: "1.0.0" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  const response = await worker.fetch(request, env, ctx);
  const text = await response.text();
  let data: any = null;
  try {
    data = parseSseBody(text);
  } catch {
    data = null;
  }
  return { status: response.status, headers: response.headers, data, text };
}

describe("MCP auth access token path", () => {
  it("rejects a missing token with a 401 challenge", async () => {
    const response = await mcpCallWithAuth(undefined);
    expect(response.status).toBe(401);
  });

  it("rejects a missing token with a WWW-Authenticate challenge header", async () => {
    const response = await mcpCallWithAuth(undefined);
    expect(response.status).toBe(401);
    const wwwAuth = response.headers.get("WWW-Authenticate");
    expect(wwwAuth).not.toBeNull();
    expect(typeof wwwAuth).toBe("string");
    expect(wwwAuth!.length).toBeGreaterThan(0);
  });

  it("rejects an expired token", async () => {
    const token = await signToken({
      iss: BASE,
      aud: `${BASE}/mcp`,
      sub: "user-1",
      exp: Math.floor(Date.now() / 1000) - 10,
    });
    const response = await mcpCallWithAuth(`Bearer ${token}`);
    expect(response.status).toBe(401);
  });

  it("rejects a wrong issuer", async () => {
    const token = await signToken({
      iss: "http://evil.example.com",
      aud: `${BASE}/mcp`,
      sub: "user-1",
      exp: Math.floor(Date.now() / 1000) + 300,
    });
    const response = await mcpCallWithAuth(`Bearer ${token}`);
    expect(response.status).toBe(401);
  });

  it("rejects a token bound to a different resource", async () => {
    const token = await signToken({
      iss: BASE,
      aud: "http://evil.example.com/mcp",
      sub: "user-1",
      exp: Math.floor(Date.now() / 1000) + 300,
    });
    const response = await mcpCallWithAuth(`Bearer ${token}`);
    expect(response.status).toBe(401);
  });

  it("rejects a token with a tampered signature", async () => {
    const token = await signToken({
      iss: BASE,
      aud: `${BASE}/mcp`,
      sub: "user-1",
      exp: Math.floor(Date.now() / 1000) + 300,
    });
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}.not-a-signature`;
    const response = await mcpCallWithAuth(`Bearer ${tampered}`);
    expect(response.status).toBe(401);
  });
});

describe("Authorization and protected resource discovery", () => {
  it("advertises CIMD support in authorization server metadata", async () => {
    const response = await api("/.well-known/oauth-authorization-server");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const metadata = (await response.json()) as Record<string, unknown>;
    expect(metadata["client_id_metadata_document_supported"]).toBe(true);
  });

  it("advertises Dynamic Client Registration as the fallback", async () => {
    const response = await api("/.well-known/oauth-authorization-server");
    expect(response.status).toBe(200);
    const metadata = (await response.json()) as Record<string, unknown>;
    expect(typeof metadata["registration_endpoint"]).toBe("string");
  });

  it("serves protected resource metadata with resource and authorization servers", async () => {
    const response = await api(`/.well-known/oauth-protected-resource`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const metadata = (await response.json()) as Record<string, unknown>;
    expect(metadata["resource"]).toBe(`${BASE}/mcp`);
    expect(Array.isArray(metadata["authorization_servers"])).toBe(true);
    expect(metadata["authorization_servers"]).toContain(BASE);
    expect(Array.isArray(metadata["bearer_methods_supported"])).toBe(true);
    expect(metadata["bearer_methods_supported"]).toContain("header");
  });
});

describe("Personal company creation (first sign-in)", () => {
  it("creates exactly one personal company with an admin membership on first sign-up", async () => {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";
    const redirectUri = `${BASE}/auth/callback`;
    const codeVerifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const codeChallenge = await pkceChallenge(codeVerifier);
    const state = crypto.randomUUID();

    const register = await api("/oauth2/register", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        client_name: "Personal Company Test Client",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        application_type: "native",
        scope: "openid profile",
      }),
    });
    expect(register.ok).toBe(true);
    const registration = (await register.json()) as { client_id: string };
    expect(typeof registration.client_id).toBe("string");

    const authorizeUrl = new URL("/oauth2/authorize", BASE);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", registration.client_id);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "openid profile");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
    authorizeUrl.searchParams.set("resource", `${BASE}/mcp`);

    const start = await api(`${authorizeUrl.pathname}${authorizeUrl.search}`, {
      headers: { accept: "text/html" },
    });
    expect(start.status).toBe(302);
    const loginUrl = new URL(start.headers.get("location")!, BASE);
    const signedQuery = loginUrl.search.slice(1);

    const signUp = await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Test User",
        email,
        password,
        oauth_query: signedQuery,
      }),
    });
    expect(signUp.ok).toBe(true);
    const cookies = getSetCookies(signUp);
    expect(cookies.length).toBeGreaterThan(0);
    const consentUrl = await readRedirect(signUp);
    expect(consentUrl.pathname).toBe("/auth/consent");

    const consent = await api("/oauth2/consent", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
        cookie: cookieHeader(cookies),
      },
      body: JSON.stringify({
        accept: true,
        oauth_query: consentUrl.search.slice(1),
      }),
    });
    expect(consent.ok).toBe(true);
    const callbackUrl = await readRedirect(consent);
    expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toBe(redirectUri);
    expect(callbackUrl.searchParams.get("state")).toBe(state);
    const code = callbackUrl.searchParams.get("code");
    expect(typeof code).toBe("string");

    const tokenResponse = await api("/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: BASE,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code!,
        redirect_uri: redirectUri,
        client_id: registration.client_id,
        code_verifier: codeVerifier,
        resource: `${BASE}/mcp`,
      }).toString(),
    });
    expect(tokenResponse.ok).toBe(true);
    const tokens = (await tokenResponse.json()) as { access_token?: string };
    expect(typeof tokens.access_token).toBe("string");

    const user = await env.DB
      .prepare("SELECT id FROM user WHERE email = ?")
      .bind(email)
      .first<{ id: string }>();
    expect(user).toBeDefined();
    const userId = user!.id;

    const userOrgs = await env.DB
      .prepare(
        "SELECT DISTINCT o.id, o.slug FROM organization o JOIN member m ON m.organization_id = o.id WHERE m.user_id = ?",
      )
      .bind(userId)
      .all<{ id: string; slug: string }>();
    expect(userOrgs.results.length).toBe(1);
    const org = userOrgs.results[0];
    expect(org.slug).toBe(`personal-${userId}`);

    const members = await env.DB
      .prepare("SELECT role, organization_id FROM member WHERE user_id = ?")
      .bind(userId)
      .all<{ role: string; organization_id: string }>();
    expect(members.results.length).toBe(1);
    expect(members.results[0].role).toBe("admin");
    expect(members.results[0].organization_id).toBe(org.id);
  });

  it("does not create duplicate companies or memberships on repeat sign-in", async () => {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";
    const redirectUri = `${BASE}/auth/callback`;
    const codeVerifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const codeChallenge = await pkceChallenge(codeVerifier);
    const state = crypto.randomUUID();

    const register = await api("/oauth2/register", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        client_name: "Repeat Sign-in Test Client",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        application_type: "native",
        scope: "openid profile",
      }),
    });
    expect(register.ok).toBe(true);
    const registration = (await register.json()) as { client_id: string };

    const authorizeUrl = new URL("/oauth2/authorize", BASE);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", registration.client_id);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "openid profile");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
    authorizeUrl.searchParams.set("resource", `${BASE}/mcp`);

    const start = await api(`${authorizeUrl.pathname}${authorizeUrl.search}`, {
      headers: { accept: "text/html" },
    });
    expect(start.status).toBe(302);
    const loginUrl = new URL(start.headers.get("location")!, BASE);
    const signedQuery = loginUrl.search.slice(1);

    const signUp = await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Repeat User",
        email,
        password,
        oauth_query: signedQuery,
      }),
    });
    expect(signUp.ok).toBe(true);
    const cookies = getSetCookies(signUp);
    const consentUrl = await readRedirect(signUp);

    const consent = await api("/oauth2/consent", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
        cookie: cookieHeader(cookies),
      },
      body: JSON.stringify({
        accept: true,
        oauth_query: consentUrl.search.slice(1),
      }),
    });
    expect(consent.ok).toBe(true);
    const callbackUrl = await readRedirect(consent);
    const code = callbackUrl.searchParams.get("code");
    expect(typeof code).toBe("string");

    const tokenResponse = await api("/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: BASE,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code!,
        redirect_uri: redirectUri,
        client_id: registration.client_id,
        code_verifier: codeVerifier,
        resource: `${BASE}/mcp`,
      }).toString(),
    });
    expect(tokenResponse.ok).toBe(true);

    const user = await env.DB
      .prepare("SELECT id FROM user WHERE email = ?")
      .bind(email)
      .first<{ id: string }>();
    expect(user).toBeDefined();
    const userId = user!.id;

    const signIn = await api("/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        email,
        password,
        oauth_query: "",
      }),
    });
    expect(signIn.ok).toBe(true);

    const userOrgs = await env.DB
      .prepare(
        "SELECT DISTINCT o.id FROM organization o JOIN member m ON m.organization_id = o.id WHERE m.user_id = ?",
      )
      .bind(userId)
      .all();
    expect(userOrgs.results.length).toBe(1);

    const members = await env.DB
      .prepare("SELECT id FROM member WHERE user_id = ?")
      .bind(userId)
      .all();
    expect(members.results.length).toBe(1);
  });
});

describe("OAuth sign-in and consent pages", () => {
  it("serves the sign-in page", async () => {
    const response = await api("/auth/sign-in?client_id=test&sig=test");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toContain("Sign in");
  });

  it("serves the consent page", async () => {
    const response = await api("/auth/consent?client_id=test&sig=test");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toContain("Authorize");
  });
});

describe("OAuth authorization code flow", () => {
  it("accepts a valid OAuth access token on /mcp", async () => {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";
    const redirectUri = `${BASE}/auth/callback`;
    const codeVerifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const codeChallenge = await pkceChallenge(codeVerifier);
    const state = crypto.randomUUID();

    const register = await api("/oauth2/register", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        client_name: "Step 04 Test Client",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        application_type: "native",
        scope: "openid profile",
      }),
    });
    expect(register.ok).toBe(true);
    const registration = (await register.json()) as { client_id: string };
    expect(typeof registration.client_id).toBe("string");

    const authorizeUrl = new URL("/oauth2/authorize", BASE);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", registration.client_id);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "openid profile");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
    authorizeUrl.searchParams.set("resource", `${BASE}/mcp`);

    const start = await api(`${authorizeUrl.pathname}${authorizeUrl.search}`, {
      headers: { accept: "text/html" },
    });
    expect(start.status).toBe(302);
    const loginUrl = new URL(start.headers.get("location")!, BASE);
    expect(loginUrl.pathname).toBe("/auth/sign-in");
    const signedQuery = loginUrl.search.slice(1);
    expect(signedQuery).toContain("sig=");

    const signUp = await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Test User",
        email,
        password,
        oauth_query: signedQuery,
      }),
    });
    expect(signUp.ok).toBe(true);
    const cookies = getSetCookies(signUp);
    expect(cookies.length).toBeGreaterThan(0);
    const consentUrl = await readRedirect(signUp);
    expect(consentUrl.pathname).toBe("/auth/consent");

    const consent = await api("/oauth2/consent", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
        cookie: cookieHeader(cookies),
      },
      body: JSON.stringify({
        accept: true,
        oauth_query: consentUrl.search.slice(1),
      }),
    });
    const consentBody = await consent.clone().text();
    expect(consent.ok, `consent failed: ${consent.status} ${consentBody}`).toBe(true);
    const callbackUrl = await readRedirect(consent);
    expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toBe(redirectUri);
    expect(callbackUrl.searchParams.get("state")).toBe(state);
    const code = callbackUrl.searchParams.get("code");
    expect(typeof code).toBe("string");

    const tokenResponse = await api("/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: BASE,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code!,
        redirect_uri: redirectUri,
        client_id: registration.client_id,
        code_verifier: codeVerifier,
        resource: `${BASE}/mcp`,
      }).toString(),
    });
    expect(tokenResponse.ok).toBe(true);
    const tokens = (await tokenResponse.json()) as { access_token?: string };
    expect(typeof tokens.access_token).toBe("string");

    const response = await mcpCallWithAuth(`Bearer ${tokens.access_token}`);
    expect(response.status).toBe(200);
    expect(response.data?.error).toBeUndefined();
    expect(response.data?.result).toBeDefined();
  });
});

describe("Consent denial and refresh token rotation", () => {
  async function registerClientAndAuthorize(): Promise<{
    client_id: string;
    redirectUri: string;
    cookies: string[];
    consentUrl: URL;
    codeVerifier: string;
  }> {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";
    const redirectUri = `${BASE}/auth/callback`;
    const codeVerifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const codeChallenge = await pkceChallenge(codeVerifier);
    const state = crypto.randomUUID();

    const register = await api("/oauth2/register", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        client_name: "Rotation Test Client",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        application_type: "native",
        scope: "openid profile offline_access",
      }),
    });
    expect(register.ok).toBe(true);
    const registration = (await register.json()) as { client_id: string };
    expect(typeof registration.client_id).toBe("string");

    const authorizeUrl = new URL("/oauth2/authorize", BASE);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", registration.client_id);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "openid profile offline_access");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
    authorizeUrl.searchParams.set("resource", `${BASE}/mcp`);

    const start = await api(`${authorizeUrl.pathname}${authorizeUrl.search}`, {
      headers: { accept: "text/html" },
    });
    expect(start.status).toBe(302);
    const loginUrl = new URL(start.headers.get("location")!, BASE);
    const signedQuery = loginUrl.search.slice(1);

    const signUp = await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Rotation User",
        email,
        password,
        oauth_query: signedQuery,
      }),
    });
    expect(signUp.ok).toBe(true);
    const cookies = getSetCookies(signUp);
    const consentUrl = await readRedirect(signUp);
    expect(consentUrl.pathname).toBe("/auth/consent");

    return { client_id: registration.client_id, redirectUri, cookies, consentUrl, codeVerifier };
  }

  it("denies consent and redirects back to the client without a code", async () => {
    const { client_id, redirectUri, cookies, consentUrl } = await registerClientAndAuthorize();

    const consent = await api("/oauth2/consent", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
        cookie: cookieHeader(cookies),
      },
      body: JSON.stringify({
        accept: false,
        oauth_query: consentUrl.search.slice(1),
      }),
    });
    expect(consent.ok).toBe(true);
    const callbackUrl = await readRedirect(consent);
    expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toBe(redirectUri);
    expect(callbackUrl.searchParams.get("state")).toBeDefined();
    expect(callbackUrl.searchParams.has("code")).toBe(false);
  });

  it("rotates the access token using a refresh token", async () => {
    const { client_id, redirectUri, cookies, consentUrl, codeVerifier } = await registerClientAndAuthorize();

    const consent = await api("/oauth2/consent", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
        cookie: cookieHeader(cookies),
      },
      body: JSON.stringify({
        accept: true,
        oauth_query: consentUrl.search.slice(1),
      }),
    });
    expect(consent.ok).toBe(true);
    const callbackUrl = await readRedirect(consent);
    const code = callbackUrl.searchParams.get("code");
    expect(typeof code).toBe("string");

    const tokenResponse = await api("/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: BASE,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code!,
        redirect_uri: redirectUri,
        client_id,
        code_verifier: codeVerifier,
        resource: `${BASE}/mcp`,
      }).toString(),
    });
    expect(tokenResponse.ok).toBe(true);
    const tokens = (await tokenResponse.json()) as {
      access_token?: string;
      refresh_token?: string;
    };
    expect(typeof tokens.access_token).toBe("string");
    expect(typeof tokens.refresh_token).toBe("string");

    const refreshResponse = await api("/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: BASE,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token!,
        client_id,
        resource: `${BASE}/mcp`,
      }).toString(),
    });
    expect(refreshResponse.ok).toBe(true);
    const refreshed = (await refreshResponse.json()) as {
      access_token?: string;
      refresh_token?: string;
    };
    expect(typeof refreshed.access_token).toBe("string");
    expect(refreshed.access_token).not.toBe(tokens.access_token);

    const response = await mcpCallWithAuth(`Bearer ${refreshed.access_token}`);
    expect(response.status).toBe(200);
    expect(response.data?.result).toBeDefined();
  });
});

describe("Direct sign-in page edge cases", () => {
  it("serves sign-in page with no oauth_query (direct URL)", async () => {
    const response = await api("/auth/sign-in");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const text = await response.text();
    expect(text).toContain("Sign in");
    expect(text).toContain('id="auth-form"');
    expect(text).toContain('id="name-field"');
    expect(text).toContain('id="email"');
    expect(text).toContain('id="password"');
  });

  it("sign-in with empty oauth_query does not return invalid_signature", async () => {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";

    // Sign up first so the user exists
    await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Test User",
        email,
        password,
        oauth_query: "",
      }),
    });

    // Then sign in — should not return invalid_signature
    const response = await api("/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        email,
        password,
        oauth_query: "",
      }),
    });
    const text = await response.text();
    expect(text).not.toContain("invalid_signature");
    expect(response.status).not.toBe(401);
  });

  it("sign-up with empty oauth_query does not return invalid_signature", async () => {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";

    const response = await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Test User",
        email,
        password,
        oauth_query: "",
      }),
    });
    const text = await response.text();
    expect(text).not.toContain("invalid_signature");
    expect(response.status).not.toBe(401);
  });

  it("sign-in with a tampered oauth_query sig returns invalid_signature", async () => {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";

    // The user must exist for sign-in to be attempted.
    await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Test User",
        email,
        password,
        oauth_query: "",
      }),
    });

    // A direct /auth/sign-in arrival carries no oauth_query; invalid_signature
    // only appears when the form submits an oauth_query whose `sig` Better Auth
    // cannot verify (tampered, expired, or issued for a different server).
    const response = await api("/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        email,
        password,
        oauth_query: "sig=tampered-signature-value",
      }),
    });
    const text = await response.text();
    expect(text).toContain("invalid_signature");
    expect(response.status).toBe(400);
  });

  it("sign-in with a non-sig oauth_query parameter returns invalid_signature", async () => {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";

    await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Test User",
        email,
        password,
        oauth_query: "",
      }),
    });

    // Any non-empty oauth_query is treated by Better Auth as an OAuth signed
    // query. Without a valid `sig`, signature verification fails and the
    // endpoint returns invalid_signature — even when the query has no `sig`
    // parameter at all. This is why a direct /auth/sign-in URL that happens
    // to carry any query string (bookmark, redirect, stale OAuth state)
    // displays invalid_signature after the user submits the form.
    const response = await api("/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        email,
        password,
        oauth_query: "source=bookmark&ref=direct",
      }),
    });
    const text = await response.text();
    expect(text).toContain("invalid_signature");
    expect(response.status).toBe(400);
  });

  it("sign-in with an empty sig parameter returns invalid_signature", async () => {
    const email = `user-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";

    await api("/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        name: "Test User",
        email,
        password,
        oauth_query: "",
      }),
    });

    // An oauth_query with an empty `sig=` still counts as non-empty, so
    // Better Auth attempts signature verification and returns invalid_signature.
    const response = await api("/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: BASE,
      },
      body: JSON.stringify({
        email,
        password,
        oauth_query: "sig=",
      }),
    });
    const text = await response.text();
    expect(text).toContain("invalid_signature");
    expect(response.status).toBe(400);
  });
});
