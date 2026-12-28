import { openProfile } from './openProfile';
import { MAIN_PROFILE } from './types';

/**
 * The open profile's folder on the phone, or one in it (LYR-602). The first profile's files stay right in the app's
 * documents, where they always were; an added profile's are under profiles/<id>, which goes when it's removed.
 */
export async function profileFolder(name?: 'books' | 'uploads' | 'fonts', { create = true } = {}) {
  const { Directory, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const id = await openProfile();
  const path = [...(id === MAIN_PROFILE ? [] : ['profiles', id]), ...(name ? [name] : [])];
  const folder = new Directory(Paths.document, ...path);
  if (create && !folder.exists) folder.create({ intermediates: true });
  return folder;
}
