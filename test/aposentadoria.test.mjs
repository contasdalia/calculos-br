import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aposentadoriaINSS, pontosExigidos, idadeProgressivaMeses, idadeArt18Meses, coeficienteINSS, fatorPrevidenciario, APOSENTADORIA, EXPECTATIVA_IBGE_2025 } from '../index.js';

// Exemplos E1–E8 de produtos/aposentadoria/ESPEC.md §6: simulação em 01/12/2026, pessoa continua contribuindo.
// Convenção (§5.2): idade e TC em meses completos; TC(D) = TC hoje + meses completos entre 01/12/2026 e D;
// a exigência de cada regra é a do ano civil de D.
const REF = '2026-12-01';
const sim = (nascimento, sexo, a19, hoje, media, extra = {}) =>
  aposentadoriaINSS({ nascimento, sexo, contribAte13nov2019Meses: a19, contribHojeMeses: hoje, mediaSalarial: media, dataReferencia: REF, ...extra });
const regra = (r, id) => r.regras.find((x) => x.id === id);
const confere = (r, id, { data, idade, tc, coeficiente, valor }) => {
  const x = regra(r, id);
  assert.equal(x.aplicavel, true, `${id} deveria ser aplicável`);
  assert.equal(x.data, data, `${id}: data`);
  if (idade) assert.deepEqual(x.idade, { anos: idade[0], meses: idade[1] }, `${id}: idade`);
  if (tc) assert.deepEqual(x.tc, { anos: tc[0], meses: tc[1] }, `${id}: TC`);
  if (coeficiente !== undefined) assert.equal(x.coeficiente, coeficiente, `${id}: coeficiente`);
  assert.equal(x.valor, valor, `${id}: valor`);
};
const naoAplica = (r, id) => assert.equal(regra(r, id).aplicavel, false, `${id} não deveria ser aplicável`);

test('constantes 2026 (Decreto 12.797/2025; Portaria Interministerial MPS/MF 13/2026) e tábua IBGE 2025', () => {
  assert.equal(APOSENTADORIA.salarioMinimo, 1621);
  assert.equal(APOSENTADORIA.teto, 8475.55);
  // valores da ESPEC §4.4 (idades 50 a 65), conferidos no PDF do IBGE
  const espec = [31.1, 30.2, 29.3, 28.5, 27.6, 26.8, 26.0, 25.2, 24.3, 23.5, 22.7, 21.9, 21.2, 20.4, 19.6, 18.9];
  espec.forEach((e, i) => assert.equal(EXPECTATIVA_IBGE_2025[50 + i], e, `E(${50 + i})`));
});

test('tabela de pontos (EC 103, art. 15 § 1º)', () => {
  assert.equal(pontosExigidos(2019, 'F'), 86);
  assert.equal(pontosExigidos(2019, 'M'), 96);
  assert.equal(pontosExigidos(2026, 'F'), 93); // conferido em gov.br/inss
  assert.equal(pontosExigidos(2026, 'M'), 103);
  assert.equal(pontosExigidos(2027, 'F'), 94); // conferido em gov.br/previdencia
  assert.equal(pontosExigidos(2027, 'M'), 104);
  assert.equal(pontosExigidos(2028, 'M'), 105); // teto do homem
  assert.equal(pontosExigidos(2030, 'M'), 105);
  assert.equal(pontosExigidos(2032, 'F'), 99);
  assert.equal(pontosExigidos(2033, 'F'), 100); // teto da mulher
  assert.equal(pontosExigidos(2040, 'F'), 100);
});

