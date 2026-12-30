import { test } from 'node:test';
import assert from 'node:assert/strict';
import { icmsComCbsIbs } from '../index.js';

test('R$ 100 com ICMS de 18% e CBS + IBS de 10,5%: conta feita à mão', () => {
  const r = icmsComCbsIbs({ valor: 100, icms: 18, cbs: 10.4, ibs: 0.1 });
  // fora: base 100 / 0,82 = 121,9512; ICMS 21,9512; total 100 + 10,50 + 21,95 = 132,45
  assert.deepEqual(r.fora, { baseIcms: 121.95, icms: 21.95, cbsIbs: 10.5, total: 132.45 });
  // dentro: base 110,50 / 0,82 = 134,7561; ICMS 24,2561; total 100 + 10,50 + 24,26 = 134,76
  assert.deepEqual(r.dentro, { baseIcms: 134.76, icms: 24.26, cbsIbs: 10.5, total: 134.76 });
  assert.equal(r.diferenca, 2.3);          // 0,18 × 10,50 / 0,82 = 2,3049
  assert.equal(r.diferencaPct, 1.74);      // 2,3049 / 132,4512
});

test('sem CBS e IBS (alíquota zero) os dois cenários são iguais', () => {
  const r = icmsComCbsIbs({ valor: 50, icms: 12, cbs: 0, ibs: 0 });
  assert.deepEqual(r.fora, r.dentro); assert.equal(r.diferenca, 0); assert.equal(r.fora.icms, 6.82);  // 50 / 0,88 × 0,12
});

test('ICMS zero: a base não muda o total', () => {
  const r = icmsComCbsIbs({ valor: 200, icms: 0 });
  assert.equal(r.fora.total, r.dentro.total); assert.equal(r.fora.total, 221);  // 200 + 10,5%
});

test('entradas inválidas', () => {
  assert.ok(icmsComCbsIbs({ valor: 0, icms: 18 }).erro); assert.ok(icmsComCbsIbs({ valor: 100, icms: 100 }).erro); assert.ok(icmsComCbsIbs({ valor: 100 }).erro);
});
