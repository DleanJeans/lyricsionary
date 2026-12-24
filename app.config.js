const fs = require('node:fs');
const path = require('node:path');
const { expo } = require('./app.json');

const isDevelopment = process.env.APP_VARIANT === 'development';

// The iPhone's Google sign-in config, downloaded from Firebase (docs/ios-build.md). It only counts with an iOS
// client in it: without the URL scheme made from that, iOS closes the app on Sign in
const iosGoogleFile = './GoogleService-Info.plist';
const iosGooglePath = path.join(__dirname, iosGoogleFile);
const iosGoogleSignIn =
  !isDevelopment && fs.existsSync(iosGooglePath) && fs.readFileSync(iosGooglePath, 'utf8').includes('REVERSED_CLIENT_ID');

// App Store Connect takes each build number once, so a TestFlight build is numbered by its UTC time
const iosBuildNumber = () => {
  const [day, time] = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').split('T');
  return `${day}.${Number(time)}`;
};

module.exports = {
  ...expo,
  name: isDevelopment ? 'Lyricsionary Dev' : expo.name,
  // Only the dev build gets expo-dev-client's exp+lyricsionary scheme (used by the Metro QR code),
  // so scanning it opens the dev build without asking which app to use
  scheme: isDevelopment ? `${expo.scheme}-dev` : expo.scheme,
  plugins: expo.plugins.map((plugin) =>
    Array.isArray(plugin) && plugin[0] === 'expo-dev-client'
      ? [plugin[0], { ...plugin[1], addGeneratedScheme: isDevelopment }]
      : plugin,
  ),
  ios: {
    ...expo.ios,
    bundleIdentifier: isDevelopment ? `${expo.ios.bundleIdentifier}.dev` : expo.ios.bundleIdentifier,
    ...(iosGoogleSignIn ? { googleServicesFile: iosGoogleFile } : {}),
    ...(process.env.EAS_BUILD_PROFILE === 'testflight' ? { buildNumber: iosBuildNumber() } : {}),
  },
  // Read by src/services/cloudAuth.ts
  ...(iosGoogleSignIn ? { extra: { ...expo.extra, iosGoogleSignIn: true } } : {}),
  android: {
    ...expo.android,
    // Firebase config (FCM for Expo push) only matches the prod/preview package
    ...(isDevelopment ? {} : { googleServicesFile: './google-services.json' }),
    package: isDevelopment ? `${expo.android.package}.dev` : expo.android.package,
  },
};
