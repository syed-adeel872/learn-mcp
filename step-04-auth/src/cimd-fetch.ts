import ipaddr from "ipaddr.js";

const DOH_ENDPOINT = "https://1.1.1.1/dns-query";
const DOH_TIMEOUT_MS = 3_000;

interface DohAnswer {
  name?: string;
  type?: number;
  data?: string | string[];
}

interface DohResponse {
  Status?: number;
  Answer?: DohAnswer[];
}

/**
 * Reject any address that is not a globally routable unicast address, and
 * reject IPv4-mapped IPv6 forms that would slip past a plain range check.
 */
export function assertPublicAddress(hostname: string, raw: string): void {
  let parsed: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    parsed = ipaddr.parse(raw);
  } catch {
    throw new Error(`"${hostname}" returned a malformed address "${raw}"`);
  }
  if (parsed.kind() === "ipv6" && (parsed as ipaddr.IPv6).isIPv4MappedAddress()) {
    throw new Error(`"${hostname}" returned an IPv4-mapped address "${raw}"`);
  }
  if (parsed.range() !== "unicast") {
    throw new Error(`"${hostname}" resolved to non-public address "${raw}"`);
  }
}

/**
 * Cloudflare's DoH JSON API returns `data` as a single string per answer.
 * Some providers return an array, so both shapes are accepted.
 */
export function validateDohAnswers(
  hostname: string,
  answers: DohAnswer[] | undefined,
): string[] {
  const addresses: string[] = [];
  for (const entry of answers ?? []) {
    if (entry.type !== 1 && entry.type !== 28) {
      continue;
    }
    const values = Array.isArray(entry.data)
      ? entry.data
      : typeof entry.data === "string"
        ? [entry.data]
        : [];
    for (const value of values) {
      const raw = value.trim();
      if (!raw) {
        continue;
      }
      assertPublicAddress(hostname, raw);
      addresses.push(raw);
    }
  }
  return addresses;
}

async function queryDns(hostname: string, recordType: 1 | 28): Promise<string[]> {
  const endpoint = `${DOH_ENDPOINT}?name=${encodeURIComponent(hostname)}&type=${recordType === 1 ? "A" : "AAAA"}`;
  const response = await fetch(endpoint, {
    headers: { Accept: "application/dns-json" },
    signal: AbortSignal.timeout(DOH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`DNS-over-HTTPS failed with status ${response.status}`);
  }
  const payload = (await response.json()) as DohResponse;
  if (payload.Status !== 0) {
    return [];
  }
  return validateDohAnswers(hostname, payload.Answer);
}

function unbracket(hostname: string): string {
  return hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname;
}

/**
 * Resolve every A and AAAA address and refuse the name if any answer is
 * private, loopback, link-local, reserved or otherwise non-public.
 */
export async function resolvePublicAddresses(hostname: string): Promise<string[]> {
  const host = unbracket(hostname);
  if (ipaddr.isValid(host)) {
    assertPublicAddress(host, host);
    return [host];
  }

  const [ipv4, ipv6] = await Promise.all([queryDns(host, 1), queryDns(host, 28)]);
  const addresses = [...new Set([...ipv4, ...ipv6])];
  if (addresses.length === 0) {
    throw new Error(`"${host}" has no A or AAAA records`);
  }
  return addresses;
}

export interface CimdFetchDeps {
  fetchImpl?: typeof fetch;
  resolveAddresses?: (hostname: string) => Promise<string[]>;
}

/**
 * Transport used by the cimd plugin to fetch a client metadata document.
 *
 * The plugin validates the client_id URL, adds conditional headers and a
 * timeout, and expects this transport to return the raw response. Redirects
 * must never be followed: returning the 3xx lets the plugin refuse it, and
 * returning a 304 lets the plugin reuse its cached document. `fetch` cannot
 * pin the validated IP, so a DNS-rebinding race remains a documented
 * limitation of the Workers runtime.
 */
export function createCimdFetch(deps: CimdFetchDeps = {}) {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const resolveAddresses = deps.resolveAddresses ?? resolvePublicAddresses;

  return async function fetchClientMetadataResource(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    let url: URL;
    try {
      url = new URL(input instanceof Request ? input.url : String(input));
    } catch {
      return new Response("Invalid CIMD URL", { status: 400 });
    }

    if (url.protocol !== "https:") {
      return new Response("CIMD requires an HTTPS client_id URL", { status: 400 });
    }
    if (url.username || url.password) {
      return new Response("CIMD URL must not contain credentials", { status: 400 });
    }

    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      return new Response("CIMD transport supports only GET and HEAD", { status: 405 });
    }

    try {
      await resolveAddresses(url.hostname);
    } catch (error) {
      return new Response(
        `CIMD DNS validation failed: ${(error as Error).message}`,
        { status: 400 },
      );
    }

    const request = new Request(input, { ...init, redirect: "manual" });
    return fetchImpl(request);
  };
}

export const fetchClientMetadataResource = createCimdFetch();
