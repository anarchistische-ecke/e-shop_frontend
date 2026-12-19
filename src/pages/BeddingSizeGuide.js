import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import { BEDDING_COLLECTIONS } from '../seo/collections';
import { buildBreadcrumbJsonLd, buildJsonLdGraph, buildWebPageJsonLd } from '../seo/schema';
import { flatSheetSize } from '../utils/sheetSize';

const path = '/info/razmery-postelnogo-belya';
const title = 'Размеры постельного белья — как выбрать комплект';
const description = 'Сравните полуторный, евро и семейный комплекты по числу и размеру одеял. Рассчитайте размер обычной простыни по ширине, длине и высоте матраса.';
const breadcrumbs = buildBreadcrumbJsonLd([
  { name: 'Главная', path: '/' },
  { name: 'Постельное бельё', path: '/category/kpb' },
  { name: 'Размеры комплектов', path }
]);
const jsonLd = buildJsonLdGraph([breadcrumbs, buildWebPageJsonLd({ path, title, description, breadcrumbs })]);
const sizes = [
  ['single-and-half', 'Полуторный', 'Одно узкое одеяло', '155 × 210 см'],
  ['euro', 'Евро', 'Одно широкое одеяло', '200 × 220 см'],
  ['family', 'Семейный', 'Два отдельных одеяла', '2 по 155 × 210 см']
];
const fields = [
  ['width', 'Ширина матраса'], ['length', 'Длина матраса'],
  ['height', 'Высота матраса'], ['tuck', 'Подворот с каждой стороны']
];

function BedDiagram({ size }) {
  const single = size === 'single-and-half';
  const family = size === 'family';
  return (
    <svg aria-hidden="true" viewBox="0 0 88 82" className="h-16 w-16 shrink-0 text-primary">
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x={single ? 22 : 5} y="3" width={single ? 44 : 78} height="76" rx="6" />
        {(single ? [30] : [11, 47]).map(x => <rect key={x} x={x} y="9" width="28" height="13" rx="4" />)}
        {(family ? [5, 46] : [single ? 22 : 5]).map(x => (
          <rect key={x} x={x} y="26" width={family ? 37 : single ? 44 : 78} height="53" rx="5" fill="currentColor" fillOpacity=".13" />
        ))}
        <path d={single ? 'M22 36h44' : family ? 'M5 36h37m4 0h37' : 'M5 36h78'} />
      </g>
    </svg>
  );
}

function SheetCalculator() {
  const [values, setValues] = useState({ width: '160', length: '200', height: '20', tuck: '10' });
  const result = flatSheetSize(values);
  return (
    <section className="mt-8 rounded-2xl bg-primary/5 p-5 sm:p-8">
      <h2 className="font-display text-2xl">Какой размер простыни нужен?</h2>
      <p className="mt-2 max-w-2xl">Для обычной простыни без резинки прибавьте к ширине и длине матраса удвоенную высоту матраса и два подворота.</p>
      <fieldset className="mt-5">
        <legend className="text-sm text-muted">Введите свои размеры в сантиметрах. Для примера взят матрас 160 × 200 см.</legend>
        <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {fields.map(([key, label]) => (
            <label key={key} className="flex min-w-0 flex-col justify-end gap-2 text-sm">
              {label}
              <input className="w-full rounded-lg border border-line bg-white px-3 py-3 text-base focus-ring-soft"
                type="text" inputMode="numeric" autoComplete="off" value={values[key]}
                onChange={event => setValues({ ...values, [key]: event.target.value })} />
            </label>
          ))}
        </div>
      </fieldset>
      <output className="mt-5 block font-medium text-primary" aria-live="polite">
        {result ? <>Минимальный размер простыни <strong className="mt-1 block text-2xl">{result.width} × {result.length} см</strong></>
          : 'Введите целые сантиметры. Ширина и длина от 1 до 400, высота и подворот от 0 до 100.'}
      </output>
      <p className="mt-3 text-sm text-muted">Для простыни на резинке сверьте размер спального места и допустимую высоту матраса с описанием модели.</p>
    </section>
  );
}

export default function BeddingSizeGuide() {
  return (
    <article className="page-shell py-6 md:py-10">
      <Seo title={title} description={description} canonicalPath={path} jsonLd={jsonLd} />
      <div className="mx-auto max-w-5xl">
        <Link className="text-sm text-primary hover:underline" to="/category/kpb">← Постельное бельё</Link>
        <h1 className="mt-4 max-w-3xl font-display text-3xl leading-tight sm:text-5xl">Как выбрать размер постельного белья</h1>
        <p className="mt-4 max-w-2xl text-lg">Для одного широкого одеяла выбирайте евро, для двух отдельных — семейный комплект. Размер кровати в обоих случаях может быть одинаковым.</p>
        <h2 className="mt-8 font-display text-2xl">Сколько у вас одеял?</h2>
        <p className="mt-2 text-muted">Сверьте размеры на ярлыке с примерами из каталога.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {sizes.map(([size, name, count, example]) => (
            <Link key={size} to={BEDDING_COLLECTIONS.find(item => item.value === size).path}
              className="flex items-center gap-4 rounded-xl border border-line p-4 hover:border-primary focus-ring-soft md:flex-col md:items-start lg:flex-row lg:items-center">
              <BedDiagram size={size} />
              <span>
                <span className="block font-medium text-primary">{name} →</span>
                <span className="mt-1 block text-sm">{count}</span>
                <span className="block text-sm text-muted">{example}</span>
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-4 max-w-3xl"><strong>Проверьте состав набора.</strong> В одних комплектах есть пододеяльник, в других — стёганое одеяло или покрывало. Выберите размер в карточке товара и сверьте каждую позицию перед покупкой.</p>
        <SheetCalculator />
        <h2 className="mt-8 font-display text-2xl">Сколько наволочек в комплекте?</h2>
        <p className="mt-2 max-w-2xl">Сравните количество наволочек каждого размера с вашими подушками. Например, если в наборе две наволочки 50 × 70 см и две 70 × 70 см, на четыре прямоугольные подушки 50 × 70 см подойдут только две.</p>
        <nav aria-label="Выбрать товары" className="mt-6 flex flex-wrap gap-x-6 text-primary">
          <Link className="py-3 underline" to="/category/kpb">Все комплекты</Link>
          <Link className="py-3 underline" to="/category/blankets">Одеяла</Link>
          <Link className="py-3 underline" to="/category/pillow">Подушки</Link>
        </nav>
      </div>
    </article>
  );
}
