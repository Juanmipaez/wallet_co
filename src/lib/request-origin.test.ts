import { describe, expect, it } from "vitest";

import { originFromHeaders } from "@/lib/request-origin";

const FALLBACK = "http://localhost:3000/auth/confirm?x=1";

describe("originFromHeaders", () => {
  it("prefers x-forwarded-host and x-forwarded-proto", () => {
    const headers = new Headers({
      host: "localhost:3000",
      "x-forwarded-host": "192.168.1.26:3000",
      "x-forwarded-proto": "http",
    });
    expect(originFromHeaders(headers, FALLBACK)).toBe("http://192.168.1.26:3000");
  });

  it("uses the first value when proxies append a list", () => {
    const headers = new Headers({
      "x-forwarded-host": "app.example.com, internal:8080",
      "x-forwarded-proto": "https, http",
    });
    expect(originFromHeaders(headers, FALLBACK)).toBe("https://app.example.com");
  });

  it("falls back to host and the fallback URL's protocol", () => {
    const headers = new Headers({ host: "192.168.1.26:3000" });
    expect(originFromHeaders(headers, FALLBACK)).toBe("http://192.168.1.26:3000");
  });

  it("falls back to the fallback URL's origin without host headers", () => {
    expect(originFromHeaders(new Headers(), FALLBACK)).toBe("http://localhost:3000");
  });
});
