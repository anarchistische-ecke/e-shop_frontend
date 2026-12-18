import React, { useEffect, useState } from 'react';
import { Button, FilterToggle, Input, Modal, Select } from '../../components/ui';

function ProductFilterFields({
  brands,
  bedSizes = [],
  fabrics = [],
  saleAvailable = true,
  showBedSizes = false,
  priceBounds,
  params,
  onBrandChange,
  onBedSizeChange,
  onFabricChange,
  onMinPriceChange,
  onMaxPriceChange,
  onToggleInStock,
  onToggleSale
}) {
  return (
    <>
      {(brands.length > 1 || params.brand) ? (
        <label className="block text-sm">
          <span className="text-xs text-muted">Бренд</span>
          <Select
            value={params.brand}
            onChange={(event) => onBrandChange(event.target.value)}
            className="mt-1 w-full"
          >
            <option value="">Все бренды</option>
            {brands.map((brand) => (
              <option key={brand.slug || brand.id} value={brand.slug || brand.id}>
                {brand.name}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
      {showBedSizes && (bedSizes.length || params.bedSize) ? (
        <label className="block text-sm">
          <span className="text-xs text-muted">Размер комплекта</span>
          <Select value={params.bedSize || ''} onChange={(event) => onBedSizeChange(event.target.value)} className="mt-1 w-full">
            <option value="">Все размеры</option>
            {bedSizes.map(({ key, label, count }) => <option key={key} value={key}>{label} ({count})</option>)}
            {params.bedSize && !bedSizes.some(({ key }) => key === params.bedSize) ? <option value={params.bedSize}>Текущий размер</option> : null}
          </Select>
        </label>
      ) : null}
      {fabrics.length || params.fabric ? (
        <label className="block text-sm">
          <span className="text-xs text-muted">Ткань</span>
          <Select value={params.fabric || ''} onChange={(event) => onFabricChange(event.target.value)} className="mt-1 w-full">
            <option value="">Все ткани</option>
            {fabrics.map(({ key, label, count }) => <option key={key} value={key}>{label} ({count})</option>)}
            {params.fabric && !fabrics.some(({ key }) => key === params.fabric) ? <option value={params.fabric}>Текущая ткань</option> : null}
          </Select>
        </label>
      ) : null}

      <div className="text-sm lg:max-w-[16rem]">
        <span className="text-xs text-muted">Цена, ₽</span>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <Input
            type="number"
            min="0"
            inputMode="numeric"
            aria-label="Цена от"
            value={params.minPrice}
            onChange={(event) => onMinPriceChange(event.target.value)}
            placeholder={priceBounds.min ? `От ${priceBounds.min.toLocaleString('ru-RU')}` : 'От 0'}
          />
          <Input
            type="number"
            min="0"
            inputMode="numeric"
            aria-label="Цена до"
            value={params.maxPrice}
            onChange={(event) => onMaxPriceChange(event.target.value)}
            placeholder={priceBounds.max ? `До ${priceBounds.max.toLocaleString('ru-RU')}` : 'До 0'}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 lg:flex">
        <FilterToggle
          type="button"
          onClick={onToggleInStock}
          active={params.inStock}
          aria-pressed={params.inStock}
        >
          <span
            className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
              params.inStock ? 'border-primary/45 bg-primary/20' : 'border-ink/20 bg-white'
            }`}
            aria-hidden="true"
          >
            {params.inStock ? '✓' : ''}
          </span>
          <span>Только в наличии</span>
        </FilterToggle>

        {saleAvailable || params.sale ? (
          <FilterToggle
            type="button"
            onClick={onToggleSale}
            active={params.sale}
            aria-pressed={params.sale}
          >
            <span
              className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
                params.sale ? 'border-primary/45 bg-primary/20' : 'border-ink/20 bg-white'
              }`}
              aria-hidden="true"
            >
              {params.sale ? '✓' : ''}
            </span>
            <span>Со скидкой</span>
          </FilterToggle>
        ) : null}
      </div>
    </>
  );
}

export function ProductQuickSizes({ sizes = [], selectedSize, onChange }) {
  if (!sizes.length) return null;
  return (
    <div role="group" aria-label="Популярные размеры" className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-semibold text-muted">Размер</span>
      {sizes.map(({ key, label, count }) => (
        <FilterToggle
          key={key}
          type="button"
          active={selectedSize === key}
          aria-pressed={selectedSize === key}
          aria-label={`${label}, ${count} товаров`}
          onClick={() => onChange(selectedSize === key ? '' : key)}
        >
          {label}
        </FilterToggle>
      ))}
    </div>
  );
}

export function ProductFiltersPanel({ activeFilterCount, isFilterOpen, onOpenFilters, ...props }) {
  return (
    <>
      <ProductFiltersTrigger activeFilterCount={activeFilterCount} isOpen={isFilterOpen} onOpenFilters={onOpenFilters} />
      <ProductFiltersDesktop {...props} />
      <ProductFiltersSheet {...props} activeFilterCount={activeFilterCount} isFilterOpen={isFilterOpen} />
    </>
  );
}

export function ProductFiltersTrigger({ activeFilterCount, isOpen = false, onOpenFilters }) {
  return (
    <Button
      type="button"
      variant="secondary"
      block
      size="sm"
      className="whitespace-nowrap !px-3 lg:hidden"
      onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        onOpenFilters();
      }}
      aria-expanded={isOpen}
      aria-controls="product-filters-sheet"
      aria-haspopup="dialog"
    >
      Все фильтры{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
    </Button>
  );
}

