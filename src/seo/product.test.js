import { describe, expect, it } from 'vitest';

import { buildProductSeo } from './product';

const makeProduct = (overrides = {}) => ({
  name: 'Кровать Ортолайн',
  description: '  <p>Комфортная   кровать\n для   спальни</p>  ',
  presentation: {},
  ...overrides,
});

const variants = [
  { name: 'Евро', stock: 2, price: 3200 },
  { name: 'Семейный', stock: 0, price: 4100 },
];

describe('buildProductSeo', () => {
  it('includes product name and concise description when presentation is empty', () => {
    const { title, description } = buildProductSeo({
      product: makeProduct(),
      categoryName: 'Кровати',
    });

    expect(title).toContain('Кровать Ортолайн');
    expect(description).toContain('Кровать Ортолайн');
    expect(description.length).toBeLessThanOrEqual(200);
    expect(description).not.toMatch(/<[^>]+>/);
  });

  it('cleans whitespace and HTML in auto fallbacks matching name and description', () => {
    const product = makeProduct({
      presentation: {
        seoTitle: 'Кровать Ортолайн',
        seoDescription: '  <p>Комфортная   кровать\n для   спальни</p>  ',
      },
    });

    const { title, description } = buildProductSeo({
      product,
      categoryName: 'Кровати',
    });

    expect(title).not.toMatch(/\s{2,}/);
    expect(title).not.toMatch(/<[^>]+>/);
    expect(description).not.toMatch(/\s{2,}/);
    expect(description).not.toMatch(/<[^>]+>/);
    expect(description).toContain('Кровать Ортолайн');
    expect(description.length).toBeLessThanOrEqual(200);
  });

  it('keeps auto description under 200 characters for long shared text', () => {
    const longText = Array.from({ length: 40 }, () => 'длинное описание').join(' ');
    const product = makeProduct({
      description: `<div>${longText}</div>`,
      presentation: {
        seoTitle: 'Кровать Ортолайн',
        seoDescription: `<div>${longText}</div>`,
      },
    });

    const { description } = buildProductSeo({
      product,
      categoryName: 'Кровати',
    });

    expect(description).toContain('Кровать Ортолайн');
    expect(description.length).toBeLessThanOrEqual(200);
  });

  it('differentiates identically named products by in-stock variant names', () => {
    const first = buildProductSeo({
      product: makeProduct({ variants }),
      categoryName: 'Кровати',
    });
    const withOtherStock = buildProductSeo({
      product: makeProduct({
        variants: [
          { name: 'Евро', stock: 0, price: 3200 },
          { name: 'Семейный', stock: 2, price: 4100 },
        ],
      }),
      categoryName: 'Кровати',
    });

    expect(withOtherStock.title).toContain('Семейный');
    expect(withOtherStock.description).toContain('Семейный');
    expect(first.title).toContain('Евро');
    expect(first.description).toContain('Евро');
    expect(first.title).not.toBe(withOtherStock.title);
    expect(first.description).not.toBe(withOtherStock.description);
  });

  it('does not invent stock or price when variants are empty or price is null', () => {
    const empty = buildProductSeo({
      product: makeProduct({ variants: [] }),
      categoryName: 'Кровати',
    });
    const noPrice = buildProductSeo({
      product: makeProduct({
        variants: [{ name: 'Евро', stock: 1, price: null }],
      }),
      categoryName: 'Кровати',
    });

    expect(empty.title).not.toMatch(/в наличии|нет в наличии|шт\.|₽/i);
    expect(empty.description).not.toMatch(/в наличии|нет в наличии|шт\.|₽/i);
    expect(noPrice.title).not.toMatch(/₽/);
    expect(noPrice.description).not.toMatch(/₽/);
  });

  it('preserves distinct authored SEO title and description', () => {
    const { title, description } = buildProductSeo({
      product: makeProduct({
        presentation: {
          seoTitle: 'Индивидуальный SEO заголовок',
          seoDescription: 'Индивидуальное SEO описание товара.',
        },
      }),
      categoryName: 'Кровати',
    });

    expect(title).toBe('Индивидуальный SEO заголовок');
    expect(description).toBe('Индивидуальное SEO описание товара.');
  });
});
