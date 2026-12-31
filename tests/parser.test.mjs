import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

const source = stripTypeScriptTypes(readFileSync(new URL('../src/parser.ts', import.meta.url), 'utf8'));
const { amountFrom, build } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

let id = 0;
const NOW = Date.parse('2026-12-29T18:00:00+06:00');
const sms = (sender, body, time = NOW, choice = null) => ({ id: ++id, sender, time, body, choice });
const at = (text) => Date.parse(`${text}:00+06:00`);

// name of the test, sender, message, what must come out (taka)
const ENTRIES = [
  ['bKash send money, and a reference that says recharge', 'bKash',
    'Send Money Tk 850.00 to 01700000001 successful. Ref recharge. Fee Tk 10.00. Balance Tk 4,660.08. TrxID DL8AAAA001 at 08/12/2026 12:02',
    { direction: 'out', kind: 'sent', name: '01700000001', amount: 850, fee: 10, time: at('2026-12-08T12:02') }],
  ['bKash cash out', 'bKash',
    'Cash Out Tk 3,000.00 to 01700000002 successful. Fee Tk 55.50. Balance Tk 961.98. TrxID DLC1AAAA02 at 12/12/2026 17:45',
    { direction: 'out', kind: 'cashout', name: '01700000002', amount: 3000, fee: 55.5, time: at('2026-12-12T17:45') }],
  ['bKash payment with a missing space', 'bKash',
    'Payment of Tk. 100to Demo Store is successful. Balance Tk 46.72. TrxID DLN9AAAA03 at 15/12/2026 22:14',
    { direction: 'out', kind: 'payment', name: 'Demo Store', amount: 100, fee: 0 }],
  ['bKash payment with a shop code', 'bKash',
    'Payment Tk 300.00 to DEMO SHOP-RM12345 successful. Fee Tk 0.00. Balance Tk 1,234.56. TrxID DLA1AAAA04 at 16/12/2026 13:45',
    { direction: 'out', kind: 'payment', name: 'DEMO SHOP', amount: 300, fee: 0 }],
  ['bKash bill', 'bKash',
    'Bill successfully paid.\nBiller: DESCO (POSTPAID)\nA/C: 12345678\nAmount: Tk 1,250.00\nFee: Tk 0.00\nTrxID: DLB1AAAA05 at 10/12/2026 09:30',
    { direction: 'out', kind: 'payment', name: 'DESCO (POSTPAID)', amount: 1250, fee: 0 }],
  ['bKash recharge', 'bKash',
    'Received Recharge request of Tk 108.00 for 01700000003. Balance Tk 1,000.00. TrxID DLR1AAAA06 at 17/12/2026 10:00',
    { direction: 'out', kind: 'payment', name: 'Mobile recharge', note: '01700000003', amount: 108, fee: 0 }],
  ['bKash received', 'bKash',
    'You have received Tk 500.00 from 01700000004. Ref 1. Fee Tk 0.00. Balance Tk 1,500.00. TrxID DLI1AAAA07 at 18/12/2026 09:00',
    { direction: 'in', kind: 'received', name: '01700000004', amount: 500, fee: 0 }],
  ['bKash received from a named shop', 'bKash',
    'You have received Tk 700.00 from DEMO SALON_01700000009 01700000009. Fee Tk 0.00. Balance Tk 2,200.00. TrxID DLI1AAAA08 at 18/12/2026 10:00',
    { direction: 'in', kind: 'received', name: 'DEMO SALON', amount: 700, fee: 0 }],
  ['bKash cash in', 'bKash',
    'Cash In Tk 540.00 from 01700000010 successful. Fee Tk 0.00. Balance Tk 3,883.93. TrxID DLJ1AAAA09 at 19/12/2026 01:22',
    { direction: 'in', kind: 'cashin', name: '01700000010', amount: 540, fee: 0 }],
  ['bKash cashback without a transaction ID', 'bKash',
    'You have received Cashback Tk 67.30 for Payment to DEMO SHOP. Balance Tk 1,301.86.',
    { direction: 'in', kind: 'other', name: 'Cashback', amount: 67.3, fee: 0, time: NOW }],
  ['Nagad send money', 'NAGAD',
    'Send Money Successful.\nAmount: Tk 700.00\nReceiver: 01700000005\nRef: rent\nTxnID: 77AAAA08\nCharge: Tk 5.00\nBalance: Tk 828.17\n04/12/2026 10:20',
    { direction: 'out', kind: 'sent', name: '01700000005', amount: 700, fee: 5, time: at('2026-12-04T10:20') }],
  ['Nagad money sent with a hidden number', 'NAGAD',
    'Money Sent.\nAmount: Tk 500.00\nReceiver: 016****0006\nRef: N/A\nTxnID: 77AAAA09\nFee: Tk 0.00\nBalance: Tk 328.17\n05/12/2026 11:00',
    { direction: 'out', kind: 'sent', name: '016****0006', amount: 500, fee: 0 }],
  ['Nagad payment', 'NAGAD',
    'Payment Successful.\nAmount: Tk 250.00\nMerchant: DEMO STORE\nTxnID: 77AAAA10\nBalance: Tk 78.17\n06/12/2026 12:00',
    { direction: 'out', kind: 'payment', name: 'DEMO STORE', amount: 250, fee: 0 }],
  ['Nagad cash out', 'NAGAD',
    'Cash Out Successful.\nAmount: Tk 1,000.00\nUddokta: 017****0007\nTxnID: 77AAAA11\nCharge: Tk 12.50\nBalance: Tk 333.17\n07/12/2026 13:00',
    { direction: 'out', kind: 'cashout', name: '017****0007', amount: 1000, fee: 12.5 }],
  ['Nagad money received', 'NAGAD',
    'Money Received.\nAmount: Tk 1,500.00\nSender: 01800000067\nRef: N/A\nTxnID: 77AAAA16\nBalance: Tk 1,930.40\n25/12/2026 16:05',
    { direction: 'in', kind: 'received', name: '01800000067', amount: 1500, fee: 0 }],
  ['Rocket bill', '16216',
    'Tk.500.00 paid to "DEMO SCHOOL" ID: 2728, Bill No: 11, Txn ID: 7139000012, Date: 23-DEC-26 02:22:21 pm.',
    { direction: 'out', kind: 'payment', name: 'DEMO SCHOOL', amount: 500, fee: 0, time: Date.parse('2026-12-23T14:22:21+06:00') }],
  ['Rocket cash out', '16216',
    'B2C: Cash-Out to A/C: ***460 Tk2,000.00 Fee:Tk33.40, Your A/C Balance: Tk310.00.TxnId: 7139000013 Date:28-DEC-26 11:30:50 am.',
    { direction: 'out', kind: 'cashout', name: '***460', amount: 2000, fee: 33.4, time: Date.parse('2026-12-28T11:30:50+06:00') }],
];

