# API REST de SGRICN

Base: `/api`. Formato JSON: `{ "exito": true, "datos": …, "mensaje"?: "…", "paginacion"?: {…} }`; en errores
`{ "exito": false, "codigo": "…", "mensaje": "…", "errores"?: { "campo": "mensaje" } }`.

**Autenticación**: cookie de sesión `sgricn.sid` (HttpOnly). Toda solicitud que no sea GET/HEAD/OPTIONS debe enviar
`X-CSRF-Token` con el valor obtenido en `GET /api/auth/csrf`, `/auth/inicio-sesion` o `/auth/sesion`. Las consultas
automáticas pueden enviar `X-Solicitud-Automatica: 1` para no renovar la inactividad.

**Códigos**: 200/201 éxito · 400 validación (campos no permitidos, formatos, rangos) · 401 sin sesión o sesión expirada
(`SESION_EXPIRADA`) · 403 sin permiso o CSRF inválido · 404 no existe · 409 conflicto (duplicado, integridad,
transición inválida, existencias o saldo insuficientes, concurrencia) · 413 cuerpo demasiado grande · 429 límite de
solicitudes · 502 proveedor externo no disponible · 500 error interno sin detalles.

**Listados** (todas las entidades): `pagina`, `limite` (≤ 100), `orden` (`campo` o `-campo`, sólo campos permitidos),
`busqueda`, filtros por igualdad indicados abajo y, cuando aplica, `desde`/`hasta` (fechas ISO o `AAAA-MM-DD`).
Los parámetros desconocidos se ignoran y los no textuales (p. ej. `estado[$ne]=x`) se descartan.

Permisos: **U** = usuario, **F** = funcionario, **A** = administrador.

## Públicas y autenticación

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/salud` | Público | Estado del servidor y ping a MongoDB (503 si no hay conexión) |
| GET | `/auth/csrf` | Público | Token CSRF de la sesión |
| POST | `/auth/registro` | Público · 10/h | `nombre, apellido, correo, telefono, password, confirmacion_password`. Rechaza `rol`/`estado` (400). Asigna rol `usuario` y estado `activo`. |
| POST | `/auth/inicio-sesion` | Público · 10/15 min | `correo, password`. 401 credenciales, 403 cuenta inactiva. Regenera la sesión y actualiza `ultimaSesion`. |
| POST | `/auth/cierre-sesion` | Cualquiera | Destruye la sesión |
| GET | `/auth/sesion` | U F A | Usuario actual, token CSRF y minutos de inactividad |
| POST | `/auth/actividad` | U F A | Registra actividad del usuario (renueva la inactividad) |
| POST | `/auth/recuperar-contrasena` | Público · 5/15 min | `correo`. Respuesta genérica + `correo_configurado` |
| POST | `/auth/restablecer-contrasena` | Público · 5/15 min | `correo, codigo, password, confirmacion_password`. HU-004: código de 6 dígitos enviado por correo, vence a los 15 min, un solo uso y se invalida tras 5 intentos fallidos; invalida sesiones. Errores: «El código no es correcto.» / «El código venció. Solicita uno nuevo.» |
| GET | `/eventos` | U F A | Canal SSE (`datos_actualizados`, `nueva_alerta`, `sesion_expirada`) |

## Cuentas (auditadas)

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/usuarios` | F A | Directorio (filtros `rol`, `estado`; búsqueda por nombre, apellido o correo). Sin hashes. |
| GET | `/usuarios/:id` | F A | Detalle |
| PATCH | `/usuarios/:id` | F A | `nombre, apellido, telefono` |
| PATCH | `/usuarios/:id/rol` | F A | `rol`. HU-005: el administrador asigna cualquier rol; el funcionario sólo cambia `usuario` → `funcionario` (403 «No puedes asignar permisos superiores a tu rol»). Nadie cambia su propio rol. Efecto inmediato. |
| PATCH | `/usuarios/:id/estado` | F A | `estado` (`activo`/`inactivo`). Desactivar cierra sus sesiones. |

## Entidades operativas (CRUD consistente)

Cada recurso ofrece `GET /`, `GET /:id`, `POST /`, `PUT /:id` (completo), `PATCH /:id` (parcial), `DELETE /:id`.
Lectura: U F A (salvo donde se indica). Escritura: F A.

