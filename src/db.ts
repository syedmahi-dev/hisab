import * as SQLite from 'expo-sqlite';
import type { RawSms } from '../modules/sms-reader';
import type { BackupPayload } from './backup';
import type { CustomCategory } from './icons';
import type { EntryOverride, Manual, Message, Rule } from './parser';

const db = SQLite.openDatabaseSync('hisab.db');

db.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY,
    sender TEXT NOT NULL,
    time INTEGER NOT NULL,
    body TEXT NOT NULL,
    choice TEXT,
    UNIQUE (sender, time, body)
  );
  CREATE TABLE IF NOT EXISTS manual (
    id INTEGER PRIMARY KEY,
    direction TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    wallet TEXT NOT NULL,
    amount INTEGER NOT NULL,
    fee INTEGER NOT NULL,
    time INTEGER NOT NULL,
    note TEXT NOT NULL,
    sms TEXT NOT NULL,
    counted INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (
    name TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS rules (
    match TEXT PRIMARY KEY,
    category TEXT,
    label TEXT,
    note TEXT
  );
  CREATE TABLE IF NOT EXISTS entry_overrides (
    entry_id TEXT PRIMARY KEY,
    category TEXT,
    label TEXT,
    note TEXT
  );
  CREATE TABLE IF NOT EXISTS custom_categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL
  );
`);

try {
  db.execSync('ALTER TABLE rules ADD COLUMN note TEXT');
} catch {}
try {
  db.execSync('ALTER TABLE entry_overrides ADD COLUMN note TEXT');
} catch {}
try {
  db.execSync('ALTER TABLE entry_overrides ADD COLUMN excluded INTEGER');
} catch {}

export const getMessages = () => db.getAllSync<Message>('SELECT id, sender, time, body, choice FROM messages');
export const getManual = () => db.getAllSync<Manual>('SELECT * FROM manual');
export const newestTime = () =>
  db.getFirstSync<{ time: number | null }>('SELECT MAX(time) AS time FROM messages')?.time ?? 0;

// The same SMS is never saved twice, because of the UNIQUE rule above.
export function saveMessages(list: RawSms[]) {
  db.withTransactionSync(() => {
    for (const m of list) {
      db.runSync('INSERT OR IGNORE INTO messages (sender, time, body) VALUES (?, ?, ?)', m.sender, m.time, m.body);
    }
  });
}

export const setChoice = (id: number, choice: string) =>
  db.runSync('UPDATE messages SET choice = ? WHERE id = ?', choice, id);

export function saveManual(m: Manual): number {
  const values = [m.direction, m.kind, m.name, m.wallet, m.amount, m.fee, m.time, m.note, m.sms, m.counted];
  if (m.id) {
    db.runSync(
      `UPDATE manual SET direction = ?, kind = ?, name = ?, wallet = ?, amount = ?, fee = ?, time = ?,
       note = ?, sms = ?, counted = ? WHERE id = ?`,
      [...values, m.id],
    );
    return m.id;
  }
  const result = db.runSync(
    `INSERT INTO manual (direction, kind, name, wallet, amount, fee, time, note, sms, counted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    values,
  );
  return Number(result.lastInsertRowId);
}

export const deleteManual = (id: number) => {
  db.runSync('DELETE FROM manual WHERE id = ?', id);
  db.runSync('DELETE FROM entry_overrides WHERE entry_id = ?', `h${id}`);
};

export const getRules = () => db.getAllSync<Rule>('SELECT match, category, label, note FROM rules');

export const deleteRule = (match: string) => db.runSync('DELETE FROM rules WHERE match = ?', match.trim().toLowerCase());

export function saveRule(match: string, category: string | null, label: string | null, note: string | null = null) {
  const key = match.trim().toLowerCase();
  if (!key) return;
  if (!category && !label && !note) {
    db.runSync('DELETE FROM rules WHERE match = ?', key);
  } else {
    db.runSync(
      'INSERT OR REPLACE INTO rules (match, category, label, note) VALUES (?, ?, ?, ?)',
      key,
      category,
      label,
      note,
    );
  }
}

export const getEntryOverrides = () =>
  db.getAllSync<EntryOverride>(
    'SELECT entry_id AS entryId, category, label, note, excluded FROM entry_overrides',
  );

