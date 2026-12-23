import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inss, irrf, salarioLiquido, decimoTerceiro, ferias, horaExtra } from '../index.js';

test('INSS: teto de 2026 desconta R$ 988,09', () => {
  assert.equal(inss(8475.55), 988.09);
  assert.equal(inss(20000), 988.09);
});

test('INSS: salário mínimo e faixas intermediárias', () => {
  assert.equal(inss(1621), 121.58);
  assert.equal(inss(3000), 248.6);
  assert.equal(inss(5000), 501.51);
});

test('IRRF: exemplo oficial da Receita (R$ 6.000 com desconto simplificado)', () => {
  const r = irrf(6000, 0); // força simplificado
  assert.equal(r.base, 5392.8);
  assert.equal(r.impostoTabela, 574.29);
  assert.equal(r.reducao, 179.75);
  assert.equal(r.imposto, 394.54);
});

test('IRRF: quem ganha até R$ 5.000 fica isento', () => {
  assert.equal(salarioLiquido({ salario: 5000 }).ir.imposto, 0);
  assert.equal(salarioLiquido({ salario: 4000 }).ir.imposto, 0);
});

test('IRRF: acima de R$ 7.350 não há redutor', () => {
  const r = salarioLiquido({ salario: 10000 });
  assert.equal(r.ir.reducao, 0);
  // base = 10000 - 988,09 = 9011,91 → 9011,91 × 27,5% − 908,73
  assert.equal(r.ir.imposto, 1569.55);
});

test('13º: salário de R$ 3.000, ano completo', () => {
  const r = decimoTerceiro({ salario: 3000 });
  assert.equal(r.primeiraParcela, 1500);
  assert.equal(r.inss, 248.6);
  assert.equal(r.ir.imposto, 0); // redutor zera (bruto ≤ 5.000)
  assert.equal(r.segundaParcela, 1251.4);
});

test('13º proporcional a 6 meses', () => {
  assert.equal(decimoTerceiro({ salario: 2400, meses: 6 }).bruto, 1200);
});

test('Férias: 30 dias de R$ 3.000 = 4.000 brutos', () => {
  const r = ferias({ salario: 3000 });
  assert.equal(r.valorFerias, 3000);
  assert.equal(r.terco, 1000);
  assert.equal(r.bruto, 4000);
});

test('Férias: abono pecuniário de 10 dias é isento', () => {
  const r = ferias({ salario: 3000, diasVendidos: 10 });
  assert.equal(r.gozados, 20);
  assert.equal(r.abono, 1000);
  assert.equal(r.inss, inss(2000 + 666.67));
});

test('Hora extra com DSR', () => {
  const r = horaExtra({ salario: 2200, jornadaMensal: 220, horas50: 10, diasUteis: 25, domingosFeriados: 5 });
  assert.equal(r.valorHora, 10);
  assert.equal(r.v50, 150);
  assert.equal(r.dsr, 30);
  assert.equal(r.total, 180);
});

test('Exemplo publicado na página: salário de R$ 6.000', () => {
  const r = salarioLiquido({ salario: 6000 });
  assert.equal(r.inss, 641.51);
  assert.equal(r.ir.reducao, 179.75);
  assert.equal(r.ir.imposto, 385.1);
  assert.equal(r.liquido, 4973.39);
});
