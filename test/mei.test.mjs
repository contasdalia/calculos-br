import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meiDas, MEI, MEI_2027, SIMPLES_2026, TABELAS } from '../index.js';

// Contas feitas à mão. Fontes: LC 123, arts. 18-A e 18-F (Planalto); Receita Federal, notícia de 02/01/2026
// (INSS R$ 81,05 = 5% de R$ 1.621; caminhoneiro R$ 194,52 = 12%); Manual da DASN-SIMEI, item 4.7.1 (DAS de excesso).

test('valores fixos 2026 batem com a Receita Federal', () => {
  assert.equal(TABELAS.salarioMinimo, 1621);
  const v = (atividade, extra = {}) => meiDas({ atividade, ...extra }).das;
  assert.deepEqual(v('comercio'), { inss: 81.05, icms: 1, iss: 0, total: 82.05 });
  assert.deepEqual(v('industria'), { inss: 81.05, icms: 1, iss: 0, total: 82.05 });
  assert.deepEqual(v('servicos'), { inss: 81.05, icms: 0, iss: 5, total: 86.05 });
  assert.deepEqual(v('comercio-servicos'), { inss: 81.05, icms: 1, iss: 5, total: 87.05 });
  assert.deepEqual(v('caminhoneiro'), { inss: 194.52, icms: 1, iss: 0, total: 195.52 });
  assert.deepEqual(v('caminhoneiro', { transporteMunicipal: true }), { inss: 194.52, icms: 0, iss: 5, total: 199.52 });
  assert.equal(meiDas({ atividade: 'servicos' }).totalAno, 1032.6); // 86,05 × 12
  assert.equal(meiDas({ atividade: 'comercio', mesesAtividade: 4 }).totalAno, 328.2); // 82,05 × 4
});

test('percentuais do DAS de excesso = partilha da 1ª/2ª faixa sobre as nominais do SIMPLES_2026', () => {
  const p = MEI.partilha, I = SIMPLES_2026.I.nominal, III = SIMPLES_2026.III.nominal;
  assert.ok(Math.abs(MEI.excesso.icms - I[0] * (p.anexoI1.cpp + p.anexoI1.icms) / 100) < 1e-9); // 4 × 75,5% = 3,02
  assert.ok(Math.abs(MEI.excesso.iss - III[0] * (p.anexoIII1.cpp + p.anexoIII1.iss) / 100) < 0.005); // 6 × 76,9% = 4,614 → 4,61 no manual
  assert.ok(Math.abs(MEI.excesso.caminhoneiroIcms - (III[1] * p.anexoIII2.cpp + I[1] * p.anexoI2.icms) / 100) < 1e-9); // 4,8608 + 2,482
  assert.ok(Math.abs(MEI.excesso.caminhoneiroIss - III[1] * (p.anexoIII2.cpp + p.anexoIII2.iss) / 100) < 1e-9); // 4,8608 + 3,584
});

test('limite anual e situação dentro do limite', () => {
  const r = meiDas({ atividade: 'servicos', faturamentoAno: 60000 });
  assert.equal(r.limite, 81000);
  assert.equal(r.limiteTolerancia, 97200);
  assert.equal(r.situacao, 'dentro');
  assert.equal(r.folga, 21000);
  assert.equal(meiDas({ atividade: 'comercio', faturamentoAno: 81000 }).situacao, 'dentro'); // no limite exato ainda é MEI
  assert.equal(meiDas({ atividade: 'comercio' }).situacao, null); // sem faturamento: só a guia
});

test('excesso de até 20%: DAS de excesso sobre a parte que passou do limite', () => {
  // Serviços, R$ 90.000: excesso 9.000 × 4,61% = 414,90
  const s = meiDas({ atividade: 'servicos', faturamentoAno: 90000 });
  assert.equal(s.situacao, 'excesso-ate-20');
  assert.equal(s.excesso, 9000);
  assert.equal(s.dasExcesso.valor, 414.9);
  // 2026: regra de transição (Resolução CGSN 198/2026, art. 144-G, I): continua MEI em 2027, sem desenquadramento.
  assert.equal(s.desenquadramento, null);
  assert.ok(s.avisos.some((a) => a.includes('144-G') && a.includes('continua automaticamente como MEI em 2027')));
  // Comércio, R$ 97.200 (exatamente 20%): 16.200 × 3,02% = 489,24
  const c = meiDas({ atividade: 'comercio', faturamentoAno: 97200 });
  assert.equal(c.situacao, 'excesso-ate-20');
  assert.equal(c.percentualExcesso, 20);
  assert.equal(c.dasExcesso.valor, 489.24);
  // Comércio e serviços: metade em cada. 8.100 × 3,02% = 244,62; 8.100 × 4,61% = 373,41; total 618,03
  const m = meiDas({ atividade: 'comercio-servicos', faturamentoAno: 97200 });
  assert.deepEqual(m.dasExcesso.partes.map((x) => x.valor), [244.62, 373.41]);
  assert.equal(m.dasExcesso.valor, 618.03);
  // Caminhoneiro: limite 251.600; R$ 280.000 → 28.400 × 7,3428% = 2.085,3552 → 2.085,36
  const k = meiDas({ atividade: 'caminhoneiro', faturamentoAno: 280000 });
  assert.equal(k.limite, 251600);
  assert.equal(k.limiteTolerancia, 301920);
  assert.equal(k.dasExcesso.valor, 2085.36);
  // Caminhoneiro municipal: 28.400 × 8,4448% = 2.398,3232 → 2.398,32
  assert.equal(meiDas({ atividade: 'caminhoneiro', faturamentoAno: 280000, transporteMunicipal: true }).dasExcesso.valor, 2398.32);
});

