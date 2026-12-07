import { File } from "expo-file-system";
import { Platform } from "react-native";
import { Id } from "../../convex/_generated/dataModel";

type LocalUploadSource = {
  uri: string;
  mimeType?: string | null;
};

/** The upload itself failed (not reading the file), so a caller can name the file that didn't go. */
export class UploadFailedError extends Error {
  constructor() {
    super("The upload didn't finish. Check your connection and try again.");
    this.name = "UploadFailedError";
  }
}

const mimeFromUri = (uri: string): string | null => {
  const path = uri.split("?")[0]?.toLowerCase() ?? "";
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
  if (path.endsWith(".webp")) return "image/webp";
  if (path.endsWith(".heic")) return "image/heic";
  if (path.endsWith(".pdf")) return "application/pdf";
  return null;
};

const resolveContentType = (
  mimeType: string | null | undefined,
  uri: string,
  blobType?: string | null
): string =>
  mimeType?.trim() || blobType?.trim() || mimeFromUri(uri) || "application/octet-stream";

export async function getLocalFileSizeBytes(uri: string): Promise<number> {
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    return blob.size;
  }
  const file = new File(uri);
  if (!file.exists) {
    throw new Error("That file could not be read. Try picking it again.");
  }
  return file.size;
}

export async function uploadLocalFileToUrl(
  uploadUrl: string,
  source: LocalUploadSource
): Promise<Id<"_storage">> {
  if (Platform.OS === "web") {
    const blob = await (await fetch(source.uri)).blob();
    const contentType = resolveContentType(source.mimeType, source.uri, blob.type);
    const response = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: blob,
    });
    if (!response.ok) throw new UploadFailedError();
    const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
    return storageId;
  }

  const file = new File(source.uri);
  if (!file.exists) {
    throw new Error("That file could not be read. Try picking it again.");
  }
  const contentType = resolveContentType(source.mimeType, source.uri);
  // A foreground session: in expo-file-system 58.0.15 on iOS, the first upload through the
  // default background session reads a main-thread-only registry from a module queue and the
  // app crashes (fixed in 58.0.16). Receipts and profile photos upload while the app is open.
  const result = await file.upload(uploadUrl, {
    httpMethod: "POST",
    mimeType: contentType,
    headers: { "Content-Type": contentType },
    sessionType: "foreground",
  });
  if (result.status < 200 || result.status >= 300) {
    throw new UploadFailedError();
  }
  let storageId: Id<"_storage"> | undefined;
  try {
    storageId = (JSON.parse(result.body) as { storageId?: Id<"_storage"> }).storageId;
  } catch {
    throw new UploadFailedError();
  }
  if (!storageId) throw new UploadFailedError();
  return storageId;
}
