# Android & iOS Apps

**The self-hosted Docker server with the web app (PWA) is the main way to play Treat Time.** It works on every device, updates itself, and needs no app store: see the [Quick start](../README.md#quick-start) and [Add to Home Screen](reverse-proxy.md#add-to-home-screen).

The standalone apps are an optional extra for devices that should play without any server, for example while traveling. They contain the same game and are attached to each [GitHub Release](https://github.com/pat-e/treat-time/releases):

| File | For |
| --- | --- |
| `treat-time-<version>-android.apk` | Android phones and tablets |
| `treat-time-<version>-ios-unsigned.ipa` | iPhone and iPad, **only after signing it yourself** (see below) |
| `SHA256SUMS.txt` | Checksums of both files |

## Playing offline

The apps need no server, no account, and no internet connection. Players, savegames, and *Reset My Progress* work as usual, and everything is stored inside the app.

Uninstalling the app deletes its savegames, and the system may clear app data when storage runs out. Connect a home server to keep a copy.

## Home Server Sync (optional)

1. Open **Settings → Home Server Sync** in the app.
2. Enter the address of your Treat Time server, such as `https://treats.example.com` or `http://192.168.1.50:8080`.
3. Tap **Test & Connect**.

All players of the device are uploaded. If a name already exists on the server, both games are combined: best scores, stars, and unlocked levels are kept, and the cat on the server wins.

- **Server not reachable?** Just keep playing. Everything, including new players and resets, is sent once the server answers again.
- **Disconnect Server (Stay Offline)** unlinks the device. Nothing is deleted, neither on the device nor on the server.
- **Server version.** The server has to be at least as new as the apps. Update it first with `docker compose pull && docker compose up -d`.
- **Plain `http://`** works on Android for every address. iOS allows it only for IP addresses, `.local` names, and names without a dot. Use HTTPS for everything else.
- iOS asks once for access to your **local network**. Without it, the app cannot find a server at home.

## Install on Android

1. Download `treat-time-<version>-android.apk` on the device.
2. Open the file. Android asks once to allow installs from your browser or file manager.
3. Tap **Install**. Google Play Protect may warn about an unknown developer.

To update, install the newer APK over the old one. If Android reports a conflict with an existing package, the release was signed with a different key ([see below](#android-signing-key)). Connect a home server first, then uninstall the old app and install the new one.

The app has the same protection against accidental Back swipes as the [web app](reverse-proxy.md#android-chrome--edge--firefox--samsung-internet): **Settings → Edge-swipe safety margin** (on by default on Android), and Back is ignored during a puzzle. On Android 10 and newer, it also asks the system to leave swipes at the middle of both edges to the game.

## Install on iPhone & iPad

> [!WARNING]
> **The `.ipa` is not signed, and iOS refuses to install it as it is.** Apple only allows apps that are signed with an Apple account. For most people the [web app](reverse-proxy.md#iphone--ipad-safari) is the better choice: it is free, never expires, and also plays offline when served over HTTPS.
>
> To use the `.ipa` anyway, you need one of these:
>
> - **AltStore, SideStore, or Sideloadly** with a free Apple ID. The signature **expires after 7 days** and has to be refreshed before that, and only 3 such apps can be installed at a time.
> - **TrollStore or a jailbreak**, on the few iOS versions that support them. No refresh is needed.
> - **A paid Apple Developer account**, to sign the `.ipa` or to build the app in Xcode. The signature is valid for up to one year.

An expired app does not open, but its savegames stay. Refresh it instead of deleting it.

## Build and sign in Xcode

You need a Mac (any Apple silicon Mac, such as a Mac mini M4, is fine) with Xcode, Node.js 20.19 or newer, and CocoaPods (`brew install cocoapods`).

```sh
cd src
npm ci
npm run mobile:prepare:ios -- --version 1.2.3
npx cap open ios
```

In Xcode:

1. Select the **App** target, then **Signing & Capabilities**.
2. Turn on **Automatically manage signing** and choose your team.
3. If Apple reports that the bundle identifier is not available, change `io.github.pate.treattime` to one of your own.
4. Connect your device and press **Run**, or use **Product → Archive** for TestFlight and ad hoc distribution.

Running `mobile:prepare:ios` again updates the game and keeps your Xcode settings. Add `--clean` to start from scratch.

## Build the APK

You need JDK 17 and the Android SDK with platform 34 (`ANDROID_HOME` has to be set):

```sh
cd src
npm ci
npm run mobile:prepare:android -- --version 1.2.3
cd android
./gradlew assembleDebug   # app/build/outputs/apk/debug/app-debug.apk
```

## Releases

Android and iOS builds are decoupled into two independent workflows so GitHub's macOS runner queues never hold back an Android release:

- [android-release.yml](../.github/workflows/android-release.yml) — runs tests, builds & signs `treat-time-<version>-android.apk`, and publishes it immediately to the GitHub Release.
- [ios-release.yml](../.github/workflows/ios-release.yml) — builds `treat-time-<version>-ios-unsigned.ipa` on macOS and attaches it to the same release (updating `SHA256SUMS.txt`) whenever it finishes.

Pushing a tag such as `v1.2.3` triggers both workflows automatically. You can also run either workflow by hand under **Actions**: leave `tag` empty for a dry-run test artifact, or enter an existing tag (such as `v1.0.0`) to build and attach its file to that release.

### Android signing key

Android installs an update only if it is signed with the same key as the installed app. Create one key and keep a backup, because it cannot be replaced:

```sh
keytool -genkeypair -keystore treat-time.jks -alias treat-time \
  -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Treat Time"
base64 < treat-time.jks | tr -d '\n' > treat-time.jks.base64
```

Then add these secrets under **Settings → Secrets and variables → Actions**, and delete the `.base64` file:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Contents of `treat-time.jks.base64` |
| `ANDROID_KEYSTORE_PASSWORD` | Password of the keystore |
| `ANDROID_KEY_ALIAS` | `treat-time` |
| `ANDROID_KEY_PASSWORD` | Password of the key, the same as above unless you chose another one |

Without these secrets, every release is signed with a new temporary key. The APK installs fine, but it cannot update an earlier one.
