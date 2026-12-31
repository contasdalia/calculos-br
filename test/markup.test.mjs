import { test } from 'node:test';
import assert from 'node:assert/strict';
import { precoPorMarkup, icmsComCbsIbs } from '../index.js';

test('custo R$ 50, margem 20%, despesas 10%, sem ICMS: conta à mão', () => {
  // k = 1,105; valor = 50 ÷ (1 − 0,30 × 1,105) = 50 ÷ 0,6685 = 74,7943; total = 82,6477
  const r = precoPorMarkup({ custo: 50, margem: 20, despesas: 10, cbs: 10.4, ibs: 0.1 });
  assert.equal(r.valorSemTributos, 74.79); assert.equal(r.cbsIbs, 7.85); assert.equal(r.icms, 0); assert.equal(r.total, 82.65);
  assert.equal(r.lucro, 16.53); assert.equal(r.despesas, 8.26); assert.equal(r.markup, 1.65);
  // fecha: valor − custo − despesas − lucro = 0
  assert.ok(Math.abs(74.7943 - 50 - 82.6477 * 0.3) < 0.001);
});

test('com ICMS de 18%, CBS e IBS dentro e fora da base', () => {
  // dentro: k = 1,105 ÷ 0,82 = 1,347561; valor = 50 ÷ (1 − 0,3 × 1,347561) = 83,9328; total = 113,1046
  const d = precoPorMarkup({ custo: 50, margem: 20, despesas: 10, icms: 18, cbs: 10.4, ibs: 0.1 });
  assert.equal(d.valorSemTributos, 83.93); assert.equal(d.total, 113.1); assert.equal(d.icms, 20.36);
  // fora: k = 1 + 0,105 + 0,18 ÷ 0,82 = 1,324512; valor = 50 ÷ (1 − 0,3973537) = 82,9675; total = 109,8915
  const f = precoPorMarkup({ custo: 50, margem: 20, despesas: 10, icms: 18, cbs: 10.4, ibs: 0.1, cbsIbsNaBaseIcms: false });
  assert.equal(f.valorSemTributos, 82.97); assert.equal(f.total, 109.89); assert.equal(f.icms, 18.21);
  // o ICMS bate com a função da página da base do ICMS
  const c = icmsComCbsIbs({ valor: 83.932834, icms: 18, cbs: 10.4, ibs: 0.1 }); assert.equal(c.dentro.icms, d.icms); assert.equal(c.dentro.total, d.total);
});

test('alíquota zero e sem margem: o preço é o custo', () => {
  assert.equal(precoPorMarkup({ custo: 30, cbs: 0, ibs: 0 }).total, 30);
});

test('entradas que não fecham', () => {
  assert.ok(precoPorMarkup({ custo: 0 }).erro); assert.ok(precoPorMarkup({ custo: 10, margem: 60, despesas: 40 }).erro); assert.ok(precoPorMarkup({ custo: 10, icms: 100 }).erro);
});
