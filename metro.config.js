const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The web version keeps AsyncStorage in IndexedDB (src/services/webAsyncStorage.ts): localStorage
// holds only about 5 MB, less than a library of songs
const webAsyncStorage = path.resolve(__dirname, 'src/services/webAsyncStorage.ts');
const defaultResolveRequest = config.resolver.resolveRequest;
// CEFRLex (CC BY-NC-SA 4.0, not for a paid app) is left out of a build with EXCLUDE_CEFRLEX=1: the app imports
// only src/features/cefrlex, which then resolves to its stub, so none of its code or lists is bundled
const noCefrlex = process.env.EXCLUDE_CEFRLEX === '1';
const cefrlexStub = path.resolve(__dirname, 'src/features/cefrlex/stub.tsx');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (noCefrlex && /(^|\/)features\/cefrlex(\/index)?$/.test(moduleName)) {
    return { type: 'sourceFile', filePath: cefrlexStub };
  }
  if (platform === 'web' && moduleName === '@react-native-async-storage/async-storage') {
    return { type: 'sourceFile', filePath: webAsyncStorage };
  }
  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