export function saveEntryOverride(
  entryId: string,
  category: string | null,
  label: string | null,
  note: string | null = null,
  excluded: number | null = null,
) {
  if (!category && !label && !note && !excluded) {
    db.runSync('DELETE FROM entry_overrides WHERE entry_id = ?', entryId);
  } else {
    db.runSync(
      'INSERT OR REPLACE INTO entry_overrides (entry_id, category, label, note, excluded) VALUES (?, ?, ?, ?, ?)',
      entryId,
      category,
      label,
      note,
      excluded,
    );
  }
}

export const getCustomCategories = () =>
  db.getAllSync<CustomCategory>('SELECT id, name, icon FROM custom_categories ORDER BY name ASC');

export function saveCustomCategory(cat: CustomCategory) {
  db.runSync('INSERT OR REPLACE INTO custom_categories (id, name, icon) VALUES (?, ?, ?)', cat.id, cat.name, cat.icon);
}

export function deleteCustomCategory(id: string) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM custom_categories WHERE id = ?', id);
    db.runSync('UPDATE rules SET category = NULL WHERE category = ?', id);
    db.runSync('DELETE FROM rules WHERE category IS NULL AND (label IS NULL OR label = "") AND (note IS NULL OR note = "")');
    db.runSync('UPDATE entry_overrides SET category = NULL WHERE category = ?', id);
    db.runSync(
      'DELETE FROM entry_overrides WHERE category IS NULL AND (label IS NULL OR label = "") AND (note IS NULL OR note = "") AND (excluded IS NULL OR excluded = 0)',
    );
  });
}

export const getSetting = (name: string) =>
  db.getFirstSync<{ value: string }>('SELECT value FROM settings WHERE name = ?', name)?.value ?? null;
export const setSetting = (name: string, value: string) =>
  db.runSync('INSERT OR REPLACE INTO settings (name, value) VALUES (?, ?)', name, value);
export const deleteSetting = (name: string) => db.runSync('DELETE FROM settings WHERE name = ?', name);

export function getAllSettings(): Record<string, string> {
  const rows = db.getAllSync<{ name: string; value: string }>('SELECT name, value FROM settings');
  const out: Record<string, string> = {};
  for (const r of rows) out[r.name] = r.value;
  return out;
}

export function restoreBackup(payload: BackupPayload): { addedManual: number; rules: number; categories: number } {
  let addedManual = 0;
  db.withTransactionSync(() => {
    for (const cat of payload.customCategories) {
      db.runSync('INSERT OR REPLACE INTO custom_categories (id, name, icon) VALUES (?, ?, ?)', cat.id, cat.name, cat.icon);
    }
    for (const rule of payload.rules) {
      const key = rule.match.trim().toLowerCase();
      if (!key) continue;
      db.runSync(
        'INSERT OR REPLACE INTO rules (match, category, label, note) VALUES (?, ?, ?, ?)',
        key,
        rule.category,
        rule.label,
        rule.note ?? null,
      );
    }
    for (const ov of payload.entryOverrides) {
      db.runSync(
        'INSERT OR REPLACE INTO entry_overrides (entry_id, category, label, note, excluded) VALUES (?, ?, ?, ?, ?)',
        ov.entryId,
        ov.category,
        ov.label,
        ov.note ?? null,
        ov.excluded === 1 ? 1 : null,
      );
    }
    const existing = new Set(
      db
        .getAllSync<{ time: number; amount: number; wallet: string; name: string }>(
          'SELECT time, amount, wallet, name FROM manual',
        )
        .map((r) => `${r.time}|${r.amount}|${r.wallet}|${r.name}`),
    );
    for (const m of payload.manual) {
      const sig = `${m.time}|${m.amount}|${m.wallet}|${m.name}`;
      if (existing.has(sig)) continue;
      existing.add(sig);
      db.runSync(
        `INSERT INTO manual (direction, kind, name, wallet, amount, fee, time, note, sms, counted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        m.direction,
        m.kind,
        m.name,
        m.wallet,
        m.amount,
        m.fee,
        m.time,
        m.note,
        m.sms,
        m.counted ? 1 : 0,
      );
      addedManual += 1;
    }
    for (const [k, v] of Object.entries(payload.settings)) {
      db.runSync('INSERT OR REPLACE INTO settings (name, value) VALUES (?, ?)', k, v);
    }
  });
  return { addedManual, rules: payload.rules.length, categories: payload.customCategories.length };
}
