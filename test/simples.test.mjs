import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aliquotaSimples, simplesDentroFora } from '../index.js';

test('alíquota efetiva: Anexo III, RBT12 de R$ 300 mil (faixa 2)', () => {
  const a = aliquotaSimples('III', 300000);
  assert.equal(a.faixa, 2);
  assert.ok(Math.abs(a.aliquotaEfetiva - 0.0808) < 1e-12); // (300.000 × 11,2% − 9.360) / 300.000
  assert.ok(Math.abs(a.fracCBS - 0.0808 * 0.1691) < 1e-12);
});

test('faixa 1 usa a nominal; faixa 5 do Anexo III aplica o teto do ISS', () => {
  assert.equal(aliquotaSimples('I', 100000).aliquotaEfetiva, 0.04);
  const a = aliquotaSimples('III', 3600000); // AE = (756.000 − 125.640) / 3,6 mi = 17,51%
  assert.ok(Math.abs(a.fracCBS - (a.aliquotaEfetiva - 0.05) * 0.232) < 1e-12);
});

test('100% vendas a empresas: por fora compensa (exemplo conferido à mão)', () => {
  const r = simplesDentroFora({ anexo: 'III', rbt12: 300000, receita: 30000, percentualEmpresas: 100, compras: 5000 });
  assert.equal(r.dentro.das, 2424);
  assert.equal(r.dentro.resultado, 22051); // 30.000 − 2.424 − 5.000 × 1,105 (CBS 10,4% + IBS 0,1%) = 30.000 − 2.424 − 5.525
  // p = 8,08% × 17,10% = 1,38168% → V = 30.000 × 0,9861832 = 29.585,496; DAS rem = V × (8,08% − 1,38168%)
  assert.equal(r.fora.valorSemTributo, 29585.5);
  assert.equal(r.fora.dasRemanescente, 1981.73);
  assert.equal(r.fora.resultado, 22603.76); // 29.585,496 − 1.981,73 − 5.000: com 100% para empresas não depende da alíquota
  assert.equal(r.melhor, 'fora');
});

test('100% consumidor final: por dentro compensa', () => {
  const r = simplesDentroFora({ anexo: 'III', rbt12: 300000, receita: 30000, percentualEmpresas: 0, compras: 5000 });
  assert.equal(r.melhor, 'dentro');
});

test('validações', () => {
  assert.ok(simplesDentroFora({ anexo: 'III', rbt12: 5000000, receita: 1000 }).erro);
  assert.ok(simplesDentroFora({ anexo: 'VI', rbt12: 100000, receita: 1000 }).erro);
  assert.ok(simplesDentroFora({ anexo: 'I', rbt12: 100000, receita: 0 }).erro);
});
