import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Panel } from './Panel';
import { panelSkin } from './panelSkin';

test('Panel usa solid por defecto y conserva className, contenido y props nativas', () => {
  const onClick = vi.fn();
  render(<Panel className="custom-layout" id="example" aria-label="Superficie sólida" title="Detalle" onClick={onClick}>Contenido</Panel>);
  const panel = screen.getByRole('region', { name: 'Superficie sólida' });
  expect(panel.tagName).toBe('SECTION');
  expect(panel.className).toBe(panelSkin.solid + ' custom-layout');
  expect(panel.id).toBe('example');
  expect(panel.title).toBe('Detalle');
  expect(panel.getAttribute('variant')).toBeNull();
  fireEvent.click(panel);
  expect(onClick).toHaveBeenCalledOnce();
});

test('Panel selecciona glass sin cambiar la semántica ni filtrar atributos nativos', () => {
  render(<Panel variant="glass" aria-label="Superficie de vidrio" data-testid="glass">Vidrio</Panel>);
  const panel = screen.getByTestId('glass');
  expect(panel.className.trim()).toBe(panelSkin.glass);
  expect(panel.getAttribute('aria-label')).toBe('Superficie de vidrio');
  expect(panel.getAttribute('variant')).toBeNull();
});
