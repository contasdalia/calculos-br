import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CBS2027 } from '../index.js';

// Senado, Resolução 61/2026 (aprovado em 09/12/2026): referência da CBS em 2027 = 10,5%.
// Em 2027 a CBS é a referência menos 0,1 ponto (10,4%) e o IBS de teste é 0,1%.
test('CBS2027: referência 10,5%, CBS 10,4% e IBS 0,1% (Resolução 61/2026)', () => {
  assert.equal(CBS2027.referencia, 10.5);
  assert.equal(CBS2027.cbs, 10.4);
  assert.equal(CBS2027.ibs, 0.1);
  assert.ok(Math.abs(CBS2027.cbs + CBS2027.ibs - CBS2027.referencia) < 1e-9);
  assert.match(CBS2027.fonte, /Resolução do Senado 61\/2026/);
});
