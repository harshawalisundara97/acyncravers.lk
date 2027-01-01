import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_IMAGE_BYTES } from "./limits";

vi.mock("server-only", () => ({}));
const { hasOversizedUpload } = await import("./stored-size");

const config = { cloudName: "demo", apiKey: "123", apiSecret: "abcd" };
const reply = (bytes: unknown, status = 200) => new Response(JSON.stringify({ bytes }), { status });
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("hasOversizedUpload (T-33)", () => {
  it("accepts a stored file of exactly 5 MB and refuses one byte more", async () => {
    fetchMock.mockResolvedValueOnce(reply(MAX_IMAGE_BYTES));
    expect(await hasOversizedUpload(config, "products", ["acyncravers/products/u1/a"])).toBe(false);
    fetchMock.mockResolvedValueOnce(reply(MAX_IMAGE_BYTES + 1));
    expect(await hasOversizedUpload(config, "products", ["acyncravers/products/u1/a"])).toBe(true);
  });

  it("refuses when any one of several files is too large", async () => {
    fetchMock.mockResolvedValueOnce(reply(10)).mockResolvedValueOnce(reply(MAX_IMAGE_BYTES * 2));
    expect(await hasOversizedUpload(config, "products", ["a", "b"])).toBe(true);
  });

  it("asks about the right asset, with the key and secret only in the header", async () => {
    fetchMock.mockImplementation(async () => reply(10));
    await hasOversizedUpload(config, "products", ["acyncravers/products/u1/a b"]);
    await hasOversizedUpload(config, "payment-slips", ["acyncravers/payment-slips/u1/s"]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://api.cloudinary.com/v1_1/demo/resources/image/upload/acyncravers/products/u1/a%20b",
      "https://api.cloudinary.com/v1_1/demo/resources/image/authenticated/acyncravers/payment-slips/u1/s",
    ]);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("authorization")).toBe(`Basic ${btoa("123:abcd")}`);
  });

  it.each([
    ["Cloudinary is unreachable", () => Promise.reject(new Error("down"))],
    ["the hourly limit is used up", async () => reply(undefined, 420)],
    ["the answer has no size", async () => reply(undefined)],
  ])("lets the save go on, and logs it, when %s", async (_name, answer) => {
    fetchMock.mockImplementation(answer);
    expect(await hasOversizedUpload(config, "products", ["a"])).toBe(false);
    expect(console.error).toHaveBeenCalledOnce();
  });

  it("asks nothing when there is no new upload", async () => {
    expect(await hasOversizedUpload(config, "products", [])).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
