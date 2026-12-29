import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import SmsReader from '../modules/sms-reader';
import { createBackupJson, entriesToCsv, parseBackupJson } from './backup';
import { type ClassifierSample, trainClassifier } from './classifier';
import * as db from './db';
import { type CustomCategory, type IconName, resolveCategory } from './icons';
import { hashPin, makeSalt, verifyPin as checkPin } from './lock';
import { build, type Entry, type EntryOverride, type Manual, type Rule, SENDER_NAMES } from './parser';

const DAY = 86400000;
const READ_SMS = PermissionsAndroid.PERMISSIONS.READ_SMS;

export type Phase = 'starting' | 'welcome' | 'blocked' | 'reading' | 'ready';
export type Open =
  | { sheet: 'entry'; id: string }
  | { sheet: 'classify'; id: string }
  | { sheet: 'add'; edit?: Entry }
  | { sheet: 'months' | 'check' | 'contact' };
export type Hisab = ReturnType<typeof useHisab>;
export type ScreenProps = {
  hisab: Hisab;
  month: number | null; // null means all time
  setMonth: (month: number | null) => void;
  open: (sheet: Open) => void;
  onOpenCategory?: (categoryId?: string) => void;
};

function loadSnapshot() {
  const rulesList = db.getRules();
  const overridesList = db.getEntryOverrides();
  const rules: Record<string, Rule> = {};
  for (const r of rulesList) rules[r.match] = r;
  const entryOverrides: Record<string, EntryOverride> = {};
  for (const o of overridesList) entryOverrides[o.entryId] = o;
  const customCategories = db.getCustomCategories();
  const built = build(db.getMessages(), db.getManual(), { rules, entryOverrides });
  const userSamples: ClassifierSample[] = [];
  for (const r of rulesList) {
    if (!r.category) continue;
    const text = [r.match, r.label, r.note].filter(Boolean).join(' ');
    if (text) userSamples.push({ text, category: r.category, weight: 4 });
  }
  for (const e of built.entries) {
    if (!e.category) continue;
    const text = [e.name, e.rawName, e.note].filter(Boolean).join(' ');
    if (text) userSamples.push({ text, category: e.category, weight: 2 });
  }
  const classifier = trainClassifier(userSamples);
  return { ...built, rules, entryOverrides, customCategories, classifier };
}

