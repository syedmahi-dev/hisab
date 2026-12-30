import { type NativeModule, requireOptionalNativeModule } from 'expo';

export type RawSms = { sender: string; time: number; body: string };

declare class SmsReaderModule extends NativeModule<{ onSms: () => void }> {
  read(senders: string[], after: number): Promise<RawSms[]>;
  drainNotifications(): Promise<RawSms[]>;
  isNotificationAccessEnabled(): boolean;
  isNotificationListenerConnected(): boolean;
  requestNotificationRebind(): void;
  openNotificationSettings(): void;
}

// This is null on iPhone, because Apple does not let apps read SMS.
export default requireOptionalNativeModule<SmsReaderModule>('SmsReader');
