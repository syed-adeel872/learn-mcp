/// <reference types="vitest" />
import { describe, it, expect, vi } from "vitest";
import {
  createCimdFetch,
  resolvePublicAddresses,
  validateDohAnswers,
} from "../src/cimd-fetch";

const PUBLIC_IP = "93.184.216.34";
const refuseToResolve = async () => {
  throw new Error("DNS must not run in this test");
};
const publicResolver = async () => [PUBLIC_IP];

describe("CIMD DoH answer validation", () => {
  it("accepts a public IPv4 answer", () => {
    expect(validateDohAnswers("client.example", [{ type: 1, data: PUBLIC_IP }])).toEqual([
      PUBLIC_IP,
    ]);
  });

  it("accepts a public IPv6 answer and array-shaped data", () => {
    expect(
      validateDohAnswers("client.example", [
        { type: 5, data: "alias.example" },
        { type: 28, data: ["2606:2800:220:1:248:1893:25c8:1946"] },
      ]),
    ).toEqual(["2606:2800:220:1:248:1893:25c8:1946"]);
  });

  it.each([
    ["10.0.0.1", /non-public/],
    ["172.16.0.1", /non-public/],
    ["192.168.1.1", /non-public/],
    ["127.0.0.1", /non-public/],
    ["0.0.0.0", /non-public/],
    ["169.254.169.254", /non-public/],
    ["fe80::1", /non-public/],
    ["::1", /non-public/],
    ["::ffff:10.0.0.1", /IPv4-mapped/],
    ["definitely-not-an-ip", /malformed/],
  ])("rejects %s", (address, error) => {
    expect(() =>
      validateDohAnswers("client.example", [{ type: address.includes(":") ? 28 : 1, data: address }]),
    ).toThrow(error);
  });

  it("rejects if any answer in a multi-address set is private", () => {
    expect(() =>
      validateDohAnswers("client.example", [
        { type: 1, data: PUBLIC_IP },
        { type: 1, data: "10.0.0.1" },
      ]),
    ).toThrow(/non-public/);
  });
});

describe("CIMD DNS resolution", () => {
  it("accepts a public IP literal without a DNS query", async () => {
    await expect(resolvePublicAddresses(PUBLIC_IP)).resolves.toEqual([PUBLIC_IP]);
  });

  it("rejects a loopback IP literal", async () => {
    await expect(resolvePublicAddresses("127.0.0.1")).rejects.toThrow(/non-public/);
    await expect(resolvePublicAddresses("[::1]")).rejects.toThrow(/non-public/);
  });
});

describe("CIMD transport", () => {
  function capturingFetch(status: number, headers: Record<string, string> = {}) {
    const calls: Request[] = [];
    const fetchImpl = (async (request: Request) => {
      calls.push(request);
      return new Response(null, { status, headers });
    }) as typeof fetch;
    return { calls, fetchImpl };
  }

  it("rejects a non-HTTPS client_id URL without resolving or fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const transport = createCimdFetch({
      fetchImpl,
      resolveAddresses: refuseToResolve,
    });
    const response = await transport("http://client.example/client.json");
    expect(response.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a client_id URL with credentials", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const transport = createCimdFetch({
      fetchImpl,
      resolveAddresses: refuseToResolve,
    });
    const response = await transport("https://user:pass@client.example/client.json");
    expect(response.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects methods other than GET and HEAD", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const transport = createCimdFetch({
      fetchImpl,
      resolveAddresses: refuseToResolve,
    });
    const response = await transport("https://client.example/client.json", {
      method: "POST",
    });
    expect(response.status).toBe(405);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns a DNS-validation failure as a 400 without fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const transport = createCimdFetch({
      fetchImpl,
      resolveAddresses: async () => {
        throw new Error("resolved to 10.0.0.1");
      },
    });
    const response = await transport("https://client.example/client.json");
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("DNS validation failed");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([301, 302, 303, 307, 308])(
    "returns %i without following the redirect",
    async (status) => {
      const { calls, fetchImpl } = capturingFetch(status, {
        location: "https://evil.example/next",
      });
      const transport = createCimdFetch({
        fetchImpl,
        resolveAddresses: publicResolver,
      });
      const response = await transport("https://client.example/client.json?version=1", {
        method: "GET",
        headers: { "if-none-match": '"abc"' },
      });
      expect(response.status).toBe(status);
      expect(response.headers.get("location")).toBe("https://evil.example/next");
      expect(calls).toHaveLength(1);
      expect(calls[0].url).toBe("https://client.example/client.json?version=1");
      expect(calls[0].redirect).toBe("manual");
      expect(calls[0].headers.get("if-none-match")).toBe('"abc"');
    },
  );

  it("passes a 304 Not Modified through unchanged", async () => {
    const { calls, fetchImpl } = capturingFetch(304, { etag: '"abc"' });
    const transport = createCimdFetch({
      fetchImpl,
      resolveAddresses: publicResolver,
    });
    const response = await transport("https://client.example/client.json", {
      headers: { "if-none-match": '"abc"' },
    });
    expect(response.status).toBe(304);
    expect(response.headers.get("etag")).toBe('"abc"');
    expect(calls).toHaveLength(1);
  });

  it("forwards an aborted signal", async () => {
    const controller = new AbortController();
    controller.abort();
    const { calls, fetchImpl } = capturingFetch(200, {
      "content-type": "application/json",
    });
    const transport = createCimdFetch({
      fetchImpl,
      resolveAddresses: publicResolver,
    });
    await transport("https://client.example/client.json", {
      signal: controller.signal,
    });
    expect(calls[0].signal.aborted).toBe(true);
  });

  it("does not pin the validated IP — fetchImpl receives the original URL and may connect anywhere (DNS rebinding gap)", async () => {
    const publicResolver = async () => ["93.184.216.34"]; // validates example.com's DNS
    const { calls, fetchImpl } = capturingFetch(200, {
      "content-type": "application/json",
    });
    const transport = createCimdFetch({
      fetchImpl,
      resolveAddresses: publicResolver,
    });
    // The transport validated example.com's DNS, but passes the request URL
    // (private.example) straight to fetchImpl without binding to the
    // validated IP. fetchImpl can connect to any address.
    const response = await transport("https://private.example/client.json", {
      method: "GET",
    });
    expect(response.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://private.example/client.json");
    // The transport did not refuse or re-validate based on fetchImpl's target.
    expect(calls[0].redirect).toBe("manual");
  });
});
