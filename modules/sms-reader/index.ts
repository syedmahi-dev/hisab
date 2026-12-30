import { type NativeModule, requireOptionalNativeModule } from 'expo';

export type RawSms = { sender: string; time: number; body: string; subId?: number };
export type AccessibilityStatus = {
  enabled: boolean;
  connected: boolean;
  lastOutcome: string;
  lastApp: string;
  lastCapturedAt: number;
};

declare class SmsReaderModule extends NativeModule<{ onSms: () => void }> {
  read(senders: string[], after: number): Promise<RawSms[]>;
  drainNotifications(): Promise<RawSms[]>;
  getDatabaseKey(): string;
  isFileEncrypted(path: string): boolean;
  replaceDatabaseFile(srcPath: string, dstPath: string): boolean;
  isNotificationAccessEnabled(): boolean;
  isNotificationListenerConnected(): boolean;
  requestNotificationRebind(): void;
  openNotificationSettings(): void;
  isAccessibilityEnabled(): boolean;
  getAccessibilityStatus(): AccessibilityStatus;
  openAccessibilitySettings(): void;
}

// This is null on iPhone, because Apple does not let apps read SMS.
export default requireOptionalNativeModule<SmsReaderModule>('SmsReader');
