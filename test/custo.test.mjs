import { test } from 'node:test';
import assert from 'node:assert/strict';
import { custoFuncionario } from '../index.js';

// Conferido à mão: no ano, 12 salários + 13º + férias com 1/3 + FGTS sobre tudo isso + VT.
test('custo do funcionário no Simples (Anexos I-III, V): sem INSS patronal', () => {
  const r = custoFuncionario({ salario: 3000, regime: 'simples', valeTransporte: 300 });
  assert.equal(r.anual, 36000 + 3000 + 4000 + 0.08 * 43000 + 12 * 120); // 47.880
  assert.equal(r.mensal, 3990);
  assert.equal(r.multiplicador, 1.33);
});
test('Simples Anexo IV paga 20% + RAT, sem terceiros', () => {
  const r = custoFuncionario({ salario: 3000, regime: 'simplesIV', rat: 2 });
  const v = Object.fromEntries(r.itens.map((i) => [i.rotulo, i.valor]));
  assert.equal(v['INSS patronal (20%)'], 716.67); // 20% de 3.583,33
  assert.equal(v['RAT (2%)'], 71.67);
  assert.equal(v['Terceiros (5,8%)'], undefined);
});
test('Lucro Presumido/Real: 20% + RAT + terceiros', () => {
  const r = custoFuncionario({ salario: 3000, regime: 'normal', rat: 2, terceiros: 5.8 });
  assert.equal(r.mensal, 3000 + 250 + 333.33 + 286.67 + 716.67 + 71.67 + 207.83);
});
test('vale-transporte: empresa paga só o que passa de 6% do salário', () => {
  assert.equal(custoFuncionario({ salario: 3000, valeTransporte: 150 }).itens.some((i) => i.rotulo.startsWith('Vale')), false);
});
