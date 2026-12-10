import test from 'node:test';
import assert from 'node:assert/strict';
import { plr, PLR2026 } from '../index.js';

// Tabela da PLR (Receita Federal, "Tabelas 2026", a partir de maio de 2025):
// até 8.214,40 isento | até 9.922,28: 7,5% − 616,08 | até 13.167,00: 15% − 1.360,25
// até 16.380,38: 22,5% − 2.347,78 | acima: 27,5% − 3.166,80. Contas refeitas à mão em cada caso.

test('tabela da constante é a oficial', () => {
  assert.deepEqual(PLR2026.faixas.map((f) => [f.ate, f.aliquota, f.deduzir]), [
    [8214.4, 0, 0], [9922.28, 0.075, 616.08], [13167, 0.15, 1360.25], [16380.38, 0.225, 2347.78], [Infinity, 0.275, 3166.8],
  ]);
});

test('faixa isenta: R$ 5.000 e o limite exato de R$ 8.214,40', () => {
  const a = plr({ valor: 5000 });
  assert.equal(a.faixa, 1);
  assert.equal(a.ir, 0);
  assert.equal(a.liquido, 5000);
  assert.equal(a.aliquotaEfetiva, 0);
  assert.equal(plr({ valor: 8214.4 }).ir, 0);
  // 8.214,41 × 7,5% = 616,08075 − 616,08 = 0,00075 → R$ 0,00
  const b = plr({ valor: 8214.41 });
  assert.equal(b.faixa, 2);
  assert.equal(b.ir, 0);
});

test('faixa 2 (7,5%): R$ 9.000', () => {
  // 9.000 × 7,5% = 675,00 − 616,08 = 58,92; líquido 8.941,08; efetiva 58,92 / 9.000 = 0,6547% → 0,65
  const r = plr({ valor: 9000 });
  assert.equal(r.faixa, 2);
  assert.equal(r.aliquota, 7.5);
  assert.equal(r.ir, 58.92);
  assert.equal(r.liquido, 8941.08);
  assert.equal(r.aliquotaEfetiva, 0.65);
  assert.equal(r.inss, 0);
  assert.equal(r.fgts, 0);
});

test('faixa 3 (15%): R$ 12.000', () => {
  // 12.000 × 15% = 1.800,00 − 1.360,25 = 439,75; líquido 11.560,25; efetiva 3,6646% → 3,66
  const r = plr({ valor: 12000 });
  assert.equal(r.faixa, 3);
  assert.equal(r.ir, 439.75);
  assert.equal(r.liquido, 11560.25);
  assert.equal(r.aliquotaEfetiva, 3.66);
});

test('faixa 4 (22,5%): R$ 15.000', () => {
  // 15.000 × 22,5% = 3.375,00 − 2.347,78 = 1.027,22; líquido 13.972,78
  const r = plr({ valor: 15000 });
  assert.equal(r.faixa, 4);
  assert.equal(r.ir, 1027.22);
  assert.equal(r.liquido, 13972.78);
});

test('faixa 5 (27,5%): R$ 20.000', () => {
  // 20.000 × 27,5% = 5.500,00 − 3.166,80 = 2.333,20; líquido 17.666,80; efetiva 11,666% → 11,67
  const r = plr({ valor: 20000 });
  assert.equal(r.faixa, 5);
  assert.equal(r.aliquota, 27.5);
  assert.equal(r.ir, 2333.2);
  assert.equal(r.liquido, 17666.8);
  assert.equal(r.aliquotaEfetiva, 11.67);
});

test('tabela contínua na troca de faixa (R$ 9.922,28)', () => {
  // 9.922,28 × 7,5% = 744,171 − 616,08 = 128,091 → 128,09; na faixa de 15%: 1.488,342 − 1.360,25 = 128,092
  assert.equal(plr({ valor: 9922.28 }).ir, 128.09);
});

test('cumulativo: 2ª parcela de R$ 6.000 depois de uma 1ª isenta de R$ 6.000', () => {
  // Total do ano 12.000 → 1.800 − 1.360,25 = 439,75; já retido 0 → IR desta parcela 439,75
  // Líquido 6.000 − 439,75 = 5.560,25; efetiva nesta parcela 439,75 / 6.000 = 7,329% → 7,33; no ano 3,66%
  const r = plr({ valor: 6000, jaRecebidoNoAno: 6000 });
  assert.equal(r.totalAno, 12000);
  assert.equal(r.base, 12000);
  assert.equal(r.irTotalAno, 439.75);
  assert.equal(r.ir, 439.75);
  assert.equal(r.liquido, 5560.25);
  assert.equal(r.aliquotaEfetiva, 7.33);
  assert.equal(r.aliquotaEfetivaAno, 3.66);
  // Sozinha, a mesma parcela seria isenta
  assert.equal(plr({ valor: 6000 }).ir, 0);
});

test('cumulativo com IR já retido: duas parcelas de R$ 10.000', () => {
  // 1ª: 10.000 × 15% = 1.500 − 1.360,25 = 139,75
  // 2ª: total 20.000 → 5.500 − 3.166,80 = 2.333,20; menos 139,75 já retido = 2.193,45; líquido 7.806,55
  assert.equal(plr({ valor: 10000 }).ir, 139.75);
  const r = plr({ valor: 10000, jaRecebidoNoAno: 10000, irJaRetido: 139.75 });
  assert.equal(r.irTotalAno, 2333.2);
  assert.equal(r.ir, 2193.45);
  assert.equal(r.liquido, 7806.55);
  assert.equal(r.retidoAMais, false);
});

test('IR retido a mais nas parcelas anteriores não vira IR negativo', () => {
  const r = plr({ valor: 1000, jaRecebidoNoAno: 5000, irJaRetido: 100 });
  assert.equal(r.irTotalAno, 0);
  assert.equal(r.ir, 0);
  assert.equal(r.retidoAMais, true);
});

test('pensão alimentícia judicial reduz a base (art. 3º, §10)', () => {
  // Base 20.000 − 4.000 = 16.000 → 22,5%: 3.600 − 2.347,78 = 1.252,22 (sem pensão seriam 2.333,20)
  const r = plr({ valor: 20000, pensao: 4000 });
  assert.equal(r.base, 16000);
  assert.equal(r.faixa, 4);
  assert.equal(r.ir, 1252.22);
  assert.equal(r.liquido, 18747.78);
});

test('entradas inválidas', () => {
  for (const valor of [0, -1, NaN, Infinity, undefined, '1000']) assert.ok(plr({ valor }).erro, `valor ${valor}`);
  assert.ok(plr().erro);
  assert.ok(plr({ valor: 1000, jaRecebidoNoAno: -1 }).erro);
  assert.ok(plr({ valor: 1000, irJaRetido: -5 }).erro);
  assert.ok(plr({ valor: 1000, pensao: -5 }).erro);
  assert.ok(plr({ valor: 1000, pensao: 1500 }).erro);
  assert.ok(plr({ valor: 1000, jaRecebidoNoAno: 1000, pensao: 1500 }).erro === undefined);
});
