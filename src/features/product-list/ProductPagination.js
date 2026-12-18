import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '../../components/ui';

function ProductPagination({ safePage, totalPages }) {
  const { pathname, search } = useLocation();
  if (totalPages <= 1) return null;

  function pageUrl(page) {
    const params = new URLSearchParams(search);
    if (page === 1) params.delete('page');
    else params.set('page', String(page));
    return { pathname, search: params.toString() };
  }

  function visiblePages() {
    if (totalPages <= 20) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const start = Math.max(2, safePage - 2);
    const end = Math.min(totalPages - 1, safePage + 2);
    const pages = [1];
    if (start > 2) pages.push('gap-start');
    for (let i = start; i <= end; i += 1) pages.push(i);
    if (end < totalPages - 1) pages.push('gap-end');
    pages.push(totalPages);
    return pages;
  }

  return (
    <nav aria-label="Страницы товаров" className="mt-8 flex flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-3">
        {safePage > 1 && (
          <Button as={Link} rel="prev" to={pageUrl(safePage - 1)} variant="secondary">
            Назад
          </Button>
        )}
        {safePage < totalPages && (
          <Button as={Link} rel="next" to={pageUrl(safePage + 1)} variant="secondary">
            Показать ещё
          </Button>
        )}
      </div>
      <ul className="flex flex-wrap items-center justify-center gap-1">
        {visiblePages().map((item) => {
          if (typeof item !== 'number') {
            return (
              <li key={item} aria-hidden="true" className="px-1 text-sm text-muted">
                …
              </li>
            );
          }
          return (
            <li key={item}>
              {item === safePage ? (
                <span
                  aria-current="page"
                  className="flex h-11 min-w-[44px] items-center justify-center rounded-md border border-primary bg-primary/10 px-3 text-sm font-semibold"
                >
                  {item}
                </span>
              ) : (
                <Link
                  aria-label={`Страница ${item}`}
                  to={pageUrl(item)}
                  className="flex h-11 min-w-[44px] items-center justify-center rounded-md border border-line focus-ring-soft px-3 text-sm text-muted transition hover:border-primary hover:text-primary"
                >
                  {item}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted">Страница {safePage} из {totalPages}</p>
    </nav>
  );
}

export default ProductPagination;
