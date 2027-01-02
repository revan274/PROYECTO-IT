import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Pagination } from './Pagination';

test('respeta límites y comunica los cambios al consumidor sin cambiar criterios', () => {
  const onPageChange = vi.fn();
  const onPageSizeChange = vi.fn();
  const props = {
    label: 'Resultados',
    pageSizeLabel: 'Por página',
    totalPages: 3,
    pageSize: 20,
    pageSizes: [10, 20, 50],
    onPageChange,
    onPageSizeChange,
  };
  const { rerender } = render(<Pagination {...props} page={1} />);
  fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
  expect(onPageChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(onPageChange).toHaveBeenLastCalledWith(2);
  fireEvent.change(screen.getByLabelText('Por página'), { target: { value: '50' } });
  expect(onPageSizeChange).toHaveBeenCalledWith(50);
  rerender(<Pagination {...props} page={3} />);
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(onPageChange).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('navigation', { name: 'Resultados' }).textContent).toContain('Página 3 de 3');
});
