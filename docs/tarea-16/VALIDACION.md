# Tarea 16: cambio de contraseña propia

Rama: feat/cambiar-contrasena. Base: origin/main 4dffd45. Worktree: mesa-it-integra-seguridad.

## Comportamiento

Todos los roles pueden cambiar su contraseña desde el pie del menú. La ruta PATCH /api/auth/password toma la identidad de la sesión, valida la política compartida (12–128 caracteres tras recortar espacios) y verifica la contraseña actual fuera del bloqueo global. La mutación comprueba nuevamente hash, authVersion y estado activo; actualiza la credencial, incrementa authVersion y audita sin secretos.

Los intentos tienen un límite por IP separado del login y un bloqueo por password-change:<id>. Los rechazos de contraseña actual son 400 INVALID_CURRENT_PASSWORD; ambos bloqueos devuelven 429 con retryAfterSec. Después de guardar se revocan las sesiones y se emite otra; si falla su emisión se informa del éxito con token null. La sesión anterior queda invalidada por authVersion incluso si falla la limpieza.

El diálogo reutiliza panelSkin.solid del Design System y ofrece validación accesible, foco en el primer error, autocompletado, visibilidad opcional, bloqueo de envíos duplicados y limpieza al cerrar. El rechazo común de sesión compara de forma privada el token de la petición con el guardado: bootstrap y auditoría ignoran los 401 obsoletos y conservan el cierre por 401 vigente.

## Validación local

Node 20.19.0. Sin dependencias nuevas, cambios en umbrales ni aumentos de timeout.

| Comando | Resultado |
| --- | --- |
| npx tsc -b | Exit 0, sin diagnósticos |
| npm run lint | Exit 0, sin errores ni avisos |
| npm run test:server:coverage | Exit 0, 488 aprobadas, 0 fallidas; 27,70 s |
| npm run test:ui:coverage | Exit 0, 56 archivos / 393 pruebas aprobadas; 33,89 s |
| npm run test:ui (adicional AGENTS.md) | Exit 0, 56 archivos / 393 pruebas aprobadas |
| npm run build | Exit 0; aviso existente sobre un chunk de más de 500 kB |

Cobertura (sentencias / ramas / funciones / líneas): servidor 82,34 / 76,16 / 89,26 / 82,34 %; UI 61,08 / 52,11 / 60,17 / 62,78 %.

En PowerShell, Node 20 no expande server/*.test.js. Se enumeraron todos los archivos reales con rg --files server -g '*.test.js' y se pasaron a node --test, bajo c8 --config .c8rc.json y Node 20.19.0. Es el mismo conjunto completo y la misma configuración que el script; no se omitieron pruebas.

## Casos nuevos

- 17 pruebas HTTP reales sobre store temporal: cinco roles, login con la contraseña nueva y rechazo de la anterior, tres tokens, credencial actual incorrecta, bloqueo aislado por cuenta e IP, identidad inyectada en el body, longitudes 11/12/128/129, igualdad y tipos, recorte, concurrencia, fallo al emitir sesión y al limpiar sesiones, y auditoría sin secretos.
- 10 pruebas UI: menú, apertura/cierre y limpieza, campos accesibles y foco, límites/coincidencia, visibilidad, un solo envío, éxito con token o sin él, error de contraseña actual y 401 antiguo/vigente mediante el helper común, bootstrap y auditoría.

Las credenciales ficticias se generan durante las pruebas y nunca se guardan en el repositorio ni en estas capturas.

## Revisión visual

Navegador local con API real y una cuenta ficticia generada. En 375 × 812 y 1440 × 1000, ambos temas: menú, diálogo vacío y diálogo con errores. El diálogo mide 327 px a 375 px; scrollWidth = clientWidth = 325. Con errores queda entre y=133 y y=679; no hay desbordamiento horizontal. Al abrirlo se cierra el cajón móvil y el primer error recibe foco.

| Ancho / tema | Menú | Vacío | Errores |
| --- | --- | --- | --- |
| 375 claro | [Captura](375-light-menu.jpg) | [Captura](375-light-empty.jpg) | [Captura](375-light-errors.jpg) |
| 375 oscuro | [Captura](375-dark-menu.jpg) | [Captura](375-dark-empty.jpg) | [Captura](375-dark-errors.jpg) |
| 1440 claro | [Captura](1440-light-menu.jpg) | [Captura](1440-light-empty.jpg) | [Captura](1440-light-errors.jpg) |
| 1440 oscuro | [Captura](1440-dark-menu.jpg) | [Captura](1440-dark-empty.jpg) | [Captura](1440-dark-errors.jpg) |

## Límites de la verificación

La comprobación funcional de cambios usa HTTP real y almacenamiento de archivo temporal. No se ejecutó contra PostgreSQL o cuentas de producción, teléfonos físicos, teclados móviles ni gestores externos de contraseñas. El navegador revisó estados vacíos y errores, sin introducir ni mostrar contraseñas nuevas en el diálogo. La carpeta original mesa-it conserva sus cambios. PR en borrador; sin merge ni auto-merge.
