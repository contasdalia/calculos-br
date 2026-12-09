import test from 'node:test';
import assert from 'node:assert/strict';
import { jcpOuDividendos } from '../index.js';

// Contas à mão (IRPJ 15% + 10% acima de 240 mil/ano, CSLL 9%, IRRF do JCP 17,5%, IRPF mínimo da Lei 15.270).
test('lucro de R$ 1 mi, PL de R$ 2 mi: JCP no limite da TJLP dá R$ 39,9 mil a mais', () => {
  const r = jcpOuDividendos({ lucro: 1000000, plBase: 2000000 });
  assert.equal(r.jcpMax, 183800); // 2 mi × 9,19%
  assert.equal(r.soDividendos.impostoEmpresa, 316000); // 150.000 + 76.000 + 90.000
  assert.equal(r.soDividendos.irpfMinimo, 9576); // 684.000 × 1,4% (sem redutor: 31,6% + 1,4% < 34%)
  assert.equal(r.soDividendos.liquidoSocio, 674424);
  assert.equal(r.jcpMaximo.impostoEmpresa, 253508); // base 816.200: 122.430 + 57.620 + 73.458
  assert.equal(r.jcpMaximo.irrfJcp, 32165);
  assert.equal(r.jcpMaximo.irpfMinimo, 0); // 746.492 × 2,44% = 18.226 < IRRF do JCP
  assert.equal(r.jcpMaximo.liquidoSocio, 714327);
  assert.equal(r.otimo.jcp, 183800);
  assert.equal(r.ganho, 39903);
});

test('lucro de R$ 5 mi, PL de R$ 20 mi: IRPF mínimo sobre o dividendo sem redutor', () => {
  const r = jcpOuDividendos({ lucro: 5000000, plBase: 20000000 });
  assert.equal(r.jcpMaximo.impostoEmpresa, 1051080);
  assert.equal(r.jcpMaximo.dividendos, 2110920);
  assert.equal(r.jcpMaximo.irpfMinimo, 73242); // 10% × 3.948.920 − 321.650
  assert.equal(r.jcpMaximo.liquidoSocio, 3554028);
  assert.equal(r.soDividendos.irpfMinimo, 15955.2); // 332.400 − redutor 316.444,80
  assert.equal(r.retencaoMensalDividendos, true);
});

test('limite de 50% dos lucros vence a TJLP quando o PL é grande', () => {
  const r = jcpOuDividendos({ lucro: 200000, plBase: 10000000, lucrosReservas: 100000 });
  assert.equal(r.limitePelosLucros, 91000); // max(50% × 182.000, 50% × 100.000)
  assert.equal(r.jcpMax, 91000);
});

test('sócio com 50% e outras rendas: só conta o imposto que o lucro acrescenta', () => {
  const r = jcpOuDividendos({ lucro: 1000000, plBase: 2000000, participacao: 50, outros: 300000, irOutros: 60000 });
  assert.equal(r.jcpMaximo.jcpSocio, 91900);
  assert.equal(r.jcpMaximo.irrfJcp, 16082.5);
  assert.ok(r.ganho > 0);
});

test('entradas inválidas', () => {
  assert.ok(jcpOuDividendos({ lucro: 0, plBase: 1 }).erro);
  assert.ok(jcpOuDividendos({ lucro: 1, plBase: 1, participacao: 0 }).erro);
});
