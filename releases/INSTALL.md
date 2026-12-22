# SONARA — Cross-Platform Installation Guide

All four SONARA packages are ready in this `releases/` folder.

## 1. macOS (Apple Silicon / arm64)
- **Files:** `mac/SONARA.app` and `mac/SONARA-macOS-arm64.dmg`
- **Install:**
  - Open `SONARA-macOS-arm64.dmg` and drag **SONARA** into your **Applications** folder (or copy `mac/SONARA.app` directly to `/Applications`).
  - If macOS warns that the app is from an unidentified developer, right-click **SONARA.app** → **Open** → **Open**, or run:
    ```bash
    xattr -cr /Applications/SONARA.app
    ```
  - Launch **SONARA** from Applications or Spotlight.

## 2. Windows (x64 Portable)
- **File:** `windows/SONARA-Windows-x64.exe`
- **Install / Run:**
  - Double-click `SONARA-Windows-x64.exe` to run immediately — no installer required.
  - If Windows SmartScreen appears, click **More info** → **Run anyway**.

## 3. Android (APK)
- **File:** `android/SONARA-Android.apk`
- **Install:**
  - Transfer `SONARA-Android.apk` to your Android device (USB, AirDrop/LocalSend, Google Drive, etc.).
  - Tap the APK file in your Files app.
  - If prompted, allow **Install unknown apps** for your file manager or browser, then tap **Install**.

## 4. iOS (Unsigned IPA)
- **File:** `ios/SONARA-iOS-unsigned.ipa`
- **Install (Sideload):**
  - **AltStore:** Install AltServer on your Mac/PC, connect your iPhone/iPad, open AltStore on the device, go to **My Apps**, tap **+**, and select `SONARA-iOS-unsigned.ipa`.
  - **Sideloadly:** Open Sideloadly on your Mac/PC, connect your iPhone/iPad, drag `SONARA-iOS-unsigned.ipa` into Sideloadly, enter your Apple ID, and click **Start**.
  - On first launch, trust your Apple ID certificate under **Settings → General → VPN & Device Management**.
