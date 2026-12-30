import { asciiBytes, sha256 } from './sha256';

// The owner's Google account, as a SHA-256 so the public repository and web bundle don't carry the address
const OWNER = '06852edac0defb2713154e74cdd0710afdf826c7c15e399fb97c56f14aad6a34';

/** Whether this signed-in account is the app's owner's, who sees what only helps whoever runs the project (LYR-644) */
export function isOwner(email: string | null | undefined): boolean {
  if (!email) return false;
  return Array.from(sha256(asciiBytes(email.toLowerCase())), (b) => b.toString(16).padStart(2, '0')).join('') === OWNER;
}
