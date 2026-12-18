import test from 'node:test';
import assert from 'node:assert/strict';
import { avistaOuParcelado } from '../index.js';

// Conta à mão: R$ 1.200, 3% à vista, 3 parcelas de R$ 400 (1ª no dia da cota única).
// 1.164 = 400 (1 + v + v²) → v² + v − 1,91 = 0 → v = (−1 + √8,64) / 2 = 0,969694 → i = 1/v − 1 = 3,1253% ao mês.
test('taxa implícita conferida à mão: 3% em 3 vezes ≈ 3,13% ao mês', () => {
  const r = avistaOuParcelado({ valor: 1200, descontoPct: 3, parcelas: 3, rendimentoMensalPct: 1 });
  assert.equal(r.avista, 1164);
  assert.equal(r.economiaAvista, 36);
  assert.equal(r.parcela, 400);
  assert.ok(Math.abs(r.taxaImplicitaPct - 3.1253) < 0.001, String(r.taxaImplicitaPct));
  assert.equal(r.melhor, 'avista');
  // rendimento de 1%: VP das parcelas = 400 (1 + 1/1,01 + 1/1,01²) = 400 × 2,970395 = 1.188,16 → parcelar custa 24,16 a mais.
  assert.equal(r.vantagemParcelarHoje, -24.16);
});

test('rendimento acima da taxa implícita: parcelar compensa', () => {
  const r = avistaOuParcelado({ valor: 1200, descontoPct: 3, parcelas: 3, rendimentoMensalPct: 4 });
  // VP = 400 (1 + 1/1,04 + 1/1,04²) = 400 × 2,886095 = 1.154,44 → sobra 1.164 − 1.154,44 = 9,56.
  assert.equal(r.vantagemParcelarHoje, 9.56);
  assert.equal(r.melhor, 'parcelado');
});

test('na taxa implícita, as duas formas empatam', () => {
  const a = avistaOuParcelado({ valor: 2500, descontoPct: 5, parcelas: 10 });
  const b = avistaOuParcelado({ valor: 2500, descontoPct: 5, parcelas: 10, rendimentoMensalPct: a.taxaImplicitaPct });
  assert.ok(Math.abs(b.vantagemParcelarHoje) <= 0.05, String(b.vantagemParcelarHoje));
});

test('sem desconto: parcelar; parcela única com desconto: à vista', () => {
  assert.equal(avistaOuParcelado({ valor: 900, descontoPct: 0, parcelas: 3 }).melhor, 'parcelado');
  assert.equal(avistaOuParcelado({ valor: 900, descontoPct: 0, parcelas: 3 }).taxaImplicitaPct, 0);
  assert.equal(avistaOuParcelado({ valor: 900, descontoPct: 3, parcelas: 1 }).melhor, 'avista');
});

test('entradas inválidas', () => {
  assert.ok(avistaOuParcelado({ valor: 0 }).erro);
  assert.ok(avistaOuParcelado({ valor: 100, descontoPct: 100 }).erro);
  assert.ok(avistaOuParcelado({ valor: 100, parcelas: 0 }).erro);
  assert.ok(avistaOuParcelado({ valor: 100, parcelas: 2.5 }).erro);
  assert.ok(avistaOuParcelado({ valor: 100, rendimentoMensalPct: -1 }).erro);
});
