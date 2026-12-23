import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Checkbox } from './Checkbox';

test('pulsar la etiqueta marca la casilla y combina className del consumidor', () => {
  const onChange = vi.fn();
  render(<Checkbox id="opcion" className="min-h-11" onChange={onChange}>Opción ficticia</Checkbox>);
  fireEvent.click(screen.getByText('Opción ficticia'));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect((screen.getByRole('checkbox', { name: 'Opción ficticia' }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getByText('Opción ficticia').className).toContain('min-h-11');
});

test('reenvía disabled y aria-describedby al control', () => {
  render(<Checkbox id="opcion" disabled aria-describedby="ayuda">Opción ficticia</Checkbox>);
  const control = screen.getByRole('checkbox', { name: 'Opción ficticia' }) as HTMLInputElement;
  expect(control.disabled).toBe(true);
  expect(control.getAttribute('aria-describedby')).toBe('ayuda');
});
