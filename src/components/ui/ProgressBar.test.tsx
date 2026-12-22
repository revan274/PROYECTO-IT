import {render, screen} from '@testing-library/react';
import {expect, test} from 'vitest';
import {ProgressBar} from './ProgressBar';

test.each([[-5,100,0],[120,100,100],[30,60,50],[20,0,0],[NaN,100,0],[10,Infinity,0],[Infinity,100,0]])('acota el ancho para value=%s y max=%s', (value,max,expected) => {
  render(<ProgressBar value={value} max={max} />);
  const fill = screen.getByRole('progressbar').firstElementChild as HTMLElement;
  expect(fill.style.width).toBe(expected+'%');
});

test('conserva ARIA, tono y layout; actualizar el valor no remonta el relleno', () => {
  const {rerender}=render(<ProgressBar value={3} max={6} tone="warning" className="custom-layout"/>);
  const bar=screen.getByRole('progressbar');
  const fill=bar.firstElementChild as HTMLElement;
  expect(bar.getAttribute('aria-valuemin')).toBe('0');
  expect(bar.getAttribute('aria-valuemax')).toBe('6');
  expect(bar.getAttribute('aria-valuenow')).toBe('3');
  expect(bar.className).toContain('custom-layout');
  expect(fill.className).toContain('bg-warning');
  expect(fill.style.width).toBe('50%');
  rerender(<ProgressBar value={6} max={6} tone="ok"/>);
  expect(bar.firstElementChild).toBe(fill);
  expect(fill.style.width).toBe('100%');
  expect(bar.getAttribute('aria-valuenow')).toBe('6');
});
