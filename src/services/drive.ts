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
