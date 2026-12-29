<div align="center">

<img src="assets/splash.png" alt="Hisab logo" width="88" />

# Hisab

**Privacy-first, 100% offline Android expense tracker for bKash, Nagad, Rocket, Bangladesh Banks, and Cash.**

Turn wallet and bank SMS/notifications into a clean breakdown of total balance, money in, money out, and where your money actually went — with **zero internet permission**.

[![Version](https://img.shields.io/badge/version-1.4.0-0E1320?style=flat-square)](https://github.com/syedmahi-dev/hisab/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Android%207.0%2B-3DDC84?style=flat-square)](https://github.com/syedmahi-dev/hisab/releases/latest)
[![Offline](https://img.shields.io/badge/INTERNET%20permission-none-FF5FA2?style=flat-square)](#privacy--security)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?style=flat-square)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=flat-square)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square)](https://www.typescriptlang.org)

[Download APK](https://github.com/syedmahi-dev/hisab/releases/latest) · [Features](#features) · [Build from Source](#build-from-source) · [Architecture](#architecture)

</div>

---

## Why Hisab?

Bangladesh's mobile financial services (bKash, Nagad, Rocket) split your spending across SMS receipts and in-app notifications. Hisab unifies them locally on your phone into one calm, fast, glassmorphic ledger — with **no accounts, no cloud sync, no analytics, no ads, and no network access**.

---

## Features

- **Automatic Wallet Sync (Offline)**
  - Reads **bKash** (`bKash`, `16247`), **Nagad** (`NAGAD`, `16167`), **Rocket** (`Rocket`, `16216`), and **Bangladesh Banks** (**AB Bank**, **IBBL**, **BRAC Bank**, **City Bank**, **EBL**, **DBBL**, **Pubali**, **Sonali**, **MTB**, **UCB**, **Prime Bank**, **SCB**, **HSBC**, **SEBL**, **Bank Asia**, **Dhaka Bank**, **Trust Bank**, **IFIC**, **Jamuna**, **EXIM**, **Mercantile**, **One Bank**, **NRBC**, **Agrani**, **Janata**, **Rupali**) SMS locally via a minimal Kotlin Expo module.
  - Optional **`NotificationListenerService`** captures push notifications from **bKash**, **Nagad**, **Rocket**, and major Bangladesh bank apps (**AB Direct**, **CellFin**, **Astha**, **Citytouch**, **Skybanking**, **NexusPay**, **MTB Smart**, **UNet**, **MyPrime**).
  - Supports `Tk`, `BDT`, and `৳` amounts, `Avl Bal`, POS purchases, ATM withdrawals, NPSB/BEFTN/RTGS fund transfers, and salary credits while skipping OTPs, offers, failed payments, and bKash `"is being reserved"` holds.
- **Exact Money Math**
  - All values are stored and aggregated in integer **paisa** (1 BDT = 100 paisa) — zero floating-point rounding drift.
  - Tracks manual cash entries funded from a Cash Out under their real spending category (e.g. `Food & dining`) and subtracts them from the `Cash out` bucket (`untracked`) so totals stay exact.
- **Full Spending Classification & Context**
  - 14 curated outgoing categories: *Food & dining*, *Groceries*, *Rent & housing*, *Utilities & bills*, *Hosting & tech*, *Mobile & internet*, *Transport*, *Shopping*, *Health*, *Education*, *Entertainment*, *Family & friends*, *Loan & finance*, *Cash out*, and *Shops & services* — plus **custom categories** with icon selection.
  - Automatically extracts meaningful `Ref:` text from SMS as transaction context.
  - Tap **Category** on any entry to set a friendly name (for phone numbers/merchants), a context note (e.g. `VPS provider`, `Train ticket`), and a category — optionally **remembered** for all past and future matching transactions.
- **On-Device Learning Classifier**
  - Zero-dependency pure TypeScript Multinomial Naive Bayes model using word tokens and character 3–4-grams (English, Banglish, and Bangla Unicode).
  - Trains in **< 3 ms** on-device with no background services and virtually zero battery/CPU usage.
  - Automatically learns from your saved rules, labels, and custom categories.
- **Adaptive Phone & Tablet UI + Fluid Animations**
  - Fluid spring press feedback, damped sheet entrances, smooth `LayoutAnimation` expansion/filtering transitions, and gentle tab fade-ins.
  - Works seamlessly across narrow phones, tall phones, tablets, and both portrait & landscape orientations.
  - Supports light and dark system themes with hardware-accelerated frosted glass blur (`expo-blur` on Android 12+, clean translucent fallback on older devices).
  - Color discipline: **pink** is bKash, **orange** is Nagad, **violet** is Rocket, and everything else stays neutral.
  - Includes **Home** (tap-to-hide total balance, tappable wallet & per-bank cards, **In · Out · Net** summary with optional **monthly budget bar**, monthly cashflow chart, top 3 spending categories), **Money in**, **Money out** (*Categories* / *Stores & people* / *By day*), **live search**, **pull-to-refresh**, **exclude from totals** toggle, **4-digit PIN lock**, **English / বাংলা** toggle, **Pitch-Black OLED Dark / Light / System** theme switch, **offline JSON backup/restore & CSV export**, **saved rules & custom category manager**, manual entry with **Paste SMS**, and **Messages to check**.

---

## Privacy & Security

Release builds (`HISAB_RELEASE=1`) explicitly block network and storage permissions in [`app.config.js`](app.config.js) using `tools:node="remove"`:

- `android.permission.INTERNET` — **removed**
- `android.permission.ACCESS_NETWORK_STATE` — **removed**
- `android.permission.ACCESS_WIFI_STATE` — **removed**
- `android.permission.SYSTEM_ALERT_WINDOW` — **removed**
- `android.permission.READ_EXTERNAL_STORAGE` — **removed**
- `android.permission.WRITE_EXTERNAL_STORAGE` — **removed**

Final merged permissions verified with `aapt dump permissions Hisab.apk`:

```text
uses-permission: name='android.permission.READ_SMS'
uses-permission: name='android.permission.VIBRATE'
uses-permission: name='com.hisab.money.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
```

All SMS, notifications, rules, categories, and manual entries are stored solely in your device's private SQLite database (`hisab.db`) with `allowBackup: false`.

---

## Install on Android

1. Download **`Hisab.apk`** from the [latest GitHub Release](https://github.com/syedmahi-dev/hisab/releases/latest).
2. Install it on your Android device (Android 7.0+ / API 24+).
3. **If Android restricts SMS access** on sideloaded APKs:
   - Open **App Info → Hisab → three dots (top right) → Allow restricted settings**.
   - Then go to **Permissions → SMS → Allow**.
   - On **Xiaomi / Redmi / Poco** phones, also enable **Service SMS** under *Other permissions*.
4. *(Optional)* Enable **Notification access** from the Home banner to capture in-app bKash / Nagad / Rocket push notifications.

---

## Build from Source

### Prerequisites

- **Node.js** 20+ (tested on v26)
- **JDK 17**
- **Android SDK** (`platform-tools`, `platforms;android-36`, `platforms;android-37.0`, `build-tools;37.0.0`, `ndk;27.1.12297006`, `cmake;3.30.5`) with `ANDROID_HOME` configured

### Setup & Verification

```bash
npm install
npm test          # Runs parser & on-device classifier unit tests
npm run types     # Runs TypeScript type checking (tsc --noEmit)
```

### Build Release APK & Install via ADB

```bash
npm run phone
```

This sets `HISAB_RELEASE=1`, runs `npx expo prebuild --platform android --clean`, compiles `assembleRelease` for `armeabi-v7a` and `arm64-v8a`, saves `Hisab.apk`, and installs it onto the connected ADB device.

> **Windows Note:** `app.config.js` includes a Windows-only Expo config plugin that sets `-DCMAKE_OBJECT_PATH_MAX=230` so Ninja stays under Windows' path length limit after `expo prebuild --clean`.

---

## Architecture

```text
hisab/
├── App.tsx                       # Root navigation, sheets, TopScrim, system UI sync
├── app.config.js                 # Expo config, blocked release permissions, Windows CMake plugin
├── modules/
│   └── sms-reader/               # Minimal local Android native module (Kotlin)
│       └── android/src/main/java/expo/modules/smsreader/
│           ├── SmsReaderModule.kt           # Read-only SMS query & ContentObserver
│           └── WalletNotificationListener.kt # Offline NotificationListenerService queue
├── src/
│   ├── parser.ts                 # Pure-TS MFS SMS/notification parser & rule engine
│   ├── classifier.ts             # Offline word + char n-gram Naive Bayes classifier
│   ├── db.ts                     # SQLite schema & queries (messages, manual, rules, overrides, categories)
│   ├── useHisab.ts               # State sync hook (SMS, notifications, classifier retraining)
│   ├── icons.tsx                 # SVG icons, curated categories, regex + ML resolver
│   ├── lists.tsx                 # Day, name, and category grouping with cash-out allocation
│   ├── chart.tsx                 # Interactive daily/monthly stacked bar chart
│   ├── ui.tsx                    # Responsive layout hook, glassmorphism components, TopScrim, Sheet
│   ├── theme.ts                  # Light & dark palettes
│   ├── format.ts                 # Asia/Dhaka time & South Asian currency formatting
│   ├── developer.ts              # Contact details shown in the Contact sheet
│   ├── screens/
│   │   ├── Home.tsx              # Balance, wallet cards, chart, Top spending, daily list
│   │   ├── MoneyList.tsx         # Money in / Money out with Categories, Stores & people, By day
│   │   └── Start.tsx             # Welcome, Blocked, Reading, NoMessages, EmptyMonth
│   └── sheets/
│       ├── AddEntry.tsx          # Manual entry & Paste SMS
│       ├── Classify.tsx          # Rename, context note, category picker, custom categories, rules
│       ├── EntryDetails.tsx      # Full receipt view, TrxID copy, raw SMS/notification, edit/delete
│       ├── Months.tsx            # Month switcher with totals
│       ├── CheckMessages.tsx     # Unrecognized receipts awaiting manual choice
│       └── Contact.tsx           # Developer contact card
├── scripts/
│   ├── icons.mjs                 # Procedural PNG icon & splash generator
│   └── phone.mjs                 # Release APK builder & ADB installer
└── tests/
    ├── parser.test.mjs           # SMS, notification, refund, dedup, rule, and Ref tests
    └── classifier.test.mjs       # Unseen merchant, Banglish, null-safety, and learning tests
```

---

## Brand & Design System

Hisab uses a strict **one-color-one-wallet** rule across charts, glows, tiles, and badges so every taka is immediately traceable at a glance. Everything else stays neutral slate.

| Source | Mark | Light Mode | Dark Mode | Role |
| :--- | :---: | :---: | :---: | :--- |
| **bKash** | ● Circle | `#E8317F` | `#FF5FA2` | Telecom SMS & push receipts |
| **Nagad** | ■ Rounded square | `#E57200` | `#FFA24D` | Telecom SMS & push receipts |
| **Rocket** | ◆ Diamond | `#7A5AF8` | `#9B82FF` | Telecom SMS & push receipts |
| **Bank** | ⬡ Hexagon | `#5E6B80` | `#B0BACB` | 26+ BD banks & banking apps |
| **Cash** | ○ Ring | `#7C8598` | `#98A1B3` | Manual cash entries |

- **Logo mark:** Three overlapping rounded pills in Nagad orange (`#FFA24D`), bKash pink (`#FF4F93`), and Rocket violet (`#7C5CFF`) on `#0C0F18` — representing unified local balances.
- **Typography:** [`Geist`](https://vercel.com/font) (`400`, `500`) with tabular numerals for amounts and [`Anek Bangla`](https://fonts.google.com/specimen/Anek+Bangla) (`500`) for crisp `৳` currency glyphs.
- **Surfaces:** Hardware-accelerated frosted glass (`expo-blur` `RenderEffect` on Android 12+) layered over wallet-weighted ambient radial lights, with a translucent fallback on older devices.

---

## Testing

```bash
npm test
```

Covers bKash, Nagad, and Rocket SMS parsing, bKash reservation-hold filtering, confirmed recharge SMS without `TrxID`, push notification parsing, refunds/reversals, duplicate detection, `Ref` context extraction, remembered rules vs. per-entry overrides, Banglish/English merchant classification, bare-phone safety, and on-device learning for custom categories.

---

## Good to Know

- **Historical in-app payments:** Android does not store past push notifications. Existing in-app transactions without a telecom SMS can be added via **`+`** (or **Paste SMS**).
- **App uninstall:** Deleting Hisab clears its local SQLite database (`allowBackup: false`). On reinstall, remaining telecom SMS are re-read, while manual entries and custom rules are lost.
- **Spoofed senders:** SMS sender names can be spoofed at the carrier level. Always verify suspicious entries inside your official wallet app.
- **iOS:** UI and SQLite work on iOS, though automatic SMS reading is unavailable due to platform restrictions (manual entry and **Paste SMS** remain available).

---

## Author

<div align="center">

**Syed Mahi** · Creator of Hisab

[![Website](https://img.shields.io/badge/syedmahi.me-0C0F18?style=flat-square&logo=safari&logoColor=FFFFFF)](https://syedmahi.me)
[![Email](https://img.shields.io/badge/info%40syedmahi.me-FF5FA2?style=flat-square&logo=gmail&logoColor=FFFFFF)](mailto:info@syedmahi.me)
[![GitHub](https://img.shields.io/badge/%40syedmahi--dev-181717?style=flat-square&logo=github&logoColor=FFFFFF)](https://github.com/syedmahi-dev)

<br />

<sub>Built by <strong>Syed Mahi</strong> · 100% offline, zero tracking, zero ads.</sub>

</div>
