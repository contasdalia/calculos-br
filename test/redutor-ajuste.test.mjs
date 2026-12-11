import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redutorAjuste, fatorIPCA, IPCA } from '../index.js';

const perto = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('fator do IPCA confere com o produto das variações mensais do IBGE (SIDRA v63)', () => {
  // jun/2015 a out/2026: produto de (1 + variação) = 1,802034 (variações com 2 casas)
  perto(fatorIPCA('2015-06', '2026-10'), 1.802034, 0.00002);
  // jan a out/2026: 1,040968
  perto(fatorIPCA('2026-01', '2026-10'), 1.040968, 0.000005);
  // jan a nov/2026: 1,044716 (nov/2026 = 0,36%)
  if (IPCA.fim >= '2026-11') perto(fatorIPCA('2026-01', '2026-11'), 1.044716, 0.000005);
});

test('compra em jan/2026, venda por R$ 1,5 milhão em 2027 (alíquota de 5,25%)', () => {
  const r = redutorAjuste({ aquisicao: '2026-01', valorAquisicao: 1000000, venda: 1500000 });
  if (IPCA.fim !== '2026-11') return; // os números abaixo valem para a série até nov/2026 (até out/2026: redutor 1.040.968)
  perto(r.redutor, 1044716, 1);
  assert.equal(r.aliquota, 5.25); // (CBS 10,4% + IBS 0,1%) × 50% = 10,5% × 50%
  perto(r.venda.base, 455284, 1);
  perto(r.venda.ibsCbs, 23902.45, 0.1); // 455.284,75 × 5,25% = 23.902,45
  perto(r.venda.semRedutor, 78750, 0.01); // 1.500.000 × 5,25%
});

test('opção pelo valor de referência quando é maior; ITBI soma nas duas', () => {
  const r = redutorAjuste({ aquisicao: '2026-10', valorAquisicao: 300000, itbiLaudemio: 9000, valorReferencia: 400000 });
  assert.equal(r.melhor, 'referencia');
  perto(r.redutor, 400000 + r.itbi, 0.01);
  perto(r.opcaoA, 300000 * fatorIPCA('2026-10', r.mesFinal) + r.itbi, 0.01);
});

test('redutor social: só imóvel residencial novo ou lote, limitado à base', () => {
  const novo = redutorAjuste({ aquisicao: '2026-10', valorAquisicao: 400000, venda: 450000, tipo: 'novo' });
  assert.ok(novo.venda.redutorSocial > 0 && novo.venda.redutorSocial <= 50000 + 1);
  assert.equal(novo.venda.base, 0);
  const usado = redutorAjuste({ aquisicao: '2026-10', valorAquisicao: 400000, venda: 600000, tipo: 'outro' });
  assert.equal(usado.venda.redutorSocial, 0);
  const lote = redutorAjuste({ aquisicao: '2026-10', valorAquisicao: 100000, venda: 200000, tipo: 'lote' });
  assert.ok(lote.venda.redutorSocial > 30000 && lote.venda.redutorSocial < 35000);
});

test('venda abaixo do redutor: base e imposto zero', () => {
  const r = redutorAjuste({ aquisicao: '2020-01', valorAquisicao: 500000, venda: 400000 });
  assert.equal(r.venda.base, 0);
  assert.equal(r.venda.ibsCbs, 0);
});

test('entradas inválidas', () => {
  assert.ok(redutorAjuste({ aquisicao: '2027-02', valorAquisicao: 1 }).erro);
  assert.ok(redutorAjuste({ aquisicao: '1990-01', valorAquisicao: 1 }).erro);
  assert.ok(redutorAjuste({ aquisicao: '2020-01', valorAquisicao: 0 }).erro);
  assert.ok(redutorAjuste({ aquisicao: '', valorAquisicao: 1 }).erro);
});

test('compra num mês sem IPCA publicado ainda: fator 1 provisório, sem NaN', () => {
  const r = redutorAjuste({ aquisicao: '2026-12', valorAquisicao: 200000, itbiLaudemio: 6000, venda: 250000 });
  assert.ok(Number.isFinite(r.redutor));
  if (IPCA.fim < '2026-11') { assert.equal(r.fator, 1); assert.equal(r.redutor, 206000); }
});
