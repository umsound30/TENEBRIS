import test from 'node:test';
import assert from 'node:assert/strict';
import { Journal } from '../src/systems/Journal.js';

test('journal can detect a clue before and after discovery', () => {
  const journal = Object.create(Journal.prototype);
  journal.entries = [];
  assert.equal(journal.has('resonance-ledger'), false);
  journal.add('resonance-ledger', "Elias's resonance ledger", 'A measured echo remains.');
  assert.equal(journal.has('resonance-ledger'), true);
});

test('re-reading a clue does not duplicate the journal entry', () => {
  const journal = Object.create(Journal.prototype);
  journal.entries = [];
  journal.add('parish-register', 'The parish register', 'The bell rang without a bellman.');
  journal.add('parish-register', 'Changed title should not replace the original', 'Duplicate text.');
  assert.equal(journal.entries.length, 1);
  assert.equal(journal.entries[0].title, 'The parish register');
});
