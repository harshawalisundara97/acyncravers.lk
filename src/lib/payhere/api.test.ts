import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { cancelPayhereSubscription } = await import("./api");

const config = { merchantId: "1", merchantSecret: "s", mode: "sandbox" as const, baseUrl: "https://sandbox.payhere.lk", appId: "app", appSecret: "sec" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.unstubAllGlobals());

describe("cancelPayhereSubscription", () => {
  it("gets a token with Basic app credentials, then cancels with a Bearer token", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ access_token: "tok" })).mockResolvedValueOnce(json({ status: 1, msg: "Successfully cancelled the subscription" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await cancelPayhereSubscription(config, "420075032251")).toEqual({ ok: true });
    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
    expect(tokenUrl).toBe("https://sandbox.payhere.lk/merchant/v1/oauth/token");
    expect(tokenInit.headers.Authorization).toBe(`Basic ${Buffer.from("app:sec").toString("base64")}`);
    expect(String(tokenInit.body)).toBe("grant_type=client_credentials");
    const [cancelUrl, cancelInit] = fetchMock.mock.calls[1];
    expect(cancelUrl).toBe("https://sandbox.payhere.lk/merchant/v1/subscription/cancel");
    expect(cancelInit.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(cancelInit.body)).toEqual({ subscription_id: 420075032251 });
  });

  it("treats already cancelled as done and other errors as failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ access_token: "t" })).mockResolvedValueOnce(json({ status: -1, msg: "Subscription is already cancelled." })));
    expect((await cancelPayhereSubscription(config, "1")).ok).toBe(true);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ access_token: "t" })).mockResolvedValueOnce(json({ status: -2, msg: "Authentication error" })));
    expect((await cancelPayhereSubscription(config, "1")).ok).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ error: "invalid" }, 401)));
    expect((await cancelPayhereSubscription(config, "1")).ok).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    expect((await cancelPayhereSubscription(config, "1")).ok).toBe(false);
  });

  it("needs app credentials", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await cancelPayhereSubscription({ ...config, appId: undefined }, "1")).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