for (const [name, sender, body, expected] of ENTRIES) {
  test(name, () => {
    const { entries } = build([sms(sender, body)], []);
    assert.equal(entries.length, 1);
    for (const [key, value] of Object.entries(expected)) {
      const real = key === 'amount' || key === 'fee' ? entries[0][key] / 100 : entries[0][key];
      assert.equal(real, value, key);
    }
  });
}

test('codes, offers, failed payments and unknown senders are ignored', () => {
  const { entries, toCheck } = build(
    [
      sms('bKash', 'Your bKash verification code is 123456.'),
      sms('bKash', 'Get Tk 50 cashback on your next Payment! T&C apply.'),
      sms('bKash', 'Payment Tk 90.00 to DEMO SHOP has failed. TrxID DLF1AAAA20 at 20/12/2026 10:00'),
      sms('01700000009', 'Send Money Tk 900.00 to 01700000008 successful. TrxID DLFAKE0015'),
    ],
    [],
  );
  assert.equal(entries.length, 0);
  assert.equal(toCheck.length, 0);
});

test('money that came back is marked and stays on the list', () => {
  const { entries } = build(
    [
      sms('bKash', 'Received Recharge request of Tk 108.00 for 01700000003. TrxID DLR2AAAA21 at 29/12/2026 10:00', NOW - 1000),
      sms('bKash', 'Mobile Recharge request has failed. Tk 108.00 returned to your bKash account.', NOW),
    ],
    [],
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].returnedAt, NOW);
});

test('the same receipt twice is one entry, and the latest balance wins', () => {
  const body = 'Send Money Tk 10.00 to 01700000001 successful. Ref 1. Fee Tk 0.00. Balance Tk 90.00. TrxID DLD1AAAA22 at 28/12/2026 10:00';
  const later = 'You have received Tk 5.00 from 01700000001. Ref 1. Fee Tk 0.00. Balance Tk 95.00. TrxID DLD1AAAA23 at 28/12/2026 11:00';
  const { entries, balances } = build([sms('bKash', body, NOW - 3000), sms('bKash', body, NOW - 2000), sms('bKash', later, NOW - 1000)], []);
  assert.equal(entries.length, 2);
  assert.equal(balances.bkash.amount, 9500);
});

test('an unknown receipt waits for my choice, and then it is counted', () => {
  const body = 'Tk750.00 debited from A/C: ***238 for REF 8841. A/C Balance: Tk2,310.00. TxnId: 7139000014 Date:28-DEC-26 04:18:09 pm';
  assert.equal(build([sms('16216', body)], []).toCheck.length, 1);
  assert.equal(build([sms('16216', body, NOW, 'payment')], []).entries[0].kind, 'payment');
  assert.equal(build([sms('16216', body, NOW, 'skip')], []).entries.length, 0);
});

test('an entry added by hand that matches an SMS gets a warning', () => {
  const body = 'Payment Tk 300.00 to DEMO SHOP successful. Fee Tk 0.00. Balance Tk 1.00. TrxID DLM1AAAA24 at 29/12/2026 13:45';
  const hand = {
    id: 1, direction: 'out', kind: 'payment', name: 'Shop', wallet: 'bkash', amount: 30000, fee: 0, time: NOW, note: '', sms: '', counted: 1,
  };
  const { entries } = build([sms('bKash', body)], [hand]);
  assert.equal(entries.find((e) => e.manual).maybeTwice, true);
});

test('amounts typed in the form', () => {
  assert.equal(amountFrom('1,250.5'), 125050);
  assert.equal(amountFrom('২৫০'), 25000);
  assert.equal(amountFrom('abc'), null);
  assert.equal(amountFrom(''), null);
});

test('remembered rules and per-entry overrides apply cleanly', () => {
  const m1 = sms('bKash', 'Send Money Tk 500.00 to 01700000055 successful. Fee Tk 5.00. Balance Tk 1,000.00. TrxID DLRUL0001 at 29/12/2026 10:00', NOW - 2000);
  const m2 = sms('bKash', 'Send Money Tk 800.00 to 01700000055 successful. Fee Tk 5.00. Balance Tk 200.00. TrxID DLRUL0002 at 29/12/2026 11:00', NOW - 1000);
  const { entries } = build([m1, m2], [], {
    rules: {
      '01700000055': { match: '01700000055', category: 'groceries', label: 'Bashundhara Grocery' },
    },
    entryOverrides: {
      [`s${m2.id}`]: { entryId: `s${m2.id}`, category: 'housing', label: 'Flat Rent' },
    },
  });
  const e1 = entries.find((e) => e.id === `s${m1.id}`);
  const e2 = entries.find((e) => e.id === `s${m2.id}`);
  assert.equal(e1.rawName, '01700000055');
  assert.equal(e1.name, 'Bashundhara Grocery');
  assert.equal(e1.category, 'groceries');
  assert.equal(e2.rawName, '01700000055');
  assert.equal(e2.name, 'Flat Rent');
  assert.equal(e2.category, 'housing');
});

