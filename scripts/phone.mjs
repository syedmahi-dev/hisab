// Builds the finished app, saves it as Hisab.apk and installs it on the connected phone.
import { spawnSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';

const env = { ...process.env, HISAB_RELEASE: '1', EXPO_NO_GIT_STATUS: '1' };
const run = (command, cwd = '.') => {
  const { status } = spawnSync(command, { cwd, env, stdio: 'inherit', shell: true });
  if (status !== 0) process.exit(status ?? 1);
};

run('npx expo prebuild --platform android --clean');
const gradle = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
run(`${gradle} assembleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a`, 'android');
copyFileSync('android/app/build/outputs/apk/release/app-release.apk', 'Hisab.apk');
console.log('\nMade Hisab.apk\n');

const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
run(`${sdk ? `"${join(sdk, 'platform-tools', 'adb')}"` : 'adb'} install -r Hisab.apk`);
console.log('\nHisab is on your phone.');
