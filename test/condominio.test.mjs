import { test } from 'node:test';
import assert from 'node:assert/strict';
import { condominioIbsCbs } from '../index.js';

test('80% exatos não entram; abaixo entra', () => {
  assert.equal(condominioIbsCbs({ taxas: 80000, aluguel: 20000 }).contribuinte, false);
  assert.equal(condominioIbsCbs({ taxas: 80000, aluguel: 20000.01 }).contribuinte, true);
  assert.equal(condominioIbsCbs({ taxas: 85000, aluguel: 15000 }).folga, 6250);
});
test('abaixo de 80%: aluguel com redução de 70%, desde o primeiro real, e taxa sem imposto', () => {
  const r = condominioIbsCbs({ taxas: 75000, aluguel: 25000 });
  assert.equal(r.imposto.aluguel, 787.5); // 25.000 × 10,5% × 30%
  assert.equal(r.imposto.taxas, 0);
  assert.equal(condominioIbsCbs({ taxas: 70000, aluguel: 20000, servicos: 10000 }).totalImposto, 1680); // 630 + 1.050
});
test('com opção: paga também sobre a taxa, com redução de 50%', () => {
  assert.equal(condominioIbsCbs({ taxas: 100000, opta: true }).totalImposto, 5250);
  assert.ok(condominioIbsCbs({ taxas: 0 }).erro);
});
