import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dasSimples, SIMPLES_2026, SIMPLES } from '../index.js';

// Contas feitas à mão com a fórmula do art. 18, § 1º-A, da LC 123: AE = (RBT12 × nominal − PD) / RBT12; DAS = receita do mês × AE.

test('tabelas 2026 = LC 123 com a redação da LC 155/2016 (Planalto)', () => {
  const lc155 = {
    I: [[4, 0], [7.3, 5940], [9.5, 13860], [10.7, 22500], [14.3, 87300], [19, 378000]],
    II: [[4.5, 0], [7.8, 5940], [10, 13860], [11.2, 22500], [14.7, 85500], [30, 720000]],
    III: [[6, 0], [11.2, 9360], [13.5, 17640], [16, 35640], [21, 125640], [33, 648000]],
    IV: [[4.5, 0], [9, 8100], [10.2, 12420], [14, 39780], [22, 183780], [33, 828000]],
    V: [[15.5, 0], [18, 4500], [19.5, 9900], [20.5, 17100], [23, 62100], [30.5, 540000]],
  };
  for (const [k, linhas] of Object.entries(lc155)) {
    assert.deepEqual(SIMPLES_2026[k].nominal, linhas.map((l) => l[0]), `nominal do Anexo ${k}`);
    assert.deepEqual(SIMPLES_2026[k].deducao, linhas.map((l) => l[1]), `dedução do Anexo ${k}`);
    // faixas 1 a 5 iguais às da tabela de 2027 do motor (SIMPLES)
    assert.deepEqual(SIMPLES_2026[k].nominal.slice(0, 5), SIMPLES[k].nominal.slice(0, 5));
  }
});

test('Anexo I, faixa 1: RBT12 R$ 150 mil, mês R$ 12 mil', () => {
  // faixa 1: AE = nominal = 4%; DAS = 12.000 × 4% = 480,00
  const r = dasSimples({ anexo: 'I', rbt12: 150000, receitaMes: 12000 });
  assert.equal(r.faixa, 1);
  assert.equal(r.aliquotaEfetiva, 4);
  assert.equal(r.das, 480);
});

test('Anexo II, faixa 3: RBT12 R$ 500 mil, mês R$ 40 mil', () => {
  // (500.000 × 10% − 13.860) / 500.000 = 36.140 / 500.000 = 7,228%; DAS = 40.000 × 7,228% = 2.891,20
  const r = dasSimples({ anexo: 'II', rbt12: 500000, receitaMes: 40000 });
  assert.equal(r.faixa, 3);
  assert.equal(r.aliquotaNominal, 10);
  assert.equal(r.parcelaDeduzir, 13860);
  assert.equal(r.aliquotaEfetiva, 7.228);
  assert.equal(r.das, 2891.2);
});

test('Anexo III, faixa 2: RBT12 R$ 300 mil, mês R$ 30 mil', () => {
  // (300.000 × 11,2% − 9.360) / 300.000 = 24.240 / 300.000 = 8,08%; DAS = 30.000 × 8,08% = 2.424,00
  const r = dasSimples({ anexo: 'III', rbt12: 300000, receitaMes: 30000 });
  assert.equal(r.faixa, 2);
  assert.equal(r.aliquotaEfetiva, 8.08);
  assert.equal(r.das, 2424);
});

test('Anexo IV, faixa 4: RBT12 R$ 1 milhão, mês R$ 90 mil', () => {
  // (1.000.000 × 14% − 39.780) / 1.000.000 = 100.220 / 1.000.000 = 10,022%; DAS = 90.000 × 10,022% = 9.019,80
  const r = dasSimples({ anexo: 'IV', rbt12: 1000000, receitaMes: 90000 });
  assert.equal(r.faixa, 4);
  assert.equal(r.aliquotaEfetiva, 10.022);
  assert.equal(r.das, 9019.8);
});

