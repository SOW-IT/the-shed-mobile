import { beforeEach, describe, expect, test, vi } from "vitest";
import { UploadFailedError, uploadLocalFileToUrl } from "./uploadLocalFile";

const mocks = vi.hoisted(() => ({
  upload: vi.fn<(url: string, options: unknown) => Promise<{ status: number; body: string }>>(),
  exists: true,
}));

vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));

vi.mock("expo-file-system", () => ({
  File: class {
    constructor(readonly uri: string) {}
    get exists() {
      return mocks.exists;
    }
    upload(url: string, options: unknown) {
      return mocks.upload(url, options);
    }
  },
}));

beforeEach(() => {
  mocks.upload.mockReset();
  mocks.exists = true;
});

describe("uploadLocalFileToUrl on a phone", () => {
  test("uploads in a foreground session, which doesn't crash iOS the way the background one does", async () => {
    mocks.upload.mockResolvedValue({ status: 200, body: '{"storageId":"kg2abc"}' });
    const storageId = await uploadLocalFileToUrl("https://upload.example/u", {
      uri: "file:///receipt.jpg",
      mimeType: "image/jpeg",
    });
    expect(storageId).toBe("kg2abc");
    expect(mocks.upload).toHaveBeenCalledWith("https://upload.example/u", {
      httpMethod: "POST",
      mimeType: "image/jpeg",
      headers: { "Content-Type": "image/jpeg" },
      sessionType: "foreground",
    });
  });

  test("takes the type from the file name when the picker gives none", async () => {
    mocks.upload.mockResolvedValue({ status: 200, body: '{"storageId":"kg2pdf"}' });
    await uploadLocalFileToUrl("https://upload.example/u", { uri: "file:///receipt.PDF" });
    expect(mocks.upload).toHaveBeenCalledWith(
      "https://upload.example/u",
      expect.objectContaining({ mimeType: "application/pdf" })
    );
  });

  test.each([
    ["a server error", { status: 500, body: "" }],
    ["a body that isn't JSON", { status: 200, body: "<html>" }],
    ["no storage ID", { status: 200, body: "{}" }],
  ])("fails as an upload failure on %s", async (_name, result) => {
    mocks.upload.mockResolvedValue(result);
    await expect(
      uploadLocalFileToUrl("https://upload.example/u", { uri: "file:///r.jpg" })
    ).rejects.toBeInstanceOf(UploadFailedError);
  });

  test("says the file couldn't be read when it is gone", async () => {
    mocks.exists = false;
    await expect(
      uploadLocalFileToUrl("https://upload.example/u", { uri: "file:///gone.jpg" })
    ).rejects.toThrow("That file could not be read. Try picking it again.");
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
