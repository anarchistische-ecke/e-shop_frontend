import React from 'react';
import { Link } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import Seo from '../components/Seo';
import { useProductList } from '../features/product-list/useProductList';
import { parseProductListSearchParams } from '../features/product-list/url';
import { BEDDING_COLLECTIONS } from '../seo/collections';
import { buildBreadcrumbJsonLd } from '../seo/schema';

const guide = {
  'single-and-half': 'Одно узкое одеяло для одного человека.',
  euro: 'Одно большое одеяло на двоих.',
  family: 'Два отдельных одеяла на общей кровати.',
  sateen: 'Если нравится гладкая ткань с лёгким блеском. Проверьте состав выбранного комплекта.',
  'egyptian-cotton': 'Если важен вид хлопка. Ткань из него тоже может быть сатинового переплетения.'
};
const params = parseProductListSearchParams('brand=kazanova');
const breadcrumbs = buildBreadcrumbJsonLd([
  { name: 'Главная', path: '/' },
  { name: 'Каталог', path: '/catalog' },
  { name: 'KAZANOV.A', path: '/brands/kazanova' }
]);

export default function KazanovaPage() {
  const list = useProductList({ source: 'catalog', params });
  return (
    <div className="page-shell py-6 md:py-10">
      <Seo
        title="KAZANOV.A — постельное бельё и домашний текстиль"
        description="Как выбрать комплект Казанова по размеру одеяла и ткани. Постельное бельё, покрывала и полотенца KAZANOV.A с бесплатной доставкой по России."
        canonicalPath="/brands/kazanova"
        jsonLd={breadcrumbs}
      />
      <Link to="/catalog" className="text-sm text-primary hover:underline">← Каталог</Link>
      <h1 className="mt-3 font-display text-3xl sm:text-4xl">Домашний текстиль KAZANOV.A</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Выбираете постельное бельё Казанова? Сначала измерьте одеяло, затем выберите ткань.
        В каждой подборке можно уточнить второй параметр в фильтрах.
      </p>
      <div className="my-6 grid gap-5 md:grid-cols-2">
        {['bedSize', 'fabric'].map((key) => (
          <section key={key} className="rounded-2xl border border-ink/10 p-5">
            <h2 className="mb-3 text-lg font-semibold">{key === 'bedSize' ? 'Размер комплекта' : 'Ткань и состав'}</h2>
            {BEDDING_COLLECTIONS.filter((entry) => entry.key === key).map(({ path, label, value }) => (
              <Link key={path} to={path} className="group block border-t border-ink/10 py-3">
                <span className="font-medium text-primary group-hover:underline">{label} →</span>
                <span className="mt-1 block text-sm text-muted">{guide[value]}</span>
              </Link>
            ))}
          </section>
        ))}
      </div>
      <Link className="mb-6 inline-block text-primary underline" to="/info/razmery-postelnogo-belya">Сравнить размеры комплектов и рассчитать размер простыни →</Link>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl">Из коллекции KAZANOV.A</h2>
        <Link to="/catalog?brand=kazanova" className="font-medium text-primary hover:underline">Все товары бренда →</Link>
      </div>
      <div className="page-grid--catalog">
        {!list.loading && list.pagedProducts.slice(0, 4).map((product, index) => (
          <ProductCard key={product.id} product={product} fromLabel="KAZANOV.A" listName="kazanova" position={index + 1} />
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">Бесплатно доставим по России. Способ и срок доставки согласует менеджер.</p>
    </div>
  );
}