| Recurso | Filtros | Reglas destacadas | Rutas adicionales |
|---|---|---|---|
| `/emergencias` | `tipo, estado, nivel_emergencia, pais, departamento, municipio, desde, hasta` | Strategy en POST/PUT/PATCH (magnitud ≥ 5.0 para terremotos); `estado` no se acepta en PUT/PATCH; eliminación bloqueada con dependencias | `POST /:id/transiciones` `{estado, observacion?}` (State, 409 si no es válida o si cambió); `GET /:id/historial` |
| `/zonas` | `catastrofe_id, departamento, municipio, nivel_afectacion, prioridad, estado, estado_atencion` | **Escritura sólo A** (EP-04). Obligatorios: departamento, municipio, barrio, nivel y porcentaje (0–100); dirección, coordenadas, daños y prioridad opcionales. Inicia `sin_atender`. Cambiar la prioridad exige población o necesidades registradas (HU-015) | `PATCH /:id/atencion` `{estado_atencion}`; `GET /:id/historial`; `GET /:id/prioridad-sugerida` |
| `/poblacion-afectada` | `catastrofe_id, zona_id` | Un registro por emergencia–zona; grupos de edad ≤ total; categorías solapables no se suman | — |
| `/familias` | `catastrofe_id, zona_id` | **Sólo F A** (también lectura) | — |
| `/personas-afectadas` | `catastrofe_id, zona_id, familia_id, grupo_edad` | **Sólo F A**; clasificación automática; documento, condiciones y observaciones cifrados | `GET /resumen` (U F A, agregado) |
| `/necesidades` | `catastrofe_id, zona_id, ambito, tipo, prioridad, estado` | Destinatario según ámbito, misma emergencia. Una necesidad repetida responde 409 con `errores.necesidad_existente` para ofrecer actualizarla (HU-028). Alerta de recursos insuficientes si el inventario no alcanza (HU-051) | — |
| `/centros-donacion` | `departamento, municipio, estado` | **Escritura sólo A** (HU-034). U y F sólo ven los centros activos (HU-035). Ubicación por dirección; no se elimina con donaciones | — |
| `/donaciones` | `catastrofe_id, centro_donacion_id, tipo, estado, metodo_pago, desde, hasta` | Registro administrativo (F A): inicia `registrada`; donante oculto para U. Cada donación incluye `transiciones_permitidas` y `es_editable` (calculados en el servidor) | `PATCH /:id/estado`; EP-11: `GET /mias`, `POST /en-linea`, `POST /pasarela-prueba/respuesta` |
| `/reportes-ciudadanos` | `tipo, estado, departamento, municipio, catastrofe_id, desde, hasta` | Inicia `pendiente` | `PATCH /:id/estado`; `POST /:id/evidencia` (multipart `evidencia`, JPG/PNG/PDF ≤ 5 MB); `GET /:id/evidencia` (F A) |
| `/recursos` | `tipo, estado, organizacion_responsable, departamento, municipio, ubicacion_almacen, catastrofe_id, disponibilidad` | Cantidad inicial sólo al crear; no se elimina con movimientos | `POST /:id/movimientos` `{tipo: ingreso\|agotamiento, cantidad, motivo, clave_idempotencia}`; `GET /:id/movimientos` |
| `/asignaciones` | `recurso_id, catastrofe_id, zona_id, estado, desde, hasta` | POST atómico (no supera existencias) e idempotente; PUT/PATCH sólo `responsable, fecha, observaciones`; DELETE = **anular** | `POST /:id/movimientos` `{tipo: entrega\|devolucion, cantidad, clave_idempotencia}` |
| `/recursos-humanos` | `funcion, entidad, disponibilidad, catastrofe_id, zona_id` | Teléfono oculto para U | `PUT /:id/asignacion` `{catastrofe_id, zona_id}`; `DELETE /:id/asignacion` |
| `/fondos` | `catastrofe_id, origen, estado` | Monto asignado sólo al crear (COP enteros); no se elimina con movimientos | `POST /:id/movimientos` `{tipo, monto?, concepto, movimiento_relacionado_id?, sentido?, clave_idempotencia}`; `GET /:id/movimientos` |

## Catálogos, configuración y ayuda (sólo lectura)

