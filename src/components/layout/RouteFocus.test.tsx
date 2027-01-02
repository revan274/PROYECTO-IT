import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import { expect, test } from 'vitest';
import { RouteFocus } from './RouteFocus';

function Content() {
  const location = useLocation();
  return (
    <>
      <RouteFocus />
      <Link to="/tickets">Tickets</Link>
      <main id="main-content" tabIndex={-1}>
        <h1>{location.pathname}</h1>
      </main>
    </>
  );
}
test('saltar al contenido conserva la ruta y navegar mueve el foco al contenido', async () => {
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Content />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('link', { name: 'Saltar al contenido principal' }));
  expect(document.activeElement).toBe(screen.getByRole('main'));
  expect(screen.getByRole('heading').textContent).toBe('/dashboard');
  fireEvent.click(screen.getByRole('link', { name: 'Tickets' }));
  await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('/tickets'));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('main')));
});
