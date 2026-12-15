export const RETAIL_TICKET_AREAS = Object.freeze([
  { id: 'AREA_RECIBOS', nombre: 'Recibos', activo: true },
  { id: 'AREA_GERENCIA', nombre: 'Gerencia', activo: true },
  { id: 'AREA_CAJAS', nombre: 'Línea de cajas', activo: true },
  { id: 'AREA_TIENDA', nombre: 'Tienda', activo: true },
  { id: 'AREA_MANTENIMIENTO', nombre: 'Mantenimiento', activo: true },
  { id: 'AREA_PERECEDEROS', nombre: 'Perecederos', activo: true },
  { id: 'AREA_CEDIS', nombre: 'CEDIS y almacén', activo: true },
].map((area) => Object.freeze(area)));

export const RETAIL_TICKET_CATEGORIES = Object.freeze([
  { id: 'CAT_IMPRESION', areaId: 'AREA_RECIBOS', nombre: 'Impresión y recibos', activo: true },
  { id: 'CAT_ACCESO_RECIBOS', areaId: 'AREA_RECIBOS', nombre: 'Acceso a sistema de recibos', activo: true },
  { id: 'CAT_REPORTES', areaId: 'AREA_GERENCIA', nombre: 'Reportes e indicadores', activo: true },
  { id: 'CAT_ADMINISTRATIVO', areaId: 'AREA_GERENCIA', nombre: 'Sistema administrativo', activo: true },
  { id: 'CAT_POS', areaId: 'AREA_CAJAS', nombre: 'Punto de venta', activo: true },
  { id: 'CAT_PERIFERICOS', areaId: 'AREA_CAJAS', nombre: 'Periféricos de caja', activo: true },
  { id: 'CAT_CONECTIVIDAD', areaId: 'AREA_TIENDA', nombre: 'Conectividad de tienda', activo: true },
  { id: 'CAT_OPERACION_TIENDA', areaId: 'AREA_TIENDA', nombre: 'Operación de tienda', activo: true },
  { id: 'CAT_INFRAESTRUCTURA', areaId: 'AREA_MANTENIMIENTO', nombre: 'Infraestructura', activo: true },
  { id: 'CAT_COMUNICACIONES', areaId: 'AREA_MANTENIMIENTO', nombre: 'Redes y comunicaciones', activo: true },
  { id: 'CAT_TERMINAL_PAGO', areaId: 'AREA_CAJAS', nombre: 'Terminal bancaria', activo: true },
  { id: 'CAT_ESCANER', areaId: 'AREA_CAJAS', nombre: 'Escáner de caja', activo: true },
  { id: 'CAT_IMPRESORA_TICKETS', areaId: 'AREA_CAJAS', nombre: 'Impresora de tickets', activo: true },
  { id: 'CAT_CAJON', areaId: 'AREA_CAJAS', nombre: 'Cajón de dinero', activo: true },
  { id: 'CAT_FACTURACION', areaId: 'AREA_CAJAS', nombre: 'Facturación', activo: true },
  { id: 'CAT_HANDHELD_RECIBO', areaId: 'AREA_RECIBOS', nombre: 'Lector portátil de recibo', activo: true },
  { id: 'CAT_ETIQUETAS_PRECIO', areaId: 'AREA_RECIBOS', nombre: 'Etiquetas de precio', activo: true },
  { id: 'CAT_VERIFICADOR', areaId: 'AREA_TIENDA', nombre: 'Verificador de precios', activo: true },
  { id: 'CAT_CCTV', areaId: 'AREA_TIENDA', nombre: 'Cámaras (CCTV)', activo: true },
  { id: 'CAT_VOCEO', areaId: 'AREA_TIENDA', nombre: 'Sonido y voceo', activo: true },
  { id: 'CAT_BASCULA', areaId: 'AREA_PERECEDEROS', nombre: 'Báscula etiquetadora', activo: true },
  { id: 'CAT_SENSOR_TEMPERATURA', areaId: 'AREA_PERECEDEROS', nombre: 'Sensor de temperatura', activo: true },
  { id: 'CAT_CORREO_CUENTAS', areaId: 'AREA_GERENCIA', nombre: 'Correo y cuentas', activo: true },
  { id: 'CAT_EQUIPO_OFICINA', areaId: 'AREA_GERENCIA', nombre: 'Equipo e impresora de oficina', activo: true },
  { id: 'CAT_TERMINAL_RF', areaId: 'AREA_CEDIS', nombre: 'Terminal portátil (RF)', activo: true },
  { id: 'CAT_IMPRESORA_ETIQUETAS', areaId: 'AREA_CEDIS', nombre: 'Impresora de etiquetas', activo: true },
  { id: 'CAT_SISTEMA_ALMACEN', areaId: 'AREA_CEDIS', nombre: 'Sistema de almacén', activo: true },
].map((category) => Object.freeze(category)));

