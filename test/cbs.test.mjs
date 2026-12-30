import { test } from 'node:test';
import assert from 'node:assert/strict';
import { precoCBS } from '../index.js';

test('presumido: R$ 100 com R$ 40 de compras mantém margem de R$ 56,35', () => {
  const r = precoCBS({ preco: 100, regime: 'presumido', compras: 40 });
  assert.equal(r.margem, 56.35);
  assert.equal(r.ano2027.valorSemTributo, 96.35);
  assert.equal(r.ano2027.precoFinal, 106.47); // 96,35 × 1,105 (CBS 10,4% + IBS 0,1%) = 106,46675
  assert.equal(r.ano2027.tributoLiquido, 5.92); // 96,35 × 10,5% − 40 × 10,5% = 10,11675 − 4,2 = 5,91675
  assert.equal(r.variacao, 6.47); // 106,46675 / 100 − 1 = 6,46675%
});

test('real: crédito de 9,25% nas compras hoje e crédito integral em 2027', () => {
  const r = precoCBS({ preco: 100, regime: 'real', compras: 40 });
  assert.equal(r.hoje.credito, 3.7);
  assert.equal(r.hoje.tributo, 5.55);
  assert.equal(r.margem, 54.45);
  assert.equal(r.ano2027.valorSemTributo, 90.75);
  assert.equal(r.ano2027.precoFinal, 100.28); // 90,75 × 1,105 = 100,27875
});

test('redução no custo das compras baixa o preço necessário', () => {
  const a = precoCBS({ preco: 100, regime: 'presumido', compras: 40 });
  const b = precoCBS({ preco: 100, regime: 'presumido', compras: 40, reducaoCompras: 5 });
  assert.equal(b.ano2027.custo, 38);
  assert.ok(b.ano2027.precoFinal < a.ano2027.precoFinal);
});

test('validações', () => {
  assert.ok(precoCBS({ preco: 0 }).erro);
  assert.ok(precoCBS({ preco: 100, regime: 'simples' }).erro);
  assert.ok(precoCBS({ preco: 100, compras: 120 }).erro);
});

test('produto com PIS/Cofins zerado hoje (cesta básica, monofásico na revenda)', () => {
  // arroz no Presumido: hoje sem PIS/Cofins, em 2027 alíquota zero → margem 30 − 22 = 8 e o preço não muda
  const z = precoCBS({ preco: 30, regime: 'presumido', compras: 22, cbs: 0, ibs: 0, pisCofins: 0 });
  assert.equal(z.margem, 8); assert.equal(z.ano2027.precoFinal, 30); assert.equal(z.variacao, 0);
  // monofásico no Lucro Real, redução de 60%: sem crédito hoje; margem 4 − 2,4 = 1,6; preço = 4 × 1,042 = 4,168 → 4,17
  const m = precoCBS({ preco: 4, regime: 'real', compras: 2.4, cbs: 10.4 * 0.4, ibs: 0.1 * 0.4, pisCofins: 0 });
  assert.equal(m.hoje.credito, 0); assert.equal(m.margem, 1.6); assert.equal(m.ano2027.precoFinal, 4.17);
  // sem o parâmetro, vale o do regime
  assert.deepEqual(precoCBS({ preco: 100, compras: 40, pisCofins: 3.65 }), precoCBS({ preco: 100, compras: 40 }));
  assert.ok(precoCBS({ preco: 100, pisCofins: -1 }).erro); assert.ok(precoCBS({ preco: 100, pisCofins: 101 }).erro);
});
