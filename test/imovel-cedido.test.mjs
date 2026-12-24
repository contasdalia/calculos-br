import test from 'node:test';
import assert from 'node:assert/strict';
import { imovelCedido } from '../index.js';
test('residencial de R$ 1 milhão cedido de graça: conta à mão', () => {
  const r = imovelCedido({ valorReferencia: 1000000 });
  assert.equal(r.aliquota, 3.15);
  assert.deepEqual(r.min, { pct: 0.35, mercado: 3500, base: 3500, imposto: 110.25, impostoAno: 1323, comRedutor: 89.74 }); // (3.500 − 651) × 3,15%
  assert.deepEqual(r.max, { pct: 0.8, mercado: 8000, base: 8000, imposto: 252, impostoAno: 3024, comRedutor: 231.49 });
  assert.equal(r.situacao, 'abaixo');
});
test('comercial e rural usam as próprias faixas, sem redutor', () => {
  const c = imovelCedido({ valorReferencia: 1000000, uso: 'comercial' }), u = imovelCedido({ valorReferencia: 1000000, uso: 'rural' });
  assert.deepEqual([c.min.imposto, c.max.imposto, c.min.comRedutor], [141.75, 315, 141.75]);
  assert.deepEqual([u.min.imposto, u.max.imposto], [94.5, 204.75]);
});
test('aluguel cobrado: dentro da faixa e acima dela', () => {
  const d = imovelCedido({ valorReferencia: 1000000, cobrado: 5000 }), a = imovelCedido({ valorReferencia: 1000000, cobrado: 9000 });
  assert.equal(d.situacao, 'dentro'); assert.equal(d.min.base, 5000); assert.equal(d.max.base, 8000);
  assert.equal(a.situacao, 'acima'); assert.equal(a.min.imposto, a.max.imposto);
});
test('entradas inválidas', () => { assert.ok(imovelCedido({ valorReferencia: 0 }).erro); assert.ok(imovelCedido({ valorReferencia: 1, uso: 'x' }).erro); });
