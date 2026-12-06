import assert from 'node:assert/strict';
import { readInquiry, SAMPLE_INQUIRY, EXPLICIT_INQUIRY, GENERIC_INQUIRY } from '../shared/inquiry.mjs';
import { validReply } from '../shared/sample-receipt.mjs';
import { relayReceipt } from '../server/receipt-relay.mjs';

for (const [text, kind, diagram] of [
  [SAMPLE_INQUIRY, 'ambiguous', null], [EXPLICIT_INQUIRY, 'explicit', 'A'],
  ['Left chaise when facing the sofa.', 'explicit', 'A'], ['Right chaise when facing the sofa.', 'explicit', 'B'],
  ['My left when seated on the sofa.', 'explicit', 'B'], ['坐在沙发上，右手边是贵妃位。', 'explicit', 'A'],
  ['面对沙发，要右边的长座。', 'explicit', 'B'], ['Not the left chaise when facing the sofa.', 'ambiguous', null],
  ['A left or a right chaise when seated?', 'ambiguous', null], ['I am sitting in my office. I want a left chaise.', 'ambiguous', null],
  ['We need 12 units, please.', 'open', null], [GENERIC_INQUIRY, 'open', null], ['There is some stock left.', 'open', null],
  ['We left the delivery note on the sofa.', 'open', null], ['Are there four sofas left in stock?', 'open', null],
  ['The sofa looks just right for the showroom.', 'open', null], ['沙发交期十天左右。', 'open', null],
]) {
  const read = readInquiry(text);
  assert.equal(read.kind, kind, text); assert.equal(read.diagram, diagram, text);
}
const r = { id: '1'.repeat(32), key: '2'.repeat(32), rev: 1, choice: 'B', shade: 'ok', note: 'Oat please', time: new Date().toISOString() };
assert.equal(validReply({ ...r, choice: 'answer', note: '' }), false);
assert.equal(relayReceipt('collect', r, 0).reply, null);
assert.equal(relayReceipt('drop', r, 1).ok, true);
assert.deepEqual(relayReceipt('collect', r, 2).reply, r);
assert.equal(relayReceipt('drop', r, 3).status, 200);
assert.equal(relayReceipt('drop', { ...r, choice: 'A' }, 4).status, 409);
assert.equal(relayReceipt('collect', { ...r, rev: 2 }, 5).reply, null);
assert.equal(relayReceipt('collect', r, 1 + 30 * 60_000).reply, null);
assert.equal(relayReceipt('drop', { ...r, note: 'x'.repeat(241) }).status, 400);
console.log('Trade checks passed: viewpoint, open inquiry, version binding, receipt validation, duplicate, conflict and relay expiry.');
