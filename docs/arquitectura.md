# Arquitectura de SGRICN

## 1. Capas y dependencias

| Capa | Carpeta | Responsabilidad | Puede depender de |
|---|---|---|---|
| Presentación | `backend/src/presentacion` | Rutas, controladores (HTTP ⇄ servicios), middlewares: autenticación e inactividad, permisos, CSRF, límites, errores | Aplicación, Dominio |
| Aplicación | `backend/src/aplicacion` | Casos de uso agrupados por módulo (`servicios/<módulo>`), `ServicioEntidad` (CRUD genérico con validación, relaciones, permisos por campo, integridad, auditoría y eventos) y `puertos/` (interfaces entre módulos) | Dominio (contratos) |
| Dominio | `backend/src/dominio` | Catálogos, matriz de permisos, validador y esquemas, reglas (magnitud, población, prioridad, saldos, contraseña, ubicación), Strategy, State, contratos y errores | Nada externo |
| Infraestructura | `backend/src/infraestructura` | Modelos Mongoose, repositorios, mapeadores, correo SMTP, Nominatim, sesiones en MongoDB, PDFKit, AES-GCM, bcrypt, almacén de evidencias, bus de eventos | Dominio (implementa contratos) |
| Composición | `backend/src/composicion/contenedor.ts` | Crea las implementaciones concretas e inyecta dependencias | Todas |

El dominio no importa Express, Mongoose, Node ni React (los bytes se representan con `Uint8Array`), por eso el
frontend lo reutiliza con el alias `@dominio`: el formulario de emergencias usa **la misma clase** `GestorEmergencia`.

### Estructura del backend por módulos

```
backend/src/
├── dominio/                 reglas puras, compartidas con el frontend (@dominio)
│   ├── contratos/           interfaces que la infraestructura implementa (repositorios, correo, pagos…)
│   ├── estrategias/         Strategy: validación y clasificación por tipo de emergencia
│   ├── estados/             State: ciclo de vida de emergencias y atención de zonas
│   ├── reglas/              catálogos, permisos, población, prioridad, saldos…
│   └── validacion/          esquemas y validador
├── aplicacion/
│   ├── puertos/             interfaces que un módulo necesita de otro (auditoría, historial, alertas, integraciones)
│   ├── dto/                 contexto de la solicitud y repositorios disponibles
│   └── servicios/
│       ├── comun/           ServicioEntidad, auditoría, historial, alertas, caché, reglas de relación
│       ├── cuentas/         autenticación y gestión de cuentas
│       ├── emergencias/     emergencias y zonas
│       ├── poblacion/       población, familias, personas y necesidades
│       ├── recursos/        recursos materiales, asignaciones, recursos humanos, alertas de inventario
│       ├── donaciones/      centros de acopio, donaciones, fondos y reportes ciudadanos
│       ├── consultas/       tablero, mapa, búsqueda, geocodificación y reportes PDF
│       └── sistema/         catálogos, configuración y artículos de ayuda (sólo lectura)
├── infraestructura/         adaptadores: Mongo, SMTP, Nominatim, PDFKit, AES, bcrypt, sesiones, SSE
├── presentacion/
│   ├── controladores/       HTTP ⇄ servicio (CRUD genérico, autenticación, eventos)
│   ├── middlewares/         sesión, permisos, CSRF, límites, errores
│   └── rutas/               rutas_api.ts ensambla; rutas/modulos/<módulo>.ts registra las rutas de cada módulo
└── composicion/contenedor.ts   raíz de composición: crea e inyecta todas las dependencias
```

Cada archivo de servicio contiene **una** clase o fábrica con una sola responsabilidad. El frontend sigue la misma
idea: cada página grande se compone de secciones en su propia carpeta (p. ej. `paginas/recursos/inventario/`).

## 1.1 Patrones de diseño aplicados

| Patrón | Dónde | Para qué |
|---|---|---|
| **Arquitectura por capas / limpia** | `dominio → aplicacion → presentacion`, `infraestructura` implementa contratos | El dominio no depende de frameworks y se reutiliza en el navegador |
| **Strategy** | `dominio/estrategias` (`GestorEmergencia` + `Estrategia*`) | Validar y clasificar según el tipo de emergencia sin `if` por tipo (§3) |
| **State** | `dominio/estados` (`EstadoActiva`, `EstadoEnAtencion`…; transiciones de zonas) | Ciclo de vida con transiciones válidas (§4) |
| **Repository** | `RepositorioMongo`, `RepositorioUsuarios`, `RepositorioEstadisticas`… detrás de `IRepositorioEntidad` | Los servicios no conocen Mongoose |
| **Data Mapper** | `infraestructura/persistencia/mapeadores` | Traduce API (snake_case) ⇄ documentos con nombres heredados |
| **Template Method / ganchos** | `ServicioEntidad` (`aplicar_reglas`, `enriquecer`, `despues_de_guardar`, `antes_de_eliminar`, `condiciones_lectura`) | El flujo CRUD es fijo; cada módulo sólo aporta sus reglas |
| **Factory** | `crear_servicio_centros/familias/necesidades/poblacion`, `crear_rutas_entidad`, `crear_limites` | Construir servicios y rutas configurados a partir de una definición |
| **Adapter** | `ServicioCorreoSmtp`, `GeocodificadorNominatim`, `PasarelaPagosSimulada`, `GeneradorPdfKit`, `CifradorAes`, `HashBcrypt` | Envuelven librerías y servicios externos tras un contrato del dominio |
| **Observer (Publicar/Suscribir)** | `IPublicadorEventos` → `PublicadorEventosMemoria` → SSE (`/api/eventos`) | Las pantallas abiertas se actualizan al cambiar los datos |
| **Inyección de dependencias + Composition Root** | `composicion/contenedor.ts` | Único lugar donde se eligen las implementaciones concretas |
| **Chain of Responsibility** | Middlewares de Express (CSRF → sesión → inactividad → permiso → controlador) | Cada eslabón valida una cosa y corta la cadena si falla |
| **Cache-Aside** | `CacheConsultas` (mapa e indicadores) | Evita recalcular agregados; se vacía al publicarse un cambio |

