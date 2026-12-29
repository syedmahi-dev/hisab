import assert from 'node:assert/strict';
import test from 'node:test';
import { createBackupJson, entriesToCsv, parseBackupJson } from '../src/backup.ts';
import { hashPin, makeSalt, verifyPin } from '../src/lock.ts';

test('backup JSON round-trips safe fields and strips pin_hash', () => {
  const json = createBackupJson({
    manual: [
      {
        id: 1,
        direction: 'out',
        kind: 'payment',
        name: 'Local tea stall',
        wallet: 'cash',
        amount: 5000,
        fee: 0,
        time: Date.UTC(2026, 11, 20, 4, 30),
        note: 'Morning tea',
        sms: '',
        counted: 1,
      },
    ],
    rules: [{ match: 'fevhost', category: 'tech', label: 'FevHost', note: 'VPS provider' }],
    entryOverrides: [{ entryId: 's5', category: 'other', label: 'Transfer', note: 'Self', excluded: 1 }],
    customCategories: [{ id: 'custom_1', name: 'Subscriptions', icon: 'play' }],
    settings: { theme: 'dark', lang: 'bn', monthly_budget: '1500000', pin_hash: 'secret:shouldnotexport' },
    exportedAt: 1700000000000,
  });

  const parsed = parseBackupJson(json);
  assert.ok(parsed);
  assert.equal(parsed.app, 'hisab');
  assert.equal(parsed.schema, 1);
  assert.equal(parsed.manual.length, 1);
  assert.equal(parsed.manual[0].amount, 5000);
  assert.equal(parsed.rules[0].note, 'VPS provider');
  assert.equal(parsed.entryOverrides[0].excluded, 1);
  assert.equal(parsed.customCategories[0].name, 'Subscriptions');
  assert.equal(parsed.settings.theme, 'dark');
  assert.equal(parsed.settings.lang, 'bn');
  assert.equal(parsed.settings.monthly_budget, '1500000');
  assert.equal(parsed.settings.pin_hash, undefined);
});

test('parseBackupJson rejects malformed or wrong-app payloads', () => {
  assert.equal(parseBackupJson('not json'), null);
  assert.equal(parseBackupJson(JSON.stringify({ app: 'other', schema: 1 })), null);
  assert.equal(parseBackupJson(JSON.stringify({ app: 'hisab', schema: 2 })), null);
  assert.equal(
    parseBackupJson(
      JSON.stringify({
        app: 'hisab',
        schema: 1,
        manual: [{ amount: 'bad' }],
        rules: [],
        entryOverrides: [],
        customCategories: [],
        settings: {},
      }),
    ),
    null,
  );
});

test('entriesToCsv outputs RFC-4180 CSV with quoted commas and exact BDT', () => {
  const csv = entriesToCsv(
    [
      {
        id: 's1',
        rawName: 'SHWAPNO',
        name: 'Shwapno, Banani',
        category: 'groceries',
        manual: null,
        direction: 'out',
        kind: 'payment',
        rawKind: 'payment',
        wallet: 'bkash',
        amount: 54050,
        fee: 0,
        time: Date.UTC(2026, 11, 20, 11, 15), // 17:15 Asia/Dhaka
        note: 'Weekly "bazar"',
        sms: '',
        trxId: 'ABC12345',
        counted: true,
        excluded: false,
        returnedAt: null,
        maybeTwice: false,
      },
    ],
    () => 'Groceries',
  );
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Date,Time,Direction,Type,Category,Wallet,Name,Amount (BDT)'));
  assert.ok(lines[1].includes('2026-12-20,17:15,Out,payment,Groceries,bkash,"Shwapno, Banani",540.50,0.00,Yes,ABC12345,"Weekly ""bazar"""'));
});

test('PIN hashing verifies exact 4-digit PIN and rejects wrong values', () => {
  const salt = makeSalt();
  const stored = hashPin('2580', salt);
  assert.ok(!stored.includes('2580'));
  assert.equal(verifyPin('2580', stored), true);
  assert.equal(verifyPin('2581', stored), false);
  assert.equal(verifyPin('12', stored), false);
  assert.equal(verifyPin('2580', null), false);
});
