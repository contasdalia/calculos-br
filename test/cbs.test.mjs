import { test } from 'node:test';
import assert from 'node:assert/strict';
import { precoCBS } from '../index.js';

test('presumido: R$ 100 com R$ 40 de compras mantém margem de R$ 56,35', () => {
  const r = precoCBS({ preco: 100, regime: 'presumido', compras: 40 });
  assert.equal(r.margem, 56.35);
  assert.equal(r.ano2027.valorSemTributo, 96.35);
  assert.equal(r.ano2027.precoFinal, 107.24); // 96,35 × 1,113 = 107,237…
  assert.equal(r.ano2027.tributoLiquido, 6.37); // 10,89 − 4,52
  assert.equal(r.variacao, 7.24);
});

test('real: crédito de 9,25% nas compras hoje e crédito integral em 2027', () => {
  const r = precoCBS({ preco: 100, regime: 'real', compras: 40 });
  assert.equal(r.hoje.credito, 3.7);
  assert.equal(r.hoje.tributo, 5.55);
  assert.equal(r.margem, 54.45);
  assert.equal(r.ano2027.valorSemTributo, 90.75);
  assert.equal(r.ano2027.precoFinal, 101); // 90,75 × 1,113 = 101,00475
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