test('idade mínima progressiva (EC 103, art. 16 § 1º) e idade do art. 18', () => {
  assert.equal(idadeProgressivaMeses(2019, 'F'), 56 * 12);
  assert.equal(idadeProgressivaMeses(2019, 'M'), 61 * 12);
  assert.equal(idadeProgressivaMeses(2026, 'F'), 59 * 12 + 6); // 59a6m
  assert.equal(idadeProgressivaMeses(2026, 'M'), 64 * 12 + 6); // 64a6m
  assert.equal(idadeProgressivaMeses(2027, 'F'), 60 * 12);
  assert.equal(idadeProgressivaMeses(2027, 'M'), 65 * 12); // a regra se esgota para os homens
  assert.equal(idadeProgressivaMeses(2028, 'M'), 65 * 12);
  assert.equal(idadeProgressivaMeses(2030, 'F'), 61 * 12 + 6);
  assert.equal(idadeProgressivaMeses(2031, 'F'), 62 * 12);
  assert.equal(idadeProgressivaMeses(2035, 'F'), 62 * 12);
  assert.equal(idadeArt18Meses(2020, 'F'), 60 * 12 + 6);
  assert.equal(idadeArt18Meses(2022, 'F'), 61 * 12 + 6);
  assert.equal(idadeArt18Meses(2026, 'F'), 62 * 12);
  assert.equal(idadeArt18Meses(2027, 'F'), 62 * 12);
  assert.equal(idadeArt18Meses(2026, 'M'), 65 * 12);
});

test('coeficiente: 60% + 2% por ano completo acima de 20 (H) / 15 (M), sem limite de 100%', () => {
  assert.equal(coeficienteINSS(20 * 12 + 11, 20), 0.6); // 20a11m: nenhum ano completo acima de 20
  assert.equal(coeficienteINSS(15 * 12, 20), 0.6); // homem com 15 anos (art. 18): 60%
  assert.equal(coeficienteINSS(35 * 12, 20), 0.9); // 60 + 2 × 15
  assert.equal(coeficienteINSS(30 * 12, 15), 0.9); // mulher: 60 + 2 × 15
  assert.equal(coeficienteINSS(42 * 12, 20), 1.04); // 60 + 2 × 22 = 104%: só o teto limita
});

test('E1 — homem, 10/03/1963, 27a0m em 2019, 34a0m hoje, média R$ 4.000', () => {
  const r = sim('1963-03-10', 'M', 27 * 12, 34 * 12, 4000);
  naoAplica(r, 'art17'); // 27 ≤ 33
  naoAplica(r, 'art19'); // filiado antes da Reforma: usa o art. 18
  // 35 anos de TC em 01/12/2027; em 2027 exige 65 anos (tem 64) → 65 anos em 10/03/2028, TC 34a + 15 meses = 35a3m
  confere(r, 'art16', { data: '2028-03-10', idade: [65, 0], tc: [35, 3], coeficiente: 0.9, valor: 3600 }); // 4.000 × 90%
  confere(r, 'art18', { data: '2028-03-10', idade: [65, 0], tc: [35, 3], coeficiente: 0.9, valor: 3600 });
  // pontos: 105 desde 2028; 01/08/2030: 67a4m (808 meses) + 37a8m (452) = 1.260 meses = 105,00. Em 10/07/2030: 808 + 451 = 1.259.
  confere(r, 'art15', { data: '2030-08-01', idade: [67, 4], tc: [37, 8], coeficiente: 0.94, valor: 3760 }); // 60 + 2 × 17
  // pedágio 100%: 35 + (35 − 27) = 43 anos → faltam 9 anos → 01/12/2035
  confere(r, 'art20', { data: '2035-12-01', tc: [43, 0], coeficiente: 1, valor: 4000 });
  assert.equal(r.maiorValor, 'art20');
  assert.equal(regra(r, r.maisCedo).data, '2028-03-10');
  assert.equal(r.espera.meses, 92); // 10/03/2028 → 01/12/2035 (o 93º mês só completa em 10/12/2035)
  assert.equal(r.espera.ganhoMensal, 400);
});

