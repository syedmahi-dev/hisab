import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPromptQueue,
  matchOpenLoan,
  needsQuickClassify,
  personKeyOf,
  summarizeLoans,
} from '../src/context.ts';

const NOW = Date.UTC(2026, 11, 29, 12, 0);

function entry(overrides = {}) {
  return {
    id: 's1',
    manual: null,
    direction: 'out',
    kind: 'sent',
    rawKind: 'sent',
    rawName: '01712345678',
    name: '01712345678',
    wallet: 'bkash',
    amount: 50000,
    fee: 0,
    time: NOW - 3600000,
    note: '',
    sms: 'Send Money Tk 500.00 to 01712345678 successful.',
    trxId: 'TX123456',
    category: null,
    counted: true,
    excluded: false,
    returnedAt: null,
    maybeTwice: false,
    ...overrides,
  };
}

const baseCtx = (overrides = {}) => ({
  now: NOW,
  rules: {},
  entryOverrides: {},
  loans: [],
  dismissed: new Set(),
  predictCategory: () => null,
  ...overrides,
});

test('personKeyOf normalizes BD phone numbers with +88 prefix', () => {
  assert.equal(personKeyOf({ rawName: '01712 345678', sms: '' }), 'tel:01712345678');
  assert.equal(personKeyOf({ rawName: 'Rahim', sms: 'Received from +8801811223344' }), 'tel:01811223344');
  assert.equal(personKeyOf({ rawName: 'Alif Store', sms: 'Payment to ALIF STORE' }), 'name:alif store');
  assert.equal(personKeyOf({ rawName: 'Money received', sms: '' }), '');
});

test('needsQuickClassify detects gateway, generic shop, send, and ignores filled Ref or old entries', () => {
  assert.equal(needsQuickClassify(entry(), baseCtx()), 'send');
  assert.equal(needsQuickClassify(entry({ note: 'Host renewal' }), baseCtx()), null);
  assert.equal(needsQuickClassify(entry({ time: NOW - 80 * 3600000 }), baseCtx()), null);
  assert.equal(
    needsQuickClassify(entry({ kind: 'payment', rawName: 'SSLCOMMERZ', name: 'SSLCOMMERZ' }), baseCtx()),
    'gateway',
  );
  assert.equal(
    needsQuickClassify(entry({ kind: 'payment', rawName: 'Alif Store', name: 'Alif Store' }), baseCtx()),
    'shop',
  );
  assert.equal(
    needsQuickClassify(
      entry({ kind: 'payment', rawName: 'Shwapno', name: 'Shwapno' }),
      baseCtx({ predictCategory: () => ({ category: 'groceries', confidence: 0.9 }) }),
    ),
    null,
  );
  assert.equal(
    needsQuickClassify(entry(), baseCtx({ dismissed: new Set(['s1']) })),
    null,
  );
});

test('matchOpenLoan matches exact remaining amount first and respects direction', () => {
  const loans = [
    {
      id: 1,
      entryId: 's10',
      personKey: 'tel:01712345678',
      personName: '01712345678',
      kind: 'lent',
      amount: 100000,
      settledAmount: 0,
      dueAt: null,
      note: 'Lent',
      settled: 0,
      createdAt: NOW - 5 * 86400000,
      settledAt: null,
      settledByEntryId: null,
    },
    {
      id: 2,
      entryId: 's11',
      personKey: 'tel:01712345678',
      personName: '01712345678',
      kind: 'lent',
      amount: 50000,
      settledAmount: 0,
      dueAt: null,
      note: 'Lent small',
      settled: 0,
      createdAt: NOW - 2 * 86400000,
      settledAt: null,
      settledByEntryId: null,
    },
  ];
  const incoming = entry({
    id: 's20',
    direction: 'in',
    kind: 'received',
    rawKind: 'received',
    amount: 50000,
    note: 'thanks',
  });
  const match = matchOpenLoan(incoming, loans);
  assert.ok(match);
  assert.equal(match.loan.id, 2);
  assert.equal(match.remaining, 50000);

  // Outgoing send must NOT match a 'lent' (Pabo) loan.
  const outgoing = entry({ id: 's21', direction: 'out', kind: 'sent', amount: 50000 });
  assert.equal(matchOpenLoan(outgoing, loans), null);
});

test('getPromptQueue prioritizes settlement matches, then ambiguous, then overdue reminders', () => {
  const overdueLoan = {
    id: 9,
    entryId: 's2',
    personKey: 'tel:01999888777',
    personName: 'Karim',
    kind: 'lent',
    amount: 150000,
    settledAmount: 50000,
    dueAt: NOW - 2 * 86400000,
    note: '',
    settled: 0,
    createdAt: NOW - 10 * 86400000,
    settledAt: null,
    settledByEntryId: null,
  };
  const openSettleLoan = {
    id: 10,
    entryId: 's3',
    personKey: 'tel:01712345678',
    personName: 'Rahim',
    kind: 'lent',
    amount: 50000,
    settledAmount: 0,
    dueAt: null,
    note: '',
    settled: 0,
    createdAt: NOW - 4 * 86400000,
    settledAt: null,
    settledByEntryId: null,
  };
  const queue = getPromptQueue(
    [
      entry({ id: 's50', direction: 'out', kind: 'payment', rawName: 'SSLCOMMERZ', name: 'SSLCOMMERZ' }),
      entry({ id: 's51', direction: 'in', kind: 'received', rawKind: 'received', amount: 50000 }),
    ],
    baseCtx({ loans: [overdueLoan, openSettleLoan] }),
  );
  assert.equal(queue.length, 3);
  assert.equal(queue[0].type, 'settle');
  assert.equal(queue[1].type, 'classify');
  assert.equal(queue[2].type, 'due');
  assert.equal(queue[2].remaining, 100000);
  assert.equal(queue[2].overdueDays, 2);

  const summary = summarizeLoans([overdueLoan, openSettleLoan], NOW);
  assert.equal(summary.paboTotal, 150000);
  assert.equal(summary.diboTotal, 0);
  assert.equal(summary.openCount, 2);
  assert.equal(summary.overdueCount, 1);
});
