import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/uploads/actions", () => ({ signImageUpload: vi.fn() }));

const { signImageUpload } = await import("@/lib/uploads/actions");
const { ImageUpload } = await import("./image-upload");

const mockSign = vi.mocked(signImageUpload);

function pick(file: File) {
  const input = screen.getByLabelText("Image") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

describe("ImageUpload", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects a wrong type before asking the server", async () => {
    render(<ImageUpload folder="products" />);
    pick(new File(["x"], "a.gif", { type: "image/gif" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("JPEG, PNG or WebP");
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("rejects an oversize file before asking the server", async () => {
    render(<ImageUpload folder="products" />);
    const big = new File(["x"], "big.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: 5 * 1024 * 1024 + 1 });
    pick(big);
    expect(await screen.findByRole("alert")).toHaveTextContent("5 MB");
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("uploads with the signed fields and reports the URL", async () => {
    mockSign.mockResolvedValue({
      ok: true,
      upload: { uploadUrl: "https://api.cloudinary.com/v1_1/demo/image/upload", fields: { api_key: "1", signature: "s" } },
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        secure_url: "https://res.cloudinary.com/demo/image/upload/v1/a.png",
        public_id: "acyncravers/products/u1/a",
        version: 1,
        signature: "r",
        width: 10,
        height: 10,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const onUploaded = vi.fn();
    render(<ImageUpload folder="products" onUploaded={onUploaded} />);
    pick(new File(["x"], "a.png", { type: "image/png" }));
    await waitFor(() => expect(onUploaded).toHaveBeenCalled());
    expect(onUploaded.mock.calls[0][0].url).toBe("https://res.cloudinary.com/demo/image/upload/v1/a.png");
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.get("signature")).toBe("s");
    expect(body.get("file")).toBeInstanceOf(File);
    vi.unstubAllGlobals();
  });

  it("shows the server's rejection", async () => {
    mockSign.mockResolvedValue({ ok: false, error: "Image uploads are not configured yet." });
    render(<ImageUpload folder="products" />);
    pick(new File(["x"], "a.png", { type: "image/png" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("not configured");
  });
});