test('meaningful SMS Ref is extracted into note and can be overridden', () => {
  const mRef = sms(
    'NAGAD',
    'Send Money Successful.\nAmount: Tk 700.00\nReceiver: 01700000005\nRef: rent\nTxnID: 77REF001\nCharge: Tk 5.00\nBalance: Tk 828.17\n04/12/2026 10:20',
    NOW - 3000,
  );
  const mNa = sms(
    'NAGAD',
    'Send Money Successful.\nAmount: Tk 500.00\nReceiver: 01700000006\nRef: N/A\nTxnID: 77REF002\nCharge: Tk 0.00\nBalance: Tk 328.17\n04/12/2026 10:25',
    NOW - 2000,
  );
  const mOne = sms(
    'bKash',
    'You have received Tk 500.00 from 01700000004. Ref 1. Fee Tk 0.00. Balance Tk 1,500.00. TrxID DLIREF03 at 18/12/2026 09:00',
    NOW - 1000,
  );
  const { entries } = build([mRef, mNa, mOne], [], {
    rules: { '01700000006': { match: '01700000006', category: 'tech', label: 'Host Seba', note: 'VPS provider' } },
    entryOverrides: { [`s${mRef.id}`]: { entryId: `s${mRef.id}`, category: 'housing', label: null, note: 'December rent' } },
  });
  assert.equal(entries.find((e) => e.id === `s${mRef.id}`).note, 'December rent');
  assert.equal(entries.find((e) => e.id === `s${mNa.id}`).note, 'VPS provider');
  assert.equal(entries.find((e) => e.id === `s${mOne.id}`).note, '');

  const raw = build([mRef, mNa, mOne], []).entries;
  assert.equal(raw.find((e) => e.id === `s${mRef.id}`).note, 'rent');
  assert.equal(raw.find((e) => e.id === `s${mNa.id}`).note, '');
  assert.equal(raw.find((e) => e.id === `s${mOne.id}`).note, '');
});

test('bKash reserved hold is skipped and merchant suffix is cleaned', () => {
  const hold = sms(
    'bKash',
    'Payment of Tk 837.00 is being reserved for Shohoj Limited-1-RM12345. Balance Tk 1,000.00. TrxID DLHOLD0001 at 29/12/2026 16:37',
    NOW - 2000,
  );
  const confirmed = sms(
    'bKash',
    'Payment Tk 837.00 to Shohoj Limited-1-RM12345 successful. Fee Tk 0.00. Balance Tk 163.00. TrxID DLHOLD0001 at 29/12/2026 16:37',
    NOW - 1000,
  );
  const { entries } = build([hold, confirmed], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].name, 'Shohoj Limited');
  assert.equal(entries[0].amount, 83700);
});

test('bKash confirmed recharge without TrxID or Balance is parsed', () => {
  const msg = sms(
    'bKash',
    'Your bKash Mobile Recharge request of Tk 50.00 for 01700000003 was successful. Use bKash App for convenience & offers!',
    NOW,
  );
  const { entries } = build([msg], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, 'payment');
  assert.equal(entries[0].name, 'Mobile recharge');
  assert.equal(entries[0].note, '01700000003');
  assert.equal(entries[0].amount, 5000);
});

test('bKash app push notification format is parsed', () => {
  const msg = sms(
    'bKash',
    'Payment Successful\nTk 200.00 to Alif Store. TrxID DLT2FAKE01',
    NOW,
  );
  const { entries } = build([msg], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].direction, 'out');
  assert.equal(entries[0].kind, 'payment');
  assert.equal(entries[0].name, 'Alif Store');
  assert.equal(entries[0].amount, 20000);
  assert.equal(entries[0].trxId, 'DLT2FAKE01');
});

test('AB Bank POS debit with BDT and Avl Bal is parsed', () => {
  const msg = sms(
    'AB BANK',
    'Your Card **1234 debited BDT 1,250.00 for POS Purchase at SHWAPNO on 29-Dec-2026. Avl Bal: BDT 15,430.50.',
    NOW,
  );
  const { entries, balances } = build([msg], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].wallet, 'bank');
  assert.equal(entries[0].direction, 'out');
  assert.equal(entries[0].kind, 'payment');
  assert.equal(entries[0].name, 'SHWAPNO');
  assert.equal(entries[0].amount, 125000);
  assert.equal(balances.bank.amount, 1543050);
});

test('IBBL salary credit is parsed', () => {
  const msg = sms(
    'IBBL',
    'Your A/C ***456 credited BDT 25,000.00 from Salary on 29/12/2026 10:00. Balance BDT 40,000.00.',
    NOW,
  );
  const { entries } = build([msg], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].wallet, 'bank');
  assert.equal(entries[0].direction, 'in');
  assert.equal(entries[0].kind, 'other');
  assert.equal(entries[0].amount, 2500000);
});

test('DBBL ATM withdrawal is parsed as cashout', () => {
  const msg = sms(
    'DBBL',
    'Tk 2,000.00 withdrawn from ATM at Dhanmondi on 29/12/2026 14:15. A/C Balance: Tk 8,000.00.',
    NOW,
  );
  const { entries } = build([msg], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].wallet, 'bank');
  assert.equal(entries[0].direction, 'out');
  assert.equal(entries[0].kind, 'cashout');
  assert.equal(entries[0].name, 'Dhanmondi');
  assert.equal(entries[0].amount, 200000);
});

test('Bank fund transfer is parsed as sent', () => {
  const msg = sms(
    'CITY BANK',
    'Your A/C ***789 debited BDT 5,000.00 for NPSB Fund Transfer to 01700000011. Balance: BDT 12,000.00.',
    NOW,
  );
  const { entries } = build([msg], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].wallet, 'bank');
  assert.equal(entries[0].direction, 'out');
  assert.equal(entries[0].kind, 'sent');
  assert.equal(entries[0].name, '01700000011');
  assert.equal(entries[0].amount, 500000);
});

test('Bank OTP containing BDT amount is skipped', () => {
  const msg = sms(
    'AB BANK',
    'Your OTP for online payment of BDT 1,500.00 is 482910. Do not share with anyone. Balance: BDT 10,000.00.',
    NOW,
  );
  const { entries } = build([msg], []);
  assert.equal(entries.length, 0);
});

