import test from 'node:test';
import assert from 'node:assert/strict';
import { criptoMensal, criptoExterior, custoMedioCripto, impostoGanhoCapital, vencimentoDarfCripto, ultimoDiaUtil, pascoa, CRIPTO2026 } from '../index.js';

// Regras (conferidas na fonte em 10/12/2026):
// - Lei 9.250/1995, art. 22, II: isento se o total vendido no mês é "igual ou inferior a" R$ 35.000,00.
// - Lei 8.981/1995, art. 21 (Lei 13.259/2016): 15% sobre a parcela do ganho até 5 mi; 17,5% de 5 a 10 mi; 20% de 10 a 30 mi; 22,5% acima.
// - DARF 4600 até o último dia útil do mês seguinte. Agenda Tributária de dez/2025: 4600 venceu em 30/12/2025 (31/12 sem expediente).
// - IN RFB 2.291/2025, art. 5º, §3º: DeCripto quando as operações do mês são "maior que" R$ 35.000,00.
// - Lei 14.754/2023: 15% anual, perdas compensáveis (art. 9º).

test('constantes da fonte', () => {
  assert.equal(CRIPTO2026.isencaoVendasMes, 35000);
  assert.deepEqual(CRIPTO2026.faixas.map((f) => [f.ate, f.aliquota]), [[5e6, 0.15], [1e7, 0.175], [3e7, 0.2], [Infinity, 0.225]]);
  assert.equal(CRIPTO2026.darf, '4600');
  assert.equal(CRIPTO2026.aliquotaExterior, 0.15);
});

test('R$ 35.000,00 exatos: isento ("igual ou inferior a")', () => {
  // ganho 35.000 − 20.000 = 15.000, isento; sem DARF
  const r = criptoMensal({ mes: '2026-11', vendas: 35000, custo: 20000 });
  assert.equal(r.isento, true);
  assert.equal(r.ganho, 15000);
  assert.equal(r.ganhoIsento, 15000);
  assert.equal(r.imposto, 0);
  assert.equal(r.darf, null);
  assert.equal(r.vencimento, null);
});

test('R$ 35.000,01: tributa o ganho inteiro do mês', () => {
  // ganho 35.000,01 − 20.000 = 15.000,01; × 15% = 2.250,0015 → R$ 2.250,00
  const r = criptoMensal({ mes: '2026-11', vendas: 35000.01, custo: 20000 });
  assert.equal(r.isento, false);
  assert.equal(r.ganhoTributavel, 15000.01);
  assert.equal(r.imposto, 2250);
  assert.equal(r.darf, '4600');
  assert.equal(r.vencimento, '2026-12-30'); // 31/12/2026 é quinta, mas sem expediente bancário
});

test('prejuízo acima do limite: sem imposto e sem compensação', () => {
  // 50.000 − 80.000 = −30.000
  const r = criptoMensal({ mes: '2026-10', vendas: 50000, custo: 80000 });
  assert.equal(r.prejuizo, true);
  assert.equal(r.ganho, -30000);
  assert.equal(r.imposto, 0);
  assert.equal(r.ganhoTributavel, 0);
  // o mês seguinte não abate o prejuízo: 60.000 − 40.000 = 20.000 × 15% = 3.000
  assert.equal(criptoMensal({ mes: '2026-11', vendas: 60000, custo: 40000 }).imposto, 3000);
});

test('faixa de R$ 5 milhões: progressão por parcela', () => {
  // ganho exatamente 5.000.000 → 15% = 750.000
  assert.equal(impostoGanhoCapital(5000000).imposto, 750000);
  // ganho 6.000.000 → 5.000.000 × 15% = 750.000 + 1.000.000 × 17,5% = 175.000 → 925.000 (efetiva 15,4167%)
  const r = criptoMensal({ mes: '2026-06', vendas: 7000000, custo: 1000000 });
  assert.equal(r.ganhoTributavel, 6000000);
  assert.equal(r.imposto, 925000);
  assert.equal(r.partes.length, 2);
  assert.equal(r.partes[1].base, 1000000);
  assert.equal(r.aliquotaEfetiva, 15.42);
  // ganho 40 mi → 750.000 + 875.000 (5 mi × 17,5%) + 4.000.000 (20 mi × 20%) + 2.250.000 (10 mi × 22,5%) = 7.875.000
  assert.equal(impostoGanhoCapital(40000000).imposto, 7875000);
});

