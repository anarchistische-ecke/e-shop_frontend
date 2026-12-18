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
      <p className="text-xs text-muted">Страница {safePage} из {totalPages}</p>
    </nav>
  );
}

export default ProductPagination;
