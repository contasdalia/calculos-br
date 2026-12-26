import test from 'node:test';
import assert from 'node:assert/strict';
import { creditoPresumido } from '../index.js';
test('frete de autônomo de R$ 10 mil: fórmula do art. 253', () => {
  const r = creditoPresumido({ valor: 10000 });
  assert.deepEqual([r.cbs, r.ibs, r.total, r.liquido], [428.79, 5.4, 434.19, 9565.81]); // 448 ÷ 1,0448; 5,4 ÷ 1,00054
  assert.equal(r.contaErrada, 453.4);
});
test('soja (grupo 2) de R$ 100 mil', () => {
  const r = creditoPresumido({ valor: 100000, tipo: 'rural2' });
  assert.deepEqual([r.cbs, r.ibs], [2524.61, 24.99]); // 2.590 ÷ 1,0259; 25 ÷ 1,00025
});
test('entradas inválidas', () => { assert.ok(creditoPresumido({ valor: 0 }).erro); assert.ok(creditoPresumido({ valor: 1, tipo: 'x' }).erro); });
