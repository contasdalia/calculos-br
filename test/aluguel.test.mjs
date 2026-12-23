import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aluguelPFxHolding } from '../index.js';

const base = { aluguel: 30000, imoveis: 6, residenciais: 6, iptuCondominio: 3000, administracao: 2400, custoHolding: 800 };

test('6 residenciais, R$ 30 mil/mês, PF na faixa de 27,5%: conferido à mão', () => {
  const r = aluguelPFxHolding({ ...base, outrosRendimentosAltos: true });
  assert.equal(r.aliquotaIbsCbs, 3.15); // 30% × 10,5% (referência do Senado, Resolução 61/2026)
  assert.equal(r.baseIbsCbs, 23094); // 30.000 − 3.000 − 6 × 651
  assert.equal(r.pf.contribuinteIbsCbs, true); // R$ 360 mil/ano e 6 imóveis
  assert.equal(r.pf.ibsCbs, 727.46); // 23.094 × 3,15% = 727,461
  assert.equal(r.pf.ir, 6765); // (30.000 − 3.000 − 2.400) × 27,5%
  assert.equal(r.pf.liquido, 17107.54); // 30.000 − 3.000 − 2.400 − 727,461 − 6.765 = 17.107,539
  assert.equal(r.holding.irpj, 1440); // 9.600 × 15%
  assert.equal(r.holding.csll, 864);
  assert.equal(r.holding.liquido, 20768.54); // 30.000 − 3.000 − 2.400 − 727,461 − 1.440 − 864 − 800 = 20.768,539
  assert.equal(r.melhor, 'holding');
});

test('PF só com o aluguel usa a tabela mensal (24.600 × 27,5% − 908,73)', () => {
  const r = aluguelPFxHolding(base);
  assert.equal(r.pf.ir, 5856.27);
});

test('3 imóveis: PF não é contribuinte de IBS/CBS; holding é', () => {
  const r = aluguelPFxHolding({ ...base, imoveis: 3, residenciais: 3 });
  assert.equal(r.pf.contribuinteIbsCbs, false);
  assert.equal(r.pf.ibsCbs, 0);
  assert.ok(r.holding.ibsCbs > 0);
});

test('aluguel pequeno: PF isenta de IR ganha da holding', () => {
  const r = aluguelPFxHolding({ aluguel: 2000, imoveis: 1, residenciais: 1, custoHolding: 500 });
  assert.equal(r.pf.ir, 0);
  assert.equal(r.melhor, 'pf');
});

test('adicional de IRPJ acima de R$ 20 mil presumidos/mês e validações', () => {
  const r = aluguelPFxHolding({ aluguel: 100000, imoveis: 10 });
  assert.equal(r.holding.irpj, 4800 + 1200); // 32.000 × 15% + 12.000 × 10%
  assert.ok(aluguelPFxHolding({ aluguel: 500000, imoveis: 50 }).erro);
  assert.ok(aluguelPFxHolding({ aluguel: 1000, imoveis: 1, residenciais: 2 }).erro);
});
