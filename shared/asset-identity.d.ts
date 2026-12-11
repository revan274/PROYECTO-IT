export interface AssetTagPrefix { prefix: string; label: string; color: string }
export const ASSET_TAG_PREFIXES: ReadonlyArray<AssetTagPrefix>;
export const ASSET_AREAS: readonly string[];
export function tagPrefixForTipo(tipo: string): string;
export function formatAssetTag(prefix: string, n: number): string;
export function parseAssetTagNumber(tag: string): number | null;
export function allocateAssetTag(
  db: { meta: Record<string, unknown>; activos: Array<{ tag?: string }> },
  tipo: string,
): string;
export function normalizeAssetArea(value: string): string;
export function suggestAssetArea(text: string): string;
export function assetPrefixColor(prefix: string): string;