test('Anexo V, faixa 5: RBT12 R$ 2 milhões, mês R$ 180 mil', () => {
  // (2.000.000 × 23% − 62.100) / 2.000.000 = 397.900 / 2.000.000 = 19,895%; DAS = 180.000 × 19,895% = 35.811,00
  const r = dasSimples({ anexo: 'V', rbt12: 2000000, receitaMes: 180000 });
  assert.equal(r.faixa, 5);
  assert.equal(r.aliquotaEfetiva, 19.895);
  assert.equal(r.das, 35811);
});

test('limite entre faixas: R$ 180.000,00 é faixa 1 e R$ 180.000,01 é faixa 2, sem salto na alíquota', () => {
  // faixa 1: 6%. Faixa 2: (180.000,01 × 11,2% − 9.360) / 180.000,01 = 10.800,0011 / 180.000,01 ≈ 6,0000003%
  const a = dasSimples({ anexo: 'III', rbt12: 180000, receitaMes: 15000 });
  const b = dasSimples({ anexo: 'III', rbt12: 180000.01, receitaMes: 15000 });
  assert.equal(a.faixa, 1);
  assert.equal(b.faixa, 2);
  assert.equal(a.das, 900); // 15.000 × 6%
  assert.equal(b.das, 900);
  // R$ 3.600.000,00 ainda é faixa 5 (Anexo I): (3.600.000 × 14,3% − 87.300) / 3.600.000 = 427.500 / 3.600.000 = 11,875%
  const c = dasSimples({ anexo: 'I', rbt12: 3600000, receitaMes: 300000 });
  assert.equal(c.faixa, 5);
  assert.equal(c.aliquotaEfetiva, 11.875);
  assert.equal(c.das, 35625); // 300.000 × 11,875%
});

test('Fator R: folha de 28% leva do Anexo V para o III; abaixo disso fica no V', () => {
  // RBT12 600.000, folha 168.000 → r = 28% → Anexo III, faixa 3: (600.000 × 13,5% − 17.640) / 600.000 = 63.360 / 600.000 = 10,56%
  // DAS = 50.000 × 10,56% = 5.280,00
  const iii = dasSimples({ anexo: 'V', rbt12: 600000, receitaMes: 50000, fatorR: true, folha12: 168000 });
  assert.equal(iii.anexo, 'III');
  assert.equal(iii.fatorR, 28);
  assert.equal(iii.aliquotaEfetiva, 10.56);
  assert.equal(iii.das, 5280);
  // folha 167.999,99 → r = 27,99999% → Anexo V, faixa 3: (600.000 × 19,5% − 9.900) / 600.000 = 107.100 / 600.000 = 17,85%
  // DAS = 50.000 × 17,85% = 8.925,00
  const v = dasSimples({ anexo: 'V', rbt12: 600000, receitaMes: 50000, fatorR: true, folha12: 167999.99 });
  assert.equal(v.anexo, 'V');
  assert.equal(v.fatorR, 27.9999);
  assert.equal(v.das, 8925);
  // o mesmo vale partindo do Anexo III
  assert.equal(dasSimples({ anexo: 'III', rbt12: 600000, receitaMes: 50000, fatorR: true, folha12: 60000 }).anexo, 'V');
  // sem fatorR, a folha só informa a razão e avisa
  const so = dasSimples({ anexo: 'V', rbt12: 600000, receitaMes: 50000, folha12: 200000 });
  assert.equal(so.anexo, 'V');
  assert.ok(so.avisos.some((a) => a.includes('Anexo III')));
});

test('acima de R$ 3,6 milhões: alíquota total da tabela, DAS não calculado (ICMS/ISS por fora)', () => {
  // Anexo I, faixa 6: (4.000.000 × 19% − 378.000) / 4.000.000 = 382.000 / 4.000.000 = 9,55%
  const r = dasSimples({ anexo: 'I', rbt12: 4000000, receitaMes: 300000 });
  assert.equal(r.faixa, 6);
  assert.equal(r.aliquotaEfetiva, 9.55);
  assert.equal(r.das, null);
  assert.equal(r.acimaSublimite, true);
  assert.ok(r.avisos[0].includes('ICMS'));
  // limite exato de R$ 4,8 milhões ainda é Simples: Anexo V (4.800.000 × 30,5% − 540.000) / 4.800.000 = 924.000 / 4.800.000 = 19,25%
  assert.equal(dasSimples({ anexo: 'V', rbt12: 4800000, receitaMes: 1 }).aliquotaEfetiva, 19.25);
});