test('excluded entry override marks counted false without losing note or category', () => {
  const msg = sms(
    'bKash',
    'You have received deposit from iBanking of Tk 5,000.00 from AB BANK. Fee Tk 0.00. Balance Tk 9,000.00. TrxID EXC123456 at 08/12/2026 12:00',
    NOW,
  );
  const entryId = `s${msg.id}`;
  const { entries } = build([msg], [], {
    entryOverrides: {
      [entryId]: { entryId, category: 'other', label: 'Self transfer', note: 'Bank to bKash', excluded: 1 },
    },
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].excluded, true);
  assert.equal(entries[0].counted, false);
  assert.equal(entries[0].name, 'Self transfer');
  assert.equal(entries[0].note, 'Bank to bKash');
});

test('multiple banks keep separate bankBalances and sum into balances.bank', () => {
  const ab = sms(
    'AB BANK',
    'Your A/C ***111 credited BDT 10,000.00 as Salary. Avl Bal: BDT 25,000.00.',
    NOW,
  );
  const ibbl = sms(
    'IBBL',
    'Your A/C ***222 debited BDT 1,500.00 for POS purchase at SHWAPNO. Balance: BDT 12,500.00.',
    NOW + 60000,
  );
  const { balances, bankBalances, entries } = build([ab, ibbl], []);
  assert.equal(bankBalances.length, 2);
  assert.equal(bankBalances[0].name, 'IBBL');
  assert.equal(bankBalances[0].amount, 1250000);
  assert.equal(bankBalances[1].name, 'AB Bank');
  assert.equal(bankBalances[1].amount, 2500000);
  assert.equal(balances.bank.amount, 3750000);
  assert.equal(entries[0].bankName, 'IBBL');
  assert.equal(entries[1].bankName, 'AB Bank');
});

test('custom rule.kind flips kind and direction, and kindClassifier teaches unseen entries', () => {
  const msg1 = sms(
    'bKash',
    'Send Money Tk 200.00 to ALIF STORE successful. Fee Tk 0.00. Balance Tk 1,000.00. TrxID TYP111111 at 08/12/2026 12:00',
    NOW,
  );
  const msg2 = sms(
    'bKash',
    'Send Money Tk 150.00 to RAHIM STORE successful. Fee Tk 0.00. Balance Tk 850.00. TrxID TYP222222 at 08/12/2026 13:00',
    NOW + 60000,
  );
  const msg3 = sms(
    'bKash',
    'Send Money Tk 500.00 to 01711112222 successful. Fee Tk 0.00. Balance Tk 350.00. TrxID TYP333333 at 08/12/2026 14:00',
    NOW + 120000,
  );
  const mockLearner = {
    predictKind: (fromKind, text) =>
      fromKind === 'sent' && /store/i.test(text) ? { kind: 'payment', confidence: 0.9 } : null,
  };
  const { entries } = build([msg1, msg2, msg3], [], {
    rules: {
      'alif store': { match: 'alif store', category: 'shops', label: 'Alif Store', kind: 'payment' },
      '01711112222': { match: '01711112222', category: 'received', label: 'Client Payment', kind: 'received' },
    },
    kindClassifier: mockLearner,
  });
  const byId = Object.fromEntries(entries.map((e) => [e.trxId, e]));
  assert.equal(byId.TYP111111.rawKind, 'sent');
  assert.equal(byId.TYP111111.kind, 'payment');
  assert.equal(byId.TYP111111.direction, 'out');
  assert.equal(byId.TYP111111.mlKind, false);
  assert.equal(byId.TYP222222.rawKind, 'sent');
  assert.equal(byId.TYP222222.kind, 'payment');
  assert.equal(byId.TYP222222.mlKind, true);
  assert.equal(byId.TYP333333.rawKind, 'sent');
  assert.equal(byId.TYP333333.kind, 'received');
  assert.equal(byId.TYP333333.direction, 'in');
});

test('BD bank Available Amount, Current Balance, and trailing BDT balance formats are parsed', () => {
  const ebl = sms(
    'EBL',
    'Your A/C ***123 debited 1,200.00 BDT for POS Purchase at UNIMART. Available Amount: 42,315.50 BDT.',
    NOW,
  );
  const brac = sms(
    'BRAC BANK',
    'Your A/C ***456 credited BDT 5,000.00 from Freelance. Current Balance: BDT 19,500.00.',
    NOW + 60000,
  );
  const dbbl = sms(
    'DBBL',
    'Your A/C ***789 withdrawn Tk 2,000.00 at ATM at Dhanmondi. Curr Bal 8,400.25 Tk.',
    NOW + 120000,
  );
  const amountLine = sms(
    'Nagad',
    'Payment Successful.\nAmount: Tk 300.00\nMerchant: DEMO SHOP\nTxnID: 77889900',
    NOW + 180000,
  );
  const { bankBalances, balances, entries } = build([ebl, brac, dbbl, amountLine], []);
  const byName = Object.fromEntries(bankBalances.map((b) => [b.name, b]));
  assert.equal(byName.EBL.amount, 4231550);
  assert.equal(byName['BRAC Bank'].amount, 1950000);
  assert.equal(byName.DBBL.amount, 840025);
  assert.equal(balances.nagad, undefined);
  assert.equal(entries.find((e) => e.bankName === 'EBL').amount, 120000);
  assert.equal(entries.find((e) => e.bankName === 'BRAC Bank').amount, 500000);
  assert.equal(entries.find((e) => e.bankName === 'DBBL').amount, 200000);
  assert.equal(entries.find((e) => e.trxId === '77889900').amount, 30000);
});

