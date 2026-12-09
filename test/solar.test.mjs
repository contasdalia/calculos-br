import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solarFioB, percentualFioB, tir, FIOB_DISTRIBUIDORAS } from '../index.js';

// Caso de referência: 300 kWh/mês, R$ 1,00/kWh, Fio B = 30% da tarifa, monofásico (30 kWh),
// HSP 5, rendimento 80%, 30% simultâneo, R$ 3,00/Wp, instalado em 2027, sem reajuste e sem degradação.
const ref = { consumo: 300, tarifa: 1, fioB: 30, ligacao: 'mono', hsp: 5, pr: 80, simultaneidade: 30, custoWp: 3, ano: 2027, reajuste: 0, degradacao: 0 };

test('percentual do Fio B por ano (Lei 14.300, art. 27)', () => {
  assert.equal(percentualFioB(2026), 60);
  assert.equal(percentualFioB(2027), 75);
  assert.equal(percentualFioB(2028), 90);
  assert.equal(percentualFioB(2029), 100); // premissa padrão (art. 17 ainda sem regulamentação)
  assert.equal(percentualFioB(2040, 120), 120); // premissa editável
});

test('dimensionamento: kWp = consumo ÷ (HSP × 30 × rendimento)', () => {
  const r = solarFioB(ref);
  assert.equal(r.kwp, 2.5); // 300 ÷ (5 × 30 × 0,8) = 300 ÷ 120
  assert.equal(r.investimento, 7500); // 2.500 Wp × R$ 3,00
  assert.equal(r.ano1.geracaoMes, 300); // 2,5 × 5 × 30 × 0,8
  assert.equal(solarFioB({ ...ref, hsp: 4.5 }).kwp, 2.78); // 300 ÷ 108 = 2,777…
  assert.equal(solarFioB({ ...ref, kwp: 4 }).kwp, 4); // potência informada pelo usuário
});

test('conta do ano 1 (2027, 75% do Fio B), conferida à mão', () => {
  const a = solarFioB(ref).ano1;
  // simultâneo 30% × 300 = 90; injetado 210; consumido da rede 300 − 90 = 210; compensado 210
  assert.equal(a.autoconsumoMes, 90);
  assert.equal(a.compensadaMes, 210);
  assert.equal(a.contaSem, 300); // 300 kWh × R$ 1,00
  assert.equal(a.contaCom, 47.25); // 210 × 75% × 30% × R$ 1,00 = 47,25 > piso de 30 kWh
  assert.equal(a.contaRegraAntiga, 30); // regra antiga: só o custo de disponibilidade
  assert.equal(a.economia, 3033); // (300 − 47,25) × 12
  assert.equal(a.custoFioB, 207); // (47,25 − 30) × 12
});

test('payback, 25 anos e custo total do Fio B no caso de referência', () => {
  const r = solarFioB(ref);
  // economias: 2027 = 3.033; 2028 = (300 − 56,70) × 12 = 2.919,60; 2029+ = (300 − 63) × 12 = 2.844
  assert.equal(r.anos[1].economia, 2919.6);
  assert.equal(r.anos[2].economia, 2844);
  // acumulado após 2 anos: 5.952,60; falta 1.547,40 ÷ 2.844 = 0,544 → 2,5 anos
  assert.equal(r.payback, 2.5);
  assert.equal(r.economiaTotal, 71364.6); // 5.952,60 + 23 × 2.844
  assert.equal(r.saldo, 63864.6); // 71.364,60 − 7.500
  assert.equal(r.custoFioBTotal, 9635.4); // 207 + 320,40 + 23 × (63 − 30) × 12
  assert.equal(r.veredito, 'sim');
});

test('trifásico: o piso de 100 kWh engole o Fio B', () => {
  const a = solarFioB({ ...ref, ligacao: 'tri' }).ano1;
  assert.equal(a.contaCom, 100); // max(100 × 1,00; 47,25)
  assert.equal(a.contaRegraAntiga, 100);
  assert.equal(a.custoFioB, 0);
  assert.equal(a.economia, 2400); // (300 − 100) × 12
});

test('consumo abaixo do mínimo: solar não reduz a conta', () => {
  const r = solarFioB({ ...ref, consumo: 25 });
  assert.equal(r.ano1.contaSem, 30); // paga 30 kWh mesmo consumindo 25 (art. 290)
  assert.equal(r.ano1.contaCom, 30);
  assert.equal(r.ano1.economia, 0);
  assert.equal(r.payback, null);
  assert.equal(r.veredito, 'nao');
});

test('degradação e reajuste no ano 2, conferidos à mão', () => {
  const r = solarFioB({ ...ref, degradacao: 0.5, reajuste: 10 });
  const a = r.anos[1]; // 2028: tarifa 1,10; geração 300 × 0,995 = 298,5
  assert.equal(a.tarifa, 1.1);
  assert.equal(a.geracaoMes, 298.5);
  // simultâneo 89,55; injetado 208,95; da rede 210,45; compensado 208,95; sem compensar 1,50
  assert.equal(a.contaSem, 330); // 300 × 1,10
  assert.equal(a.contaCom, 63.71); // (1,50 + 208,95 × 90% × 30%) × 1,10 = 57,9165 × 1,10
});

test('sistema maior que o consumo: a sobra vira crédito, sem reduzir a conta além do piso', () => {
  const a = solarFioB({ ...ref, kwp: 5 }).ano1; // gera 600: simultâneo 180, injeta 420, rede 120
  assert.equal(a.compensadaMes, 120);
  assert.equal(a.sobraCreditoMes, 300);
  assert.equal(a.contaCom, 30); // 120 × 75% × 30% = 27 < piso de 30
});

test('TIR: investimento de 100 que devolve 110 em um ano rende 10%', () => {
  assert.ok(Math.abs(tir([-100, 110]) - 0.1) < 1e-9);
  assert.equal(tir([-100, 50, 40]), null); // nunca se paga
});

test('parcela do Fio B por distribuidora (dados ANEEL) e validações', () => {
  const cemig = FIOB_DISTRIBUIDORAS.find((d) => d.nome.startsWith('Cemig'));
  assert.equal(cemig.percentual, 29.7); // 268,19 ÷ (593,08 + 310,21) = 29,69%
  assert.ok(solarFioB({ ...ref, consumo: 0 }).erro);
  assert.ok(solarFioB({ ...ref, ligacao: 'x' }).erro);
  assert.ok(solarFioB({ ...ref, kwp: 80 }).erro); // acima de 75 kW é minigeração
});