## 1.2 Principios SOLID

- **S — Responsabilidad única.** Un servicio por archivo y por entidad (`ServicioRecursos` sólo existencias;
  `ServicioAsignaciones` sólo asignaciones; las alertas de inventario en `alertas_inventario.ts`). Las rutas de cada
  módulo están en su propio archivo; validación (`dominio/validacion`), persistencia (repositorios) y transporte
  (controladores) están separados.
- **O — Abierto/cerrado.** Un nuevo tipo de emergencia con reglas propias se agrega como otra `Estrategia*` sin tocar
  `GestorEmergencia`; un módulo CRUD nuevo es una `DefinicionEntidad` con ganchos, sin modificar `ServicioEntidad`;
  un módulo de rutas nuevo se añade a la lista de registradores de `rutas_api.ts`.
- **L — Sustitución de Liskov.** Cualquier implementación de un contrato es intercambiable: las pruebas usan
  `ServicioCorreoMemoria` en lugar de `ServicioCorreoSmtp`, y `RepositorioUsuarios` se usa donde se espera
  `RepositorioMongo`. Las estrategias especializadas extienden `EstrategiaGeneral` sin romper su contrato.
- **I — Segregación de interfaces.** Los módulos dependen de interfaces mínimas de `aplicacion/puertos`: emergencias
  sólo ve `IGeneradorAlertas.generar` (no la lectura de alertas), asignaciones sólo `IInicioAtencionZona`, donaciones
  sólo `IFondosDonaciones`, zonas sólo `IParametrosOperativos`.
- **D — Inversión de dependencias.** Aplicación y dominio dependen de abstracciones (`IRepositorioEntidad`,
  `IServicioCorreo`, `IRegistroAuditoria`, `IRegistroHistorial`…); las clases concretas sólo se nombran en
  `contenedor.ts`, que las inyecta por constructor.

## 2. Flujo de una operación

```mermaid
sequenceDiagram
  participant N as Navegador (React)
  participant P as Presentación
  participant A as ServicioEmergencias
  participant D as Dominio (Strategy/State)
  participant R as Repositorio Mongo
  participant M as MongoDB
  participant E as Bus SSE
  N->>P: PATCH /api/emergencias/:id + cookie + X-CSRF-Token
  P->>P: CSRF · sesión · inactividad · relee usuario (rol vigente) · permiso
  P->>A: actualizar(id, cuerpo, parcial)
  A->>A: validar_datos(esquema): rechaza campos no permitidos (p. ej. "estado")
  A->>R: obtener(id) (ObjectId o texto)
  A->>D: GestorEmergencia.validar_y_preparar(guardado + cambios)
  D-->>A: datos preparados + clasificación (o ErrorValidacion)
  A->>A: resolver_ubicacion (dirección cambiada ⇒ pendiente)
  A->>R: actualizar(sólo campos modificados) vía mapeador
  R->>M: $set con nombres heredados
  A->>E: publicar {entidad, accion}
  A-->>P: registro presentado (campos restringidos según rol)
  P-->>N: 200 + mensaje
  E-->>N: evento SSE a otras sesiones ⇒ vuelven a consultar
```

## 3. Patrón Strategy

```mermaid
classDiagram
  class IEstrategiaEmergencia {
    <<interface>>
    +nombre
    +aplica_a(tipo) bool
    +preparar(datos) datos
    +validar(datos) errores
    +clasificar(datos) ClasificacionEmergencia
  }
  class EstrategiaGeneral
  class EstrategiaTerremoto
  class EstrategiaInundacion
  class GestorEmergencia {
    -_estrategias
    +seleccionar_estrategia(tipo)
    +validar_y_preparar(datos)
    +es_pendiente_validacion(datos)
  }
  IEstrategiaEmergencia <|.. EstrategiaGeneral
  EstrategiaGeneral <|-- EstrategiaTerremoto
  EstrategiaGeneral <|-- EstrategiaInundacion
  GestorEmergencia o-- IEstrategiaEmergencia
  ServicioEmergencias --> GestorEmergencia : crear/actualizar/importar
```

