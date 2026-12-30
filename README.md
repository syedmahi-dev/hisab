<div align="center">

<img src="assets/splash.png" alt="Hisab logo" width="88" />

# Hisab

**Privacy-first, 100% offline Android expense tracker for bKash, Nagad, Rocket, Bangladesh Banks, and Cash.**

Turn wallet and bank SMS/notifications into a clean breakdown of remaining balance across accounts, money in, money out, and where your money actually went — with **zero internet permission**.

[![Version](https://img.shields.io/badge/version-1.5.5-0E1320?style=flat-square)](https://github.com/syedmahi-dev/hisab/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Android%207.0%2B-3DDC84?style=flat-square)](https://github.com/syedmahi-dev/hisab/releases/latest)
[![Offline](https://img.shields.io/badge/INTERNET%20permission-none-FF5FA2?style=flat-square)](#privacy--security)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?style=flat-square)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=flat-square)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square)](https://www.typescriptlang.org)

[Download APK](https://github.com/syedmahi-dev/hisab/releases/latest) · [Screenshots](#screenshots) · [Features](#features) · [Build from Source](#build-from-source) · [Architecture](#architecture) · [Releases](#releases)

</div>

---

## Screenshots

<table>
  <tr>
    <td align="center" width="25%"><img src="assets/screenshots/home-dark.png" alt="Home — OLED Dark" width="100%" /><br /><sub><b>Home · OLED Dark</b><br />Remaining balance & quick-classify</sub></td>
    <td align="center" width="25%"><img src="assets/screenshots/home-light.png" alt="Home — Light" width="100%" /><br /><sub><b>Home · Light</b><br />Cashflow chart & budget bar</sub></td>
    <td align="center" width="25%"><img src="assets/screenshots/money-out-dark.png" alt="Money out — Categories" width="100%" /><br /><sub><b>Money out</b><br />Categories & semantic totals</sub></td>
    <td align="center" width="25%"><img src="assets/screenshots/pabo-dibo-dark.png" alt="Pabo and Dibo sheet" width="100%" /><br /><sub><b>Pabo &amp; Dibo</b><br />Frosted sheet &amp; due dates</sub></td>
  </tr>
</table>

<sub><i>Captured directly from the Android release build using fictional Bangladeshi demo data — zero real personal data.</i></sub>

---

## Why Hisab?

Bangladesh's mobile financial services (bKash, Nagad, Rocket) split your spending across SMS receipts and in-app notifications. Hisab unifies them locally on your phone into one calm, fast, glassmorphic ledger — with **no accounts, no cloud sync, no analytics, no ads, and no network access**.

---

## Features

- **Automatic Wallet Sync (Offline)**
  - Reads **bKash** (`bKash`, `16247`), **Nagad** (`NAGAD`, `16167`), **Rocket** (`Rocket`, `16216`), and **Bangladesh Banks** (**AB Bank**, **IBBL**, **BRAC Bank**, **City Bank**, **EBL**, **DBBL**, **Pubali**, **Sonali**, **MTB**, **UCB**, **Prime Bank**, **SCB**, **HSBC**, **SEBL**, **Bank Asia**, **Dhaka Bank**, **Trust Bank**, **IFIC**, **Jamuna**, **EXIM**, **Mercantile**, **One Bank**, **NRBC**, **Agrani**, **Janata**, **Rupali**) SMS locally via a minimal Kotlin Expo module.
  - Optional **`NotificationListenerService`** captures push notifications from **bKash**, **Nagad**, **Rocket**, and major Bangladesh bank apps (**AB Direct**, **CellFin**, **Astha**, **Citytouch**, **Skybanking**, **NexusPay**, **MTB Smart**, **UNet**, **MyPrime**).
  - Supports `Tk`, `BDT`, `৳`, and Bangla (`০–৯`, `টাকা`) amounts, `Avl Bal`, `Available Amount`, `Current Balance`, `Curr Bal`, trailing `BDT`, POS purchases, ATM withdrawals, NPSB/BEFTN/RTGS fund transfers, and salary credits while skipping OTPs, promos/offers, group summaries, ongoing alerts, failed payments, and bKash `"is being reserved"` holds.
  - **SMS-first deduplication** merges nearby push notifications (10-minute window) into their authoritative SMS receipt when `TrxID` arrives, and rolls forward post-SMS notification/manual entries as `Est.` until the next balance-bearing SMS snaps back to exact `SMS`.
- **Exact Money Math**
  - All values are stored and aggregated in integer **paisa** (1 BDT = 100 paisa) — zero floating-point rounding drift.
  - Tracks manual cash entries funded from a Cash Out under their real spending category (e.g. `Food & dining`) and subtracts them from the `Cash out` bucket (`untracked`) so totals stay exact.
- **Full Spending Classification, Custom Type ML & Context**
  - 14 curated outgoing categories plus **custom categories** with icon selection and **inline rename**.
  - **Custom transaction type reclassification** (`From Type → To Type`) lets you correct entries (e.g., *Sent → Payment* or *Sent → Received*) with an on-device Naive Bayes type-transition learner alongside the spending category classifier.
  - Automatically extracts meaningful `Ref:` text from SMS as transaction context.
  - Tap **Category** on any entry to set a friendly name, context note, transaction type, and category — optionally **remembered** for all past and future matching transactions.
- **Expandable Dynamic Status Island & Pabo / Dibo Tracker**
  - Apple Dynamic Island-inspired top-edge capsule (`StatusIsland`) handles all status/event alerts (unlock/lock, fingerprint on/off, live SMS/notification arrivals with **View**, pull-to-refresh, manual entry saved/edited, SMS paste, Loans, Messages to check, Settings, TrxID copy, and inline **Undo**) plus **expandable** quick-classify, loan settlement match, and overdue reminder prompts.
  - Choose between **Top island** (expandable Dynamic Island) and **Bottom card** (`QuickClassifyToast`) in **Settings → Prompts & alerts**.
  - Built-in **Pabo / Dibo** (lent / borrowed) memory tracks partial repayments, due reminders, and 1-tap **auto-settlement** when a matching transfer returns.
- **On-Device Learning Classifier**
  - Zero-dependency pure TypeScript Multinomial Naive Bayes models using word tokens and character 3–4-grams (English, Banglish, and Bangla Unicode).
  - Trains in **< 3 ms** on-device with no background services and virtually zero battery/CPU usage.
  - Automatically learns from your saved rules, labels, type reclassifications, and custom categories.
- **Adaptive Phone & Tablet UI + Fluid 60fps Transitions**
  - Persistent mounted tabs with pure GPU cross-fade, sliding `TabBar` active pill, instant native-driver press feedback, and hardware-textured frosted `Sheet` open/close animations.
  - Unified **Remaining balance** card with discoverable eye privacy toggle, right-aligned tabular per-account amounts, and quiet `SMS · <time>` / `Est. · <time>` freshness indicators.
  - Semantic **green** Money In / **red** Money Out across totals, lists, and the interactive tap-to-pin/scrub daily chart with subtle haptic tick.
  - Pitch-Black OLED **Dark** (`#000000`) / Clean **Light** (`#F4F5F7`) / **System** themes, 1-tap sun/moon toggle, hardware-accelerated frosted glass blur (`expo-blur` on Android 12+, clean translucent fallback on older devices).
  - Includes **Home**, **Money in**, **Money out** (segmented *Categories* / *Stores & people* / *By day* + single filter strip), **Pabo & Dibo** sheet, **live search**, **pull-to-refresh**, **exclude from totals** toggle, **fingerprint / biometric calibration & 4-digit PIN app lock** (Apple-style swinging padlock unlock, privacy curtain, 5-try cooldown, and verified Change/Turn off), **English / বাংলা** toggle, **Prompts & alerts** position toggle (*Top island* / *Bottom card*), optional **monthly budget bar**, **offline JSON backup/restore & CSV export**, **saved rules & custom category manager**, clean **Settings** sheet (*About & developer* at bottom), manual entry with **Paste SMS**, and **Messages to check**.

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
uses-permission: name='android.permission.USE_FINGERPRINT'
uses-permission: name='android.permission.USE_BIOMETRIC'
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
4. *(Optional)* Enable **Notification access** from the Home banner to capture in-app bKash, Nagad, Rocket, and Bangladesh bank app push notifications.
   - On **Xiaomi / Redmi / Poco (MIUI)** phones, also set **App Info → Hisab → Battery saver → No restrictions** and turn **Autostart → ON** so MIUI never disconnects the notification listener in the background. (If Android ever drops the binding, Hisab auto-requests a rebind and shows a **Payment alerts paused** banner on Home.)

---

## Build from Source

### Prerequisites

- **Node.js** 20+ (tested on v26)
- **JDK 17**
- **Android SDK** (`platform-tools`, `platforms;android-36`, `platforms;android-37.0`, `build-tools;37.0.0`, `ndk;27.1.12297006`, `cmake;3.30.5`) with `ANDROID_HOME` configured

### Setup & Verification

```bash
npm install
npm test          # Runs all 52 unit tests (parser, classifier, context/loans, backup/PIN)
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
│   ├── parser.ts                 # Pure-TS MFS/bank SMS & notification parser, dedup, balance roll-forward
│   ├── classifier.ts             # Offline category & type-transition Naive Bayes classifiers
│   ├── context.ts                # Ambiguous case detection, prompt queue, Pabo/Dibo matching
│   ├── backup.ts                 # Offline JSON backup/restore & RFC-4180 CSV export
│   ├── lock.ts                   # Salted 4-digit PIN hashing & verification
│   ├── i18n.ts                   # English & Bangla UI strings
│   ├── db.ts                     # SQLite schema (messages, manual, rules, overrides, categories, loans)
│   ├── useHisab.ts               # State sync hook (SMS, notifications, ML retraining, loans)
│   ├── icons.tsx                 # SVG icons, curated categories, regex + ML resolver
│   ├── lists.tsx                 # Day, name, and category grouping with cash-out allocation
│   ├── chart.tsx                 # Interactive green/red daily/monthly stacked bar chart
│   ├── ui.tsx                    # Responsive layout hook, sliding TabBar, Glass, TopScrim, Sheet
│   ├── theme.ts                  # Pitch-black OLED dark & clean light palettes
│   ├── format.ts                 # Asia/Dhaka time & South Asian currency formatting
│   ├── developer.ts              # Contact details shown in the Contact sheet
│   ├── components/
│   │   ├── LockGlyph.tsx         # Apple-inspired padlock SVG with spring-animated shackle
│   │   ├── StatusIsland.tsx      # Expandable top-edge Dynamic Island HUD & action prompts
│   │   └── QuickClassifyToast.tsx # Floating frosted bottom quick-classify & Undo mini-card
│   ├── screens/
│   │   ├── Home.tsx              # Unified Remaining balance, Pabo/Dibo chip, cashflow chart, Top spending
│   │   ├── MoneyList.tsx         # Money in / Money out with Categories, Stores & people, By day
│   │   └── Start.tsx             # Welcome, Blocked, Reading, NoMessages, EmptyMonth
│   └── sheets/
│       ├── AddEntry.tsx          # Manual entry & Paste SMS
│       ├── Classify.tsx          # Rename, note, transaction type, category picker, custom categories
│       ├── EntryDetails.tsx      # Full receipt view, TrxID copy, raw SMS/notification, loan tags
│       ├── Loans.tsx             # Pabo & Dibo tracker with partial repayments & due dates
│       ├── Months.tsx            # Month switcher with totals
│       ├── CheckMessages.tsx     # Unrecognized receipts awaiting manual choice
│       ├── PinLock.tsx           # 4-digit app lock keypad with morphing padlock & zoom-out unlock
│       ├── FingerprintSetup.tsx  # Full-screen biometric calibration stage with progress ring
│       └── Contact.tsx           # Settings sheet (theme, language, prompt position, budget, lock, backup, rules, about)
├── scripts/
│   ├── icons.mjs                 # Procedural PNG icon & splash generator
│   └── phone.mjs                 # Release APK builder & ADB installer
└── tests/
    ├── parser.test.mjs           # SMS, Bangla/bank notification, dedup, roll-forward, type rule tests
    ├── classifier.test.mjs       # Unseen merchant, Banglish, null-safety, category & type ML tests
    ├── context.test.mjs          # Quick-classify, phone normalization, loan match & queue tests
    └── backup.test.mjs           # JSON backup, CSV export, and PIN hashing tests
```

---

## Brand & Design System

Hisab uses flat-tinted monogram badges (`[b]` bKash, `[N]` Nagad, `[R]` Rocket, `⬡` Bank, `○` Cash) with a strict **one-color-one-wallet** rule across accounts and stacked charts, paired with semantic **green** for Money In and **red** for Money Out.

| Source | Mark | Light Mode | Dark Mode | Role |
| :--- | :---: | :---: | :---: | :--- |
| **bKash** | `b` · ● Circle | `#E8317F` | `#FF5FA2` | Telecom SMS & push receipts |
| **Nagad** | `N` · ■ Square | `#E57200` | `#FFA24D` | Telecom SMS & push receipts |
| **Rocket** | `R` · ◆ Diamond | `#7A5AF8` | `#9B82FF` | Telecom SMS & push receipts |
| **Bank** | ⬡ Hexagon | `#5E6B80` | `#B0BACB` | 26+ BD banks & banking apps |
| **Cash** | ○ Ring | `#7C8598` | `#98A1B3` | Manual cash entries |

- **Semantic colors:** Green for **Money in**, red for **Money out / Payments**, amber for warnings/overdue reminders, and flat semantic icon tones per spending category.
- **Logo mark:** Three overlapping rounded pills in Nagad orange (`#FFA24D`), bKash pink (`#FF4F93`), and Rocket violet (`#7C5CFF`) on `#0C0F18` — representing unified local balances.
- **Typography:** [`Geist`](https://vercel.com/font) (`400`, `500`) with tabular numerals for aligned amounts and [`Anek Bangla`](https://fonts.google.com/specimen/Anek+Bangla) (`500`) for crisp `৳` currency glyphs.
- **Surfaces:** Pitch-Black OLED dark (`#000000`) and clean light (`#F4F5F7`) with hardware-accelerated frosted glass (`expo-blur` `RenderEffect` on Android 12+, translucent fallback on older devices) on navigation bars, sheets, and floating toasts.

---

## Testing

```bash
npm test
```

52 unit tests cover bKash, Nagad, Rocket, and BD bank SMS parsing, Bangla/English push notifications, balance keywords and post-SMS roll-forward, SMS-first deduplication, bKash reservation-hold filtering, refunds/reversals, `Ref` extraction, custom transaction type rules & ML, Pabo/Dibo loan matching, Banglish/English merchant classification, offline JSON backup/CSV export, and salted PIN hashing.

---

## Good to Know

- **Historical in-app payments:** Android does not store past push notifications. Existing in-app transactions without a telecom SMS can be added via **`+`** (or **Paste SMS**).
- **App uninstall:** Deleting Hisab clears its local SQLite database (`allowBackup: false`). Before uninstalling, export an **offline JSON backup** from the Developer/Settings sheet so you can restore manual entries, rules, custom categories, and Pabo/Dibo loans later. On reinstall without a backup, only remaining telecom SMS are re-read.
- **Spoofed senders:** SMS sender names can be spoofed at the carrier level. Always verify suspicious entries inside your official wallet app.
- **iOS:** UI and SQLite work on iOS, though automatic SMS reading is unavailable due to platform restrictions (manual entry and **Paste SMS** remain available).

---

## Releases

| Version | Highlights |
| :--- | :--- |
| **[v1.5.5](https://github.com/syedmahi-dev/hisab/releases/tag/v1.5.5)** | **Notification listener reliability & parser fix:** live `isConnected` tracking, auto-`requestRebind()` on connect/disconnect/startup, `activeNotifications` rescan on rebind, 25-item queue dedup, expanded extras fallback (`EXTRA_TITLE_BIG`, `EXTRA_SUB_TEXT`, `tickerText`), **Payment alerts paused** Home banner when Android/MIUI drops the listener, and broadened `CONFIRMED_NOTIF` regex for short English/Bangla push receipts (fixed `\b` boundary bug). |
| **[v1.5.4](https://github.com/syedmahi-dev/hisab/releases/tag/v1.5.4)** | **Expandable Dynamic Status Island**, **Top island / Bottom card** prompt position toggle in Settings, live SMS/notification arrival alerts with **View** & inline **Undo**, curated notices for Add/Edit Entry, Paste SMS, Check Messages, Pabo/Dibo, and custom categories; **Apple-style swinging padlock unlock** & zoom-out exit; **Sheet/card opening jitter fix** (memoized classifier/icons, `React.memo` list rows, GPU-only sheet motion); **Fingerprint calibration stage** & bespoke `Toggle`/`Segmented`/`Reveal` micro-interactions (`v1.5.2`–`v1.5.4`). |
| **[v1.5.1](https://github.com/syedmahi-dev/hisab/releases/tag/v1.5.1)** | **Fingerprint / biometric unlock** (`expo-local-authentication`) with PIN fallback, full **PinLock** state machine (cold-launch lock, privacy curtain, verified Change/Turn off, 5-try 30s cooldown, green check success), sliders **Settings** icon & **About & developer** split, `Available Amount:` bank parser fix, and real-device **README screenshots**. |
| **[v1.5.0](https://github.com/syedmahi-dev/hisab/releases/tag/v1.5.0)** | Unified **Remaining balance** card with eye toggle & `SMS`/`Est.` roll-forward, Bangla/English notification capture, SMS-first dedup, floating **Quick-Classify Toast** & **Pabo/Dibo** tracker, custom transaction type ML, green/red cashflow & tap-to-pin chart, and fluid 60fps tab/sheet transitions. |
| **[v1.4.0](https://github.com/syedmahi-dev/hisab/releases/tag/v1.4.0)** | Offline JSON backup/restore & CSV export, saved rules & custom category manager, salted 4-digit PIN lock, **English / বাংলা** toggle, and optional monthly budget bar. |
| **[v1.3.0](https://github.com/syedmahi-dev/hisab/releases/tag/v1.3.0)** | Live search, self-transfer exclusion toggle, per-bank balance cards, pull-to-refresh, and compact `AddEntry` flow. |
| **[v1.2.0](https://github.com/syedmahi-dev/hisab/releases/tag/v1.2.0)** | Pitch-Black OLED dark mode, semantic icon & state colors, 1-tap theme toggle, and calm Home hierarchy. |
| **[v1.1.2](https://github.com/syedmahi-dev/hisab/releases/tag/v1.1.2)** | 26+ BD bank SMS & banking app notifications, Android frosted glass fix, and swipe-to-close sheets. |
| **[v1.0.0](https://github.com/syedmahi-dev/hisab/releases/tag/v1.0.0)** | Initial offline bKash, Nagad, and Rocket SMS/notification tracker, exact paisa math, spending classification, on-device Naive Bayes ML, and zero `INTERNET` permission. |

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