test('E2 — mulher, 20/06/1968, 22a6m em 2019, 29a6m hoje, média R$ 3.000', () => {
  const r = sim('1968-06-20', 'F', 22 * 12 + 6, 29 * 12 + 6, 3000);
  naoAplica(r, 'art17'); // 22,5 ≤ 28
  // 2027 exige 60 anos (ela faz 59); 2028 exige 60a6m → 20/12/2028, TC 29a6m + 24 meses = 31a6m → 60 + 2 × 16 = 92%
  confere(r, 'art16', { data: '2028-12-20', idade: [60, 6], tc: [31, 6], coeficiente: 0.92, valor: 2760 });
  // 62 anos em 20/06/2030, TC + 42 meses = 33a0m → 96%
  confere(r, 'art18', { data: '2030-06-20', idade: [62, 0], tc: [33, 0], coeficiente: 0.96, valor: 2880 });
  // 31/12/2030: 750 + 402 = 1.152 meses = 96,0 < 97. 2031 exige 98 (1.176): 20/12/2031 → 762 + 414 = 1.176
  confere(r, 'art15', { data: '2031-12-20', idade: [63, 6], tc: [34, 6], coeficiente: 0.98, valor: 2940 });
  // pedágio 100%: 30 + 7,5 = 37a6m (450 meses); faltam 96 meses → 01/12/2034
  confere(r, 'art20', { data: '2034-12-01', tc: [37, 6], valor: 3000 });
  assert.equal(r.maisCedo, 'art16');
});

test('E3 — homem, 05/08/1961, 12a em 2019, 16a hoje, média R$ 2.500: já cumpre o art. 18, no piso', () => {
  const r = sim('1961-08-05', 'M', 12 * 12, 16 * 12, 2500);
  const x = regra(r, 'art18');
  confere(r, 'art18', { data: REF, idade: [65, 3], tc: [16, 0], coeficiente: 0.6, valor: 1621 }); // 2.500 × 60% = 1.500 < piso
  assert.equal(x.jaCumpre, true);
  assert.equal(x.noPiso, true);
  // 35 anos de TC só em 01/12/2045 (aos 84): fora do horizonte útil (até 80 anos)
  for (const id of ['art15', 'art16', 'art20']) assert.equal(regra(r, id).data, undefined, id);
  assert.equal(r.maisCedo, 'art18');
  assert.equal(r.maiorValor, 'art18');
  assert.equal(r.espera, null);
});

test('E4 — mulher, 15/09/1964, 11a em 2019, 14a hoje, média R$ 1.800', () => {
  const r = sim('1964-09-15', 'F', 11 * 12, 14 * 12, 1800);
  // já tem 62; os 15 anos de TC chegam em 01/12/2027 (63a2m). 1.800 × 60% = 1.080 → piso
  confere(r, 'art18', { data: '2027-12-01', idade: [63, 2], tc: [15, 0], coeficiente: 0.6, valor: 1621 });
  // 30 anos de TC em 01/12/2042 (faltam 16 anos): pontos e idade progressiva
  confere(r, 'art16', { data: '2042-12-01', tc: [30, 0], valor: 1621 }); // 1.800 × 90% = 1.620 < 1.621 → piso
  confere(r, 'art15', { data: '2042-12-01', tc: [30, 0], valor: 1621 });
  // pedágio 100%: 30 + 19 = 49 anos de TC → só aos 97 anos: inviável
  assert.equal(regra(r, 'art20').data, undefined);
  assert.equal(r.maisCedo, 'art18');
});

test('E5 — homem, 01/05/1966, 34a0m em 2019, 35a3m hoje, média R$ 5.000: pedágio 50% x 100%', () => {
  const r = sim('1966-05-01', 'M', 34 * 12, 35 * 12 + 3, 5000);
  // 34 > 33 → pedágio 50%: 35 + 0,5 × 1 = 35a6m → faltam 3 meses → 01/03/2027, 60a10m
  // f = (35,5 × 0,31 / 22,7) × (1 + (60,8333 + 11,005) / 100) = 0,484802 × 1,718383 = 0,833075
  const p = regra(r, 'art17');
  confere(r, 'art17', { data: '2027-03-01', idade: [60, 10], tc: [35, 6], valor: 4165.38 }); // 5.000 × 0,833075 (f sem arredondar)
  assert.equal(p.expectativa, 22.7); // E(60)
  assert.equal(Math.round(p.fator * 10000) / 10000, 0.8331);
  assert.equal(p.coeficiente, null);
  // pedágio 100%: 35 + 1 = 36 anos → faltam 9 meses → 01/09/2027 (61a4m, acima dos 60)
  confere(r, 'art20', { data: '2027-09-01', idade: [61, 4], tc: [36, 0], valor: 5000 });
  // 65 anos em 01/05/2031; TC 35a3m + 53 meses = 39a8m → 60 + 2 × 19 = 98%
  confere(r, 'art16', { data: '2031-05-01', tc: [39, 8], coeficiente: 0.98, valor: 4900 });
  confere(r, 'art18', { data: '2031-05-01', coeficiente: 0.98, valor: 4900 });
  // pontos 105 = 1.260: 01/07/2031 → 782 + 478
  confere(r, 'art15', { data: '2031-07-01', idade: [65, 2], tc: [39, 10], coeficiente: 0.98, valor: 4900 });
  // lição da ESPEC: esperar 6 meses rende cerca de R$ 835 por mês
  assert.equal(r.maisCedo, 'art17');
  assert.equal(r.maiorValor, 'art20');
  assert.equal(r.espera.meses, 6);
  assert.equal(r.espera.ganhoMensal, 834.62); // 5.000 − 4.165,38
  assert.equal(r.espera.deixaDeReceber, 24992.28); // 6 × 4.165,38
  assert.equal(r.espera.mesesParaCompensar, 30); // 24.992,28 ÷ 834,62 = 29,94
});

