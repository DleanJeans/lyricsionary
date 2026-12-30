const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

// The Changelog screen's list, from this build's commits (LYR-644)
require('./scripts/changelog').writeChangelog();

const config = getDefaultConfig(__dirname);

// The web version keeps AsyncStorage in IndexedDB (src/services/webAsyncStorage.ts): localStorage
// holds only about 5 MB, less than a library of songs
const webAsyncStorage = path.resolve(__dirname, 'src/services/webAsyncStorage.ts');
// Profiles (LYR-602): on the phone the app's AsyncStorage is one that keeps to the open profile's keys. Only the
// two files in profiles/raw get the package itself. It goes by folder, since Metro remembers what a name means for a
// whole folder, whichever of its files asked first
const ASYNC_STORAGE = '@react-native-async-storage/async-storage';
const scopedAsyncStorage = path.resolve(__dirname, 'src/services/profiles/raw/scopedAsyncStorage.ts');
const defaultResolveRequest = config.resolver.resolveRequest;
// CEFRLex (CC BY-NC-SA 4.0, not for a paid app) is left out of a build with EXCLUDE_CEFRLEX=1: the app imports
// only src/features/cefrlex, which then resolves to its stub, so none of its code or lists is bundled
const noCefrlex = process.env.EXCLUDE_CEFRLEX === '1';
const cefrlexStub = path.resolve(__dirname, 'src/features/cefrlex/stub.tsx');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (noCefrlex && /(^|\/)features\/cefrlex(\/index)?$/.test(moduleName)) {
    return { type: 'sourceFile', filePath: cefrlexStub };
  }
  if (moduleName === ASYNC_STORAGE) {
    if (platform === 'web') return { type: 'sourceFile', filePath: webAsyncStorage };
    if (path.dirname(context.originModulePath) !== path.dirname(scopedAsyncStorage)) return { type: 'sourceFile', filePath: scopedAsyncStorage };
  }
  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
