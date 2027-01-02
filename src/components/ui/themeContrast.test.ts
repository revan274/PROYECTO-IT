/// <reference types="node" />
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const css = readFileSync('src/index.css', 'utf8');

const tokens = (text: string) =>
  Object.fromEntries([...text.matchAll(/--color-([\w-]+):\s*(#[\da-f]{6})/gi)].map((match) => [match[1], match[2]]));
const light = tokens(css.slice(0, css.indexOf('html.dark')));
const dark = { ...light, ...tokens(css.slice(css.indexOf('html.dark'))) };
function luminance(hex: string) {
  const rgb = hex
    .slice(1)
    .match(/../g)!
    .map((part) => {
      const s = parseInt(part, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
const ratio = (a: string, b: string) => {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
};
test.each([
  ['claro', light],
  ['oscuro', dark],
] as const)('contraste de texto, estados y límites de controles en tema %s', (_name, theme) => {
  for (const bg of ['surface', 'surface-sunken', 'surface-raised', 'surface-hover']) {
    for (const fg of ['text', 'text-muted', 'text-subtle'])
      expect(ratio(theme[fg], theme[bg]), `${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(ratio(theme['border-strong'], theme[bg]), `border-strong/${bg}`).toBeGreaterThanOrEqual(3);
    expect(ratio(theme.focus, theme[bg]), `focus/${bg}`).toBeGreaterThanOrEqual(3);
  }
  for (const state of ['critical', 'warning', 'ok', 'info'])
    expect(ratio(theme['on-state'], theme[state]), state).toBeGreaterThanOrEqual(4.5);
  expect(ratio(theme['on-brand'], theme.brand)).toBeGreaterThanOrEqual(4.5);
  expect(ratio(theme['on-brand'], theme['brand-strong'])).toBeGreaterThanOrEqual(4.5);
});