## 4. Patrón State

```mermaid
stateDiagram-v2
  [*] --> activa : POST /emergencias
  activa --> en_atencion
  en_atencion --> controlada
  controlada --> finalizada : al_entrar() fija fechaFin
  finalizada --> [*]
```

`transicionar_emergencia()` obtiene el objeto estado (`EstadoActiva`, …) del valor almacenado (con equivalencias
heredadas documentadas), pregunta `puede_transicionar_a()` y aplica `al_entrar()`. El servicio persiste con
`actualizar_si(id, [estado == leído])`: si otra persona cambió el estado entre la lectura y la escritura, responde 409.

Atención de zonas (tabla de transiciones): `sin_atender → en_atencion → atendida_parcialmente ⇄ en_atencion →
atendida_completamente → en_atencion (reapertura)`.

## 5. Concurrencia e idempotencia

| Operación | Mecanismo |
|---|---|
| Asignar recursos | Movimiento/asignación con `claveIdempotencia` única → `findOneAndUpdate({_id, estado:'activo', cantidadDisponible ≥ n}, {$inc})`. Si no hay existencias se elimina el borrador y se responde 409. Prueba: 15 solicitudes simultáneas sobre 10 unidades ⇒ 10 aceptadas, 5 rechazadas. |
| Entregas y devoluciones | `cantidadPendiente ≥ n` en la asignación, en la misma operación atómica |
| Fondos | Invariante `montoDisponible = asignado − comprometido − gastado` mantenido con `$inc` condicionado; ejecutar un compromiso lo marca `vigente → ejecutado` de forma atómica (no se ejecuta dos veces). Prueba: 5 compromisos simultáneos de 300 sobre 1.000 ⇒ 3 aceptados. |
| Equipos humanos | `disponibilidad == disponible` al asignar |
| Estados | Actualización condicionada por el estado leído |
| Tokens de recuperación | `findOneAndUpdate({tokenHash, usadoEn:null, venceEn > ahora})` |
| Alertas | Índice único por `claveDeduplicacion` |

## 6. Decisiones de diseño

- **ServicioEntidad genérico** con *hooks* (`aplicar_reglas`, `enriquecer`, `despues_de_guardar`, `antes_de_eliminar`)
  para no duplicar validación, relaciones, permisos, auditoría, integridad y eventos en cada módulo.
- **Mapeadores explícitos** API (snake_case) ⇄ base (nombres heredados); el hash de contraseña nunca se mapea.
- **Sólo se escriben los campos que cambian** en una edición: los valores heredados (fechas como texto, ids como texto)
  no se convierten en silencio.
- **Caché de 5 s** para mapa e indicadores, vaciada en cuanto se publica cualquier cambio (no muestra datos viejos).
- **SSE** en lugar de WebSocket: comunicación servidor→cliente suficiente, reconexión automática del navegador y uso
  de la misma cookie de sesión.
- **Sesiones en MongoDB** con `touchAfter` de 60 s y la inactividad controlada por la aplicación, no por la cookie.
- **Sin datos de negocio fijos en el código.** Las listas de negocio (tipos de emergencia, de necesidad y de donación,
  métodos, recursos, funciones, orígenes de fondos, condiciones de vulnerabilidad), el equipo, la ayuda y los parámetros
  operativos (umbrales de prioridad, horas límite, idioma y zona horaria) viven en las colecciones `Catalogos`,
  `Configuracion_sistema` y `Articulos_ayuda`. La aplicación sólo los lee: no hay pantalla ni API para editarlos.
  - Al iniciar, el servidor siembra **sólo lo que esté vacío** (`infraestructura/persistencia/semillas`) y carga los
    catálogos en el registro `catalogos_vigentes` del dominio, que usan el validador y `obtener_etiqueta`. Cada
    5 minutos los relee de la base, así que un cambio hecho directamente en MongoDB se aplica sin reiniciar.
  - El frontend obtiene los mismos datos de `/catalogos/valores` y `/configuracion/sistema` al abrir sesión y llena el
    mismo registro del dominio (validación idéntica en navegador y servidor).
  - El `valor` de un elemento es la clave que se guarda en los registros; un valor inactivo no se ofrece en
    formularios nuevos pero sigue siendo válido en registros existentes. Los elementos `protegido` (Terremoto,
    Inundación, Avenida torrencial, Monetaria, Especie) sostienen reglas del código.
  - Siguen en el código (`dominio/reglas/catalogos.ts`) los estados, roles, transiciones, permisos y tipos de alerta,
    porque la lógica (State, permisos, alertas) depende de ellos.

## 7. Contraste

Ver la tabla en el README (§4) y el script `frontend/scripts/verificar_contraste.mjs`, que compone las transparencias
sobre su fondo real antes de medir y falla si algún par no cumple.