test('E6 — mulher, 01/01/1969, 26a em 2019, 31a hoje, média R$ 3.500: pedágio 100% libera antes e paga o máximo', () => {
  const r = sim('1969-01-01', 'F', 26 * 12, 31 * 12, 3500);
  naoAplica(r, 'art17'); // 26 ≤ 28
  // 30 + 4 = 34 anos → faltam 36 meses → 01/12/2029 (60a11m ≥ 57)
  confere(r, 'art20', { data: '2029-12-01', idade: [60, 11], tc: [34, 0], coeficiente: 1, valor: 3500 });
  // 2030 exige 61a6m → 01/07/2030, TC 34a7m → 60 + 2 × 19 = 98%
  confere(r, 'art16', { data: '2030-07-01', idade: [61, 6], tc: [34, 7], coeficiente: 0.98, valor: 3430 });
  // 62 anos em 01/01/2031, TC 35a1m → 100%
  confere(r, 'art18', { data: '2031-01-01', idade: [62, 0], tc: [35, 1], coeficiente: 1, valor: 3500 });
  // 2030: no máximo 743 + 420 = 1.163 < 97 × 12. 2031 exige 98 (1.176): 01/07/2031 → 750 + 427 = 1.177 (98,08)
  confere(r, 'art15', { data: '2031-07-01', idade: [62, 6], tc: [35, 7], coeficiente: 1, valor: 3500 });
  assert.equal(r.maisCedo, 'art20');
  assert.equal(r.maiorValor, 'art20');
  assert.equal(r.espera, null);
});

test('E7 — homem, 15/01/1962, 31a em 2019, 38a hoje, média informada R$ 9.500: teto', () => {
  const r = sim('1962-01-15', 'M', 31 * 12, 38 * 12, 9500);
  assert.equal(r.media, 8475.55);
  assert.equal(r.mediaLimitada, true);
  // 2026 exige 64a6m; tem 64a10m e 38 anos → já cumpre. 8.475,55 × 96% = 8.136,528 → 8.136,53
  confere(r, 'art16', { data: REF, idade: [64, 10], tc: [38, 0], coeficiente: 0.96, valor: 8136.53 });
  assert.equal(regra(r, 'art16').jaCumpre, true);
  confere(r, 'art18', { data: '2027-01-15', coeficiente: 0.96, valor: 8136.53 });
  // 2026: 778 + 456 = 1.234 < 1.236 (103). 2027 exige 104 (1.248): 01/07/2027 → 785 + 463
  confere(r, 'art15', { data: '2027-07-01', idade: [65, 5], tc: [38, 7], coeficiente: 0.96, valor: 8136.53 });
  // pedágio 100%: 35 + 4 = 39 anos → 01/12/2027 → 100% da média, já no teto
  confere(r, 'art20', { data: '2027-12-01', tc: [39, 0], coeficiente: 1, valor: 8475.55 });
  assert.equal(r.maisCedo, 'art16');
  assert.equal(r.maiorValor, 'art20');
  assert.equal(r.espera.meses, 12);
  assert.equal(r.espera.ganhoMensal, 339.02);
});

