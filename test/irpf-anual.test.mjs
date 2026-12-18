import { test } from 'node:test';
import assert from 'node:assert/strict';
import { irpfAnual, impostoAnualTabela, reducaoAnual, IRPF2027 } from '../index.js';

test('tabela anual: limites das faixas batem com as parcelas a deduzir (continuidade)', () => {
  const t = IRPF2027.tabela;
  for (let i = 1; i < t.length; i++) {
    const lim = t[i - 1].ate;
    const antes = lim * t[i - 1].aliquota - t[i - 1].deduzir;
    const depois = lim * t[i].aliquota - t[i].deduzir;
    assert.ok(Math.abs(antes - depois) < 0.01, `faixa ${i}`);
  }
});

test('redução anual: zera até R$ 60 mil, linear até R$ 88.200, nada acima', () => {
  assert.equal(reducaoAnual(60000, 5000), 2694.15);
  assert.equal(reducaoAnual(50000, 1000), 1000);
  // contínua em 60 mil (8.429,73 − 0,095575 × 60.000 = 2.695,23 ≥ teto) e zera perto de 88.200
  assert.ok(Math.abs(reducaoAnual(88200, 99999) - (8429.73 - 0.095575 * 88200)) < 1e-9);
  assert.ok(reducaoAnual(88200, 99999) < 1);
  assert.equal(reducaoAnual(88200.01, 99999), 0);
});

test('R$ 60 mil com desconto simplificado: imposto zero', () => {
  const r = irpfAnual({ rendimentos: 60000 });
  assert.equal(r.simplificado.base, 48000);
  assert.equal(r.simplificado.impostoTabela, 2694.15); // 48.000 × 22,5% − 8.105,85
  assert.equal(r.imposto, 0);
});

test('R$ 72 mil, só INSS, simplificado: redução parcial (conta à mão)', () => {
  // simplificado = 14.400 (abaixo do limite de 17.640); base 57.600 → 57.600 × 27,5% − 10.904,66 = 4.935,34
  // redução = 8.429,73 − 0,095575 × 72.000 = 1.548,33 → imposto 3.387,01
  const r = irpfAnual({ rendimentos: 72000, previdencia: 7698 });
  assert.equal(r.simplificado.impostoTabela, 4935.34);
  assert.equal(r.simplificado.reducao, 1548.33);
  assert.equal(r.imposto, 3387.01);
  assert.equal(r.melhor, 'simplificado');
});

test('limite do simplificado (R$ 17.640) e saldo a restituir', () => {
  const r = irpfAnual({ rendimentos: 150000, irRetido: 30000 });
  assert.equal(r.simplificado.deducao, 17640);
  assert.equal(r.simplificado.imposto, 25494.34); // 132.360 × 27,5% − 10.904,66
  assert.equal(r.saldo, -4505.66);
});

test('completo vence com dependentes, saúde e educação; educação limitada por pessoa', () => {
  const r = irpfAnual({ rendimentos: 120000, previdencia: 11000, dependentes: 2, educacao: [9000, 6000, 5000], saude: 15000 });
  assert.equal(r.completo.deducao, 11000 + 2 * 2275.08 + 3 * 3561.5 + 15000);
  assert.equal(r.melhor, 'completo');
});

test('educação: a sobra de uma pessoa não passa para outra (Lei 9.250, art. 8º, II, b)', () => {
  // Titular gastou 9.000 e o dependente 1.000: deduz 3.561,50 + 1.000 = 4.561,50, não 2 × 3.561,50.
  const r = irpfAnual({ rendimentos: 100000, dependentes: 1, educacao: [9000, 1000] });
  assert.equal(r.completo.deducao, 2275.08 + 3561.5 + 1000);
  // Número sozinho = uma pessoa; gasto de quem não é dependente declarado não entra.
  assert.equal(irpfAnual({ rendimentos: 100000, dependentes: 2, educacao: 20000 }).completo.deducao, 2 * 2275.08 + 3561.5);
  assert.equal(irpfAnual({ rendimentos: 100000, dependentes: 0, educacao: [2000, 3000] }).completo.deducao, 2000);
});

test('PGBL limitado a 12% dos rendimentos', () => {
  const r = irpfAnual({ rendimentos: 100000, pgbl: 20000 });
  assert.equal(r.completo.deducao, 12000);
});

test('tabela anual nos limites', () => {
  assert.equal(impostoAnualTabela(29145.6), 0);
  assert.ok(Math.abs(impostoAnualTabela(33919.8) - 358.065) < 1e-6);
});

// Tabela do artigo do TabNews (02/01/2027): simplificado sem outras deduções, valores esperados conferidos à mão.
// 65.000: base 52.000 × 22,5% − 8.105,85 = 3.594,15; redução 8.429,73 − 0,095575 × 65.000 = 2.217,355 → 1.376,80
// 70.000: base 56.000 × 27,5% − 10.904,66 = 4.495,34; redução 1.739,48 → 2.755,86
// 80.000: base 64.000 × 27,5% − 10.904,66 = 6.695,34; redução 783,73 → 5.911,61
// 88.200: base 70.560 × 27,5% − 10.904,66 = 8.499,34; redução 0,015 → 8.499,33 (arredondado)
// 90.000: base 72.360 (desconto no limite de 17.640) × 27,5% − 10.904,66 = 8.994,34; sem redução
test('faixa de transição da redução: tabela do artigo, bordas e alíquota marginal', () => {
  const s = (R) => irpfAnual({ rendimentos: R }).simplificado;
  assert.equal(s(60000).imposto, 0);
  assert.equal(s(60001).imposto, 0);
  assert.equal(s(65000).imposto, 1376.8);
  assert.equal(s(70000).imposto, 2755.86);
  assert.equal(s(80000).imposto, 5911.61);
  assert.equal(s(88200).imposto, 8499.33);
  assert.equal(s(88201).reducao, 0);
  assert.equal(s(90000).imposto, 8994.34);
  // 31,56% na margem entre 70 mil e 88,2 mil; 27,56% entre ~60 mil e 70 mil; 27,5% acima de 88,2 mil
  assert.ok(Math.abs((s(80000).imposto - s(70000).imposto) / 10000 - 0.315575) < 1e-5);
  assert.ok(Math.abs((s(68000).imposto - s(62000).imposto) / 6000 - 0.275575) < 1e-5);
  assert.ok(Math.abs((s(100000).imposto - s(90000).imposto) / 10000 - 0.275) < 1e-5);
});

test('imposto nunca diminui quando o rendimento aumenta (de 0 a 200 mil, passo de 50)', () => {
  let antes = 0;
  for (let R = 0; R <= 200000; R += 50) {
    const r = irpfAnual({ rendimentos: R });
    assert.ok(r.imposto >= antes - 0.01, `caiu em ${R}: ${r.imposto} < ${antes}`);
    antes = r.imposto;
  }
});
