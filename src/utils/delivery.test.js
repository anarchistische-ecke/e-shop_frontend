import { describe, expect, it } from 'vitest';
import {
  normalizeDeliveryCopy,
  DELIVERY_DISCLOSURE,
  DELIVERY_SHORT_DISCLOSURE,
} from './delivery';

const freeRussia = /бесплатн.*по России/i;
const migrated =
  'После оформления менеджер согласует способ получения, сроки и стоимость. Можно уточнить их заранее.';

describe('delivery copy', () => {
  it('public disclosures mention free delivery across Russia', () => {
    expect(DELIVERY_DISCLOSURE).toMatch(freeRussia);
    expect(DELIVERY_SHORT_DISCLOSURE).toMatch(freeRussia);
  });

  it('migrates the seeded homepage phrase', () => {
    const result = normalizeDeliveryCopy(migrated);
    expect(result).toMatch(freeRussia);
    expect(result).toMatch(/менеджер/i);
    expect(result).toMatch(/срок/i);
    expect(result).not.toMatch(/стоимост/i);
  });

  it('preserves unrelated custom CMS copy', () => {
    expect(normalizeDeliveryCopy('Самовывоз со склада в Москве')).toBe(
      'Самовывоз со склада в Москве',
    );
  });

  it('preserves null', () => {
    expect(normalizeDeliveryCopy(null)).toBe(null);
  });
});