test('English and Bangla confirmed push notifications parse while promos stay skipped', () => {
  const enNotif = sms('bKash', 'Payment Successful\nYou have paid Tk 250.00 to Demo Cafe.', NOW);
  const shortPaid = sms('bKash', 'Paid Tk 120.00 to Corner Tea.', NOW + 20000);
  const shortSent = sms('bKash', 'Sent Tk 500.00 to 01711002233.', NOW + 30000);
  const shortCompleted = sms('bKash', 'Payment of Tk 300.00 to Book Shop completed.', NOW + 40000);
  const tapDetails = sms('bKash', 'Payment\nTk 518.00 to A R Gallery. Tap to view details.', NOW + 50000);
  const tapForDetails = sms('bKash', 'Payment\nTk 450.00 to Green Mart. Tap for details.', NOW + 55000);
  const bnNotif = sms('bKash', 'পেমেন্ট সফল\nআপনি Alif Store কে ৳২০০.০০ পেমেন্ট করেছেন।', NOW + 60000);
  const bnTapDetails = sms('bKash', 'পেমেন্ট\nDemo Store-এ ৳350.00 পেমেন্ট করা হয়েছে। বিস্তারিত দেখতে ট্যাপ করুন।', NOW + 70000);
  const bnDecomposed = sms('bKash', 'পেমেন্ট\n৳180.00 পেমেন্ট করা হয়েছে Test Cafe-তে। বিস্তারিত দেখতে ট্যাপ করুন।', NOW + 80000);
  const promo = sms('bKash', 'Payment Successful offer! Enjoy up to Tk 500 cashback discount today. Tap to avail.', NOW + 120000);
  const bnPromo = sms('bKash', 'ক্যাশব্যাক অফার! ৫০০ টাকা পর্যন্ত ডিসকাউন্ট উপভোগ করুন।', NOW + 130000);
  const { entries } = build(
    [enNotif, shortPaid, shortSent, shortCompleted, tapDetails, tapForDetails, bnNotif, bnTapDetails, bnDecomposed, promo, bnPromo],
    [],
  );
  assert.equal(entries.length, 9);
  assert.equal(entries.find((e) => e.amount === 20000).name, 'Alif Store');
  assert.equal(entries.find((e) => e.amount === 20000).kind, 'payment');
  assert.equal(entries.find((e) => e.amount === 25000).name, 'Demo Cafe');
  assert.equal(entries.find((e) => e.amount === 12000).kind, 'payment');
  assert.equal(entries.find((e) => e.amount === 50000).kind, 'sent');
  assert.equal(entries.find((e) => e.amount === 30000).kind, 'payment');
  assert.equal(entries.find((e) => e.amount === 51800).name, 'A R Gallery');
  assert.equal(entries.find((e) => e.amount === 45000).name, 'Green Mart');
  assert.equal(entries.find((e) => e.amount === 35000).name, 'Demo Store');
  assert.equal(entries.find((e) => e.amount === 18000).name, 'Test Cafe');
});

test('SMS-first deduplication replaces nearby notification without TrxID', () => {
  const notif = sms('bKash', 'Payment Successful\nTk 200.00 to Alif Store.', NOW);
  const authSms = sms(
    'bKash',
    'Payment Tk 200.00 to Alif Store-RM123 successful. Fee Tk 0.00. Balance Tk 625.85. TrxID DEDUP0001 at 08/12/2026 12:00',
    NOW + 30000,
  );
  // Align notification timestamp with SMS parsed timestamp (08/12/2026 12:00 Dhaka = UTC 06:00).
  const smsTime = Date.UTC(2026, 11, 8, 6, 0);
  const alignedNotif = { ...notif, time: smsTime - 20000 };
  const alignedSms = { ...authSms, time: smsTime };
  const { entries, balances } = build([alignedNotif, alignedSms], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].trxId, 'DEDUP0001');
  assert.equal(balances.bkash.amount, 62585);
  assert.equal(balances.bkash.estimated, false);
  assert.equal(balances.bkash.deltaCount, 0);
});

test('balance rolls forward after post-SMS notification or manual entry and snaps back on new SMS', () => {
  const t0 = Date.UTC(2026, 11, 8, 6, 0);
  const sms1 = sms(
    'bKash',
    'Payment Tk 100.00 to Shop A successful. Fee Tk 0.00. Balance Tk 1,000.00. TrxID BAL000001 at 08/12/2026 12:00',
    t0,
  );
  const notifLater = sms('bKash', 'Payment Successful\nTk 200.00 to Shop B.', t0 + 3600000);
  const manualLater = {
    id: 1,
    direction: 'out',
    kind: 'sent',
    name: 'Friend',
    wallet: 'bkash',
    amount: 5000,
    fee: 500,
    time: t0 + 7200000,
    note: '',
    sms: '',
    counted: 1,
  };
  const rolled = build([sms1, notifLater], [manualLater]);
  assert.equal(rolled.balances.bkash.amount, 74500);
  assert.equal(rolled.balances.bkash.estimated, true);
  assert.equal(rolled.balances.bkash.deltaCount, 2);

  // Newer SMS with explicit balance snaps back to exact SMS balance.
  const sms2 = sms(
    'bKash',
    'Payment Tk 200.00 to Shop B successful. Fee Tk 0.00. Balance Tk 740.00. TrxID BAL000002 at 08/12/2026 15:00',
    t0 + 10800000,
  );
  const snapped = build([sms1, notifLater, sms2], [manualLater]);
  assert.equal(snapped.balances.bkash.amount, 74000);
  assert.equal(snapped.balances.bkash.estimated, false);
  assert.equal(snapped.balances.bkash.deltaCount, 0);
});

test('hollow bKash push pings are suppressed when matching SMS exists, otherwise surfaced', () => {
  const sendTime = Date.UTC(2026, 11, 30, 11, 17); // 05:17pm Dhaka
  const payTime = Date.UTC(2026, 11, 30, 6, 13); // 12:13pm Dhaka
  const matchedPing = sms('bKash', 'Send Money\n05:17pm 30/12/2026', sendTime);
  const realSms = sms(
    'bKash',
    'You have received Tk 10.00 from 01700002233. Fee Tk 0.00. Balance Tk 500.00. TrxID PINGTEST01 at 30/12/2026 17:17',
    sendTime + 40000,
  );
  const unmatchedPing = sms('bKash', 'Payment\n12:13pm 30/12/2026', payTime);
  const bnPing = sms('bKash', 'পেমেন্ট\n১২:১৩pm ৩০/১২/২০২৬', payTime + 60000); // deduped with unmatchedPing
  const promoPing = sms('bKash', 'Amazing Week\n02:36pm 30/12/2026', Date.UTC(2026, 11, 30, 8, 36));
  const { pushPings } = build([matchedPing, realSms, unmatchedPing, bnPing, promoPing], []);
  assert.equal(pushPings.length, 1);
  assert.equal(pushPings[0].wallet, 'bkash');
  assert.equal(pushPings[0].kind, 'payment');
  assert.equal(pushPings[0].direction, 'out');
  assert.equal(pushPings[0].time, payTime);
});

