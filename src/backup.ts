// Pure TypeScript offline backup & CSV helpers. Zero React Native imports so node --test runs directly.
import type { Loan } from './context';
import type { Entry, EntryOverride, Manual, Rule } from './parser';

export type BackupCategory = { id: string; name: string; icon: string };

export type BackupPayload = {
  app: 'hisab';
  schema: 1;
  exportedAt: number;
  manual: Manual[];
  rules: Rule[];
  entryOverrides: EntryOverride[];
  customCategories: BackupCategory[];
  settings: Record<string, string>;
  loans?: Loan[];
  promptDismissals?: string[];
};

const SAFE_SETTINGS = new Set(['theme', 'lang', 'monthly_budget', 'notif_dismissed']);

export function createBackupJson(input: {
  manual: Manual[];
  rules: Rule[];
  entryOverrides: EntryOverride[];
  customCategories: BackupCategory[];
  settings: Record<string, string>;
  loans?: Loan[];
  promptDismissals?: string[];
  exportedAt?: number;
}): string {
  const safeSettings: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.settings)) {
    if (SAFE_SETTINGS.has(k) && typeof v === 'string') safeSettings[k] = v;
  }
  const payload: BackupPayload = {
    app: 'hisab',
    schema: 1,
    exportedAt: input.exportedAt ?? Date.now(),
    manual: input.manual,
    rules: input.rules,
    entryOverrides: input.entryOverrides,
    customCategories: input.customCategories,
    settings: safeSettings,
    loans: input.loans ?? [],
    promptDismissals: input.promptDismissals ?? [],
  };
  return JSON.stringify(payload, null, 2);
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseBackupJson(raw: string): BackupPayload | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.app !== 'hisab' || parsed.schema !== 1) return null;
    if (
      !Array.isArray(parsed.manual) ||
      !Array.isArray(parsed.rules) ||
      !Array.isArray(parsed.entryOverrides) ||
      !Array.isArray(parsed.customCategories) ||
      !isRecord(parsed.settings)
    ) {
      return null;
    }

    const manual: Manual[] = [];
    for (const m of parsed.manual) {
      if (!isRecord(m)) return null;
      if (
        (m.direction !== 'in' && m.direction !== 'out') ||
        typeof m.kind !== 'string' ||
        typeof m.name !== 'string' ||
        typeof m.wallet !== 'string' ||
        typeof m.amount !== 'number' ||
        !Number.isFinite(m.amount) ||
        typeof m.fee !== 'number' ||
        !Number.isFinite(m.fee) ||
        typeof m.time !== 'number' ||
        !Number.isFinite(m.time) ||
        typeof m.note !== 'string' ||
        typeof m.sms !== 'string' ||
        typeof m.counted !== 'number'
      ) {
        return null;
      }
      manual.push({
        id: typeof m.id === 'number' ? m.id : 0,
        direction: m.direction,
        kind: m.kind as Manual['kind'],
        name: m.name,
        wallet: m.wallet as Manual['wallet'],
        amount: Math.round(m.amount),
        fee: Math.round(m.fee),
        time: Math.round(m.time),
        note: m.note,
        sms: m.sms,
        counted: m.counted ? 1 : 0,
      });
    }

    const rules: Rule[] = [];
    for (const r of parsed.rules) {
      if (!isRecord(r) || typeof r.match !== 'string' || !r.match.trim()) return null;
      rules.push({
        match: r.match,
        category: typeof r.category === 'string' ? r.category : null,
        label: typeof r.label === 'string' ? r.label : null,
        note: typeof r.note === 'string' ? r.note : null,
        kind: typeof r.kind === 'string' ? (r.kind as Rule['kind']) : null,
      });
    }

    const entryOverrides: EntryOverride[] = [];
    for (const o of parsed.entryOverrides) {
      if (!isRecord(o) || typeof o.entryId !== 'string' || !o.entryId.trim()) return null;
      entryOverrides.push({
        entryId: o.entryId,
        category: typeof o.category === 'string' ? o.category : null,
        label: typeof o.label === 'string' ? o.label : null,
        note: typeof o.note === 'string' ? o.note : null,
        excluded: o.excluded === 1 ? 1 : null,
        kind: typeof o.kind === 'string' ? (o.kind as EntryOverride['kind']) : null,
      });
    }

    const customCategories: BackupCategory[] = [];
    for (const c of parsed.customCategories) {
      if (!isRecord(c) || typeof c.id !== 'string' || typeof c.name !== 'string' || typeof c.icon !== 'string') {
        return null;
      }
      customCategories.push({ id: c.id, name: c.name, icon: c.icon });
    }

    const settings: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed.settings)) {
      if (SAFE_SETTINGS.has(k) && typeof v === 'string') settings[k] = v;
    }

    const loans: Loan[] = [];
    if (Array.isArray(parsed.loans)) {
      for (const l of parsed.loans) {
        if (!isRecord(l)) return null;
        if (
          (l.kind !== 'lent' && l.kind !== 'borrowed') ||
          typeof l.personKey !== 'string' ||
          typeof l.personName !== 'string' ||
          typeof l.amount !== 'number' ||
          !Number.isFinite(l.amount) ||
          l.amount <= 0
        ) {
          return null;
        }
        loans.push({
          id: typeof l.id === 'number' ? l.id : 0,
          entryId: typeof l.entryId === 'string' ? l.entryId : null,
          personKey: l.personKey,
          personName: l.personName,
          kind: l.kind,
          amount: Math.round(l.amount),
          settledAmount: typeof l.settledAmount === 'number' && Number.isFinite(l.settledAmount) ? Math.max(0, Math.round(l.settledAmount)) : 0,
          dueAt: typeof l.dueAt === 'number' && Number.isFinite(l.dueAt) ? Math.round(l.dueAt) : null,
          note: typeof l.note === 'string' ? l.note : '',
          settled: l.settled === 1 ? 1 : 0,
          createdAt: typeof l.createdAt === 'number' && Number.isFinite(l.createdAt) ? Math.round(l.createdAt) : Date.now(),
          settledAt: typeof l.settledAt === 'number' && Number.isFinite(l.settledAt) ? Math.round(l.settledAt) : null,
          settledByEntryId: typeof l.settledByEntryId === 'string' ? l.settledByEntryId : null,
        });
      }
    }

    const promptDismissals = Array.isArray(parsed.promptDismissals)
      ? parsed.promptDismissals.filter((x): x is string => typeof x === 'string')
      : [];

    return {
      app: 'hisab',
      schema: 1,
      exportedAt: typeof parsed.exportedAt === 'number' ? parsed.exportedAt : Date.now(),
      manual,
      rules,
      entryOverrides,
      customCategories,
      settings,
      loans,
      promptDismissals,
    };
  } catch {
    return null;
  }
}

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function bdt(paisa: number): string {
  return (paisa / 100).toFixed(2);
}

// Formats Asia/Dhaka date/time without relying on locale-specific Intl implementations.
function dhakaParts(time: number) {
  const d = new Date(time + 6 * 3600000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return { date: `${y}-${m}-${day}`, time: `${hh}:${mm}` };
}

export function entriesToCsv(entries: Entry[], categoryNameOf: (e: Entry) => string): string {
  const header = [
    'Date',
    'Time',
    'Direction',
    'Type',
    'Category',
    'Wallet',
    'Name',
    'Amount (BDT)',
    'Fee (BDT)',
    'Counted',
    'TrxID',
    'Note',
  ];
  const rows = [header.map(csvCell).join(',')];
  for (const e of entries) {
    const dt = dhakaParts(e.time);
    const counted = e.counted && e.returnedAt === null ? 'Yes' : 'No';
    rows.push(
      [
        dt.date,
        dt.time,
        e.direction === 'in' ? 'In' : 'Out',
        e.kind,
        categoryNameOf(e),
        e.bankName ? `${e.wallet} (${e.bankName})` : e.wallet,
        e.name,
        bdt(e.amount),
        bdt(e.fee),
        counted,
        e.trxId,
        e.note,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return rows.join('\n');
}
