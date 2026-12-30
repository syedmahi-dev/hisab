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
    { direction: 'out', kind: 'payment', name: 'DEMO SCHOOL', amount: 500, fee: 0, time: at('2026-12-23T14:22') }],
  ['Rocket cash out', '16216',
    'B2C: Cash-Out to A/C: ***460 Tk2,000.00 Fee:Tk33.40, Your A/C Balance: Tk310.00.TxnId: 7139000013 Date:28-DEC-26 11:30:50 am.',
    { direction: 'out', kind: 'cashout', name: '***460', amount: 2000, fee: 33.4, time: at('2026-12-28T11:30') }],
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
  const bnNotif = sms('bKash', 'পেমেন্ট সফল\nআপনি Alif Store কে ৳২০০.০০ পেমেন্ট করেছেন।', NOW + 60000);
  const promo = sms('bKash', 'Payment Successful offer! Enjoy up to Tk 500 cashback discount today. Tap to avail.', NOW + 120000);
  const { entries } = build([enNotif, shortPaid, shortSent, shortCompleted, bnNotif, promo], []);
  assert.equal(entries.length, 5);
  assert.equal(entries.find((e) => e.amount === 20000).name, 'Alif Store');
  assert.equal(entries.find((e) => e.amount === 20000).kind, 'payment');
  assert.equal(entries.find((e) => e.amount === 25000).name, 'Demo Cafe');
  assert.equal(entries.find((e) => e.amount === 12000).kind, 'payment');
  assert.equal(entries.find((e) => e.amount === 50000).kind, 'sent');
  assert.equal(entries.find((e) => e.amount === 30000).kind, 'payment');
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
