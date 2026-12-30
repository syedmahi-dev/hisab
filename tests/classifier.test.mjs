import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

const source = stripTypeScriptTypes(readFileSync(new URL('../src/classifier.ts', import.meta.url), 'utf8'));
const { featuresOf, trainClassifier, trainKindClassifier } = await import(
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
);

const CASES = [
  ['Kacchi Bhai', 'food'],
  ['Dhaka VPS Cloud', 'tech'],
  ['Green Line Bus Ticket', 'transport'],
  ['Lazz Pharma', 'health'],
  ['Basa Bhara', 'housing'],
  ['Star Tech', 'tech'],
  ['Pathao Parcel', 'shopping'],
  ['Chaldal Bazar', 'groceries'],
  ['DESCO Electric Bill', 'bills'],
  ['MyGP Flexiload', 'internet'],
  ['AmberIT', 'internet'],
  ['FevHost', 'tech'],
  ['Shohoj Limited', 'transport'],
];

test('classifies unseen Bangladesh merchants and Banglish phrases', () => {
  const clf = trainClassifier();
  for (const [text, expected] of CASES) {
    const pred = clf.predict(text);
    assert.ok(pred, `expected prediction for "${text}"`);
    assert.equal(pred.category, expected, `"${text}" -> ${pred.category} (expected ${expected})`);
  }
});

test('returns null for bare phone numbers or unknown gibberish', () => {
  const clf = trainClassifier();
  assert.equal(clf.predict('01712345678'), null);
  assert.equal(clf.predict('016****0006'), null);
  assert.equal(clf.predict('zxqjvkp'), null);
  assert.equal(featuresOf('01712345678').length, 0);
});

test('learns on-device from user-labeled samples and custom categories', () => {
  const clf = trainClassifier([
    { text: 'Cat Clinic Vet Care', category: 'custom_pets', weight: 4 },
    { text: 'Pet Food BD', category: 'custom_pets', weight: 4 },
  ]);
  const pred = clf.predict('Vet Clinic');
  assert.ok(pred, 'expected prediction for Vet Clinic');
  assert.equal(pred.category, 'custom_pets');
});

test('kind classifier learns Sent -> Payment transition and skips bare phone numbers', () => {
  const clf = trainKindClassifier([
    { text: 'Alif Store grocery shop', fromKind: 'sent', toKind: 'payment', weight: 5 },
    { text: 'Rimon Store shop', fromKind: 'sent', toKind: 'payment', weight: 5 },
    { text: '01712345678', fromKind: 'sent', toKind: 'sent', weight: 1 },
    { text: 'Family mom home', fromKind: 'sent', toKind: 'sent', weight: 1 },
  ]);
  assert.equal(clf.taughtCount, 2);
  const pred = clf.predictKind('sent', 'Karim Store');
  assert.ok(pred, 'expected ML kind prediction for Karim Store');
  assert.equal(pred.kind, 'payment');
  assert.equal(clf.predictKind('sent', '01799999999'), null);
  assert.equal(clf.predictKind('sent', 'Random unknown xyz'), null);
  // Must NOT flip an unrelated name merely sharing a 3-letter fragment ("sto" in "history").
  assert.equal(clf.predictKind('sent', 'History Friend'), null);
});
