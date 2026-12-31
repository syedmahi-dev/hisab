// "npm run phone" builds the finished app without internet permission.
// The test version needs it, because it loads the code from your computer.
const { withAppBuildGradle } = require('expo/config-plugins');

const finished = process.env.HISAB_RELEASE === '1';

// Ninja 1.10.2 on Windows fails past 260 chars even when LongPathsEnabled is on.
// Keep CMake object paths hashed below 230 chars so native builds succeed after prebuild --clean.
const withWindowsObjectPathMax = (config) => {
  if (process.platform !== 'win32') return config;
  return withAppBuildGradle(config, (cfg) => {
    const marker = 'CMAKE_OBJECT_PATH_MAX';
    if (!cfg.modResults.contents.includes(marker)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /(buildConfigField\s+"String",\s+"REACT_NATIVE_RELEASE_LEVEL"[^\n]*\n)/,
        `$1        externalNativeBuild {\n            cmake {\n                arguments "-DCMAKE_OBJECT_PATH_MAX=230"\n            }\n        }\n`,
      );
    }
    return cfg;
  });
};

module.exports = withWindowsObjectPathMax({
  name: 'Hisab',
  slug: 'hisab',
  version: '1.7.1',
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    package: 'com.hisab.money',
    permissions: ['android.permission.READ_SMS'],
    blockedPermissions: finished
      ? [
          'android.permission.INTERNET',
          'android.permission.ACCESS_NETWORK_STATE',
          'android.permission.ACCESS_WIFI_STATE',
          'android.permission.SYSTEM_ALERT_WINDOW',
          'android.permission.READ_EXTERNAL_STORAGE',
          'android.permission.WRITE_EXTERNAL_STORAGE',
        ]
      : [],
    allowBackup: false,
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: '#0C0F18',
      foregroundImage: './assets/icon-front.png',
      monochromeImage: './assets/icon-mono.png',
    },
  },
  ios: { bundleIdentifier: 'com.hisab.money', supportsTablet: false },
  plugins: [
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 150, backgroundColor: '#0C0F18' }],
    ['expo-sqlite', { useSQLCipher: true }],
  ],
});