test('accessibility receipt screen lines parse and dedup with SMS by TrxID', () => {
  const bnReceipt = sms(
    'bKash',
    'পেমেন্ট সফল হয়েছে\nDemo Gallery\n৳518.00\nট্রানজেকশন আইডি: DEMOTRX001\n05:17pm 30/12/2026',
    Date.UTC(2026, 11, 30, 11, 17),
  );
  const matchingSms = sms(
    'bKash',
    'Payment Tk 518.00 to Demo Gallery successful. Fee Tk 0.00. Balance Tk 300.00. TrxID DEMOTRX001 at 30/12/2026 17:17',
    Date.UTC(2026, 11, 30, 11, 18),
  );
  const upayReceipt = sms(
    'Upay',
    'Payment successful\nAmount: Tk 120.00\nMerchant: Cafe Demo\nTxnID: UPAY991122',
    Date.UTC(2026, 11, 30, 12, 0),
  );
  const { entries } = build([bnReceipt, matchingSms, upayReceipt], []);
  assert.equal(entries.length, 2);
  assert.equal(entries.find((e) => e.trxId === 'DEMOTRX001').amount, 51800);
  assert.equal(entries.find((e) => e.trxId === 'UPAY991122').bankName, 'Upay');
  assert.equal(entries.find((e) => e.trxId === 'UPAY991122').amount, 12000);
});

test('bKash Flutter Bangla receipt sheet extracts name, amount, fee, TrxID and ignores UI noise ref', () => {
  const sheet = [
    'সেন্ড মানি',
    'বন্ধ',
    'একাউন্ট',
    'Demo Friend',
    '01700112233',
    'সময়',
    '05:17pm 30/12/26',
    'পরিমাণ',
    '৳10.00',
    'চার্জ',
    '৳5.00',
    'ট্রানজেকশন আইডি',
    'DLU99TEST1',
    'রেফারেন্স',
    'শেয়ার',
    'Scrim',
  ].join('\n');
  const { entries } = build([sms('bKash', sheet, Date.UTC(2026, 11, 30, 12, 0))], []);
  assert.equal(entries.length, 1);
  const parsed = entries[0];
  assert.equal(parsed.direction, 'out');
  assert.equal(parsed.kind, 'sent');
  assert.equal(parsed.name, 'Demo Friend');
  assert.equal(parsed.amount, 1000);
  assert.equal(parsed.fee, 500);
  assert.equal(parsed.trxId, 'DLU99TEST1');
  assert.equal(parsed.note, '01700112233');
});

test('bKash Payment sheet keeps payment kind, store name, account number in note, and skips list dumps', () => {
  const paymentSheet = [
    'পেমেন্ট',
    'বন্ধ',
    'একাউন্ট',
    'Alif Store',
    '01700112244',
    'সময়',
    '06:53pm 29/12/26',
    'পরিমাণ',
    '৳200.00',
    'চার্জ',
    '৳0.00',
    'ট্রানজেকশন আইডি',
    'DLT2TEST01',
    'রেফারেন্স',
    'Groceries',
    'শেয়ার',
    'Scrim',
  ].join('\n');
  const listDump = [
    'পেমেন্ট',
    'Alif Store',
    'TrxID : DLT2TEST01',
    '- ৳200.00',
    'সেন্ড মানি',
    '01800112233',
    'TrxID : DLS0TEST02',
    '- ৳790.00',
  ].join('\n');
  const { entries } = build(
    [
      sms('bKash', listDump, Date.UTC(2026, 11, 30, 12, 0)),
      sms('bKash', paymentSheet, Date.UTC(2026, 11, 30, 12, 1)),
    ],
    [],
  );
  assert.equal(entries.length, 1);
  const e = entries[0];
  assert.equal(e.kind, 'payment');
  assert.equal(e.direction, 'out');
  assert.equal(e.name, 'Alif Store');
  assert.equal(e.note, 'Groceries · 01700112244');
  assert.equal(e.amount, 20000);
  assert.equal(e.fee, 0);
  assert.equal(e.trxId, 'DLT2TEST01');
});

test('authoritative SMS with balance upgrades earlier Accessibility receipt with same TrxID', () => {
  const receiptFirst = sms(
    'bKash',
    [
      'সেন্ড মানি',
      'একাউন্ট',
      'Demo Friend',
      '01700998877',
      'সময়',
      '05:17pm 30/12/26',
      'পরিমাণ',
      '৳100.00',
      'চার্জ',
      '৳5.00',
      'ট্রানজেকশন আইডি',
      'MERGE001TEST',
      'রেফারেন্স',
      'Tea split',
      'শেয়ার',
    ].join('\n'),
    Date.UTC(2026, 11, 30, 11, 17, 2),
  );
  const smsLater = sms(
    'bKash',
    'Send Money Tk 100.00 to 01700998877 successful. Fee Tk 5.00. Balance Tk 1,250.50. TrxID MERGE001TEST at 30/12/2026 17:17',
    Date.UTC(2026, 11, 30, 11, 17, 40),
  );
  const { entries, balances } = build([receiptFirst, smsLater], []);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].trxId, 'MERGE001TEST');
  assert.equal(entries[0].name, 'Demo Friend');
  assert.equal(entries[0].note, 'Tea split · 01700998877');
  assert.equal(entries[0].fee, 500);
  assert.equal(balances.bkash.amount, 125050);
  assert.equal(balances.bkash.estimated, false);
});

