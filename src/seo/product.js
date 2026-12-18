import { moneyToNumber } from '../utils/product';

function text(value) {
  return String(value || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function concise(value) {
  if (value.length <= 200) return value;
  return value.slice(0, 199).replace(/\s+\S*$/, '') + '…';
}

export function buildProductSeo({ product, categoryName }) {
  const presentation = product?.presentation;
  const name = text(presentation?.marketingTitle || product?.name) || 'Карточка товара';
  const category = text(categoryName || product?.categories?.[0]?.name);
  const title = text(presentation?.seoTitle);
  const description = text(presentation?.seoDescription);
  const variants = (product?.variants || []).filter((variant) =>
    (variant.stock ?? variant.stockQuantity) > 0 && moneyToNumber(variant.price) > 0
  );
  const labels = [...new Set(variants.map((variant) => {
    const label = text(variant.sizeLabel || variant.name);
    if (label.toLowerCase().startsWith(name.toLowerCase())) return label.slice(name.length).trim();
    return label;
  }).filter((label) => label && label.length <= 24 && !name.toLowerCase().includes(label.toLowerCase())))];
  const options = labels.slice(0, 3).join(', ');
  const suffix = options && name.length + options.length < 68 ? options : category;
  const generatedTitle = suffix && name.length + suffix.length < 68 && !name.toLowerCase().includes(suffix.toLowerCase())
    ? `${name} — ${suffix}`
    : name;

  const facts = [category && !name.toLowerCase().includes(category.toLowerCase())
    ? `${category} — ${name}` : name];
  if (product?.material) facts.push(text(product.material));
  if (variants.length) {
    const prices = variants.map((variant) => moneyToNumber(variant.price));
    const min = Math.min(...prices);
    const price = min.toLocaleString('ru-RU');
    facts.push(options ? `В наличии — ${options}` : 'В наличии');
    facts.push(`Цена ${Math.max(...prices) > min ? 'от ' : ''}${price} ₽`);
  }
  facts.push('Доставка по России');

  // The catalogue also populates these fields with the raw name and body.
  // Only a distinct editorial override should replace the generated snippet.
  return {
    title: title && title !== text(product?.name) ? title : generatedTitle,
    description: description && description !== text(product?.description)
      ? description
      : concise(facts.join('. ') + '.')
  };
}
