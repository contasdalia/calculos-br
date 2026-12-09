import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creditoEstoqueCBS, linhaF150 } from '../index.js';

// Contas feitas à mão, campo a campo, pelo leiaute do F150 (NT EFD-Contribuições 013/2026).
const exemplo = [
  { descricao: 'Parafuso', quantidade: 100, custoUnitario: 10, codigo: 1 },                       // R$ 1.000 com direito
  { descricao: 'Peça comprada de pessoa física', quantidade: 50, custoUnitario: 20, codigo: 1, semDireito: true, motivo: 'compra de PF' }, // R$ 1.000 sem direito
  { descricao: 'Motor importado', quantidade: 10, custoUnitario: 100, codigo: 2 },                // R$ 1.000 importado, 2,1% + 9,65%
];

test('Lucro Presumido: linha do código 1 com parcela sem direito no campo 04', () => {
  const r = creditoEstoqueCBS(exemplo);
  const l = r.f150.find((x) => x.DESC_EST === '1');
  assert.equal(l.VL_TOT_EST, 2000);
  assert.equal(l.EST_IMP, 1000);
  assert.equal(l.VL_BC_EST, 1000);
  assert.equal(l.VL_BC_MEN_EST, 83.33);   // 1.000 / 12 = 83,333…
  assert.equal(l.VL_CRED_PIS, 1.37);      // 83,33 × 1,65% = 1,3749…
  assert.equal(l.VL_CRED_COFINS, 6.33);   // 83,33 × 7,6% = 6,3330…
  assert.equal(l.mensal, 7.7);
});

test('importado usa a alíquota da importação sem o adicional', () => {
  const r = creditoEstoqueCBS(exemplo);
  const l = r.f150.find((x) => x.DESC_EST === '2');
  assert.equal(l.ALIQ_PIS, 2.1);
  assert.equal(l.ALIQ_COFINS, 9.65);
  assert.equal(l.VL_BC_MEN_EST, 83.33);
  assert.equal(l.VL_CRED_PIS, 1.75);      // 83,33 × 2,1% = 1,7499…
  assert.equal(l.VL_CRED_COFINS, 8.04);   // 83,33 × 9,65% = 8,0413…
  assert.equal(l.mensal, 9.79);
});

test('parcela mensal, total em 12 meses e conta direta', () => {
  const r = creditoEstoqueCBS(exemplo);
  assert.equal(r.parcela, 17.49);         // 7,70 + 9,79
  assert.equal(r.total, 209.88);          // 17,49 × 12
  assert.equal(r.direto, 210);            // 1.000 × 9,25% + 1.000 × 11,75%
  assert.equal(r.estoque, 3000);
  assert.equal(r.semDireito, 1000);
  assert.equal(r.itens[1].credito, 0);
  assert.equal(r.itens[0].credito, 92.5);
});

test('estoque grande de Lucro Presumido: R$ 480.000 com R$ 30.000 sem direito', () => {
  const r = creditoEstoqueCBS([{ valor: 450000, codigo: 1 }, { valor: 30000, codigo: 1, semDireito: true }]);
  const l = r.f150[0];
  assert.equal(l.VL_BC_EST, 450000);
  assert.equal(l.VL_BC_MEN_EST, 37500);
  assert.equal(l.VL_CRED_PIS, 618.75);    // 37.500 × 1,65%
  assert.equal(l.VL_CRED_COFINS, 2850);   // 37.500 × 7,6%
  assert.equal(r.total, 41625);           // 450.000 × 9,25%
});

test('alíquota de importação informada separa a linha do F150', () => {
  const r = creditoEstoqueCBS([{ valor: 1200, codigo: 2 }, { valor: 1200, codigo: 2, aliqPis: 3.12, aliqCofins: 14.37 }]);
  assert.equal(r.f150.length, 2);
  assert.equal(r.f150[1].VL_CRED_PIS, 3.12);   // 100 × 3,12%
  assert.equal(r.f150[1].VL_CRED_COFINS, 14.37);
});

test('nacional ignora alíquota informada: é sempre 1,65% e 7,6%', () => {
  const r = creditoEstoqueCBS([{ valor: 1200, codigo: 1, aliqPis: 9, aliqCofins: 9 }]);
  assert.equal(r.f150[0].ALIQ_PIS, 1.65);
  assert.equal(r.f150[0].VL_CRED_COFINS, 7.6);
});

test('erros: lista vazia, código fora da tabela, valor negativo', () => {
  assert.ok(creditoEstoqueCBS([]).erro);
  assert.match(creditoEstoqueCBS([{ valor: 10, codigo: 21 }]).erro, /21 e 41/);
  assert.match(creditoEstoqueCBS([{ quantidade: -1, custoUnitario: 5 }]).erro, /negativos/);
});

test('linha no formato da EFD', () => {
  const r = creditoEstoqueCBS(exemplo);
  assert.equal(linhaF150(r.f150[0]), '|F150|18|2000,00|1000,00|1000,00|83,33|50|1,6500|1,37|50|7,6000|6,33|1||');
});

test('devolução em 2027 antes da transmissão soma no campo 04 sem passar do valor do item', () => {
  const r = creditoEstoqueCBS([{ valor: 1200, codigo: 1, devolvido: 240 }, { valor: 1200, codigo: 1, semDireito: true, devolvido: 500 }, { valor: 120, codigo: 1, devolvido: 999 }]);
  const l = r.f150[0];
  assert.equal(l.VL_TOT_EST, 2520);
  assert.equal(l.EST_IMP, 1560);          // 240 + 1.200 (sem direito; a devolução não conta de novo) + 120 (limitado ao item)
  assert.equal(l.VL_BC_EST, 960);
  assert.equal(r.itens[0].base, 960);
  assert.equal(r.itens[2].base, 0);
});

test('valor do item arredondado em centavos antes de somar', () => {
  const r = creditoEstoqueCBS([{ quantidade: 3, custoUnitario: 0.335, codigo: 1 }, { quantidade: 3, custoUnitario: 0.335, codigo: 1 }]);
  assert.equal(r.itens[0].valor, 1.01);   // 1,005 → 1,01
  assert.equal(r.f150[0].VL_TOT_EST, 2.02);
});