test('multi-SIM bKash splits balances by subId and leaves no-SIM alerts unlinked', () => {
  const sim1 = {
    ...sms(
      'bKash',
      'Send Money Tk 100.00 to 01700000011 successful. Fee Tk 0.00. Balance Tk 1,000.00. TrxID SIM1AAAA01 at 30/12/2026 10:00',
      Date.UTC(2026, 11, 30, 4, 0),
    ),
    subId: 1,
  };
  const sim2 = {
    ...sms(
      'bKash',
      'Payment Tk 200.00 to Shop A successful. Fee Tk 0.00. Balance Tk 2,500.00. TrxID SIM2AAAA02 at 30/12/2026 10:05',
      Date.UTC(2026, 11, 30, 4, 5),
    ),
    subId: 2,
  };
  // Notification without subId must NOT corrupt either SIM when 2 SIMs exist.
  const notifNoSim = sms('bKash', 'Payment Successful\nYou have paid Tk 50.00 to Tea Shop.', Date.UTC(2026, 11, 30, 4, 10));
  const { accounts, balances, entries } = build([sim1, sim2, notifNoSim], []);
  const bkashAccts = accounts.filter((a) => a.wallet === 'bkash');
  assert.equal(bkashAccts.length, 2);
  assert.equal(bkashAccts[0].label, 'bKash · SIM 1');
  assert.equal(bkashAccts[0].amount, 100000);
  assert.equal(bkashAccts[1].label, 'bKash · SIM 2');
  assert.equal(bkashAccts[1].amount, 250000);
  assert.equal(balances.bkash.amount, 350000);
  assert.equal(balances.bkash.estimated, false);
  const unlinked = entries.find((e) => e.name === 'Tea Shop');
  assert.equal(unlinked.accountKey, '');
});

test('multi-account bank splits by masked A/C suffix and excludes credit card limits from Total bank', () => {
  const acct1 = sms(
    'BRAC BANK',
    'Your A/C ***1234 credited BDT 10,000.00 from Salary. Avl Bal BDT 15,000.00.',
    Date.UTC(2026, 11, 30, 4, 0),
  );
  const acct2 = sms(
    'BRAC BANK',
    'Your A/C ***5678 debited BDT 1,000.00 at Shop B. Avl Bal BDT 8,000.00.',
    Date.UTC(2026, 11, 30, 4, 5),
  );
  const card = sms(
    'BRAC BANK',
    'Your Credit Card ending 4321 debited BDT 500.00 at Cafe C. Avl Limit BDT 50,000.00.',
    Date.UTC(2026, 11, 30, 4, 10),
  );
  const { accounts, balances, bankBalances } = build([acct1, acct2, card], []);
  assert.equal(bankBalances.length, 2);
  assert.equal(balances.bank.amount, 2300000); // 15,000 + 8,000 ONLY (excludes 50,000 credit limit!)
  const cardAcct = accounts.find((a) => a.isCard);
  assert.ok(cardAcct);
  assert.equal(cardAcct.label, 'BRAC Bank Card ·•4321');
});

test('12-hour AM/PM slash dates, midnight sorting, and sub-minute live SMS ordering', () => {
  const t1215am = Date.parse('2026-12-31T00:15:00+06:00');
  const t0340am = Date.parse('2026-12-31T03:40:00+06:00');
  const t034045am = Date.parse('2026-12-31T03:40:45+06:00');
  const midnightMsg = sms(
    'bKash',
    'Payment Tk 100.00 to Midnight Cafe successful. Balance Tk 900.00. TrxID AM121501 at 31/12/2026 12:15 AM',
    t1215am + 10000,
  );
  const earlyMsg = sms(
    'bKash',
    'Payment Tk 200.00 to Early Shop successful. Balance Tk 700.00. TrxID AM034001 at 31/12/2026 03:40 AM',
    t0340am + 10000,
  );
  const newerSameMin = sms(
    'bKash',
    'Send Money Tk 50.00 to 01700009999 successful. Balance Tk 650.00. TrxID AM034002 at 31/12/2026 03:40 AM',
    t034045am,
  );
  const { entries } = build([midnightMsg, earlyMsg, newerSameMin], []);
  assert.equal(entries.length, 3);
  assert.equal(entries[0].trxId, 'AM034002');
  assert.equal(entries[1].trxId, 'AM034001');
  assert.equal(entries[2].trxId, 'AM121501');
});

test('future-shifted timestamps are clamped to received time', () => {
  const received = Date.parse('2026-12-31T03:40:00+06:00');
  const futureDate = sms(
    'bKash',
    'Payment Tk 120.00 to Future Bug Shop successful. Balance Tk 500.00. TrxID FUT00001 at 31/12/2026 03:40 PM',
    received,
  );
  const normalPrev = sms(
    'bKash',
    'Payment Tk 80.00 to Earlier Shop successful. Balance Tk 620.00. TrxID FUT00002 at 31/12/2026 03:20 AM',
    received - 20 * 60_000,
  );
  const { entries } = build([futureDate, normalPrev], []);
  const fut = entries.find((e) => e.trxId === 'FUT00001');
  assert.ok(fut.time <= received + 15 * 60_000);
  assert.equal(entries[0].trxId, 'FUT00001');
});

test('skipped OTP, reserved hold, and list dumps with Balance never overwrite anchors', () => {
  const t0 = Date.parse('2026-12-30T10:00:00+06:00');
  const real = sms(
    'bKash',
    'Payment Tk 100.00 to Real Shop successful. Fee Tk 0.00. Balance Tk 2,500.00. TrxID SKP00001 at 30/12/2026 10:00',
    t0,
  );
  const otp = sms(
    'bKash',
    'Your OTP is 123456 for Payment Tk 500.00. Balance Tk 9,999.00.',
    t0 + 60_000,
  );
  const hold = sms(
    'bKash',
    'Payment of Tk 300.00 is being reserved for Demo. Balance Tk 8,888.00. TrxID SKP00002 at 30/12/2026 10:02',
    t0 + 120_000,
  );
  const { balances } = build([real, otp, hold], []);
  assert.equal(balances.bkash.amount, 250000);
  assert.equal(balances.bkash.estimated, false);
});

test('outgoing bank transfer keeps source account suffix and ignores recipient account', () => {
  const xfer = sms(
    'BRAC BANK',
    'BDT 5,000.00 transferred to A/C ***9999 from Your A/C ***1234. Avl Bal BDT 20,000.00.',
    Date.parse('2026-12-30T12:00:00+06:00'),
  );
  const { bankBalances, accounts } = build([xfer], []);
  assert.equal(bankBalances.length, 1);
  assert.equal(accounts[0].accountSuffix, '1234');
  assert.equal(bankBalances[0].amount, 2000000);
});

