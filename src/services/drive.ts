import { multipartBody } from '../utils/books/driveBooks';

/** Google Drive's REST API (LYR-219), called with fetch and an access token: no native code, so old APKs can run it */

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export class DriveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface DriveFile {
  id: string;
  name: string;
  size?: string;
  modifiedTime?: string;
}

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  if (!response.ok) {
    let reason = '';
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      reason = body.error?.message ?? '';
    } catch {
      // No JSON body
    }
    throw new DriveError(reason || `Google Drive answered ${response.status}`, response.status);
  }
  return response;
}

/** Every file a query finds, page by page */
export async function listFiles(token: string, params: { q: string; spaces?: 'appDataFolder' | 'drive'; orderBy?: string }): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({
      q: params.q,
      spaces: params.spaces ?? 'drive',
      fields: 'nextPageToken, files(id, name, size, modifiedTime)',
      pageSize: '200',
      ...(params.orderBy ? { orderBy: params.orderBy } : {}),
      ...(pageToken ? { pageToken } : {}),
    });
    const page = (await (await call(token, `${API}/files?${query}`)).json()) as { files?: DriveFile[]; nextPageToken?: string };
    files.push(...(page.files ?? []));
    pageToken = page.nextPageToken ?? '';
  } while (pageToken);
  return files;
}

/** Every file in the app's hidden folder */
export const listAppFiles = (token: string) => listFiles(token, { q: 'trashed = false', spaces: 'appDataFolder' });

/** Saves text as a file in the app's hidden folder: a new file, or the given one replaced */
export async function saveAppFile(token: string, name: string, text: string, contentType: string, existingId?: string): Promise<DriveFile> {
  if (existingId) {
    const response = await call(token, `${UPLOAD}/files/${encodeURIComponent(existingId)}?uploadType=media&fields=id,name,size`, {
      method: 'PATCH',
      headers: { 'Content-Type': contentType },
      body: text,
    });
    return (await response.json()) as DriveFile;
  }
  const boundary = `lyricsionary${Date.now().toString(36)}`;
  const response = await call(token, `${UPLOAD}/files?uploadType=multipart&fields=id,name,size`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: multipartBody({ name, parents: ['appDataFolder'] }, text, contentType, boundary),
  });
  return (await response.json()) as DriveFile;
}

export async function readFileText(token: string, fileId: string): Promise<string> {
  return (await call(token, `${API}/files/${encodeURIComponent(fileId)}?alt=media`)).text();
}

export async function readFileBytes(token: string, fileId: string): Promise<Uint8Array> {
  return new Uint8Array(await (await call(token, `${API}/files/${encodeURIComponent(fileId)}?alt=media`)).arrayBuffer());
}

/** Whether a file of the user's Drive is still there: not deleted, and not in the trash */
export async function fileExists(token: string, fileId: string): Promise<boolean> {
  try {
    const file = (await (await call(token, `${API}/files/${encodeURIComponent(fileId)}?fields=trashed`)).json()) as { trashed?: boolean };
    return !file.trashed;
  } catch (e) {
    if (e instanceof DriveError && e.status === 404) return false;
    throw e;
  }
}

export async function deleteFile(token: string, fileId: string): Promise<void> {
  try {
    await call(token, `${API}/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
  } catch (e) {
    // Already gone
    if (!(e instanceof DriveError && e.status === 404)) throw e;
  }
}

/**
 * Uploads a new file into a folder of My Drive (LYR-484), telling how far it is, 0 to 1. A resumable upload sent in
 * one go, over XMLHttpRequest since fetch can't tell upload progress. A network failure rejects with a TypeError.
 */
export async function uploadToFolder(token: string, folderId: string, name: string, data: Uint8Array, onProgress?: (part: number) => void): Promise<DriveFile> {
  const start = await call(token, `${UPLOAD}/files?uploadType=resumable&fields=id,name,size`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/epub+zip' },
    body: JSON.stringify({ name, parents: [folderId], mimeType: 'application/epub+zip' }),
  });
  const session = start.headers.get('location');
  if (!session) throw new DriveError("Google Drive didn't start the upload", 500);
  return new Promise<DriveFile>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', session);
    request.setRequestHeader('Content-Type', 'application/epub+zip');
    request.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) return resolve(JSON.parse(request.responseText) as DriveFile);
      let reason = '';
      try {
        reason = (JSON.parse(request.responseText) as { error?: { message?: string } }).error?.message ?? '';
      } catch {
        // No JSON body
      }
      reject(new DriveError(reason || `Google Drive answered ${request.status}`, request.status));
    };
    request.onerror = request.ontimeout = () => reject(new TypeError('Network request failed'));
    request.send(data as unknown as XMLHttpRequestBodyInit);
  });
}

/** Moves a file to Drive's trash, where it can be restored for 30 days */
export async function trashFile(token: string, fileId: string): Promise<void> {
  try {
    await call(token, `${API}/files/${encodeURIComponent(fileId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    });
  } catch (e) {
    // Already gone
    if (!(e instanceof DriveError && e.status === 404)) throw e;
  }
}