export function ProductFiltersDesktop({
  className = 'mt-4 hidden flex-wrap items-end gap-3 lg:flex',
  ...fields
}) {
  return <div className={className}><ProductFilterFields {...fields} /></div>;
}

export function ProductFiltersSheet({
  brands,
  bedSizes,
  fabrics,
  saleAvailable,
  priceBounds,
  params,
  activeFilterCount,
  onBrandChange,
  onBedSizeChange,
  onFabricChange,
  onMinPriceChange,
  onMaxPriceChange,
  onToggleInStock,
  onToggleSale,
  onApplyFilters,
  onClearAll,
  isFilterOpen,
  onCloseFilters,
  title = 'Уточните выбор',
  description = 'Фильтры'
}) {
  const [draftParams, setDraftParams] = useState(params);
  const [isFieldFocused, setIsFieldFocused] = useState(false);

  useEffect(() => {
    if (isFilterOpen) {
      setDraftParams(params);
    }
  }, [isFilterOpen, params]);

  const updateDraft = (patch) => {
    setDraftParams((current) => ({
      ...current,
      ...patch
    }));
  };

  const applyDraft = () => {
    if (onApplyFilters) {
      // Close the sheet immediately while React prepares the new listing.
      onCloseFilters();
      React.startTransition(() => onApplyFilters(draftParams));
      return;
    }
    if (draftParams.brand !== params.brand) onBrandChange(draftParams.brand);
    if (draftParams.bedSize !== params.bedSize) onBedSizeChange?.(draftParams.bedSize);
    if (draftParams.fabric !== params.fabric) onFabricChange?.(draftParams.fabric);
    if (draftParams.minPrice !== params.minPrice) onMinPriceChange(draftParams.minPrice);
    if (draftParams.maxPrice !== params.maxPrice) onMaxPriceChange(draftParams.maxPrice);
    if (Boolean(draftParams.inStock) !== Boolean(params.inStock)) onToggleInStock();
    if (Boolean(draftParams.sale) !== Boolean(params.sale)) onToggleSale();
    onCloseFilters();
  };

  const clearDraft = () => {
    setDraftParams({
      ...params,
      brand: '',
      bedSize: '',
      fabric: '',
      minPrice: '',
      maxPrice: '',
      inStock: false,
      sale: false
    });
  };

  return (
    <Modal
      panelId="product-filters-sheet"
      open={isFilterOpen}
      onClose={onCloseFilters}
      placement="sheet"
      size="sm"
      title={title}
      description={description}
      className="lg:hidden"
      panelClassName="h-[75dvh] max-h-[75dvh]"
    >
      <div
        className="space-y-3"
        onFocusCapture={(event) => {
          if (event.target?.matches?.('input, textarea')) {
            setIsFieldFocused(true);
          }
        }}
        onBlurCapture={(event) => {
          if (event.target?.matches?.('input, textarea')) {
            window.setTimeout(() => setIsFieldFocused(false), 0);
          }
        }}
      >
        <ProductFilterFields
          brands={brands}
          bedSizes={bedSizes}
          fabrics={fabrics}
          saleAvailable={saleAvailable}
          showBedSizes
          priceBounds={priceBounds}
          params={draftParams}
          onBrandChange={(brand) => updateDraft({ brand })}
          onBedSizeChange={(bedSize) => updateDraft({ bedSize })}
          onFabricChange={(fabric) => updateDraft({ fabric })}
          onMinPriceChange={(minPrice) => updateDraft({ minPrice })}
          onMaxPriceChange={(maxPrice) => updateDraft({ maxPrice })}
          onToggleInStock={() => updateDraft({ inStock: !draftParams.inStock })}
          onToggleSale={() => updateDraft({ sale: !draftParams.sale })}
        />
      </div>

      <div
        data-testid="product-filters-sheet-actions"
        className={`sticky bottom-0 mt-4 grid gap-2 border-t border-ink/10 bg-white/95 pt-3 transition-opacity ${
          activeFilterCount > 0 ? 'grid-cols-2' : 'grid-cols-1'
        } ${isFieldFocused ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      >
        {activeFilterCount > 0 ? (
          <Button type="button" variant="secondary" block onClick={clearDraft}>
            Сбросить всё
          </Button>
        ) : null}
        <Button type="button" block onClick={applyDraft}>
          Показать товары
        </Button>
      </div>
    </Modal>
  );
}