test('vencimento: fim de semana, feriado, Carnaval e Sexta-feira Santa', () => {
  // Páscoa conhecida: 05/04/2026, 28/03/2027, 16/04/2028, 01/04/2029
  assert.deepEqual([2026, 2027, 2028, 2029].map(pascoa), ['2026-04-05', '2027-03-28', '2028-04-16', '2029-04-01']);
  // vendas de dez/2026 → jan/2027: 31/01/2027 é domingo, 30 sábado → sexta 29/01/2027
  assert.equal(vencimentoDarfCripto('2026-12'), '2027-01-29');
  // vendas de jan/2028 → fev/2028: 28 e 29/02/2028 são Carnaval (Páscoa 16/04 − 48 e − 47) e 26-27 fim de semana → 25/02/2028
  assert.equal(vencimentoDarfCripto('2028-01'), '2028-02-25');
  // vendas de fev/2029 → mar/2029: 31 sábado, 30 Sexta-feira Santa (Páscoa 01/04) → 29/03/2029
  assert.equal(vencimentoDarfCripto('2029-02'), '2029-03-29');
  // feriado de 20/11 (Lei 14.759/2023) não é fim de mês; nov/2026 termina segunda 30 → 30/11/2026
  assert.equal(ultimoDiaUtil(2026, 11), '2026-11-30');
  // dez/2025: 31 quarta sem expediente → 30/12/2025 (bate com a Agenda Tributária)
  assert.equal(ultimoDiaUtil(2025, 12), '2025-12-30');
  assert.equal(vencimentoDarfCripto('2026-13'), null);
});

test('custo médio ponderado', () => {
  // comprou 0,5 BTC por R$ 150.000 → médio 300.000/BTC; vendeu 0,2 → custo 60.000; sobra 0,3 a 90.000
  const c = custoMedioCripto({ quantidadeComprada: 0.5, valorComprado: 150000, quantidadeVendida: 0.2 });
  assert.equal(c.custoMedio, 300000);
  assert.equal(c.custo, 60000);
  assert.equal(c.saldoCusto, 90000);
  // mesmo caso dentro da apuração: vendas 100.000 − 60.000 = 40.000 × 15% = 6.000
  const r = criptoMensal({ mes: '2026-11', vendas: 100000, compra: { quantidadeComprada: 0.5, valorComprado: 150000, quantidadeVendida: 0.2 } });
  assert.equal(r.custo, 60000);
  assert.equal(r.imposto, 6000);
  assert.ok(custoMedioCripto({ quantidadeComprada: 1, valorComprado: 10, quantidadeVendida: 2 }).erro);
});

test('DARF abaixo de R$ 10 e erros de entrada', () => {
  // 36.000 − 35.950 = 50 × 15% = 7,50
  const r = criptoMensal({ mes: '2026-11', vendas: 36000, custo: 35950 });
  assert.equal(r.imposto, 7.5);
  assert.equal(r.abaixoMinimoDarf, true);
  assert.ok(criptoMensal({ vendas: 0, custo: 0 }).erro);
  assert.ok(criptoMensal({ vendas: 1000 }).erro);
  assert.ok(criptoMensal({ vendas: 1000, custo: -1 }).erro);
});

test('DeCripto: limite "maior que" R$ 35.000', () => {
  assert.equal(criptoMensal({ mes: '2026-11', vendas: 1000, custo: 900, foraNacional: 35000 }).decripto, false);
  const r = criptoMensal({ mes: '2026-11', vendas: 1000, custo: 900, foraNacional: 35000.01 });
  assert.equal(r.decripto, true);
  assert.equal(r.decriptoPrazo, '2026-12-30');
});

test('corretora estrangeira: 15% anual com compensação de perdas', () => {
  // ganhos 50.000 − perdas 20.000 = 30.000 − perdas anteriores 10.000 = 20.000 × 15% = 3.000
  const a = criptoExterior({ ganhos: 50000, perdas: 20000, perdasAnteriores: 10000 });
  assert.equal(a.resultadoAno, 30000);
  assert.equal(a.base, 20000);
  assert.equal(a.imposto, 3000);
  assert.equal(a.compensadoAnteriores, 10000);
  assert.equal(a.perdaAcumulada, 0);
  // ganhos 10.000 − perdas 15.000 = −5.000 − anteriores 2.000 → perda a levar 7.000, imposto 0
  const b = criptoExterior({ ganhos: 10000, perdas: 15000, perdasAnteriores: 2000 });
  assert.equal(b.imposto, 0);
  assert.equal(b.perdaAcumulada, 7000);
  assert.equal(b.compensadoAnteriores, 0);
  // sem isenção de R$ 35 mil: ganho de 1.000 já paga 150
  assert.equal(criptoExterior({ ganhos: 1000 }).imposto, 150);
  assert.ok(criptoExterior({}).erro);
});
