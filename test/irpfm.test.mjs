import { test } from 'node:test';
import assert from 'node:assert/strict';
import { irpfMinimo, aliquotaIRPFM } from '../index.js';

test('alíquota: exemplos do FAQ da Fazenda', () => {
  assert.equal(aliquotaIRPFM(600000), 0);
  assert.equal(aliquotaIRPFM(750000), 2.5);
  assert.equal(aliquotaIRPFM(900000), 5);
  assert.equal(aliquotaIRPFM(1050000), 7.5);
  assert.equal(aliquotaIRPFM(1200000), 10);
  assert.equal(aliquotaIRPFM(5000000), 10);
});

test('minuta da RFB, Anexos I e II: AEPF de 8,3333% e redutor de R$ 159.666,67', () => {
  const r = irpfMinimo({
    outros: 300000, irOutros: 70000,
    empresas: [{ dividendos: 100000, aepj: 20 }, { dividendos: 800000, aepj: 30 }, { dividendos: 1500000, aepj: 34 }],
  });
  assert.equal(r.base, 2700000);
  assert.equal(r.tmAntesRedutor, 200000);
  assert.equal(r.aepf, 8.33);
  assert.deepEqual(r.porEmpresa.map((e) => e.redutor), [0, 34666.67, 125000]);
  assert.equal(r.redutor, 159666.67);
  assert.equal(r.impostoMinimo, 40333.33);
});

test('abaixo de R$ 600 mil: sem imposto mínimo e IRRF de 10% vira restituição', () => {
  const r = irpfMinimo({ outros: 200000, irOutros: 40000, empresas: [{ dividendos: 360000 }], irrfDividendos: 6000 });
  assert.equal(r.sujeito, false);
  assert.equal(r.impostoMinimo, 0);
  assert.equal(r.saldo, -6000);
});

test('sem AEPJ informada não há redutor', () => {
  const r = irpfMinimo({ outros: 0, empresas: [{ dividendos: 1500000 }] });
  assert.equal(r.impostoMinimo, 150000);
  assert.equal(r.redutor, 0);
});
