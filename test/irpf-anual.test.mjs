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
