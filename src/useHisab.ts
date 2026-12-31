import { useCallback, useEffect, useRef, useState } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import SmsReader, { type AccessibilityStatus } from '../modules/sms-reader';
import { createBackupJson, entriesToCsv, parseBackupJson } from './backup';
import { type ClassifierSample, type KindSample, trainClassifier, trainKindClassifier } from './classifier';
import {
  buildLoanTags,
  getPromptQueue,
  type Loan,
  type LoanKind,
  personKeyOf,
  type QuickAction,
  summarizeLoans,
} from './context';
import * as db from './db';
import { type CustomCategory, type IconName, resolveCategory } from './icons';
import { hashPin, makeSalt, verifyPin as checkPin } from './lock';
import { build, type Direction, type Entry, type EntryOverride, type Kind, type Manual, type Rule, SENDER_NAMES, type Wallet } from './parser';

const DAY = 86400000;
const READ_SMS = PermissionsAndroid.PERMISSIONS.READ_SMS;

export type Phase = 'starting' | 'welcome' | 'blocked' | 'reading' | 'ready';
export type AddPrefill = { wallet: Wallet; kind: Kind; direction: Direction; time: number; pingKey?: string };
export type Open =
  | { sheet: 'entry'; id: string }
  | { sheet: 'classify'; id: string }
  | { sheet: 'add'; edit?: Entry; prefill?: AddPrefill }
  | { sheet: 'loans'; focusId?: number }
  | { sheet: 'account'; key: string; defaultLabel: string }
  | { sheet: 'months' | 'check' | 'contact' | 'consent' };
export type UndoToken = {
  entryId: string;
  promptKey: string;
  prevOverride: EntryOverride | null;
  createdLoanId: number | null;
  prevSettledLoan: Loan | null;
};
export type PromptPosition = 'top' | 'bottom';
export type HisabOptions = {
  onNewEntries?: (added: Entry[]) => void;
  onRefreshDone?: (addedCount: number) => void;
};
export type Hisab = ReturnType<typeof useHisab>;
export type ScreenProps = {
  hisab: Hisab;
  month: number | null; // null means all time
  setMonth: (month: number | null) => void;
  open: (sheet: Open) => void;
  onOpenCategory?: (categoryId?: string) => void;
};

