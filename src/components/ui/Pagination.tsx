import { useId } from 'react';
import type { HTMLAttributes } from 'react';
import { Button } from './Button';
import { Select } from './Select';

interface PaginationProps extends HTMLAttributes<HTMLElement> {
  label: string;
  pageSizeLabel: string;
  page: number;
  totalPages: number;
  pageSize: number;
  pageSizes: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

/** Solo presentación: el consumidor conserva los criterios y el estado de paginación. */
export function Pagination({
  label,
  pageSizeLabel,
  page,
  totalPages,
  pageSize,
  pageSizes,
  onPageChange,
  onPageSizeChange,
  className = '',
  ...props
}: PaginationProps) {
  const sizeId = useId();
  return (
    <nav
      aria-label={label}
      className={`flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between ${className}`}
      {...props}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
        <label htmlFor={sizeId}>{pageSizeLabel}</label>
        <Select
          id={sizeId}
          value={pageSize}
          variant="filter"
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
        >
          {pageSizes.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
      </div>
      <p className="text-sm text-text-muted tabular-nums">
        Página {page} de {totalPages}
      </p>
      <div className="flex w-full gap-2 sm:w-auto">
        <Button className="flex-1 sm:flex-none" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Anterior
        </Button>
        <Button className="flex-1 sm:flex-none" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Siguiente
        </Button>
      </div>
    </nav>
  );
}
