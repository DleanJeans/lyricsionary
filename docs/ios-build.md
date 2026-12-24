# iPhone builds

No Mac is needed to compile: EAS builds on Expo's Macs, and the simulator check on GitHub's. The first signed build does need
someone at a terminal (any computer), because Apple's sign-in is typed there.

## Profiles (eas.json)
| Profile | Makes | Needs |
| --- | --- | --- |
| `ios-simulator` | An unsigned simulator app, to check that the app still builds for iOS | Nothing from Apple. Run "iOS test build" in the Actions tab |
| `preview` | An app for registered iPhones (up to 100 a year), installed from a link | Apple Developer Program, each iPhone registered first |
| `testflight` | The same app for TestFlight, numbered by its UTC build time | Apple Developer Program |

Both signed profiles use the `preview` update channel, like the preview APK.

## First signed build
1. Join the [Apple Developer Program](https://developer.apple.com/programs/).
2. Google sign-in: in the [Firebase console](https://console.firebase.google.com/) open the `lyricsionary` project, add an
   iOS app with the bundle ID `com.dleanjeans.lyricsionary`, download `GoogleService-Info.plist` and commit it beside
   `google-services.json`. app.config.js picks it up; until then the app builds, but without Google sign-in, sync and Drive.
   Add it before the first build: it's compiled in, so an update over the air can't bring it.
3. For `preview` only: `pnpm dlx eas-cli@latest device:create`, and open its link on the iPhone.
4. `pnpm dlx eas-cli@latest build --platform ios --profile testflight` (or `preview`), and sign in to Apple when it asks.
   EAS makes and keeps the certificates.
5. For `testflight` only: `pnpm dlx eas-cli@latest submit --platform ios`, then add yourself as an internal tester in App
   Store Connect. Apple asks about encryption for each build until that's answered in the app config.

## Updates over the air
A push to main only publishes updates for Android (`--platform android` in the shared workflow in DleanJeans/expo-workflows
and in scripts/ota.sh). Add iOS there once an iPhone has the app.

## Different on iPhone
- Now Playing (reading the song from Spotify's notification): not possible on iOS, so its button and notification don't show.
- The one-word quiz notification: its buttons answer in the background only on Android. With the app closed, an answer may
  wait until the app is opened.
- Toasts and the low-volume warning don't show. Spotify errors on Play this line show as an alert.
- The App Store (not TestFlight) wants a second sign-in choice beside Google, such as Sign in with Apple.