function readDefaultAccounts(): Record<string, string> {
  try {
    const raw = JSON.parse(db.getSetting('default_app_accounts') ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'string' && v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function loadSnapshot() {
  const rulesList = db.getRules();
  const overridesList = db.getEntryOverrides();
  const rules: Record<string, Rule> = {};
  for (const r of rulesList) rules[r.match] = r;
  const entryOverrides: Record<string, EntryOverride> = {};
  for (const o of overridesList) entryOverrides[o.entryId] = o;
  const customCategories = db.getCustomCategories();
  const accountLabels = db.getAccountLabels();
  const defaultAccounts = readDefaultAccounts();
  const messages = db.getMessages();
  const manual = db.getManual();
  const firstPass = build(messages, manual, { rules, entryOverrides, defaultAccounts });
  const mlEnabled = db.getSetting('ml_enabled') !== '0';

  const kindSamples: KindSample[] = [];
  if (mlEnabled) {
    for (const e of firstPass.entries) {
      const text = [e.name, e.rawName, e.note].filter(Boolean).join(' ');
      if (!text) continue;
      const ov = entryOverrides[e.id];
      const rule = rules[e.rawName.toLowerCase()];
      if (e.kind !== e.rawKind && (ov?.kind || rule?.kind)) {
        kindSamples.push({ text, fromKind: e.rawKind, toKind: e.kind, weight: 5 });
      } else {
        kindSamples.push({ text, fromKind: e.rawKind, toKind: e.rawKind, weight: 1 });
      }
    }
    for (const r of rulesList) {
      if (!r.kind) continue;
      const text = [r.match, r.label, r.note].filter(Boolean).join(' ');
      if (!text) continue;
      const matchEntry = firstPass.entries.find((e) => e.rawName.toLowerCase() === r.match);
      if (matchEntry && matchEntry.rawKind !== r.kind) {
        kindSamples.push({ text, fromKind: matchEntry.rawKind, toKind: r.kind, weight: 6 });
      }
    }
  }
  const kindClassifier = mlEnabled
    ? trainKindClassifier(kindSamples)
    : { predictKind: () => null, taughtCount: 0 };
  const built =
    kindClassifier.taughtCount > 0
      ? build(messages, manual, { rules, entryOverrides, kindClassifier, defaultAccounts })
      : firstPass;

  const userSamples: ClassifierSample[] = [];
  if (mlEnabled) {
    for (const r of rulesList) {
      if (!r.category) continue;
      const text = [r.match, r.label, r.note].filter(Boolean).join(' ');
      if (text) userSamples.push({ text, category: r.category, weight: 6 });
    }
    for (const e of built.entries) {
      if (!e.category) continue;
      const text = [e.name, e.rawName, e.note].filter(Boolean).join(' ');
      if (text) userSamples.push({ text, category: e.category, weight: 2 });
    }
  }
  const classifier = mlEnabled ? trainClassifier(userSamples) : { predict: () => null };
  const loans = db.getLoans();
  const dismissed = new Set(db.getPromptDismissals());
  const loanSummary = summarizeLoans(loans, Date.now());
  const loanTags = buildLoanTags(loans);
  const promptQueue = getPromptQueue(built.entries, {
    now: Date.now(),
    rules,
    entryOverrides,
    loans,
    dismissed,
    pushPings: built.pushPings,
    predictCategory: (text) => classifier.predict(text),
  });
  return {
    ...built,
    rules,
    entryOverrides,
    customCategories,
    accountLabels,
    defaultAccounts,
    classifier,
    kindClassifier,
    loans,
    loanSummary,
    loanTags,
    promptQueue,
  };
}

export function useHisab(options?: HisabOptions) {
  const canRead = Platform.OS === 'android' && SmsReader !== null;
  const [phase, setPhase] = useState<Phase>('starting');
  const [allowed, setAllowed] = useState(false);
  const [notifAllowed, setNotifAllowed] = useState(false);
  const [notifConnected, setNotifConnected] = useState(true);
  const [accessEnabled, setAccessEnabled] = useState(false);
  const [accessStatus, setAccessStatus] = useState<AccessibilityStatus>({
    enabled: false,
    connected: false,
    lastOutcome: '',
    lastApp: '',
    lastCapturedAt: 0,
  });
  const [accessBannerDismissed, setAccessBannerDismissed] = useState(() => db.getSetting('access_dismissed') === '1');
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(() => db.getSetting('notif_dismissed') === '1');
  const [promptPosition, setPromptPositionState] = useState<PromptPosition>(() =>
    db.getSetting('prompt_position') === 'bottom' ? 'bottom' : 'top',
  );
  const [mlEnabled, setMlEnabledState] = useState(() => db.getSetting('ml_enabled') !== '0');
  const [hiddenAccounts, setHiddenAccountsState] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(db.getSetting('hidden_accounts') ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
    } catch {
      return [];
    }
  });
  const [monthlyBudget, setMonthlyBudgetState] = useState(() => {
    const raw = Number(db.getSetting('monthly_budget') ?? '0');
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  });
  const [pinEnabled, setPinEnabled] = useState(() => Boolean(db.getSetting('pin_hash')));
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricPref, setBiometricPref] = useState(() => db.getSetting('biometric_enabled') === '1');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const hasHw = await LocalAuthentication.hasHardwareAsync();
        const enrolled = hasHw ? await LocalAuthentication.isEnrolledAsync() : false;
        if (active) setBiometricAvailable(enrolled);
      } catch {
        if (active) setBiometricAvailable(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const [progress, setProgress] = useState({ done: 0, total: 0, oldest: 0 });
  const [data, setData] = useState(loadSnapshot);
  const knownEntriesRef = useRef<Entry[]>(data.entries);
  const onNewEntriesRef = useRef(options?.onNewEntries);
  onNewEntriesRef.current = options?.onNewEntries;
  const onRefreshDoneRef = useRef(options?.onRefreshDone);
  onRefreshDoneRef.current = options?.onRefreshDone;
  const busy = useRef(false);
  const again = useRef(false);

  const refresh = useCallback(() => {
    const next = loadSnapshot();
    knownEntriesRef.current = next.entries;
    setData(next);
    return next;
  }, []);

  // Reads wallet SMS (when permitted) and drains any queued wallet push notifications.
  const sync = useCallback(async (opts?: { sms?: boolean; notif?: boolean }): Promise<number> => {
    if (!SmsReader) return 0;
    if (busy.current) {
      again.current = true;
      return 0;
    }
    busy.current = true;
    let totalAdded = 0;
    try {
      do {
        again.current = false;
        const canSms = opts?.sms ?? true;
        const canNotif = opts?.notif ?? true;
        const wasStarted = db.getSetting('started') !== null;
        if (canNotif) {
          const notifs = await SmsReader.drainNotifications();
          if (notifs.length > 0) db.saveMessages(notifs);
        }
        if (canSms) {
          const firstTime = !wasStarted;
          const needSubBackfill = wasStarted && db.getSetting('sub_id_backfilled') !== '1';
          const newest = db.newestTime();
          if (firstTime) setPhase('reading');
          const list = await SmsReader.read(SENDER_NAMES, firstTime || needSubBackfill ? 0 : newest ? newest - DAY : 0);
          for (let i = 0; i < list.length; i += 200) {
            db.saveMessages(list.slice(i, i + 200));
            if (firstTime) {
              setProgress({ done: Math.min(i + 200, list.length), total: list.length, oldest: list[0].time });
              await new Promise((next) => setTimeout(next, 16)); // lets the progress bar draw
            }
          }
          db.setSetting('started', '1');
          db.setSetting('sub_id_backfilled', '1');
        }
        const prev = knownEntriesRef.current;
        const next = refresh();
        if (wasStarted) {
          const added = next.entries.filter((e) => {
            if (e.manual !== null) return false;
            return !prev.some(
              (old) =>
                old.id === e.id ||
                (e.trxId !== '' && old.trxId === e.trxId) ||
                (old.wallet === e.wallet &&
                  old.direction === e.direction &&
                  old.amount === e.amount &&
                  Math.abs(old.time - e.time) < 10 * 60000),
            );
          });
          if (added.length > 0) {
            totalAdded += added.length;
            onNewEntriesRef.current?.(added);
          }
        }
      } while (again.current);
    } catch (error) {
      console.warn('Could not read SMS', error); // saved entries stay on the screen
    } finally {
      busy.current = false;
      setPhase('ready');
    }
    return totalAdded;
  }, [refresh]);

  const check = useCallback(async (): Promise<number> => {
    const started = db.getSetting('started') !== null;
    if (!canRead) {
      setPhase(started ? 'ready' : 'welcome');
      return 0;
    }
    const ok = await PermissionsAndroid.check(READ_SMS);
    const notifOk = SmsReader?.isNotificationAccessEnabled() ?? false;
    const accStatus: AccessibilityStatus = SmsReader?.getAccessibilityStatus?.() ?? {
      enabled: SmsReader?.isAccessibilityEnabled() ?? false,
      connected: false,
      lastOutcome: '',
      lastApp: '',
      lastCapturedAt: 0,
    };
    const accOk = accStatus.enabled;
    let connected = notifOk ? (SmsReader?.isNotificationListenerConnected() ?? false) : false;
    if (notifOk && !connected && SmsReader) {
      SmsReader.requestNotificationRebind();
      await new Promise((resolve) => setTimeout(resolve, 350));
      connected = SmsReader.isNotificationListenerConnected();
    }
    setAllowed(ok);
    setNotifAllowed(notifOk);
    setNotifConnected(connected);
    setAccessEnabled(accOk);
    setAccessStatus(accStatus);
    if (ok || notifOk || accOk) return sync({ sms: ok, notif: notifOk || accOk });
    setPhase((now) => (now === 'blocked' ? now : started ? 'ready' : 'welcome'));
    return 0;
  }, [canRead, sync]);

  const allow = useCallback(async () => {
    const answer = await PermissionsAndroid.request(READ_SMS);
    if (answer === PermissionsAndroid.RESULTS.GRANTED) await check();
    else setPhase('blocked');
  }, [check]);

  const skip = useCallback(() => {
    db.setSetting('started', '1');
    setPhase('ready');
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [check]);

  // Adds a new SMS, wallet notification, or receipt-screen capture at once while the app is open.
  useEffect(() => {
    if ((!allowed && !notifAllowed && !accessEnabled) || !SmsReader) return;
    const sub = SmsReader.addListener('onSms', () => {
      sync({ sms: allowed, notif: notifAllowed || accessEnabled });
    });
    return () => sub.remove();
  }, [allowed, notifAllowed, accessEnabled, sync]);

  const pullRefresh = useCallback(async (): Promise<number> => {
    setRefreshing(true);
    try {
      const added = await check();
      onRefreshDoneRef.current?.(added);
      return added;
    } finally {
      setRefreshing(false);
    }
  }, [check]);

  return {
    ...data,
    phase,
    allowed,
    notifAllowed,
    notifConnected,
    accessEnabled,
    accessStatus,
    accessBannerDismissed,
    notifBannerDismissed,
    dbEncrypted: db.isDatabaseEncrypted(),
    promptPosition,
    setPromptPosition: (next: PromptPosition) => {
      db.setSetting('prompt_position', next);
      setPromptPositionState(next);
    },
    mlEnabled,
    setMlEnabled: (on: boolean) => {
      db.setSetting('ml_enabled', on ? '1' : '0');
      setMlEnabledState(on);
      refresh();
    },
    hiddenAccounts,
    setAccountIncluded: (accountKey: string, included: boolean) => {
      setHiddenAccountsState((prev) => {
        const next = included ? prev.filter((k) => k !== accountKey) : prev.includes(accountKey) ? prev : [...prev, accountKey];
        db.setSetting('hidden_accounts', JSON.stringify(next));
        return next;
      });
    },
    monthlyBudget,
    setMonthlyBudget: (paisa: number) => {
      const clean = Math.max(0, Math.round(paisa));
      if (clean > 0) db.setSetting('monthly_budget', String(clean));
      else db.deleteSetting('monthly_budget');
      setMonthlyBudgetState(clean);
    },
    pinEnabled,
    biometricAvailable,
    biometricEnabled: pinEnabled && biometricAvailable && biometricPref,
    setBiometricEnabled: (on: boolean) => {
      db.setSetting('biometric_enabled', on ? '1' : '0');
      setBiometricPref(on);
    },
    authenticateBiometric: async (promptMessage: string, cancelLabel: string): Promise<'success' | 'cancelled' | 'failed'> => {
      try {
        const res = await LocalAuthentication.authenticateAsync({
          promptMessage,
          cancelLabel,
          disableDeviceFallback: true,
        });
        if (res.success) return 'success';
        if (res.error === 'user_cancel' || res.error === 'system_cancel' || res.error === 'app_cancel') {
          return 'cancelled';
        }
        return 'failed';
      } catch {
        return 'failed';
      }
    },
    setPin: (pin: string) => {
      db.setSetting('pin_hash', hashPin(pin, makeSalt()));
      db.deleteSetting('pin_failed_attempts');
      db.deleteSetting('pin_locked_until');
      if (biometricAvailable && db.getSetting('biometric_enabled') !== '0') {
        db.setSetting('biometric_enabled', '1');
        setBiometricPref(true);
      }
      setPinEnabled(true);
    },
    clearPin: () => {
      db.deleteSetting('pin_hash');
      db.deleteSetting('pin_failed_attempts');
      db.deleteSetting('pin_locked_until');
      db.deleteSetting('biometric_enabled');
      setBiometricPref(false);
      setPinEnabled(false);
    },
    verifyPin: (pin: string) => checkPin(pin, db.getSetting('pin_hash')),
    getPinLockoutUntil: () => Number(db.getSetting('pin_locked_until') ?? '0') || 0,
    recordPinResult: (ok: boolean): { lockedUntil: number; triesLeft: number } => {
      if (ok) {
        db.deleteSetting('pin_failed_attempts');
        db.deleteSetting('pin_locked_until');
        return { lockedUntil: 0, triesLeft: 5 };
      }
      const attempts = (Number(db.getSetting('pin_failed_attempts') ?? '0') || 0) + 1;
      if (attempts >= 5) {
        const lockedUntil = Date.now() + 30000;
        db.setSetting('pin_locked_until', String(lockedUntil));
        db.deleteSetting('pin_failed_attempts');
        return { lockedUntil, triesLeft: 0 };
      }
      db.setSetting('pin_failed_attempts', String(attempts));
      return { lockedUntil: 0, triesLeft: 5 - attempts };
    },
    refreshing,
    pullRefresh,
    dismissNotifBanner: () => {
      db.setSetting('notif_dismissed', '1');
      setNotifBannerDismissed(true);
    },
    dismissAccessBanner: () => {
      db.setSetting('access_dismissed', '1');
      setAccessBannerDismissed(true);
    },
    openAccessibilitySettings: () => SmsReader?.openAccessibilitySettings(),
    deleteRule: (match: string) => {
      db.deleteRule(match);
      refresh();
    },
    exportBackupJson: () =>
      createBackupJson({
        manual: db.getManual(),
        rules: db.getRules(),
        entryOverrides: db.getEntryOverrides(),
        customCategories: db.getCustomCategories(),
        settings: db.getAllSettings(),
        loans: db.getLoans(),
        promptDismissals: db.getPromptDismissals(),
      }),
    applyQuickClassify: (entry: Entry, action: QuickAction): UndoToken => {
      const prevOverride = db.getEntryOverrides().find((o) => o.entryId === entry.id) ?? null;
      const nextCategory = action.category !== undefined ? action.category : (prevOverride?.category ?? null);
      const nextNote = action.note || prevOverride?.note || null;
      const nextExcluded = action.excluded ? 1 : (prevOverride?.excluded ?? null);
      const nextKind = action.kind !== undefined ? action.kind : (prevOverride?.kind ?? null);

      db.saveEntryOverride(
        entry.id,
        nextCategory,
        prevOverride?.label ?? null,
        nextNote,
        nextExcluded,
        nextKind,
        prevOverride?.accountKey ?? null,
      );

      let createdLoanId: number | null = null;
      if (action.loanKind) {
        createdLoanId = db.saveLoan({
          entryId: entry.id,
          personKey: personKeyOf(entry),
          personName: entry.name,
          kind: action.loanKind,
          amount: entry.amount,
          settledAmount: 0,
          dueAt: null,
          note: action.note,
          settled: 0,
          createdAt: entry.time,
          settledAt: null,
          settledByEntryId: null,
        });
      }

      let prevSettledLoan: Loan | null = null;
      if (action.settleLoanId) {
        prevSettledLoan = db.getLoans().find((l) => l.id === action.settleLoanId) ?? null;
        if (prevSettledLoan) {
          db.settleLoan(prevSettledLoan.id, entry.amount, entry.id);
        }
      }

      db.dismissPrompt(entry.id);
      refresh();
      return { entryId: entry.id, promptKey: entry.id, prevOverride, createdLoanId, prevSettledLoan };
    },
    undoQuickAction: (token: UndoToken) => {
      if (token.prevOverride) {
        db.saveEntryOverride(
          token.entryId,
          token.prevOverride.category,
          token.prevOverride.label,
          token.prevOverride.note ?? null,
          token.prevOverride.excluded ?? null,
          token.prevOverride.kind ?? null,
          token.prevOverride.accountKey ?? null,
        );
      } else {
        db.saveEntryOverride(token.entryId, null, null, null, null, null, null);
      }
      if (token.createdLoanId !== null) db.deleteLoan(token.createdLoanId);
      if (token.prevSettledLoan) db.saveLoan(token.prevSettledLoan);
      db.undismissPrompt(token.promptKey);
      refresh();
    },
    dismissPrompt: (key: string) => {
      db.dismissPrompt(key);
      refresh();
    },
    saveLoan: (input: {
      id?: number;
      entryId?: string | null;
      personKey?: string;
      personName: string;
      kind: LoanKind;
      amount: number;
      settledAmount?: number;
      dueAt?: number | null;
      note?: string;
      createdAt?: number;
    }) => {
      const cleanName = input.personName.trim() || 'Unknown';
      db.saveLoan({
        id: input.id,
        entryId: input.entryId ?? null,
        personKey: input.personKey ?? `name:${cleanName.toLowerCase()}`,
        personName: cleanName,
        kind: input.kind,
        amount: input.amount,
        settledAmount: input.settledAmount ?? 0,
        dueAt: input.dueAt ?? null,
        note: (input.note ?? '').trim(),
        settled: (input.settledAmount ?? 0) >= input.amount ? 1 : 0,
        createdAt: input.createdAt ?? Date.now(),
        settledAt: null,
        settledByEntryId: null,
      });
      refresh();
    },
    settleLoan: (id: number, addAmount: number, settledByEntryId: string | null = null) => {
      db.settleLoan(id, addAmount, settledByEntryId);
      refresh();
    },
    reopenLoan: (id: number) => {
      db.reopenLoan(id);
      refresh();
    },
    deleteLoan: (id: number) => {
      db.deleteLoan(id);
      refresh();
    },
    exportCsv: (list: Entry[]) =>
      entriesToCsv(list, (e) => resolveCategory(e, data.customCategories, data.classifier).name),
    restoreBackupFromJson: (raw: string): { ok: boolean; message: string } => {
      const payload = parseBackupJson(raw);
      if (!payload) return { ok: false, message: 'Clipboard does not contain a valid Hisab backup.' };
      const stats = db.restoreBackup(payload);
      const savedBudget = Number(db.getSetting('monthly_budget') ?? '0');
      setMonthlyBudgetState(Number.isFinite(savedBudget) && savedBudget > 0 ? Math.round(savedBudget) : 0);
      refresh();
      return {
        ok: true,
        message: `Restored ${stats.rules} rules, ${stats.categories} categories, ${stats.addedManual} new manual entries.`,
      };
    },
    canRead,
    progress,
    check,
    allow,
    openNotifSettings: () => SmsReader?.openNotificationSettings(),
    reconnectNotifications: () => {
      SmsReader?.requestNotificationRebind();
      SmsReader?.openNotificationSettings();
    },
    skip,
    save: (entry: Manual, category?: string | null): number => {
      const id = db.saveManual(entry);
      if (category !== undefined) {
        const prev = db.getEntryOverrides().find((o) => o.entryId === `h${id}`);
        db.saveEntryOverride(
          `h${id}`,
          category,
          prev?.label ?? null,
          prev?.note ?? null,
          prev?.excluded ?? null,
          prev?.kind ?? null,
          entry.accountKey ?? prev?.accountKey ?? null,
        );
      }
      refresh();
      return id;
    },
    setExcluded: (entryId: string, excluded: boolean) => {
      const prev = db.getEntryOverrides().find((o) => o.entryId === entryId);
      db.saveEntryOverride(
        entryId,
        prev?.category ?? null,
        prev?.label ?? null,
        prev?.note ?? null,
        excluded ? 1 : null,
        prev?.kind ?? null,
        prev?.accountKey ?? null,
      );
      refresh();
    },
    setEntryAccount: (entryId: string, accountKey: string | null) => {
      const prev = db.getEntryOverrides().find((o) => o.entryId === entryId);
      db.saveEntryOverride(
        entryId,
        prev?.category ?? null,
        prev?.label ?? null,
        prev?.note ?? null,
        prev?.excluded ?? null,
        prev?.kind ?? null,
        accountKey || null,
      );
      refresh();
    },
    setAccountLabel: (accountKey: string, label: string) => {
      db.saveAccountLabel(accountKey, label);
      refresh();
    },
    setDefaultAccount: (scope: string, accountKey: string | null) => {
      const next = readDefaultAccounts();
      if (accountKey) next[scope] = accountKey;
      else delete next[scope];
      db.setSetting('default_app_accounts', JSON.stringify(next));
      refresh();
    },
    classify: ({
      entry,
      category,
      label,
      note,
      kind,
      remember,
    }: {
      entry: Entry;
      category: string | null;
      label: string | null;
      note: string | null;
      kind?: Kind | null;
      remember: boolean;
    }) => {
      const cleanLabel = label?.trim() ? label.trim() : null;
      const cleanCategory = category || null;
      const cleanNote = note?.trim() ? note.trim() : null;
      const cleanKind = kind ?? null;
      const prevOv = db.getEntryOverrides().find((o) => o.entryId === entry.id);
      const prevExcluded = prevOv?.excluded ?? null;
      const prevAccount = prevOv?.accountKey ?? null;
      if (remember && entry.rawName.trim()) {
        db.saveRule(entry.rawName, cleanCategory, cleanLabel, cleanNote, cleanKind);
        db.saveEntryOverride(entry.id, null, null, null, prevExcluded, null, prevAccount);
      } else {
        db.saveEntryOverride(entry.id, cleanCategory, cleanLabel, cleanNote, prevExcluded, cleanKind, prevAccount);
      }
      refresh();
    },
    addCategory: (name: string, icon: IconName): CustomCategory => {
      const cat: CustomCategory = { id: `custom_${Date.now()}`, name: name.trim(), icon };
      db.saveCustomCategory(cat);
      refresh();
      return cat;
    },
    renameCategory: (id: string, name: string, icon: IconName) => {
      const clean = name.trim();
      if (!clean) return;
      db.saveCustomCategory({ id, name: clean, icon });
      refresh();
    },
    removeCategory: (id: string) => {
      db.deleteCustomCategory(id);
      refresh();
    },
    remove: (id: number) => {
      db.deleteManual(id);
      refresh();
    },
    choose: (id: number, choice: string) => {
      db.setChoice(id, choice);
      refresh();
    },
  };
}
