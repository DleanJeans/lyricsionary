const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The web version keeps AsyncStorage in IndexedDB (src/services/webAsyncStorage.ts): localStorage
// holds only about 5 MB, less than a library of songs
const webAsyncStorage = path.resolve(__dirname, 'src/services/webAsyncStorage.ts');
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === '@react-native-async-storage/async-storage') {
    return { type: 'sourceFile', filePath: webAsyncStorage };
  }
  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