test('E8 — homem, 01/04/1975, começou depois de 13/11/2019, 6a hoje, média R$ 3.000: só a regra permanente', () => {
  const r = sim('1975-04-01', 'M', 0, 6 * 12, 3000);
  assert.equal(r.filiadoAte2019, false);
  for (const id of ['art15', 'art16', 'art17', 'art18', 'art20']) naoAplica(r, id);
  // 65 anos em 01/04/2040 com 19a4m; 20 anos de TC em 01/12/2040 (faltam 14 anos)
  confere(r, 'art19', { data: '2040-12-01', idade: [65, 8], tc: [20, 0], coeficiente: 0.6, valor: 1800 });
  assert.equal(r.maisCedo, 'art19');
});

test('regra permanente da mulher: 62 anos + 15 de TC', () => {
  // nasc. 01/06/1980, filiada em 2021, 5a hoje: 62 anos em 01/06/2042 com 5a + 186 meses = 20a6m → 60 + 2 × 5 = 70%
  const r = sim('1980-06-01', 'F', 0, 5 * 12, 3000);
  confere(r, 'art19', { data: '2042-06-01', idade: [62, 0], tc: [20, 6], coeficiente: 0.7, valor: 2100 });
});

test('pedágio 50%: exatamente 33a0m em 2019 não entra ("mais de"); 33a1m entra', () => {
  naoAplica(sim('1968-01-01', 'M', 33 * 12, 34 * 12, 4000), 'art17');
  const r = sim('1968-01-01', 'M', 33 * 12 + 1, 34 * 12, 4000);
  const p = regra(r, 'art17');
  assert.equal(p.aplicavel, true);
  assert.equal(p.tcExigidoMeses, 431.5); // 420 + 0,5 × (420 − 397) = 420 + 11,5
  // TC chega a 432 (≥ 431,5) depois de 24 meses → 01/12/2028, 60a11m
  assert.equal(p.data, '2028-12-01');
  assert.deepEqual(p.idade, { anos: 60, meses: 11 });
  // mulher: exatamente 28a0m não entra
  naoAplica(sim('1972-01-01', 'F', 28 * 12, 29 * 12, 4000), 'art17');
});

test('pedágio 50% da mulher: soma 5 anos ao TC no fator (Lei 8.213, art. 29 § 9º)', () => {
  // nasc. 01/01/1970, 29a em 2019 (> 28), 29a6m hoje: exige 30 + 0,5 × 1 = 30a6m → 01/12/2027, 57a11m
  // f = ((30,5 + 5) × 0,31 / E(57) = 25,2) × (1 + (57,9167 + 11,005) / 100) = 0,436706 × 1,689217 = 0,737692
  const r = sim('1970-01-01', 'F', 29 * 12, 29 * 12 + 6, 3000);
  const p = regra(r, 'art17');
  assert.equal(p.data, '2027-12-01');
  assert.equal(p.expectativa, 25.2);
  assert.equal(Math.round(p.fator * 1e6) / 1e6, 0.737692);
  // f sem arredondar = 0,7376916 → 3.000 × f = 2.213,0749 → 2.213,07 (arredondar f antes daria 2.213,08)
  assert.equal(p.valor, 2213.07);
  // a mesma fórmula, isolada
  const f = fatorPrevidenciario({ idadeMeses: 60 * 12 + 10, tcMeses: 426, sexo: 'M' });
  assert.equal(Math.round(f.fator * 1e4) / 1e4, 0.8331); // E5
  assert.equal(fatorPrevidenciario({ idadeMeses: 39 * 12, tcMeses: 400, sexo: 'M' }), null); // fora da tábua embutida
});

test('virada do ano: a exigência é a do ano da data (ESPEC §3.6)', () => {
  // homem nasc. 01/05/1962: 64a6m em 01/11/2026, mas só chega a 35 anos de TC em 01/01/2027,
  // quando a idade exigida passa a ser 65 → 01/05/2027
  const r = sim('1962-05-01', 'M', 28 * 12, 34 * 12 + 11, 4000);
  assert.equal(regra(r, 'art16').data, '2027-05-01');
  assert.deepEqual(regra(r, 'art16').tc, { anos: 35, meses: 4 });
});