test('acima de 20%: desenquadramento retroativo, sem DAS de excesso', () => {
  const r = meiDas({ atividade: 'industria', faturamentoAno: 97200.01 });
  assert.equal(r.situacao, 'excesso-acima-20');
  assert.equal(r.dasExcesso, null);
  assert.equal(r.desenquadramento, 'retroativo a 1º/1/2026');
  assert.equal(meiDas({ atividade: 'caminhoneiro', faturamentoAno: 301920.01 }).situacao, 'excesso-acima-20');
});

test('ano de abertura: limite proporcional de R$ 6.750 por mês', () => {
  // Aberto em agosto: 5 meses → 33.750; tolerância 40.500
  const r = meiDas({ atividade: 'servicos', faturamentoAno: 40000, mesesAtividade: 5 });
  assert.equal(r.proporcional, true);
  assert.equal(r.limite, 33750);
  assert.equal(r.limiteTolerancia, 40500);
  assert.equal(r.situacao, 'excesso-ate-20');
  assert.equal(r.dasExcesso.valor, 288.13); // 6.250 × 4,61% = 288,125
  // Exemplo do Manual da DASN-SIMEI: 4 meses, R$ 30.000 em comércio e serviços → limite 27.000, excesso 3.000
  const man = meiDas({ atividade: 'comercio-servicos', faturamentoAno: 30000, mesesAtividade: 4 });
  assert.equal(man.limite, 27000);
  assert.equal(man.excesso, 3000);
  assert.equal(man.dasExcesso.valor, 114.45); // 1.500 × 3,02% + 1.500 × 4,61% = 45,30 + 69,15
  const ac = meiDas({ atividade: 'comercio', faturamentoAno: 40500.01, mesesAtividade: 5 });
  assert.equal(ac.situacao, 'excesso-acima-20');
  assert.equal(ac.desenquadramento, 'retroativo à abertura');
  assert.equal(meiDas({ atividade: 'caminhoneiro', mesesAtividade: 3 }).limite, 62900.01); // 20.966,67 × 3
  assert.equal(meiDas({ atividade: 'comercio', mesesAtividade: 12 }).proporcional, false);
});

test('2027 (LC 238/2026 e LC 214/2025) e validações', () => {
  assert.equal(MEI_2027.limite, 110000);
  assert.equal(MEI_2027.cbs + MEI_2027.ibs, 1);
  assert.ok(meiDas().erro);
  assert.ok(meiDas({ atividade: 'agro' }).erro);
  assert.ok(meiDas({ atividade: 'comercio', mesesAtividade: 0 }).erro);
  assert.ok(meiDas({ atividade: 'comercio', mesesAtividade: 13 }).erro);
  assert.ok(meiDas({ atividade: 'comercio', mesesAtividade: 2.5 }).erro);
  assert.ok(meiDas({ atividade: 'comercio', faturamentoAno: -1 }).erro);
  assert.ok(meiDas({ atividade: 'comercio', faturamentoAno: NaN }).erro);
  assert.equal(meiDas({ atividade: ' Servicos ' }).das.total, 86.05);
  assert.equal(meiDas({ atividade: 'comercio', faturamentoAno: '' }).situacao, null);
});

test('DAS de excesso até 20%: aviso do § 10 (sem acréscimos)', () => {
  const r = meiDas({ atividade: 'comercio', faturamentoAno: 90000 });
  assert.ok(r.avisos.some((a) => a.includes('§ 10') && a.includes('sem multa nem juros')));
  const acima = meiDas({ atividade: 'comercio', faturamentoAno: 97200.01 });
  assert.ok(!acima.avisos.some((a) => a.includes('§ 10')));
});