// Solo instalaciones sin catálogo usan los defaults. Un catálogo guardado no se amplía al arrancar.
export const DEFAULT_TICKET_AREAS = RETAIL_TICKET_AREAS;
export const DEFAULT_TICKET_CATEGORIES = RETAIL_TICKET_CATEGORIES;

/** Calcula únicamente altas por id, sin modificar ni normalizar los registros del administrador. */
export function getMissingRetailTicketClassification({ areas = [], categorias = [] } = {}) {
  const areaById = new Map(areas.map((area) => [area.id, area]));
  const categoryIds = new Set(categorias.map((category) => category.id));
  const missingAreas = RETAIL_TICKET_AREAS.filter((area) => !areaById.has(area.id)).map((area) => ({ ...area }));
  return {
    areas: missingAreas,
    categorias: RETAIL_TICKET_CATEGORIES.filter((category) => !categoryIds.has(category.id))
      .map((category) => ({ ...category, activo: areaById.get(category.areaId)?.activo !== false })),
  };
}

const text = (value) => String(value || '').trim();
const key = (value) => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const id = (value, prefix) => text(value).toUpperCase().replace(/[^A-Z0-9_]/g, '_').replace(/_+/g, '_').slice(0, 64) || prefix;

function normalizeRows(rows, defaults, kind) {
  const result = new Map();
  for (const raw of Array.isArray(rows) && rows.length ? rows : defaults) {
    if (!raw || typeof raw !== 'object') continue;
    const normalized = {
      id: id(raw.id, kind),
      nombre: text(raw.nombre || raw.name).slice(0, 120),
      activo: raw.activo !== false,
      ...(kind === 'CAT' ? { areaId: id(raw.areaId, 'AREA') } : {}),
    };
    if (!normalized.id || !normalized.nombre || (kind === 'CAT' && !normalized.areaId)) continue;
    if (!result.has(normalized.id)) result.set(normalized.id, normalized);
  }
  return [...result.values()];
}

export function normalizeTicketClassificationCatalogs(source = {}) {
  const areas = normalizeRows(source.areas, DEFAULT_TICKET_AREAS, 'AREA');
  const areaIds = new Set(areas.map((area) => area.id));
  const categorias = normalizeRows(source.categorias, DEFAULT_TICKET_CATEGORIES, 'CAT')
    .filter((category) => areaIds.has(category.areaId));
  return { areas, categorias };
}

export function resolveTicketClassification(catalogs, raw = {}) {
  const areaById = new Map(catalogs.areas.map((area) => [area.id, area]));
  const categoryById = new Map(catalogs.categorias.map((category) => [category.id, category]));
  const area = areaById.get(id(raw.areaId, ''));
  const category = categoryById.get(id(raw.categoriaId, ''));
  if (!area || !category || category.areaId !== area.id) return null;
  return { areaId: area.id, areaNombre: area.nombre, categoriaId: category.id, categoriaNombre: category.nombre };
}

export function migrateLegacyTicketClassification(ticket, catalogs) {
  if (ticket.areaId || ticket.categoriaId) return ticket;
  const description = text(ticket.descripcion);
  const match = description.match(/^(?:[aá]rea afectada:)\s*([^|]+)\|\s*(.*)$/i);
  if (!match) return { ...ticket, clasificacionPendiente: true };
  const areas = catalogs.areas.filter((area) => key(area.nombre) === key(match[1]));
  if (areas.length !== 1) return { ...ticket, clasificacionPendiente: true };
  const categories = catalogs.categorias.filter((category) => category.areaId === areas[0].id && key(category.nombre) === key(match[2]));
  return {
    ...ticket,
    areaId: areas[0].id,
    areaNombre: areas[0].nombre,
    ...(categories.length === 1 ? { categoriaId: categories[0].id, categoriaNombre: categories[0].nombre } : { clasificacionPendiente: true }),
    descripcion: match[2],
  };
}