export function useHisab() {
  const canRead = Platform.OS === 'android' && SmsReader !== null;
  const [phase, setPhase] = useState<Phase>('starting');
  const [allowed, setAllowed] = useState(false);
  const [notifAllowed, setNotifAllowed] = useState(false);
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(() => db.getSetting('notif_dismissed') === '1');
  const [monthlyBudget, setMonthlyBudgetState] = useState(() => {
    const raw = Number(db.getSetting('monthly_budget') ?? '0');
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  });
  const [pinEnabled, setPinEnabled] = useState(() => Boolean(db.getSetting('pin_hash')));
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, oldest: 0 });
  const [data, setData] = useState(loadSnapshot);
  const busy = useRef(false);
  const again = useRef(false);

  const refresh = useCallback(() => setData(loadSnapshot()), []);

  // Reads wallet SMS (when permitted) and drains any queued wallet push notifications.
  const sync = useCallback(async (opts?: { sms?: boolean; notif?: boolean }) => {
    if (!SmsReader) return;
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      do {
        again.current = false;
        const canSms = opts?.sms ?? true;
        const canNotif = opts?.notif ?? true;
        if (canNotif) {
          const notifs = await SmsReader.drainNotifications();
          if (notifs.length > 0) db.saveMessages(notifs);
        }
        if (canSms) {
          const firstTime = db.getSetting('started') === null;
          const newest = db.newestTime();
          if (firstTime) setPhase('reading');
          const list = await SmsReader.read(SENDER_NAMES, newest ? newest - DAY : 0);
          for (let i = 0; i < list.length; i += 200) {
            db.saveMessages(list.slice(i, i + 200));
            if (firstTime) {
              setProgress({ done: Math.min(i + 200, list.length), total: list.length, oldest: list[0].time });
              await new Promise((next) => setTimeout(next, 16)); // lets the progress bar draw
            }
          }
          db.setSetting('started', '1');
        }
        refresh();
      } while (again.current);
    } catch (error) {
      console.warn('Could not read SMS', error); // saved entries stay on the screen
    } finally {
      busy.current = false;
      setPhase('ready');
    }
  }, [refresh]);

  const check = useCallback(async () => {
    const started = db.getSetting('started') !== null;
    if (!canRead) {
      setPhase(started ? 'ready' : 'welcome');
      return;
    }
    const ok = await PermissionsAndroid.check(READ_SMS);
    const notifOk = SmsReader?.isNotificationAccessEnabled() ?? false;
    setAllowed(ok);
    setNotifAllowed(notifOk);
    if (ok || notifOk) await sync({ sms: ok, notif: notifOk });
    else setPhase((now) => (now === 'blocked' ? now : started ? 'ready' : 'welcome'));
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

  // Adds a new SMS or wallet notification at once while the app is open.
  useEffect(() => {
    if ((!allowed && !notifAllowed) || !SmsReader) return;
    const sub = SmsReader.addListener('onSms', () => {
      sync({ sms: allowed, notif: notifAllowed });
    });
    return () => sub.remove();
  }, [allowed, notifAllowed, sync]);

  const pullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await check();
    } finally {
      setRefreshing(false);
    }
  }, [check]);

  return {
    ...data,
    phase,
    allowed,
    notifAllowed,
    notifBannerDismissed,
    monthlyBudget,
    setMonthlyBudget: (paisa: number) => {
      const clean = Math.max(0, Math.round(paisa));
      if (clean > 0) db.setSetting('monthly_budget', String(clean));
      else db.deleteSetting('monthly_budget');
      setMonthlyBudgetState(clean);
    },
    pinEnabled,
    setPin: (pin: string) => {
      db.setSetting('pin_hash', hashPin(pin, makeSalt()));
      setPinEnabled(true);
    },
    clearPin: () => {
      db.deleteSetting('pin_hash');
      setPinEnabled(false);
    },
    verifyPin: (pin: string) => checkPin(pin, db.getSetting('pin_hash')),
    refreshing,
    pullRefresh,
    dismissNotifBanner: () => {
      db.setSetting('notif_dismissed', '1');
      setNotifBannerDismissed(true);
    },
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
      }),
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
    skip,
    save: (entry: Manual, category?: string | null) => {
      const id = db.saveManual(entry);
      if (category !== undefined) {
        const prev = db.getEntryOverrides().find((o) => o.entryId === `h${id}`);
        db.saveEntryOverride(`h${id}`, category, prev?.label ?? null, prev?.note ?? null, prev?.excluded ?? null);
      }
      refresh();
    },
    setExcluded: (entryId: string, excluded: boolean) => {
      const prev = db.getEntryOverrides().find((o) => o.entryId === entryId);
      db.saveEntryOverride(
        entryId,
        prev?.category ?? null,
        prev?.label ?? null,
        prev?.note ?? null,
        excluded ? 1 : null,
      );
      refresh();
    },
    classify: ({
      entry,
      category,
      label,
      note,
      remember,
    }: {
      entry: Entry;
      category: string | null;
      label: string | null;
      note: string | null;
      remember: boolean;
    }) => {
      const cleanLabel = label?.trim() ? label.trim() : null;
      const cleanCategory = category || null;
      const cleanNote = note?.trim() ? note.trim() : null;
      const prevExcluded = db.getEntryOverrides().find((o) => o.entryId === entry.id)?.excluded ?? null;
      if (remember && entry.rawName.trim()) {
        db.saveRule(entry.rawName, cleanCategory, cleanLabel, cleanNote);
        db.saveEntryOverride(entry.id, null, null, null, prevExcluded);
      } else {
        db.saveEntryOverride(entry.id, cleanCategory, cleanLabel, cleanNote, prevExcluded);
      }
      refresh();
    },
    addCategory: (name: string, icon: IconName): CustomCategory => {
      const cat: CustomCategory = { id: `custom_${Date.now()}`, name: name.trim(), icon };
      db.saveCustomCategory(cat);
      refresh();
      return cat;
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
