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

## First signed build (paid account)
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

## Free version, with a free Apple account
`pnpm iphone` builds the app on a Mac with Xcode and installs it on a plugged-in iPhone. It's a Release build with its code
inside, so it opens without the Mac. Apple stops it opening 7 days after each install; running the command again brings it
back with its data, as long as the app isn't deleted first. It makes the `ios` folder and installs CocoaPods again only
when dependencies, app config, plugins, modules, patches or assets changed; `pnpm iphone --clean` forces it.

scripts/installIphone.js then calls Apple's own tools (`xcodebuild`, `devicectl`). `expo run:ios` can't be used with Xcode 27
until SDK 56: it looks for the Simulator app, which Xcode 27 no longer has, even for a real iPhone.

It's the `free` variant in app.config.js:
- No push entitlement, which free accounts can't sign (plugins/withoutPush.js). The review reminder and word quiz are
  scheduled on the phone, so they don't need it. Only the push token row in Settings does.
- Its own bundle ID, `com.dleanjeans.lyricsionary.free`. Apple won't move an ID from a free account to a paid one, so the
  free version must never use the main one. A paid build later is a separate app: move the data with Settings > Data.
- Works with Xcode 27 (plugins/withXcode27.js). Expo only does so by itself from SDK 58, and an app from before that closes
  as it opens. The paid profiles don't have this fix, so they need Xcode 26, or SDK 58.

First time:
1. Install Xcode from the App Store (27, or 26.2 or later on macOS 26), open it once and let it add iOS. Also needed: Node
   20.19 or later, pnpm and CocoaPods (`brew install node cocoapods`, `npm install -g pnpm`).
2. In Xcode > Settings > Accounts, add your Apple Account, then Manage Certificates > + > Apple Development.
3. Plug in the iPhone and tap Trust. Turn on Settings > Privacy & Security > Developer Mode, which restarts it.
4. In the repo: `git pull`, then `pnpm iphone`. If the Mac asks for its password for `codesign`, choose Always Allow.
5. On the iPhone, in Settings > General > VPN & Device Management, trust your Apple Account. Then open the app.

After that, step 4 every 7 days. When it stops, it says what to do next, and the whole build log is in
`.expo/xcodebuild.log`. It signs with the team of your Apple Development certificate, or else of the account in Xcode. If signing
still fails, open `ios/Lyricsionary.xcworkspace`, pick your Personal Team under
Signing & Capabilities, and set Product > Scheme > Edit Scheme > Run to Release before pressing Run.

Google sign-in, sync and Drive come from `GoogleService-Info-free.plist`, the Firebase iOS app with the `.free` bundle ID.

## Updates over the air
A push to main publishes updates for Android and for the free iPhone version (the "iPhone OTA Update" job in
.github/workflows/eas.yml), so Updates in the sidebar works on both. An update can't bring native changes (a new native
library, plugins, icons) or make the 7 days longer: run `pnpm iphone` for those. A paid build would get the free version's
updates too, so it needs its own channel first.

## Different on iPhone
- There's no Back button, so a swipe right from the left edge does what Android's Back does (components/SwipeBack, LYR-536).
  The page doesn't slide with the finger.
- The tab bar floats over the screens, in Liquid Glass on iOS 26 or later. An app built before `expo-glass-effect` was added
  shows the same bar solid until it's built again (`pnpm iphone`).
- Full page screenshots (LYR-628, `modules/full-page-screenshot`): take a screenshot, tap its preview, then Full Page. iOS gets
  the page that takes up most of the screen as one PDF page, without the fixed header and bars, up to 14,400 points (about 20
  screens) around the place shown. A long list that fills a screen is a `HidingList`, `GlassList` or `PageList`, which draw the
  rows they left out while it's made (`src/services/fullPage.ts`). An app built before this only offers the screen, until it's
  built again.
- Now Playing (reading the song from Spotify's notification): not possible on iOS, so its button and notification don't show.
- The one-word quiz notification: its buttons answer in the background only on Android. With the app closed, an answer may
  wait until the app is opened.
- Toasts and the low-volume warning don't show. Spotify errors on Play this line show as an alert.
- The App Store (not TestFlight) wants a second sign-in choice beside Google, such as Sign in with Apple.
