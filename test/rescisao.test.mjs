import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rescisao, avosPeriodo, avosCalendario, anosCompletos, diasAvisoPrevio, seguroDesemprego, adicionalNoturno, insalubridade, salarioFamilia } from '../index.js';

const D = (s) => new Date(s + 'T00:00:00Z');

test('aviso prévio: 30 dias + 3 por ano completo, máximo 90', () => {
  assert.equal(diasAvisoPrevio(0), 30);
  assert.equal(diasAvisoPrevio(3), 39);
  assert.equal(diasAvisoPrevio(25), 90);
});

test('anos completos contam pela data de aniversário', () => {
  assert.equal(anosCompletos(D('2023-03-10'), D('2026-03-09')), 2);
  assert.equal(anosCompletos(D('2023-03-10'), D('2026-03-10')), 3);
});

test('avos: fração de 15 dias ou mais conta como mês', () => {
  assert.equal(avosPeriodo(D('2026-03-10'), D('2027-01-16')), 10); // 7 dias de fração
  assert.equal(avosPeriodo(D('2026-03-10'), D('2027-01-24')), 11); // 15 dias de fração
  assert.equal(avosCalendario(D('2026-01-01'), D('2027-01-16')), 13);
  assert.equal(avosCalendario(D('2026-05-20'), D('2026-12-31')), 7); // maio tem só 12 dias
});

test('rescisão sem justa causa, aviso indenizado (caso conferido à mão)', () => {
  const r = rescisao({ salario: 3000, admissao: '2023-03-10', saida: '2026-12-08' });
  assert.equal(r.diasAviso, 39);
  assert.equal(r.projecao, '2027-01-16');
  const v = Object.fromEntries(r.itens.map((i) => [i.rotulo, i.valor]));
  assert.equal(v['Saldo de salário (8 dias)'], 800);
  assert.equal(v['Aviso prévio indenizado (39 dias)'], 3900);
  assert.equal(v['13º proporcional de 2026 (12/12)'], 3000);
  assert.equal(v['13º de 2027 pela projeção do aviso (1/12)'], 250);
  assert.equal(v['Férias proporcionais (10/12)'], 2500);
  assert.equal(v['1/3 sobre férias proporcionais'], 833.33);
  assert.equal(r.proventos, 11283.33);
  assert.equal(r.totalDescontos, 338.6); // INSS saldo 60,00 + INSS 13º 278,60; IR zerado
  assert.equal(r.liquido, 10944.73);
  assert.equal(r.seguroDesemprego, true);
});

test('justa causa: só saldo e férias vencidas', () => {
  const r = rescisao({ salario: 3000, admissao: '2023-03-10', saida: '2026-12-08', tipo: 'justaCausa', feriasVencidas: 1 });
  assert.deepEqual(r.itens.map((i) => i.valor), [800, 3000, 1000]);
  assert.equal(r.fgts.multa, 0);
});

test('pedido de demissão sem cumprir aviso desconta um salário', () => {
  const r = rescisao({ salario: 3000, admissao: '2025-01-01', saida: '2026-06-30', tipo: 'pedido', aviso: 'naoCumprido' });
  assert.ok(r.descontos.some((d) => d.rotulo.startsWith('Aviso prévio não cumprido') && d.valor === 3000));
  assert.equal(r.diasAviso, 0);
});

test('acordo: metade do aviso e multa de 20%', () => {
  const r = rescisao({ salario: 3000, admissao: '2023-03-10', saida: '2026-12-08', tipo: 'acordo', saldoFGTS: 10000 });
  assert.equal(r.diasAviso, 19.5); // metade exata de 39 dias (art. 484-A, I, a)
  assert.ok(r.itens.some((i) => i.rotulo === 'Aviso prévio indenizado (19,5 dias)' && i.valor === 1950));
  const base = 10000 + r.fgts.depositoRescisorio;
  assert.equal(r.fgts.multa, Math.round(base * 0.2 * 100) / 100);
});

test('seguro-desemprego: faixas de 2026', () => {
  assert.equal(seguroDesemprego({ salarios: [1621, 1621, 1621], mesesTrabalhados: 12 }).parcela, 1621);
  assert.equal(seguroDesemprego({ salarios: [3000, 3000, 3000], mesesTrabalhados: 20 }).parcela, 2166.66);
  assert.equal(seguroDesemprego({ salarios: [9000, 9000, 9000], mesesTrabalhados: 30 }).parcela, 2518.65);
  assert.equal(seguroDesemprego({ salarios: [3000], mesesTrabalhados: 20 }).parcelas, 4);
  assert.equal(seguroDesemprego({ salarios: [3000], mesesTrabalhados: 10 }).parcelas, 0); // 1ª vez exige 12
  assert.equal(seguroDesemprego({ salarios: [3000], solicitacao: 2, mesesTrabalhados: 10 }).parcelas, 3);
});

test('adicional noturno usa hora reduzida de 52min30s', () => {
  const r = adicionalNoturno({ salario: 2200, jornadaMensal: 220, horasNoturnas: 7 });
  assert.equal(r.horasFictas, 8);
  assert.equal(r.adicional, 16);
});

test('insalubridade sobre o salário mínimo e salário-família', () => {
  assert.equal(insalubridade({ grau: 'medio' }).valor, 324.2);
  assert.equal(salarioFamilia({ remuneracao: 1900, filhos: 2 }).total, 135.08);
  assert.equal(salarioFamilia({ remuneracao: 2000, filhos: 2 }).total, 0);
});

test('rescisão em dezembro: 13º limitado a 12/12 por ano e adiantamento descontado', () => {
  // Saída 10/12/2026, aviso de 36 dias projeta até 15/01/2027: 12/12 de 2026 + 1/12 de 2027.
  const r = rescisao({ salario: 3000, admissao: '2024-03-01', saida: '2026-12-10', adiantamento13: 1500 });
  assert.equal(r.avos13, 13);
  assert.ok(r.itens.some((i) => i.rotulo === '13º proporcional de 2026 (12/12)' && i.valor === 3000));
  assert.ok(r.itens.some((i) => i.rotulo === '13º de 2027 pela projeção do aviso (1/12)' && i.valor === 250));
  assert.ok(r.descontos.some((d) => d.rotulo.startsWith('Adiantamento do 13º') && d.valor === 1500));
  const sem = rescisao({ salario: 3000, admissao: '2024-03-01', saida: '2026-12-10' });
  assert.equal(Math.round((sem.liquido - r.liquido) * 100) / 100, 1500);
});
