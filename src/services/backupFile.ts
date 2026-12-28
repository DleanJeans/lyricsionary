import { requireOptionalNativeModule } from 'expo';
import { profileFolder } from './profiles/folder';

// expo-file-system comes with expo, but load it lazily so a build without its native module
// shows an error on these buttons instead of crashing the sidebar
function fileSystem(): typeof import('expo-file-system') {
  if (!requireOptionalNativeModule('FileSystem')) {
    throw new Error("This build can't save or open files. Use Copy and Paste instead.");
  }
  return require('expo-file-system');
}

// The pickers reject when the user backs out without choosing anything
const isPickerCancel = (e: unknown) => e instanceof Error && /cancel/i.test(e.message);

/** Asks for a folder and writes the backup there; returns false if the user cancelled */
export async function saveBackupFile(json: string, fileName: string, mimeType = 'application/json'): Promise<boolean> {
  const { Directory } = fileSystem();
  let folder: InstanceType<typeof Directory>;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (isPickerCancel(e)) return false;
    throw e;
  }
  folder.createFile(fileName, mimeType).write(json);
  return true;
}

/** Asks for a backup file and returns its text, or null if the user cancelled */
export async function pickBackupFile(): Promise<string | null> {
  const { File } = fileSystem();
  try {
    const picked = await File.pickFileAsync(undefined, 'application/json');
    const file = Array.isArray(picked) ? picked[0] : picked;
    return file ? await file.text() : null;
  } catch (e) {
    if (isPickerCancel(e)) return null;
    throw e;
  }
}

/** Keeps the data an import is about to replace, in case the wrong backup was picked */
export async function saveSafetyCopy(json: string): Promise<void> {
  const { File } = fileSystem();
  const file = new File(await profileFolder(), 'lyricsionary-before-import.json');
  if (file.exists) file.delete();
  file.create();
  file.write(json);
}
