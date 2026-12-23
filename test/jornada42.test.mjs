import { test } from 'node:test';
import assert from 'node:assert/strict';
import { horaExtra, adicionalNoturno, divisorEm } from '../index.js';

test('divisor pela data (EC 141/2026 e Decreto 13.173/2026, art. 5º)', () => {
  assert.equal(divisorEm('2026-12-15'), 220);
  assert.equal(divisorEm('2026-12-16'), 210);
  assert.equal(divisorEm('2027-12-15'), 210);
  assert.equal(divisorEm('2027-12-16'), 200);
});

test('hora extra: divisor 210 e reflexo de 1/6 (Portaria MTE 2.041/2026, art. 11, § 7º)', () => {
  const r = horaExtra({ salario: 2100, horas50: 10, horas100: 3 }); // hora 10; 150 + 60 = 210; 1/6 = 35
  assert.deepEqual([r.valorHora, r.v50, r.v100, r.dsr, r.total], [10, 150, 60, 35, 245]);
  assert.equal(adicionalNoturno({ salario: 2100, horasNoturnas: 7 }).adicional, 16); // 8 h fictas x 10 x 20%
});
