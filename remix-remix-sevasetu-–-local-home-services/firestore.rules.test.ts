import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));

test('firestore.rules includes global default-deny safety net', () => {
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules covers every collection in firebase-blueprint.json', () => {
  const expectedMatches = [
    'match /users/{userId}',
    'match /provider_private/{docId}',
    'match /providers_public/{providerId}',
    'match /categories/{categoryId}',
    'match /services/{serviceId}',
    'match /bookings/{bookingId}',
    'match /reviews/{reviewId}',
  ];
  for (const m of expectedMatches) {
    assert.ok(rulesContent.includes(m), `Missing match block: ${m}`);
  }
  assert.ok(Object.keys(blueprint.firestore).length >= 7);
});

test('firestore.rules enforces email_verified check, isValidId, and existsAfter atomicity', () => {
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesContent.includes('function isValidId(id)'));
  assert.ok(rulesContent.includes('existsAfter(/databases/$(database)/documents/reviews/'));
  assert.ok(rulesContent.includes('affectedKeys().hasOnly('));
});
