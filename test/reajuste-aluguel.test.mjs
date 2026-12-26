import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reajusteAluguel } from '../index.js';
const serie = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i < 12 ? `2025-${String(i + 1).padStart(2, '0')}` : `2026-0${i - 11}`, 1]));
test('12 meses que terminam no mês anterior ao reajuste', () => {
  const r = reajusteAluguel({ valor: 1000, mes: '2026-01', serie });
  assert.deepEqual([r.de, r.ate, r.provisorio, r.novo, r.percentual], ['2025-01', '2025-12', false, 1126.83, 12.68]);
  assert.equal(reajusteAluguel({ valor: 1000, mes: '2026-05', serie }).provisorio, true);
  assert.ok(reajusteAluguel({ valor: 1000, mes: '2025-12', serie }).erro);
});
