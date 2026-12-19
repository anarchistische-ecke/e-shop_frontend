import { describe, it, expect } from 'vitest';
import { flatSheetSize } from './sheetSize';

describe('flatSheetSize', () => {
  it('calculates 160x200 with height 20 and tuck 10', () => {
    const result = flatSheetSize({ width: 160, length: 200, height: 20, tuck: 10 });
    expect(result).toEqual({ width: 220, length: 260 });
    expect(typeof result.width).toBe('number');
    expect(typeof result.length).toBe('number');
  });

  it('accepts decimal digit strings', () => {
    expect(flatSheetSize({ width: '160', length: '200', height: '20', tuck: '10' })).toEqual({
      width: 220,
      length: 260,
    });
  });

  it('accepts lower bounds', () => {
    expect(flatSheetSize({ width: 1, length: 1, height: 0, tuck: 0 })).toEqual({ width: 1, length: 1 });
  });

  it('accepts upper bounds', () => {
    expect(flatSheetSize({ width: 400, length: 400, height: 100, tuck: 100 })).toEqual({
      width: 800,
      length: 800,
    });
  });

  it('handles zero height and tuck', () => {
    expect(flatSheetSize({ width: '160', length: 200, height: '0', tuck: 0 })).toEqual({
      width: 160,
      length: 200,
    });
  });

  it('rejects missing or blank input', () => {
    expect(flatSheetSize()).toBeNull();
    expect(flatSheetSize({})).toBeNull();
    expect(flatSheetSize({ width: 160, length: 200, height: 20 })).toBeNull();
    expect(flatSheetSize({ width: '', length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: ' ', length: 200, height: 20, tuck: 10 })).toBeNull();
  });

  it('rejects negative and non-digit strings', () => {
    expect(flatSheetSize({ width: -1, length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: '-1', length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: '160.5', length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: '1e2', length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: ' +160', length: 200, height: 20, tuck: 10 })).toBeNull();
  });

  it('rejects booleans, non-finite numbers and fractions', () => {
    expect(flatSheetSize({ width: true, length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: NaN, length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: 160.5, length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: Infinity, length: 200, height: 20, tuck: 10 })).toBeNull();
  });

  it('rejects out-of-range values', () => {
    expect(flatSheetSize({ width: 0, length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: 401, length: 200, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: 160, length: 0, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: 160, length: 401, height: 20, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: 160, length: 200, height: -1, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: 160, length: 200, height: 101, tuck: 10 })).toBeNull();
    expect(flatSheetSize({ width: 160, length: 200, height: 20, tuck: -1 })).toBeNull();
    expect(flatSheetSize({ width: 160, length: 200, height: 20, tuck: 101 })).toBeNull();
    expect(flatSheetSize({ width: '400', length: '400', height: '100', tuck: '100' })).not.toBeNull();
    expect(flatSheetSize({ width: '401', length: '200', height: '20', tuck: '10' })).toBeNull();
  });
});
