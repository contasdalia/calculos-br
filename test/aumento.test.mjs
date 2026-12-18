import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aumentoSalarial } from '../index.js';

// Valores conferidos à mão com as tabelas de 2026 (INSS progressivo; IR com redutor da Lei 15.270).
// 6.000 → 6.500: INSS 641,51 → 711,51 (+70,00, faixa de 14%). IR: base 5.358,49 → 5.788,49; tabela 27,5% − 908,73
// = 564,85 → 683,10; redutor 978,62 − 0,133145 × salário = 179,75 → 113,18; IR 385,10 → 569,92(5). Fica 245,17.
test('aumento de R$ 500 em R$ 6.000: fica R$ 245,17 (faixa do redutor)', () => {
  const r = aumentoSalarial({ salario: 6000, aumento: 500 });
  assert.equal(r.inss, 70);
  assert.equal(r.ir, 184.83);
  assert.equal(r.fica, 245.17);
  assert.equal(r.ficaPct, 49.03);
  assert.equal(r.faixaRedutor, true);
});

test('percentual: 10% sobre R$ 3.000 = R$ 300; fora da faixa do redutor', () => {
  const r = aumentoSalarial({ salario: 3000, aumentoPct: 10 });
  assert.equal(r.aumento, 300);
  assert.equal(r.ir, 0);
  assert.equal(r.inss, 36); // 12% na faixa de R$ 2.902,84 a R$ 4.354,27
  assert.equal(r.fica, 264);
  assert.equal(r.faixaRedutor, false);
});

test('acima do teto do INSS: só o IR de 27,5% sai do aumento', () => {
  const r = aumentoSalarial({ salario: 9000, aumento: 500 });
  assert.equal(r.inss, 0);
  assert.equal(r.ir, 137.5);
  assert.equal(r.fica, 362.5);
});

test('validação', () => {
  assert.ok(aumentoSalarial({ salario: 0, aumento: 100 }).erro);
  assert.ok(aumentoSalarial({ salario: 3000 }).erro);
});
