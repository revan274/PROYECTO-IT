import {fireEvent, render, screen} from '@testing-library/react';
import {expect, test, vi} from 'vitest';
import {Button} from './Button';

test.each(['icon','sm','md','lg','toolbar','cta'] as const)('pulsación disponible solo para botones habilitados con tamaño %s', size=>{
  const click=vi.fn();
  const {rerender}=render(<Button size={size} onClick={click}>Acción</Button>);
  const button=screen.getByRole('button',{name:'Acción'});
  expect(button.className).toContain('enabled:active:scale-[0.96]');
  fireEvent.click(button); expect(click).toHaveBeenCalledOnce();
  rerender(<Button size={size} disabled onClick={click}>Acción</Button>);
  fireEvent.click(button); expect(click).toHaveBeenCalledOnce();
  expect(button.getAttribute('disabled')).not.toBeNull();
});

test('bare conserva su comportamiento sin escala de pulsación genérica',()=>{
  render(<Button size="bare" aria-label="Fila" className="custom-layout"/>);
  const button=screen.getByRole('button',{name:'Fila'});
  expect(button.className).not.toContain('active:scale-');
  expect(button.className).toContain('custom-layout');
});
