# Hisab: notes for the coding agent

Hisab is a small offline app for one person. It reads bKash, Nagad and Rocket SMS on Android and shows money in, money out and total money. Entries can also be added by hand.

## Do this first, in this order

1. Ask the owner for their name, phone, WhatsApp, email, Facebook and website. Put them in src/developer.ts. Leave a line empty if they do not want it shown.
2. Run npm test. Every test must pass.
3. Run npm run types and fix every error.
4. Run npx expo-doctor and fix real problems.
5. Check that ANDROID_HOME points to the Android SDK and that adb devices shows the phone.
6. Run npm run phone. It builds the finished app, saves Hisab.apk and installs it.
7. Open the app on the phone and go through every screen, in the light and the dark theme. Show the owner screenshots.

This code was written without being compiled, so expect small errors. The most likely places are:
- modules/sms-reader/android/build.gradle, if the Expo version changed its format. Compare it with a module made by npx create-expo-module@latest --local.
- Glass in src/ui.tsx. The blur needs Android 12 or newer. Older phones get an almost solid panel.
- The date picker in src/sheets/AddEntry.tsx.

## Rules

- React Native and TypeScript only. The one Kotlin file only reads SMS. Do not add more native code without asking.
- SQLite is the only storage. No server, login, analytics, ads or internet access.
- The finished APK must not have the INTERNET permission. Check it with aapt dump permissions Hisab.apk.
- Keep money in whole paisa. Never use decimals for money.
- Colour means a wallet: pink is bKash, orange is Nagad, violet is Rocket. Everything else is neutral.
- Never print real SMS text to a log.
- Do not add features. The app has one job.

## States that must work

Welcome. SMS refused or blocked. First read with progress. No wallet messages (with a Service SMS tip on Xiaomi, Redmi and Poco). Empty month. SMS access turned off later. Messages the app cannot understand. Money that came back. The same SMS twice. An entry added by hand that matches an SMS. Cash that came from a cash out. Very long names. Very big totals. Large system text. No app that can open a contact link.

## A new message format

Add the message to tests/parser.test.mjs with fake numbers, then change src/parser.ts until every test passes. The real Rocket "send money" SMS is not known yet. Until then it appears in "Messages to check".

## iPhone later

The screens and SQLite work on iPhone. Reading SMS does not, because Apple has no permission for it. There, the app starts with adding by hand and Paste SMS. To add new SMS automatically, build an App Intent that a Shortcuts automation can call with the message text.
