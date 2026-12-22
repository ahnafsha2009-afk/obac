import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeVerifiedTotalsBySegment,
  formatPaymentMethod,
  isValidSenderNumber,
  isValidTxnId,
  normalizeSenderNumber,
  normalizeTxnId,
  renderEmailTemplate,
} from './payment.ts';
import { findDuplicateTransactionId, validatePaymentSubmission } from '../../server/paymentService.ts';

test('normalizeTxnId and isValidTxnId sanitize and enforce minimum length', () => {
  assert.equal(normalizeTxnId('  ab 12 cd-99  '), 'AB12CD-99');
  assert.equal(isValidTxnId('9K3F7L2M'), true);
  assert.equal(isValidTxnId('1234'), false);
  assert.equal(isValidTxnId(''), false);
});

test('normalizeSenderNumber handles +880 prefix and checks length', () => {
  assert.equal(normalizeSenderNumber('+880 1712-345678'), '01712345678');
  assert.equal(isValidSenderNumber('+8801712345678'), true);
  assert.equal(isValidSenderNumber('01911223344'), true);
  assert.equal(isValidSenderNumber('12345'), false);
});

test('validatePaymentSubmission handles free and paid segments cleanly', () => {
  const free = validatePaymentSubmission(0, {});
  assert.equal(free.ok, true);
  if (free.ok) assert.equal(free.data.paymentMethod, 'free');

  const missing = validatePaymentSubmission(200, { paymentMethod: 'bkash', senderNumber: '01712345678' });
  assert.equal(missing.ok, false);

  const valid = validatePaymentSubmission(200, {
    paymentMethod: 'nagad',
    senderNumber: '+8801812345678',
    transactionId: 'ngd 9922ab',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.paymentMethod, 'nagad');
    assert.equal(valid.data.senderNumber, '01812345678');
    assert.equal(valid.data.transactionIdNorm, 'NGD9922AB');
    assert.equal(valid.data.amount, 200);
  }
});

test('findDuplicateTransactionId blocks pending/verified reuse and allows rejected resubmission', () => {
  const rows = [
    { id: '1', regId: 'REG-1', transactionId: 'TXN123456', status: 'verified' },
    { id: '2', regId: 'REG-2', transactionId: 'TXN654321', status: 'pending' },
    { id: '3', regId: 'REG-3', transactionId: 'TXNREJECT1', status: 'rejected' },
  ];
  assert.ok(findDuplicateTransactionId(rows, 'txn123456'));
  assert.ok(findDuplicateTransactionId(rows, ' txn 654321 '));
  assert.equal(findDuplicateTransactionId(rows, 'TXN123456', 'REG-1'), undefined);
  assert.equal(findDuplicateTransactionId(rows, 'TXNREJECT1'), undefined);
});

test('computeVerifiedTotalsBySegment sums verified amounts only', () => {
  const res = computeVerifiedTotalsBySegment(
    [
      { segment: 'Lensation', segmentSlug: 'lensation', fee: 200, status: 'verified' },
      { segment: 'Lensation', segmentSlug: 'lensation', fee: 200, status: 'pending' },
      { segment: 'Obstacle Ground', segmentSlug: 'obstacle-ground', fee: 300, status: 'verified' },
      { segment: 'Obstacle Ground', segmentSlug: 'obstacle-ground', fee: 300, status: 'rejected' },
    ],
    [
      { slug: 'lensation', name: 'Lensation', fee: 200 },
      { slug: 'obstacle-ground', name: 'Obstacle Ground', fee: 300 },
    ]
  );
  assert.equal(res.grandTotalVerified, 500);
  assert.equal(res.totalVerifiedCount, 2);
  assert.equal(res.perSegment.lensation.verifiedAmount, 200);
  assert.equal(res.perSegment.lensation.pendingCount, 1);
  assert.equal(res.perSegment['obstacle-ground'].rejectedCount, 1);
  assert.equal(formatPaymentMethod('bkash', 200), 'bKash');
  assert.equal(formatPaymentMethod('bkash', 0), 'Free');
});

test('renderEmailTemplate replaces placeholders cleanly', () => {
  const out = renderEmailTemplate('Hi {{name}}, ticket {{ticketId}} for {{segments}}.', {
    name: 'Tanvir',
    ticketId: 'NAF27-TANVIR',
    segments: 'Lensation',
  });
  assert.equal(out, 'Hi Tanvir, ticket NAF27-TANVIR for Lensation.');
});
