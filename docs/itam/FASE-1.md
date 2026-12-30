# Mesa IT 4.0 · Fundamento ITAM

Fase 1. La ficha sigue en `mesa_it_state.activos` y conserva su ID para tickets, QR e importación. PostgreSQL conserva el código público, etiquetas anteriores y catálogos ITAM. La ruta nueva se habilita con `ITAM_ENABLED=true`; el valor por defecto es falso. La interfaz anuncia la función cuando bootstrap confirma que el servidor dispone del esquema y la sesión puede consultar ITAM.

## Preparar pruebas

1. Usar un clúster PostgreSQL de desarrollo y un `DB_FILE` con datos ficticios. Seleccionar explícitamente la URL de **esa** base en `DATABASE_URL`. El comando de migración lee las variables del proceso; no carga un archivo `.env`. Inicializa el estado base de Mesa IT si es necesario.
2. Aplicar `npm run itam:migrate -- --confirm`. La migración se ejecuta con lock del documento y registra la versión en `itam_schema_migrations`. Es repetible. La aplicación necesita acceso a las tablas ITAM y a su secuencia cuando se activa.
3. Iniciar la API de prueba con `ITAM_ENABLED=true`. Usar el frontend local con `VITE_API_URL` apuntando a dicha API. Iniciar sesión con una cuenta ficticia y abrir **Gestión de activos**. Usar el catálogo de sucursales existente para altas o desactivaciones de sucursales.
4. Preparar categoría, departamento y ubicación desde Catálogos de activos. Los estados iniciales son Operativo, En reparación y Fuera de servicio. Formar una jerarquía de dos niveles para categorías y ubicaciones, con padre activo del mismo ámbito. Desactivar un registro conserva las referencias de activos existentes.
5. Para pruebas automatizadas, definir `ITAM_TEST_DATABASE_URL` con una base **local y descartable** `mesa_it_itam_test` y ejecutar `node --test server/itam-postgres.test.js` o la cobertura completa. Cada corrida usa un esquema aleatorio que borra al terminar. CI provee PostgreSQL 17. Si se ejecuta la suite sin esa variable, las pruebas PostgreSQL informan que se saltaron.

## Permisos del MVP

| Rol | Inventario ITAM | Catálogos e incorporación |
| --- | --- | --- |
| Admin | Consulta y edición global | Sí |
| Técnico | Consulta y edición global de inventario | No |
| Consulta | Lectura global con ficha reducida | No |
| Solicitante y gerente | Sin acceso al módulo | No |

El alcance global de los tres roles técnicos/de consulta coincide con el inventario existente. Las asignaciones de auditores y supervisores por sucursal se definen con los permisos de la fase de auditoría. El valor de adquisición se devuelve por la API ITAM solo a usuarios que pueden editar. El objeto interno ITAM se omite en las proyecciones heredadas.

## Adopción y búsqueda

- **Revisar inventario anterior** muestra los activos pendientes, su revisión y problemas como sucursal sin confirmar o series y tags repetidos. Corrige los datos primero. Cada lote admite hasta 100 activos. Confirmar con una revisión obsoleta devuelve conflicto si todavía hay activos aptos por incorporar. Un lote ya aplicado devuelve los mismos códigos al repetirse.
- Tras encender el módulo con el esquema aplicado, las altas de ITAM, el formulario anterior y las importaciones generan identidad en la misma transacción que la ficha. Los tags antiguos siguen disponibles. La búsqueda por lectura acepta código permanente, QR validado, tag actual/anterior, referencias adicionales y serie. Si un código se comparte entre fichas, devuelve candidatos para revisión.
- El maestro filtra por sitio, categoría, estado y texto, con cursor de ID estable. El alcance de la Fase 1 termina en inventario y sus catálogos. PDF/Code 128, sesiones de auditoría, sincronización offline, fotos y movimientos con sus actas se incorporan en las fases posteriores.
- Los códigos de sucursal provienen del catálogo existente. Matriz requiere confirmar si es un sitio distinto de Corporativo para asignarle el código correspondiente.

## Contratos

| Ruta relativa a /api/itam | Permiso o precondición |
| --- | --- |
| GET /assets, GET /assets/:id, GET /assets/scan/:code | itam.read. Filtros `q`, `sitio`, `categoryId`, `statusId`, `after`, `limit`. La lectura ambigua devuelve 409 con hasta 20 candidatos. |
| POST /assets, PATCH /assets/:id | itam.write. PATCH requiere `If-Match` con el ETag de ficha. La revisión es global y puede obligar a reabrir la ficha tras otra escritura. |
| GET /catalogs, PATCH /catalogs/:kind | itam.read para consultar, itam.manage para guardar por tipo, ámbito y código. |
| GET /assets?adoption=pending, POST /assets/adopt | itam.manage. El POST recibe `ids` y `revision` de la vista previa. |

## Respaldo y pausa

Verificar un respaldo recuperable de la base completa antes de adoptar activos reales. Tras la primera identidad, la restauración aislada del documento queda bloqueada. Las rutas de borrado no pueden quitar un activo incorporado aun apagando el flag. El flag apaga el módulo y la emisión automática; para revertir código después de incorporar activos se necesita una versión compatible con las protecciones SQL y el esquema. Tras recuperación a un punto anterior, reconciliar los códigos ya entregados antes de volver a emitir y preservar el máximo reservado, como se acordó en Fase 0. No reiniciar la secuencia, ni eliminar tablas para una reversión ordinaria.