Las listas de negocio, los datos del equipo, los parámetros operativos y los artículos de ayuda se guardan en MongoDB
y se siembran automáticamente la primera vez que arranca el servidor (sólo lo que esté vacío). La aplicación no los
edita: cualquier cambio se hace directamente en la base y el servidor lo vuelve a leer periódicamente.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/catalogos/valores` | U F A | Catálogos vigentes leídos de la colección Catalogos, más los valores fijos del dominio |
| GET | `/configuracion/sistema` | U F A | Institución, equipo, tecnologías, idioma, zona horaria, umbrales de prioridad, horas límite sin atención y `moneda` (fija: COP) |
| GET | `/articulos-ayuda` | U F A | Artículos publicados; `busqueda` en título y contenido |

Tipos de catálogo: `tipos_emergencia`, `tipos_necesidad`, `tipos_donacion`, `metodos_donacion`, `tipos_donacion_centro`,
`tipos_recurso_material`, `funciones_recurso_humano`, `origenes_fondo`, `condiciones_vulnerabilidad`.

Tipos de movimiento de fondos: `compromiso`, `gasto` (directo o ejecutando un compromiso), `anulacion_compromiso`,
`anulacion_gasto`, `ajuste_asignacion` (`sentido: aumento|reduccion`).

## Consultas, mapa, alertas y reportes

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/tablero/indicadores` | U F A | Indicadores desde MongoDB (filtros `departamento, municipio, tipo, nivel_emergencia, estado, desde, hasta`) |
| GET | `/tablero/serie-mensual` | U F A | Emergencias por mes y tipo (`anio` + filtros) |
| GET | `/tablero/anios` | U F A | Años con emergencias registradas (descendente), con los mismos filtros del tablero |
| GET | `/mapa` | U F A | Elementos de `capas=emergencias,zonas,centros` con filtros `departamento, municipio, nivel, estado, catastrofe_id`; `punto` sólo si la ubicación está confirmada |
| GET | `/busqueda?q=` | U F A | Búsqueda global (emergencias, zonas, recursos, centros) |
| GET | `/catalogos/valores` | U F A | `catalogos` (listas leídas de la colección `Catalogos`, con `activo`, `orden`, `icono`, `protegido`) y valores fijos del dominio: roles, niveles, estados, permisos, rangos de edad, regla de magnitud, moneda |
| GET | `/catalogos/ubicaciones` | U F A | Departamentos y municipios registrados |
| GET | `/geocodificacion` | F A · 30/min | `pais, departamento, municipio, barrio?, direccion` → coincidencias (502 si el proveedor falla) |
| GET | `/geocodificacion/inversa` | F A · 30/min | `latitud, longitud` (uso interno del marcador) → dirección aproximada |
| GET | `/alertas` | U F A | Alertas del rol con estado de lectura (`solo_no_leidas`, `severidad`); registra la entrega |
| PATCH | `/alertas/:id/lectura` | U F A | Marca una alerta como leída |
| POST | `/alertas/lectura-masiva` | U F A | Marca todas como leídas |
| GET | `/alertas/resumen-entrega` | F A | Totales de entrega y lectura |
| GET | `/reportes-pdf/emergencias/:id` | A · 10/min | HU-056: informe completo de la emergencia (zonas, población, necesidades, recursos, ayudas entregadas, donaciones); las secciones vacías dicen «No hay información registrada» |
| GET | `/reportes-pdf` | F A · 10/min | `categorias` (emergencias, zonas, poblacion, necesidades, recursos, asignaciones, donaciones, fondos, centros) + `catastrofe_id, departamento, municipio, desde, hasta` → `application/pdf`, cabecera `X-Total-Filas` |

## Donaciones ciudadanas en línea (EP-11)

| Método | Ruta | Roles | Detalle |
|---|---|---|---|
| POST | `/donaciones/en-linea` | U F A | `catastrofe_id, valor (> 0), metodo_pago (PSE, Tarjeta, Transferencia)`. Crea la donación en estado `pendiente` y devuelve `{ donacion, referencia, pasarela_simulada }`. No admite emergencias finalizadas |
| POST | `/donaciones/pasarela-prueba/respuesta` | U F A (sólo el donante) | `referencia, resultado (aprobado, rechazado)`. **Pasarela simulada (modo prueba)**: aprobado → `confirmada`, ingreso automático al fondo de la emergencia (HU-048) y correo de confirmación (HU-044); rechazado → `rechazada`. Idempotente |
| GET | `/donaciones/mias` | U F A | HU-043: donaciones propias con `emergencia_titulo, valor, metodo_pago, fecha, estado` |

La pasarela está detrás del contrato `IPasarelaPagos` (`PasarelaPagosSimulada`). Para producción se reemplaza por una integración real cuyo webhook firmado llame a `procesar_respuesta_pago`.

Permisos alineados con las historias de usuario: sólo el administrador registra, edita y cambia el estado de emergencias (`gestionar_emergencias`, EP-02/EP-03) y el usuario común no genera reportes PDF (EP-14). Sin datos para los filtros, `/reportes-pdf` responde 404 «No hay información disponible».