test('coeficiente acima de 100% só é limitado pelo teto', () => {
  // homem nasc. 01/01/1961, 42 anos de TC hoje: idade progressiva já cumprida, 60 + 2 × 22 = 104%
  const r = sim('1961-01-01', 'M', 35 * 12, 42 * 12, 5000);
  confere(r, 'art16', { data: REF, coeficiente: 1.04, valor: 5200 });
  assert.equal(regra(r, 'art20').valor, 5000); // pedágio 100%: 100% da média
  assert.ok(r.avisos.some((a) => a.includes('direito adquirido'))); // 35 anos já em 2019
  // pedágio 50% (tinha 35 anos em 2019, mais de 33): aos 65a11m com 42 anos, f > 1
  // f = (42 × 0,31 / E(65) = 18,9) × (1 + (65,9167 + 13,02) / 100) = 0,688889 × 1,789367 = 1,232675 → 5.000 × f = 6.163,37
  const p = regra(r, 'art17');
  assert.equal(p.data, REF);
  assert.equal(p.valor, 6163.37);
  assert.equal(r.maiorValor, 'art17');
});

test('média abaixo do salário mínimo vai para o piso', () => {
  const r = sim('1961-08-05', 'M', 12 * 12, 16 * 12, 1000);
  assert.equal(regra(r, 'art18').valor, 1621);
});

test('se parar de contribuir, o TC fica parado', () => {
  // E1 sem contribuir mais: 34 anos nunca chegam a 35. Art. 18 aos 65 com 34a → 60 + 2 × 14 = 88%
  const r = sim('1963-03-10', 'M', 27 * 12, 34 * 12, 4000, { continuaContribuindo: false });
  confere(r, 'art18', { data: '2028-03-10', tc: [34, 0], coeficiente: 0.88, valor: 3520 });
  for (const id of ['art15', 'art16', 'art20']) {
    assert.equal(regra(r, id).data, undefined, id);
    assert.match(regra(r, id).motivo, /parar de contribuir/);
  }
});

test('validação das entradas', () => {
  const base = { nascimento: '1963-03-10', sexo: 'M', contribAte13nov2019Meses: 324, contribHojeMeses: 408, mediaSalarial: 4000, dataReferencia: REF };
  assert.ok(aposentadoriaINSS({ ...base, nascimento: '' }).erro);
  assert.ok(aposentadoriaINSS({ ...base, nascimento: '1963-02-30' }).erro); // data inexistente
  assert.ok(aposentadoriaINSS({ ...base, nascimento: '2027-01-01' }).erro); // depois de hoje
  assert.ok(aposentadoriaINSS({ ...base, nascimento: '2015-01-01' }).erro); // menos de 14 anos
  assert.ok(aposentadoriaINSS({ ...base, sexo: 'X' }).erro);
  assert.ok(aposentadoriaINSS({ ...base, contribAte13nov2019Meses: 420 }).erro); // 2019 > hoje
  assert.ok(aposentadoriaINSS({ ...base, contribHojeMeses: -1 }).erro);
  assert.ok(aposentadoriaINSS({ ...base, contribHojeMeses: 1.5 }).erro);
  assert.ok(aposentadoriaINSS({ ...base, mediaSalarial: 0 }).erro);
  assert.ok(aposentadoriaINSS({ ...base, dataReferencia: 'x' }).erro);
  assert.equal(aposentadoriaINSS(base).erro, undefined);
  // TC maior que a idade − 14 anos: aviso, não bloqueio
  const r = aposentadoriaINSS({ ...base, nascimento: '1980-01-01', contribAte13nov2019Meses: 300, contribHojeMeses: 400 });
  assert.equal(r.erro, undefined);
  assert.ok(r.avisos.some((a) => a.includes('idade menos 14 anos')));
  // mais TC depois de 2019 do que o tempo passado desde então: aviso
  assert.ok(aposentadoriaINSS({ ...base, contribAte13nov2019Meses: 100, contribHojeMeses: 408 }).avisos.some((a) => a.includes('depois de 13/11/2019')));
});