test('debit card with Avl Bal stays in Total balance (isCard = false)', () => {
  const debit = sms(
    'CITY BANK',
    'Your Debit Card ending 5544 debited BDT 1,000.00 at Unimart. Avl Bal: BDT 14,500.00.',
    Date.parse('2026-12-30T14:00:00+06:00'),
  );
  const { accounts, balances } = build([debit], []);
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].isCard, false);
  assert.equal(balances.bank.amount, 1450000);
});

test('bKash Add Money from bank debits bank balance when no bank SMS arrives, without double-debiting', () => {
  const t0 = Date.parse('2026-12-30T10:00:00+06:00');
  const bankAnchor = sms(
    'AB BANK',
    'Your A/C ***1111 credited BDT 10,000.00 from Salary. Avl Bal: BDT 20,000.00.',
    t0,
  );
  const addMoney = sms(
    'bKash',
    'You have received deposit from iBanking of Tk 3,000.00 from AB BANK. Fee Tk 0.00. Balance Tk 5,000.00. TrxID ADD00001 at 30/12/2026 11:00',
    t0 + 3600_000,
  );
  const rolled = build([bankAnchor, addMoney], []);
  assert.equal(rolled.balances.bank.amount, 1700000);
  assert.equal(rolled.balances.bank.estimated, true);
  assert.equal(rolled.balances.bank.deltaAmount, -300000);
  assert.equal(rolled.balances.bkash.amount, 500000);

  // If the bank also sends its own debit SMS, do not subtract twice.
  const bankDebit = sms(
    'AB BANK',
    'Your A/C ***1111 debited BDT 3,000.00 for transfer to bKash. Avl Bal: BDT 17,000.00.',
    t0 + 3660_000,
  );
  const exact = build([bankAnchor, addMoney, bankDebit], []);
  assert.equal(exact.balances.bank.amount, 1700000);
  assert.equal(exact.balances.bank.estimated, false);
  assert.equal(exact.balances.bank.deltaAmount, 0);
});

test('unlinkedEntries surfaces ambiguous multi-SIM notifications after earliest balance anchor', () => {
  const t0 = Date.parse('2026-12-30T10:00:00+06:00');
  const sim1 = {
    ...sms('bKash', 'Payment Tk 100.00 to A. Balance Tk 1,000.00. TrxID UNL00001 at 30/12/2026 10:00', t0),
    subId: 1,
  };
  const sim2 = {
    ...sms('bKash', 'Payment Tk 200.00 to B. Balance Tk 2,000.00. TrxID UNL00002 at 30/12/2026 10:05', t0 + 300_000),
    subId: 2,
  };
  const noSim = sms('bKash', 'Payment Successful\nYou have paid Tk 50.00 to Ambiguous Shop.', t0 + 600_000);
  const { unlinkedEntries } = build([sim1, sim2, noSim], []);
  assert.equal(unlinkedEntries.length, 1);
  assert.equal(unlinkedEntries[0].name, 'Ambiguous Shop');
});

test('defaultAccounts routes no-subId bKash alerts to chosen SIM and lets per-entry overrides win', () => {
  const t0 = Date.parse('2026-12-30T10:00:00+06:00');
  const sim1 = {
    ...sms('bKash', 'Payment Tk 100.00 to A. Balance Tk 1,000.00. TrxID DEF00001 at 30/12/2026 10:00', t0),
    subId: 1,
  };
  const sim2 = {
    ...sms('bKash', 'Payment Tk 200.00 to B. Balance Tk 2,000.00. TrxID DEF00002 at 30/12/2026 10:05', t0 + 300_000),
    subId: 2,
  };
  const notif1 = sms('bKash', 'Payment Successful\nYou have paid Tk 50.00 to Coffee Shop.', t0 + 600_000);
  const notif2 = sms('bKash', 'Payment Successful\nYou have paid Tk 150.00 to Book Shop.', t0 + 900_000);
  const { accounts, unlinkedEntries } = build([sim1, sim2, notif1, notif2], [], {
    defaultAccounts: { bkash: 'bkash:sub:1' },
    entryOverrides: {
      [`s${notif2.id}`]: { entryId: `s${notif2.id}`, category: null, label: null, accountKey: 'bkash:sub:2' },
    },
  });
  const a1 = accounts.find((a) => a.key === 'bkash:sub:1');
  const a2 = accounts.find((a) => a.key === 'bkash:sub:2');
  assert.equal(a1.amount, 95000); // 1000 - 50
  assert.equal(a1.deltaAmount, -5000);
  assert.equal(a2.amount, 185000); // 2000 - 150 (override wins!)
  assert.equal(a2.deltaAmount, -15000);
  assert.equal(unlinkedEntries.length, 0);
});

test('defaultAccounts routes ambiguous bank notifications to the chosen bank account', () => {
  const t0 = Date.parse('2026-12-30T10:00:00+06:00');
  const a1 = sms('BRAC BANK', 'Your A/C ***1234 credited BDT 10,000.00. Avl Bal BDT 15,000.00.', t0);
  const a2 = sms('BRAC BANK', 'Your A/C ***5678 debited BDT 1,000.00. Avl Bal BDT 8,000.00.', t0 + 60_000);
  const notifNoSuffix = sms('BRAC BANK', 'Payment Successful\nPaid BDT 500.00 to Online Store.', t0 + 120_000);
  const { accounts, unlinkedEntries } = build([a1, a2, notifNoSuffix], [], {
    defaultAccounts: { 'bank:brac bank': 'bank:brac bank:1234' },
  });
  const acct1 = accounts.find((a) => a.key === 'bank:brac bank:1234');
  const acct2 = accounts.find((a) => a.key === 'bank:brac bank:5678');
  assert.equal(acct1.amount, 1450000);
  assert.equal(acct2.amount, 800000);
  assert.equal(unlinkedEntries.length, 0);
});