test('início de atividade (Res. CGSN 140, art. 22): exemplos do Perguntas e Respostas do Simples', () => {
  // 1º mês: receita 9.000 → RBT12 = 9.000 × 12 = 108.000 (faixa 1); Anexo III: DAS = 9.000 × 6% = 540,00
  const m1 = dasSimples({ anexo: 'III', receitaMes: 9000, mesesAtividade: 0 });
  assert.equal(m1.rbt12, 108000);
  assert.equal(m1.faixa, 1);
  assert.equal(m1.das, 540);
  // 3º mês: meses anteriores 9.000 + 40.000 = 49.000 → média 24.500 × 12 = 294.000 (faixa 2)
  // AE = (294.000 × 11,2% − 9.360) / 294.000 = 23.568 / 294.000 = 8,0163265%; DAS = 6.000 × AE = 480,98
  const m3 = dasSimples({ anexo: 'III', rbt12: 49000, receitaMes: 6000, mesesAtividade: 2 });
  assert.equal(m3.rbt12, 294000);
  assert.equal(m3.faixa, 2);
  assert.equal(m3.das, 480.98);
  assert.equal(m3.proporcional, true);
  // 4º mês com meses zerados: (0 + 0 + 60.000) / 3 × 12 = 240.000 (faixa 2)
  assert.equal(dasSimples({ anexo: 'III', rbt12: 60000, receitaMes: 50000, mesesAtividade: 3 }).rbt12, 240000);
  // Fator R no início: razão entre os acumulados (folha 14.000 / receita 49.000 = 28,57%) → Anexo III
  assert.equal(dasSimples({ anexo: 'V', rbt12: 49000, receitaMes: 6000, mesesAtividade: 2, fatorR: true, folha12: 14000 }).anexo, 'III');
  // 12 meses ou mais: regra geral
  assert.equal(dasSimples({ anexo: 'III', rbt12: 300000, receitaMes: 30000, mesesAtividade: 12 }).proporcional, false);
});

test('entradas inválidas', () => {
  assert.ok(dasSimples({ anexo: 'VI', rbt12: 100000, receitaMes: 1000 }).erro);
  assert.ok(dasSimples({ rbt12: 100000, receitaMes: 1000 }).erro);
  assert.ok(dasSimples().erro);
  assert.ok(dasSimples({ anexo: 'I', rbt12: -1, receitaMes: 1000 }).erro);
  assert.ok(dasSimples({ anexo: 'I', rbt12: NaN, receitaMes: 1000 }).erro);
  assert.ok(dasSimples({ anexo: 'I', rbt12: 100000 }).erro); // sem receita do mês
  assert.ok(dasSimples({ anexo: 'I', rbt12: 100000, receitaMes: -5 }).erro);
  assert.match(dasSimples({ anexo: 'I', rbt12: 4800000.01, receitaMes: 1000 }).erro, /4,8 milhões/);
  assert.ok(dasSimples({ anexo: 'I', rbt12: 100000, receitaMes: 1000, fatorR: true, folha12: 50000 }).erro); // Fator R só III/V
  assert.ok(dasSimples({ anexo: 'V', rbt12: 100000, receitaMes: 1000, fatorR: true }).erro); // falta folha12
  assert.ok(dasSimples({ anexo: 'V', rbt12: 100000, receitaMes: 1000, folha12: -1 }).erro);
  assert.ok(dasSimples({ anexo: 'III', rbt12: 1000, receitaMes: 1000, mesesAtividade: 1.5 }).erro);
  assert.ok(dasSimples({ anexo: 'III', receitaMes: 0, mesesAtividade: 0 }).erro); // 1º mês sem receita
  // anexo em minúsculas é aceito
  assert.equal(dasSimples({ anexo: 'iii', rbt12: 300000, receitaMes: 30000 }).das, 2424);
});
