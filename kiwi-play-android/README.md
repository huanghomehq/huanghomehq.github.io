# Kiwi Play — Android app

A small full-screen Android app around the Kiwi Play site (https://huanghomehq.github.io/kiwi-play/).

- Loads the live site, so game updates still arrive over Wi-Fi; the site's offline copy keeps it working with no internet.
- Speaks through the tablet's own text-to-speech engine (`app/src/main/assets/tts-polyfill.js` bridges the web `speechSynthesis` API to Android `TextToSpeech`).
- Hides the system bars, keeps the screen on, blocks links outside Kiwi Play, and the Back button stays inside the app.

Built and signed by `.github/workflows/kiwi-play-apk.yml` with the repository secrets `KIWI_KEYSTORE` and `KIWI_KEYSTORE_PASSWORD`, then published at:
https://github.com/huanghomehq/huanghomehq.github.io/releases/download/kiwi-play-apk/kiwi-play.apk
