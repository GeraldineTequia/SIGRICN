<h1 align="center">S.G.R.I.C.N</h1>
<h3 align="center">Sistema de Gestión de Recursos e Información para Catástrofes Naturales</h3>

<p align="center">
  <img src="https://img.shields.io/badge/React-18.0-61DAFB?logo=react&logoColor=white" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-Tipado%20estático-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-6.0-646CFF?logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Express-4.0-000000?logo=express&logoColor=white" alt="Express">
  <img src="https://img.shields.io/badge/MongoDB-NoSQL-47A248?logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/Mongoose-8.0-880000?logo=mongoose&logoColor=white" alt="Mongoose">
  <img src="https://img.shields.io/badge/Leaflet-Mapas-199900?logo=leaflet&logoColor=white" alt="Leaflet">
  <img src="https://img.shields.io/badge/Chart.js-Gráficas-FF6384?logo=chartdotjs&logoColor=white" alt="Chart.js">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React%20Router-6.0-CA4245?logo=reactrouter&logoColor=white" alt="React Router">
  <img src="https://img.shields.io/badge/OpenStreetMap-Cartografía-7EBC6F?logo=openstreetmap&logoColor=white" alt="OpenStreetMap">
  <img src="https://img.shields.io/badge/HTML5-Interfaz-E34F26?logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/CSS3-Estilos-1572B6?logo=css3&logoColor=white" alt="CSS3">
  <img src="https://img.shields.io/badge/npm-Paquetes-CB3837?logo=npm&logoColor=white" alt="npm">
</p>


---

## Descripción

Aplicación web que centraliza la información de emergencias y desastres naturales para registrar y distribuir recursos materiales y financieros, visualizar las zonas afectadas y conocer sus necesidades, facilitando la toma de decisiones de las autoridades.

## Tabla de contenidos

- [Descripción](#descripción)
- [Mockups](#mockups)
- [Características principales](#características-principales)
- [Módulos](#módulos)
- [Historias de usuario](#historias-de-usuario)
- [Tecnologías y versiones](#tecnologías-y-versiones)
  - [Frontend](#frontend)
  - [Mapa](#mapa)
  - [Backend](#backend)
  - [Base de datos](#base-de-datos)
- [Arquitectura](#arquitectura)
- [Diagrama de Arquitectura](#diagrama-de-arquitectura)
- [Diagrama de Secuencias](#diagrama-de-secuencias)
- [Patrones de diseño](#patrones-de-diseño)
  - [Service Layer](#service-layer)
  - [Strategy](#strategy)
  - [State](#state)
- [Estructura de carpetas](#estructura-de-carpetas)
- [Requisitos previos](#requisitos-previos)
- [Instalación y ejecución](#instalación-y-ejecución)
- [Recursos útiles](#recursos-útiles)
- [Autores](#autores)

## Mockups

Los mockups de la aplicación se encuentran en Figma: [Ver mockups de SGRICN](https://www.figma.com/design/Uclsn5qFrTrcaXh5zBAePP/SGRICN?node-id=0-1&t=jPfXtD0fA7Ef1bTf-1)

## Características principales

- Registro, inicio de sesión y recuperación de contraseña por correo electrónico.
- Gestión de roles y permisos: administrador, funcionario y usuario.
- Registro, consulta, actualización y clasificación de emergencias por tipo y gravedad.
- Control del ciclo de vida de cada emergencia mediante estados válidos.
- Visualización de zonas afectadas en mapa interactivo con agrupación de marcadores y geocodificación de direcciones.
- Gestión de recursos, fondos y donaciones con seguimiento de disponibilidad y saldos.
- Registro de necesidades por zona para orientar la distribución de la ayuda.
- Dashboard con indicadores y gráficas de la situación de cada emergencia.
- Generación de reportes en PDF y envío de notificaciones por correo.
- Seguridad en el backend: cabeceras HTTP seguras, limitación de peticiones, sesiones persistentes y contraseñas cifradas.

## Módulos

| Módulo | Descripción |
| ------ | ----------- |
| Emergencias | Registro, consulta, edición, clasificación y cambio de estado de las emergencias. |
| Zonas | Registro de zonas afectadas asociadas a una emergencia y su visualización geográfica. |
| Personas afectadas | Consulta de estadísticas de la población afectada (solo estadísticas). |
| Recursos | Registro y control de recursos materiales, su ubicación y disponibilidad. |
| Fondos / Donaciones | Gestión de recursos financieros, donaciones y centros de donación. |
| Necesidades | Registro y seguimiento de las necesidades prioritarias por zona. |
| Usuarios y roles | Administración de cuentas, roles y permisos de acceso. |

## Historias de usuario

<details>
<summary><strong>EP-01 · Acceso seguro y control por roles</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Persona autorizada en la gestión de emergencias |
| **Quiero** | Registrarme, iniciar sesión, recuperar mi acceso y usar solo las funciones de mi rol |
| **Para** | Que la información de la plataforma esté protegida |
| **Descripción** | Incluye registro, inicio y cierre de sesión, recuperación de contraseña y asignación de roles. Roles: Administrador (acceso total), Funcionario (funciones autorizadas) y Usuario Común (solo consulta y donaciones). Las contraseñas se guardan con bcrypt; los datos personales, médicos y financieros se cifran. |
| **Criterios de aceptación** | Escenario 1: Contraseñas cifradas<br>Dado que un usuario se registra o cambia su contraseña<br>Cuando el sistema la guarda<br>Entonces se almacena como hash bcrypt<br>Y nunca se guarda en texto plano<br>Escenario 2: Acceso según el rol<br>Dado que un usuario inició sesión<br>Cuando navega por la plataforma<br>Entonces solo ve las opciones permitidas para su rol<br>Escenario 3: Acción no permitida<br>Dado que un usuario intenta una acción que su rol no permite<br>Cuando envía la solicitud<br>Entonces el sistema la rechaza<br>Y muestra "No tienes permisos para realizar esta acción"<br>Escenario 4: Cierre por inactividad<br>Dado que un usuario lleva 5 minutos sin actividad<br>Cuando se cumple ese tiempo<br>Entonces la sesión se cierra automáticamente |


<details>
<summary><strong>HU-001 · Registrarse en la plataforma</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-01 |
| **Actor** | Usuario Común |
| **Como** | Persona interesada en la gestión de emergencias |
| **Quiero** | Crear una cuenta con mis datos |
| **Para** | Poder acceder a la plataforma |
| **Descripción** | Campos obligatorios: nombre, apellido, correo, contraseña y teléfono. La cuenta se crea con rol "usuario" y estado "activo". |
| **Criterios de aceptación** | Escenario 1: Registro exitoso<br>Dado que estoy en la pantalla "Crear cuenta"<br>Cuando diligencio todos los campos con datos válidos<br>Y presiono "Registrarme"<br>Entonces se crea mi cuenta<br>Y veo el mensaje "Tu cuenta fue creada con éxito"<br>Escenario 2: Correo ya registrado<br>Dado que ingreso un correo que ya existe en el sistema<br>Cuando presiono "Registrarme"<br>Entonces el sistema no crea la cuenta<br>Y muestra "Este correo ya está registrado"<br>Escenario 3: Campos obligatorios vacíos<br>Dado que dejo un campo obligatorio vacío<br>Cuando presiono "Registrarme"<br>Entonces el sistema marca el campo como obligatorio<br>Y no crea la cuenta |

</details>

<details>
<summary><strong>HU-002 · Iniciar sesión</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-01 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario registrado |
| **Quiero** | Iniciar sesión con mi correo y contraseña |
| **Para** | Acceder a las funciones que me corresponden |
| **Descripción** | El usuario ingresa correo y contraseña. Si son correctos, entra al Dashboard según su rol. |
| **Criterios de aceptación** | Escenario 1: Inicio de sesión exitoso<br>Dado que tengo una cuenta activa<br>Cuando ingreso mi correo y contraseña correctos<br>Entonces accedo al Dashboard<br>Y solo veo las opciones de mi rol<br>Escenario 2: Credenciales incorrectas<br>Dado que ingreso un correo o contraseña incorrectos<br>Cuando presiono "Iniciar sesión"<br>Entonces el sistema no me deja entrar<br>Y muestra "Correo o contraseña incorrectos"<br>Escenario 3: Cuenta inactiva<br>Dado que mi cuenta está inactiva<br>Cuando intento iniciar sesión<br>Entonces el sistema no me deja entrar<br>Y muestra "Tu cuenta está inactiva. Contacta al administrador" |

</details>

<details>
<summary><strong>HU-003 · Cerrar sesión manualmente o por inactividad</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-01 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario |
| **Quiero** | Que mi sesión se cierre cuando lo pida o tras 5 minutos sin actividad |
| **Para** | Que nadie use mi cuenta si me alejo del dispositivo |
| **Descripción** | El usuario puede cerrar sesión desde su perfil. A los 4 minutos sin actividad se muestra una advertencia y a los 5 minutos la sesión se cierra. |
| **Criterios de aceptación** | Escenario 1: Cierre manual<br>Dado que tengo una sesión abierta<br>Cuando selecciono "Cerrar sesión"<br>Entonces vuelvo a la pantalla de inicio de sesión<br>Escenario 2: Advertencia de inactividad<br>Dado que llevo 4 minutos sin actividad<br>Cuando se cumple ese tiempo<br>Entonces veo una advertencia con el botón "Continuar activo"<br>Escenario 3: Cierre automático<br>Dado que llevo 5 minutos sin actividad<br>Cuando se cumple ese tiempo<br>Entonces la sesión se cierra<br>Y debo iniciar sesión de nuevo |

</details>

<details>
<summary><strong>HU-004 · Recuperar la contraseña</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-01 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario que olvidó su contraseña |
| **Quiero** | Restablecerla con un código enviado a mi correo |
| **Para** | Recuperar el acceso sin ayuda de un administrador |
| **Descripción** | El usuario ingresa su correo, recibe un código de verificación y registra una nueva contraseña. El código vence a los 15 minutos. |
| **Criterios de aceptación** | Escenario 1: Recuperación exitosa<br>Dado que ingreso un correo registrado<br>Cuando escribo el código recibido y una nueva contraseña válida<br>Entonces el sistema actualiza mi contraseña<br>Y muestra "Tu contraseña fue actualizada"<br>Escenario 2: Código incorrecto<br>Dado que recibí un código de verificación<br>Cuando escribo un código incorrecto<br>Entonces el sistema no me deja continuar<br>Escenario 3: Código vencido<br>Dado que pasaron más de 15 minutos desde que recibí el código<br>Cuando intento usarlo<br>Entonces el sistema muestra "El código venció. Solicita uno nuevo" |

</details>

<details>
<summary><strong>HU-005 · Asignar rol a un usuario</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-01 |
| **Actor** | Administrador, Funcionario |
| **Como** | Administrador o funcionario |
| **Quiero** | Cambiar el rol de una cuenta según lo que mi rol permite |
| **Para** | Que cada persona acceda solo a lo que necesita |
| **Descripción** | Roles disponibles: Administrador, Funcionario y Usuario. El administrador asigna cualquier rol. El funcionario solo puede cambiar un usuario a funcionario. |
| **Criterios de aceptación** | Escenario 1: Asignación exitosa<br>Dado que soy administrador<br>Cuando asigno un rol a un usuario y confirmo<br>Entonces el usuario queda con ese rol<br>Escenario 2: Funcionario asigna rol de funcionario<br>Dado que soy funcionario<br>Cuando cambio una cuenta de "usuario" a "funcionario"<br>Entonces el sistema guarda el cambio<br>Escenario 3: Funcionario intenta asignar administrador<br>Dado que soy funcionario<br>Cuando intento asignar el rol de administrador<br>Entonces el sistema rechaza la operación<br>Y muestra "No puedes asignar permisos superiores a tu rol" |

</details>

</details>

<details>
<summary><strong>EP-02 · Registro, consulta y clasificación de emergencias</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Registrar, consultar, actualizar y clasificar emergencias |
| **Para** | Tener en un solo lugar la información de cada evento |
| **Descripción** | Datos de la emergencia: título, tipo, descripción, fecha y hora de inicio, nivel (bajo, medio, alto, crítico), departamento, municipio, barrio, dirección y fuente de información. Solo el administrador registra y edita. Los demás roles solo consultan. Los terremotos deben tener magnitud igual o mayor a 5.0. |
| **Criterios de aceptación** | Escenario 1: Registro de emergencia<br>Dado que soy administrador<br>Cuando registro una emergencia con los datos obligatorios<br>Entonces queda guardada en estado "activa"<br>Y aparece en la lista de emergencias<br>Escenario 2: Datos obligatorios incompletos<br>Dado que falta un dato obligatorio<br>Cuando intento guardar la emergencia<br>Entonces el sistema no la guarda<br>Y señala el campo faltante<br>Escenario 3: Actualización en tiempo real<br>Dado que se registra o actualiza una emergencia<br>Cuando otros usuarios están conectados<br>Entonces ven el cambio en 5 segundos o menos<br>Escenario 4: Consulta para todos los roles<br>Dado que soy funcionario o usuario común<br>Cuando ingreso al módulo de emergencias<br>Entonces puedo consultarlas<br>Y no veo opciones para registrar ni editar |


<details>
<summary><strong>HU-006 · Registrar una emergencia</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-02 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Registrar una nueva emergencia con su tipo, nivel, fecha y ubicación |
| **Para** | Que todas las entidades trabajen con la misma información |
| **Descripción** | Formulario "Registrar emergencia" con los datos definidos en EP-02. Al guardar, la emergencia queda en estado "activa" y se genera una alerta de nueva emergencia. |
| **Criterios de aceptación** | Escenario 1: Registro exitoso<br>Dado que estoy en el formulario "Registrar emergencia"<br>Cuando diligencio los campos obligatorios<br>Y presiono "Guardar"<br>Entonces la emergencia queda registrada<br>Y veo el mensaje "Emergencia registrada con éxito"<br>Escenario 2: Campo obligatorio vacío<br>Dado que dejo vacío un campo obligatorio<br>Cuando presiono "Guardar"<br>Entonces el sistema no registra la emergencia<br>Y me pide completar el campo<br>Escenario 3: Terremoto con magnitud menor a 5.0<br>Dado que el tipo de emergencia es "Terremoto"<br>Cuando ingreso una magnitud menor a 5.0<br>Entonces el sistema no permite guardar |

</details>

<details>
<summary><strong>HU-007 · Buscar y consultar emergencias</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-02 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario |
| **Quiero** | Buscar emergencias y ver su detalle |
| **Para** | Conocer su gravedad, ubicación y estado |
| **Descripción** | Búsqueda por texto y filtros por tipo, gravedad, estado, fecha y ubicación. El detalle es solo de lectura. |
| **Criterios de aceptación** | Escenario 1: Búsqueda con resultados<br>Dado que existen emergencias registradas<br>Cuando busco por un criterio que coincide<br>Entonces veo la lista de emergencias que cumplen<br>Escenario 2: Búsqueda sin resultados<br>Dado que no hay emergencias que coincidan<br>Cuando realizo la búsqueda<br>Entonces veo "No encontramos resultados"<br>Escenario 3: Ver detalle<br>Dado que selecciono una emergencia<br>Cuando abro su detalle<br>Entonces veo gravedad, ubicación, descripción y estado<br>Y no puedo modificar los datos |

</details>

<details>
<summary><strong>HU-008 · Actualizar los datos de una emergencia</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-02 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Editar los datos de una emergencia |
| **Para** | Que la información refleje cómo evoluciona la situación |
| **Descripción** | Se pueden editar los datos de la emergencia, excepto el estado. Una emergencia finalizada no se puede editar. |
| **Criterios de aceptación** | Escenario 1: Edición exitosa<br>Dado que estoy editando una emergencia<br>Cuando cambio datos válidos y guardo<br>Entonces la emergencia queda actualizada<br>Escenario 2: Datos inválidos<br>Dado que ingreso un dato inválido<br>Cuando guardo<br>Entonces el sistema no guarda los cambios<br>Escenario 3: Emergencia finalizada<br>Dado que la emergencia está finalizada<br>Cuando intento editarla<br>Entonces el sistema no lo permite |

</details>

<details>
<summary><strong>HU-009 · Clasificar una emergencia por tipo y gravedad</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-02 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Clasificar cada emergencia por tipo y nivel de gravedad |
| **Para** | Definir el nivel de respuesta que requiere |
| **Descripción** | Tipos: inundación, terremoto, deslizamiento, incendio, entre otros. Niveles: bajo, medio, alto y crítico. |
| **Criterios de aceptación** | Escenario 1: Clasificación exitosa<br>Dado que existe una emergencia registrada<br>Cuando le asigno tipo y nivel de gravedad<br>Entonces la emergencia queda clasificada<br>Escenario 2: Información incompleta<br>Dado que no indico el tipo o el nivel<br>Cuando intento guardar la clasificación<br>Entonces el sistema me pide completar los datos<br>Escenario 3: Validación de terremoto<br>Dado que el tipo es "Terremoto"<br>Cuando la magnitud es menor a 5.0<br>Entonces el sistema rechaza la clasificación |

</details>

</details>

<details>
<summary><strong>EP-03 · Ciclo de vida y cierre de emergencias</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Que una emergencia avance solo por estados válidos hasta su cierre |
| **Para** | Saber en qué etapa está cada evento |
| **Descripción** | Estados en orden: activa → en atención → controlada → finalizada. No se permiten saltos ni retrocesos. Solo se puede cerrar una emergencia cuando todas sus zonas están atendidas. |
| **Criterios de aceptación** | Escenario 1: Cambio de estado válido<br>Dado que una emergencia está en un estado<br>Cuando la paso al siguiente estado<br>Entonces el cambio se guarda<br>Y los usuarios involucrados reciben una notificación<br>Escenario 2: Cambio de estado no permitido<br>Dado que una emergencia está "activa"<br>Cuando intento pasarla directamente a "finalizada"<br>Entonces el sistema rechaza el cambio<br>Escenario 3: Emergencia finalizada<br>Dado que una emergencia está finalizada<br>Cuando un usuario quiere donar o asignarle recursos<br>Entonces la emergencia no aparece como opción |


<details>
<summary><strong>HU-010 · Cambiar el estado de una emergencia</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-03 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Avanzar una emergencia al siguiente estado |
| **Para** | Que todos sepan en qué etapa de atención está |
| **Descripción** | El sistema solo ofrece el siguiente estado permitido. Con la primera asignación de recursos, la emergencia pasa sola de "activa" a "en atención". |
| **Criterios de aceptación** | Escenario 1: Avanzar estado<br>Dado que una emergencia está "en atención"<br>Cuando selecciono "Cambiar estado"<br>Entonces solo puedo elegir "controlada"<br>Escenario 2: Cambio automático<br>Dado que una emergencia está "activa"<br>Cuando se le asignan recursos por primera vez<br>Entonces pasa automáticamente a "en atención"<br>Escenario 3: Retroceso no permitido<br>Dado que una emergencia está "controlada"<br>Cuando intento volver a "en atención"<br>Entonces el sistema rechaza el cambio |

</details>

<details>
<summary><strong>HU-011 · Cerrar una emergencia</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-03 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Cerrar una emergencia cuando termine su atención |
| **Para** | Que deje de recibir recursos y donaciones |
| **Descripción** | Para cerrar, la emergencia debe estar "controlada" y todas sus zonas atendidas. Al cerrar se guarda la fecha de fin. |
| **Criterios de aceptación** | Escenario 1: Cierre exitoso<br>Dado que todas las zonas de la emergencia están atendidas<br>Cuando confirmo el cierre<br>Entonces la emergencia pasa a "finalizada"<br>Y se guarda la fecha de fin<br>Escenario 2: Zonas pendientes<br>Dado que la emergencia tiene zonas sin atender<br>Cuando intento cerrarla<br>Entonces el sistema no lo permite<br>Y muestra "No se puede cerrar una emergencia con zonas sin atender" |

</details>

</details>

<details>
<summary><strong>EP-04 · Registro y priorización de zonas afectadas</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Registrar las zonas afectadas de cada emergencia y priorizarlas |
| **Para** | Dirigir primero la ayuda a las más críticas |
| **Descripción** | Datos de la zona: departamento, municipio, barrio, dirección, nivel de afectación (bajo, medio, alto, crítico), porcentaje de afectación (0 a 100) y descripción de daños. La prioridad se define según la gravedad, la población afectada y las necesidades. |
| **Criterios de aceptación** | Escenario 1: Zona asociada a la emergencia<br>Dado que existe una emergencia registrada<br>Cuando registro una zona afectada<br>Entonces la zona queda asociada a esa emergencia<br>Y su estado inicial es "sin atender"<br>Escenario 2: Porcentaje fuera de rango<br>Dado que estoy registrando una zona<br>Cuando ingreso un porcentaje de afectación menor que 0 o mayor que 100<br>Entonces el sistema no guarda la zona<br>Escenario 3: Zonas ordenadas por prioridad<br>Dado que existen varias zonas clasificadas<br>Cuando las consulto<br>Entonces aparecen ordenadas de mayor a menor prioridad |


<details>
<summary><strong>HU-013 · Registrar una zona afectada</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-04 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Registrar una zona afectada dentro de una emergencia |
| **Para** | Saber qué territorios están dañados |
| **Descripción** | Campos obligatorios: departamento, municipio, barrio, nivel de afectación y porcentaje de afectación (0 a 100). Campos opcionales: dirección, coordenadas y descripción de daños. |
| **Criterios de aceptación** | Escenario 1: Registro exitoso<br>Dado que seleccioné una emergencia<br>Cuando ingreso los datos de la zona y guardo<br>Entonces la zona queda registrada<br>Y veo el mensaje "Zona registrada con éxito"<br>Escenario 2: Campo obligatorio vacío<br>Dado que dejo vacío un campo obligatorio<br>Cuando guardo<br>Entonces el sistema me pide completarlo<br>Escenario 3: Porcentaje inválido<br>Dado que ingreso un porcentaje de afectación de 101<br>Cuando guardo<br>Entonces el sistema muestra "El porcentaje debe estar entre 0 y 100" |

</details>

<details>
<summary><strong>HU-014 · Editar los datos de una zona afectada</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-04 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Corregir o actualizar los datos de una zona |
| **Para** | Que su información refleje la situación actual |
| **Descripción** | Se pueden editar los datos registrados en HU-013 con las mismas validaciones. |
| **Criterios de aceptación** | Escenario 1: Edición exitosa<br>Dado que estoy editando una zona<br>Cuando cambio datos válidos y guardo<br>Entonces la zona queda actualizada<br>Escenario 2: Datos inválidos<br>Dado que ingreso un dato inválido<br>Cuando guardo<br>Entonces el sistema no guarda los cambios |

</details>

<details>
<summary><strong>HU-015 · Clasificar una zona por afectación y prioridad</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-04 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Asignar a cada zona un nivel de afectación y una prioridad |
| **Para** | Decidir a dónde enviar primero la ayuda |
| **Descripción** | Para clasificar se revisan la gravedad, la población afectada y las necesidades de la zona. Prioridades: baja, media, alta y crítica. |
| **Criterios de aceptación** | Escenario 1: Clasificación exitosa<br>Dado que la zona tiene la información necesaria<br>Cuando asigno nivel de afectación y prioridad<br>Entonces la zona queda clasificada<br>Escenario 2: Información incompleta<br>Dado que la zona no tiene población o necesidades registradas<br>Cuando intento clasificarla<br>Entonces el sistema me pide completar los datos |

</details>

<details>
<summary><strong>HU-016 · Consultar las zonas de una emergencia por prioridad</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-04 |
| **Actor** | Administrador, Funcionario |
| **Como** | Responsable de la emergencia |
| **Quiero** | Ver las zonas ordenadas por prioridad |
| **Para** | Decidir cuáles atender primero |
| **Descripción** | Lista de zonas con nivel de afectación, prioridad y estado de atención. Se puede filtrar por nivel y estado. |
| **Criterios de aceptación** | Escenario 1: Lista ordenada<br>Dado que una emergencia tiene zonas clasificadas<br>Cuando abro su lista de zonas<br>Entonces aparecen de mayor a menor prioridad<br>Escenario 2: Filtro por nivel<br>Dado que estoy en la lista de zonas<br>Cuando filtro por nivel "crítico"<br>Entonces solo veo las zonas críticas<br>Escenario 3: Sin zonas<br>Dado que la emergencia no tiene zonas<br>Cuando abro la lista<br>Entonces veo "No hay zonas registradas" |

</details>

</details>

<details>
<summary><strong>EP-05 · Seguimiento del estado de atención de zonas</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Administrador, Funcionario |
| **Como** | Administrador o funcionario |
| **Quiero** | Registrar y consultar el estado de atención de cada zona |
| **Para** | Saber cuáles no han recibido ayuda y evitar entregas repetidas |
| **Descripción** | Estados de atención: sin atender, en atención, atendida parcialmente y atendida completamente. Solo el administrador y el funcionario pueden cambiar el estado. |
| **Criterios de aceptación** | Escenario 1: Estado visible<br>Dado que existe una zona registrada<br>Cuando la consulto<br>Entonces veo su estado de atención<br>Escenario 2: Usuario sin permiso<br>Dado que soy usuario común<br>Cuando intento cambiar el estado de una zona<br>Entonces el sistema no lo permite<br>Escenario 3: Zona olvidada<br>Dado que una zona lleva más de 24 horas "sin atender"<br>Cuando el sistema lo detecta<br>Entonces genera una alerta para los responsables |


<details>
<summary><strong>HU-017 · Actualizar el estado de atención de una zona</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-05 |
| **Actor** | Administrador, Funcionario |
| **Como** | Administrador o funcionario |
| **Quiero** | Marcar el estado de atención de una zona |
| **Para** | Que todos sepan cuánta ayuda ha recibido |
| **Descripción** | El estado se cambia desde el detalle de la zona con las opciones: sin atender, en atención, parcial y completa. |
| **Criterios de aceptación** | Escenario 1: Cambio exitoso<br>Dado que tengo permiso<br>Cuando selecciono un estado y guardo<br>Entonces la zona queda con el nuevo estado<br>Escenario 2: Actualización para otros usuarios<br>Dado que cambié el estado de una zona<br>Cuando otro usuario la consulta<br>Entonces ve el cambio en 5 segundos o menos |

</details>

<details>
<summary><strong>HU-018 · Identificar las zonas sin atender</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-05 |
| **Actor** | Administrador, Funcionario |
| **Como** | Responsable de la emergencia |
| **Quiero** | Filtrar las zonas por estado de atención |
| **Para** | Encontrar rápido las que aún no reciben ayuda |
| **Descripción** | Filtro por estado de atención en la lista de zonas. |
| **Criterios de aceptación** | Escenario 1: Filtrar zonas sin atender<br>Dado que estoy en la lista de zonas<br>Cuando aplico el filtro "Sin atender"<br>Entonces solo veo las zonas en ese estado<br>Escenario 2: Sin resultados<br>Dado que ninguna zona está en el estado elegido<br>Cuando aplico el filtro<br>Entonces veo "No hay zonas en este estado" |

</details>

<details>
<summary><strong>HU-019 · Advertir antes de asignar recursos a una zona ya atendida</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-05 |
| **Actor** | Funcionario |
| **Como** | Funcionario |
| **Quiero** | Que el sistema me avise si asigno recursos a una zona ya atendida |
| **Para** | No duplicar la ayuda mientras otras zonas esperan |
| **Descripción** | La advertencia sugiere zonas sin atender de la misma emergencia. El funcionario puede continuar o cancelar. |
| **Criterios de aceptación** | Escenario 1: Advertencia<br>Dado que una zona está "atendida completamente"<br>Cuando la elijo para asignarle recursos<br>Entonces veo "Esta zona ya fue atendida completamente"<br>Y el sistema me sugiere zonas sin atender<br>Escenario 2: Zona no atendida<br>Dado que la zona está en otro estado<br>Cuando la elijo para asignarle recursos<br>Entonces no aparece ninguna advertencia |

</details>

</details>

<details>
<summary><strong>EP-06 · Mapa de emergencias y zonas afectadas</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario |
| **Quiero** | Ver en un mapa las emergencias y zonas afectadas |
| **Para** | Entender de un vistazo dónde se necesita ayuda |
| **Descripción** | El mapa muestra marcadores por nivel de afectación (bajo, medio, alto, crítico) y es solo de consulta. Al seleccionar una zona se ve su afectación, necesidades y estado de atención. |
| **Criterios de aceptación** | Escenario 1: Ver el mapa<br>Dado que existen zonas con coordenadas<br>Cuando abro el mapa<br>Entonces veo todas las zonas ubicadas<br>Escenario 2: Solo consulta<br>Dado que estoy en el mapa<br>Cuando reviso una zona<br>Entonces no puedo modificar sus datos<br>Escenario 3: Zona sin coordenadas<br>Dado que una zona no tiene coordenadas válidas<br>Cuando abro el mapa<br>Entonces el sistema informa que no puede ubicarla |


<details>
<summary><strong>HU-020 · Ver emergencias y zonas en el mapa</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-06 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario |
| **Quiero** | Abrir un mapa con las emergencias y zonas afectadas |
| **Para** | Ver dónde está el impacto |
| **Descripción** | Mapa con marcadores de emergencias y zonas. |
| **Criterios de aceptación** | Escenario 1: Ver marcadores<br>Dado que existen emergencias y zonas con ubicación<br>Cuando abro el mapa<br>Entonces veo sus marcadores<br>Escenario 2: Tiempo de carga<br>Dado que la plataforma funciona con normalidad<br>Cuando abro el mapa<br>Entonces carga en 3 segundos o menos |

</details>

<details>
<summary><strong>HU-021 · Ver la ficha de una zona desde el mapa</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-06 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario |
| **Quiero** | Seleccionar una zona en el mapa y ver su información |
| **Para** | Entender su situación sin cambiar de pantalla |
| **Descripción** | La ficha muestra nivel de afectación, necesidades y estado de atención. |
| **Criterios de aceptación** | Escenario 1: Ver ficha<br>Dado que estoy en el mapa<br>Cuando selecciono una zona<br>Entonces veo su nivel de afectación, necesidades y estado de atención<br>Escenario 2: Sin necesidades<br>Dado que la zona no tiene necesidades registradas<br>Cuando abro su ficha<br>Entonces veo "Sin necesidades registradas" |

</details>

</details>

<details>
<summary><strong>EP-07 · Caracterización de la población afectada</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Administrador, Funcionario |
| **Como** | Administrador o funcionario |
| **Quiero** | Registrar la población afectada por grupo de edad y vulnerabilidad |
| **Para** | Identificar los casos prioritarios |
| **Descripción** | Grupos de edad: niño (0 a 12), adolescente (13 a 17), adulto (18 a 59) y adulto mayor (60 o más). Condiciones de vulnerabilidad: discapacidad, embarazo, enfermedad, movilidad reducida y dependencia. Los datos personales y médicos se guardan cifrados. |
| **Criterios de aceptación** | Escenario 1: Población asociada a la zona<br>Dado que existe una zona registrada<br>Cuando registro su población<br>Entonces queda asociada a la zona y a su emergencia<br>Escenario 2: Datos sensibles protegidos<br>Dado que soy un usuario sin permiso<br>Cuando intento ver datos personales o médicos<br>Entonces el sistema no me lo permite |


<details>
<summary><strong>HU-024 · Registrar los totales de población de una zona</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-07 |
| **Actor** | Administrador, Funcionario |
| **Como** | Administrador o funcionario |
| **Quiero** | Registrar el total de personas afectadas de una zona |
| **Para** | Conocer la magnitud del impacto |
| **Descripción** | Totales: personas, familias, menores, adultos, adultos mayores, personas con discapacidad, lesionados, fallecidos, desaparecidos, trasladados, en refugios y pendientes por atención. |
| **Criterios de aceptación** | Escenario 1: Registro exitoso<br>Dado que estoy en el formulario de población de una zona<br>Cuando ingreso los totales y guardo<br>Entonces quedan registrados<br>Escenario 2: Valor negativo<br>Dado que ingreso un total negativo<br>Cuando guardo<br>Entonces el sistema no lo acepta |

</details>

<details>
<summary><strong>HU-025 · Clasificar a una persona por grupo de edad</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-07 |
| **Actor** | Administrador, Funcionario |
| **Como** | Funcionario |
| **Quiero** | Que el sistema asigne el grupo de edad de cada persona |
| **Para** | Determinar la atención adecuada |
| **Descripción** | El sistema asigna el grupo según la edad. Si no hay edad, la persona queda "Pendiente de clasificación". |
| **Criterios de aceptación** | Escenario 1: Clasificación automática<br>Dado que registro una persona de 65 años<br>Cuando guardo<br>Entonces queda en el grupo "Adulto mayor"<br>Escenario 2: Sin edad<br>Dado que registro una persona sin edad<br>Cuando guardo<br>Entonces queda "Pendiente de clasificación" |

</details>

<details>
<summary><strong>HU-027 · Consultar la población vulnerable de una zona</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-07 |
| **Actor** | Administrador, Funcionario |
| **Como** | Responsable de la emergencia |
| **Quiero** | Ver las personas vulnerables de una zona |
| **Para** | Atender primero los casos prioritarios |
| **Descripción** | Lista filtrable por zona, grupo de edad y condición de vulnerabilidad. |
| **Criterios de aceptación** | Escenario 1: Filtro por condición<br>Dado que la zona tiene personas vulnerables<br>Cuando filtro por una condición<br>Entonces veo solo las personas con esa condición<br>Escenario 2: Sin permiso<br>Dado que soy un usuario sin permiso<br>Cuando intento ver la lista<br>Entonces el sistema no me lo permite |

</details>

</details>

<details>
<summary><strong>EP-08 · Registro y seguimiento de necesidades prioritarias</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Administrador, Funcionario |
| **Como** | Funcionario |
| **Quiero** | Registrar las necesidades urgentes con su prioridad y avance |
| **Para** | Que la distribución responda a lo que realmente falta |
| **Descripción** | Tipos: alimentos, agua, alojamiento, atención médica, medicamentos, ropa y aseo. Prioridades: baja, media, alta y crítica. Estados: pendiente, en proceso y cubierta. |
| **Criterios de aceptación** | Escenario 1: Registro de necesidad<br>Dado que una zona, familia o persona está identificada<br>Cuando registro una necesidad<br>Entonces queda en estado "pendiente"<br>Escenario 2: Avance de la necesidad<br>Dado que una necesidad recibe recursos<br>Cuando se actualiza la cantidad recibida<br>Entonces su avance y estado se actualizan |


<details>
<summary><strong>HU-028 · Registrar una necesidad prioritaria</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-08 |
| **Actor** | Funcionario |
| **Como** | Funcionario |
| **Quiero** | Registrar una necesidad con su tipo, cantidad y prioridad |
| **Para** | Que quede visible al planear la distribución |
| **Descripción** | Campos obligatorios: emergencia, destinatario, tipo, descripción, cantidad requerida (mínimo 1) y prioridad. |
| **Criterios de aceptación** | Escenario 1: Registro exitoso<br>Dado que estoy en el formulario de necesidades<br>Cuando ingreso datos válidos y guardo<br>Entonces la necesidad queda en estado "pendiente"<br>Escenario 2: Cantidad inválida<br>Dado que ingreso una cantidad menor que 1<br>Cuando guardo<br>Entonces el sistema no la acepta<br>Escenario 3: Necesidad repetida<br>Dado que la necesidad ya está registrada<br>Cuando intento registrarla otra vez<br>Entonces el sistema me ofrece actualizarla |

</details>

<details>
<summary><strong>HU-029 · Actualizar el avance de una necesidad</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-08 |
| **Actor** | Funcionario |
| **Como** | Funcionario |
| **Quiero** | Actualizar la cantidad recibida de una necesidad |
| **Para** | Saber cuánto falta por cubrir |
| **Descripción** | El estado cambia solo: "en proceso" si se recibió una parte y "cubierta" si se completó. |
| **Criterios de aceptación** | Escenario 1: Avance parcial<br>Dado que una necesidad requiere 100 unidades<br>Cuando registro 40 recibidas<br>Entonces el estado cambia a "en proceso"<br>Escenario 2: Necesidad cubierta<br>Dado que una necesidad requiere 100 unidades<br>Cuando registro 100 recibidas<br>Entonces el estado cambia a "cubierta" |

</details>

<details>
<summary><strong>HU-030 · Consultar las necesidades por prioridad y estado</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-08 |
| **Actor** | Funcionario, Administrador |
| **Como** | Responsable de la distribución |
| **Quiero** | Filtrar las necesidades por emergencia, zona, tipo, prioridad y estado |
| **Para** | Decidir qué cubrir primero |
| **Descripción** | Lista de necesidades ordenada por prioridad, con filtros. |
| **Criterios de aceptación** | Escenario 1: Filtro por prioridad<br>Dado que estoy en la lista de necesidades<br>Cuando filtro por prioridad "crítica"<br>Entonces solo veo necesidades críticas<br>Escenario 2: Sin resultados<br>Dado que ninguna necesidad cumple el filtro<br>Cuando lo aplico<br>Entonces veo "No hay necesidades" |

</details>

</details>

<details>
<summary><strong>EP-09 · Inventario de recursos materiales y centros de acopio</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Administrador, Funcionario |
| **Como** | Administrador o funcionario |
| **Quiero** | Registrar y consultar recursos y centros de acopio |
| **Para** | Saber qué hay disponible y dónde |
| **Descripción** | Datos del recurso: tipo, cantidad, ubicación, estado y entidad responsable. Datos del centro de acopio: nombre, ubicación, contacto, horario, tipos de donación y estado (activo o inactivo). |
| **Criterios de aceptación** | Escenario 1: Recurso en inventario<br>Dado que registro un recurso válido<br>Cuando lo guardo<br>Entonces aparece en el inventario como disponible<br>Escenario 2: Consulta con filtros<br>Dado que existen recursos registrados<br>Cuando filtro por tipo, ubicación o estado<br>Entonces veo solo los que cumplen los filtros<br>Escenario 3: Centro inactivo<br>Dado que un centro de acopio está inactivo<br>Cuando registro un recurso<br>Entonces ese centro no aparece como ubicación |


<details>
<summary><strong>HU-031 · Registrar un recurso material</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-09 |
| **Actor** | Funcionario |
| **Como** | Funcionario |
| **Quiero** | Registrar un recurso con su cantidad, ubicación, estado y entidad responsable |
| **Para** | Que forme parte del inventario |
| **Descripción** | Tipos: alimentos, agua, medicamentos, ropa y otros. |
| **Criterios de aceptación** | Escenario 1: Registro exitoso<br>Dado que estoy en el formulario de recursos<br>Cuando ingreso datos válidos y guardo<br>Entonces el recurso queda registrado<br>Escenario 2: Cantidad negativa<br>Dado que ingreso una cantidad negativa<br>Cuando guardo<br>Entonces el sistema no la acepta |

</details>

<details>
<summary><strong>HU-032 · Actualizar la cantidad de un recurso</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-09 |
| **Actor** | Funcionario |
| **Como** | Funcionario |
| **Quiero** | Sumar o ajustar la cantidad de un recurso existente |
| **Para** | No crear registros duplicados |
| **Descripción** | Si el recurso ya existe, el sistema suma la cantidad en lugar de crear otro registro. |
| **Criterios de aceptación** | Escenario 1: Recurso existente<br>Dado que un recurso ya está registrado<br>Cuando lo registro de nuevo<br>Entonces el sistema suma la cantidad al existente<br>Escenario 2: Ajuste no permitido<br>Dado que parte del recurso ya está asignada<br>Cuando intento dejar una cantidad menor a la asignada<br>Entonces el sistema no lo permite |

</details>

<details>
<summary><strong>HU-033 · Consultar el inventario de recursos</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-09 |
| **Actor** | Administrador, Funcionario |
| **Como** | Usuario autorizado |
| **Quiero** | Filtrar los recursos por tipo, ubicación, entidad, estado y emergencia |
| **Para** | Saber con qué se cuenta |
| **Descripción** | Consulta de solo lectura con filtros. |
| **Criterios de aceptación** | Escenario 1: Consulta con resultados<br>Dado que existen recursos registrados<br>Cuando aplico filtros<br>Entonces veo los recursos que cumplen<br>Escenario 2: Sin resultados<br>Dado que ningún recurso cumple los filtros<br>Cuando busco<br>Entonces veo "No se encontraron recursos" |

</details>

<details>
<summary><strong>HU-034 · Registrar un centro de acopio</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-09 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Registrar los centros de acopio con su ubicación, contacto y horario |
| **Para** | Saber dónde se reciben los insumos |
| **Descripción** | Campos obligatorios: nombre, departamento, municipio, dirección y tipos de donación. |
| **Criterios de aceptación** | Escenario 1: Registro exitoso<br>Dado que ingreso los datos obligatorios<br>Cuando guardo<br>Entonces el centro queda registrado como activo<br>Escenario 2: Desactivar centro<br>Dado que cambio un centro a "inactivo"<br>Cuando guardo<br>Entonces deja de aparecer como opción para nuevos recursos |

</details>

<details>
<summary><strong>HU-035 · Consultar los centros de acopio activos</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-09 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario |
| **Quiero** | Ver los centros de acopio activos y qué reciben |
| **Para** | Llevar mi aporte al lugar correcto |
| **Descripción** | Lista de centros activos con ubicación, horario, contacto y tipos de donación. |
| **Criterios de aceptación** | Escenario 1: Ver centros activos<br>Dado que existen centros activos<br>Cuando abro la lista<br>Entonces veo su ubicación, horario y tipos de donación<br>Escenario 2: Centro inactivo<br>Dado que un centro está inactivo<br>Cuando abro la lista<br>Entonces no aparece |

</details>

</details>

<details>
<summary><strong>EP-10 · Asignación y distribución de recursos</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Funcionario, Administrador |
| **Como** | Funcionario |
| **Quiero** | Asignar, entregar y devolver recursos según la prioridad de las zonas |
| **Para** | Repartir la ayuda rápido y sin duplicarla |
| **Descripción** | No se puede asignar más de lo disponible. La disponibilidad se actualiza sola con cada movimiento. Las asignaciones se procesan en 5 segundos o menos. |
| **Criterios de aceptación** | Escenario 1: Asignación válida<br>Dado que hay cantidad disponible de un recurso<br>Cuando la asigno a una zona<br>Entonces la asignación se registra<br>Y la disponibilidad se descuenta<br>Escenario 2: Cantidad mayor a la disponible<br>Dado que intento asignar más de lo disponible<br>Cuando confirmo<br>Entonces el sistema rechaza la asignación<br>Escenario 3: Notificación<br>Dado que se confirma una asignación o entrega<br>Cuando se guarda<br>Entonces los involucrados reciben una notificación |


<details>
<summary><strong>HU-036 · Asignar recursos</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-10 |
| **Actor** | Funcionario, Administrador |
| **Como** | Funcionario |
| **Quiero** | Asignar una cantidad de un recurso a una zona o necesidad |
| **Para** | Comprometer la ayuda con quien la necesita |
| **Descripción** | Se elige la emergencia, la zona o necesidad, el recurso y la cantidad. |
| **Criterios de aceptación** | Escenario 1: Asignación exitosa<br>Dado que el recurso tiene 1.000 unidades disponibles<br>Cuando asigno 500<br>Entonces la asignación se registra<br>Y quedan 500 disponibles<br>Escenario 2: Cantidad excedida<br>Dado que el recurso tiene 1.000 unidades disponibles<br>Cuando intento asignar 1.001<br>Entonces el sistema muestra "La cantidad excede la disponibilidad" |

</details>

<details>
<summary><strong>HU-039 · Actualizar la disponibilidad automáticamente</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-10 |
| **Actor** | Sistema |
| **Como** | Funcionario |
| **Quiero** | Que la disponibilidad se actualice sola con cada movimiento |
| **Para** | No asignar lo que ya no existe |
| **Descripción** | Movimientos: reserva, asignación, entrega y devolución. Si la disponibilidad llega a 0, el recurso queda "agotado". |
| **Criterios de aceptación** | Escenario 1: Descuento por asignación<br>Dado que un recurso tiene 300 disponibles<br>Cuando se asignan 100<br>Entonces quedan 200 disponibles<br>Escenario 2: Recurso agotado<br>Dado que la disponibilidad llega a 0<br>Cuando se guarda el movimiento<br>Entonces el recurso queda "agotado"<br>Escenario 3: Devolución<br>Dado que se devuelven 50 unidades<br>Cuando se registra la devolución<br>Entonces la disponibilidad aumenta en 50 |

</details>

<details>
<summary><strong>HU-040 · Ver las zonas priorizadas para decidir la asignación</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-10 |
| **Actor** | Funcionario |
| **Como** | Funcionario |
| **Quiero** | Ver las zonas por prioridad con sus necesidades y los recursos disponibles |
| **Para** | Decidir la asignación en menos tiempo |
| **Descripción** | Vista de apoyo. No asigna automáticamente. |
| **Criterios de aceptación** | Escenario 1: Zonas priorizadas<br>Dado que abro la vista de una emergencia<br>Cuando se carga<br>Entonces veo las zonas por prioridad con sus necesidades pendientes<br>Escenario 2: Recursos para una necesidad<br>Dado que selecciono una necesidad<br>Cuando se actualiza la vista<br>Entonces veo los recursos disponibles de ese tipo |

</details>

</details>

<details>
<summary><strong>EP-11 · Donaciones ciudadanas</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Usuario Común |
| **Como** | Usuario común |
| **Quiero** | Donar a una emergencia |
| **Para** | Que mi aporte llegue a quien lo necesita |
| **Descripción** | El usuario elige la emergencia, el tipo de donación, el valor y el método de pago (PSE, tarjeta o transferencia). Estados de la donación: pendiente, confirmada o rechazada. |
| **Criterios de aceptación** | Escenario 1: Donación confirmada<br>Dado que el pago fue aprobado<br>Cuando la pasarela responde<br>Entonces la donación queda "confirmada"<br>Y suma a los fondos de la emergencia<br>Escenario 2: Pago rechazado<br>Dado que el pago fue rechazado<br>Cuando la pasarela responde<br>Entonces la donación queda "rechazada"<br>Y no suma a los fondos |


<details>
<summary><strong>HU-041 · Donar dinero a una emergencia</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-11 |
| **Actor** | Usuario Común |
| **Como** | Usuario común |
| **Quiero** | Elegir una emergencia, un valor y un método de pago |
| **Para** | Apoyar directamente esa emergencia |
| **Descripción** | Solo se puede donar a emergencias que no estén finalizadas. El valor debe ser mayor a $0. |
| **Criterios de aceptación** | Escenario 1: Donación exitosa<br>Dado que elegí una emergencia, un valor y un método de pago<br>Cuando presiono "Donar ahora" y el pago se aprueba<br>Entonces veo la confirmación de mi donación<br>Escenario 2: Valor inválido<br>Dado que ingreso un valor de $0 o negativo<br>Cuando presiono "Donar ahora"<br>Entonces el sistema no lo acepta<br>Escenario 3: Emergencia finalizada<br>Dado que una emergencia está finalizada<br>Cuando abro "Realizar donación"<br>Entonces esa emergencia no aparece |

</details>

<details>
<summary><strong>HU-043 · Consultar mis donaciones</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-11 |
| **Actor** | Usuario Común |
| **Como** | Donante |
| **Quiero** | Ver mis donaciones y su estado |
| **Para** | Saber si se confirmaron |
| **Descripción** | Historial con emergencia, valor, fecha y estado. |
| **Criterios de aceptación** | Escenario 1: Ver historial<br>Dado que he realizado donaciones<br>Cuando abro "Mis donaciones"<br>Entonces veo emergencia, valor, fecha y estado de cada una<br>Escenario 2: Sin donaciones<br>Dado que no he donado<br>Cuando abro "Mis donaciones"<br>Entonces veo "Aún no has realizado donaciones" |

</details>

<details>
<summary><strong>HU-044 · Confirmar o rechazar una donación según el pago</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-11 |
| **Actor** | Sistema |
| **Como** | Donante |
| **Quiero** | Que mi donación se confirme o rechace según el pago |
| **Para** | Tener tranquilidad sobre mi aporte |
| **Descripción** | El estado depende de la respuesta de la pasarela de pagos. |
| **Criterios de aceptación** | Escenario 1: Pago en proceso<br>Dado que inicié una donación<br>Cuando aún no hay respuesta del pago<br>Entonces la donación queda "pendiente"<br>Escenario 2: Pago aprobado<br>Dado que el pago fue aprobado<br>Cuando llega la respuesta<br>Entonces la donación queda "confirmada"<br>Y recibo un correo de confirmación |

</details>

</details>

<details>
<summary><strong>EP-12 · Gestión de fondos por emergencia</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Administrador, Funcionario financiero |
| **Como** | Administrador o funcionario financiero |
| **Quiero** | Registrar y consultar los fondos de cada emergencia |
| **Para** | Controlar el presupuesto y conocer el saldo |
| **Descripción** | Datos del movimiento: monto, origen, entidad responsable, concepto, valor comprometido y valor utilizado. Saldo = ingresos − comprometido − utilizado. Solo accede el personal con permiso financiero. |
| **Criterios de aceptación** | Escenario 1: Cálculo del saldo<br>Dado que una emergencia tiene movimientos<br>Cuando consulto sus fondos<br>Entonces el saldo se calcula automáticamente<br>Escenario 2: Gasto mayor al saldo<br>Dado que un gasto supera el saldo disponible<br>Cuando lo registro<br>Entonces el sistema lo rechaza por presupuesto insuficiente<br>Escenario 3: Sin permiso financiero<br>Dado que no tengo permiso financiero<br>Cuando intento ver los fondos<br>Entonces el sistema no me lo permite |


<details>
<summary><strong>HU-047 · Consultar el saldo y los movimientos de una emergencia</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-12 |
| **Actor** | Administrador, Funcionario financiero |
| **Como** | Administrador o funcionario financiero |
| **Quiero** | Ver el saldo y los movimientos de una emergencia |
| **Para** | Decidir en qué usar los recursos |
| **Descripción** | Se muestran ingresos, comprometido, utilizado, saldo y la lista de movimientos. |
| **Criterios de aceptación** | Escenario 1: Consulta de fondos<br>Dado que la emergencia tiene movimientos<br>Cuando consulto sus fondos<br>Entonces veo el saldo y cada movimiento<br>Escenario 2: Sin movimientos<br>Dado que la emergencia no tiene movimientos<br>Cuando consulto sus fondos<br>Entonces el saldo es $0 |

</details>

<details>
<summary><strong>HU-048 · Sumar las donaciones confirmadas a los fondos</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-12 |
| **Actor** | Sistema |
| **Como** | Administrador o funcionario financiero |
| **Quiero** | Que las donaciones confirmadas entren solas a los fondos |
| **Para** | Tener el saldo real sin registrarlas a mano |
| **Descripción** | Al confirmarse una donación se crea un ingreso con origen "Donación". |
| **Criterios de aceptación** | Escenario 1: Donación confirmada<br>Dado que una donación de $150.000 se confirma<br>Cuando el sistema la procesa<br>Entonces el saldo de la emergencia aumenta en $150.000<br>Escenario 2: Donación no confirmada<br>Dado que una donación está pendiente o rechazada<br>Cuando consulto los fondos<br>Entonces no suma al saldo |

</details>

</details>

<details>
<summary><strong>EP-13 · Alertas y notificaciones</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Sistema |
| **Como** | Responsable de la gestión de emergencias |
| **Quiero** | Recibir alertas y notificaciones de lo que me concierne |
| **Para** | Actuar a tiempo |
| **Descripción** | Alertas: nueva emergencia, zona sin atender por más de 24 horas, recursos insuficientes y caso crítico. Notificaciones: cambios de estado de solicitudes, asignaciones, entregas y emergencias. |
| **Criterios de aceptación** | Escenario 1: Generar alerta<br>Dado que se presenta una situación de alerta<br>Cuando el sistema la detecta<br>Entonces envía la alerta a los responsables<br>Escenario 2: Usuario desconectado<br>Dado que el destinatario no está conectado<br>Cuando se genera la alerta<br>Entonces la ve en su próxima sesión<br>Escenario 3: Tiempo de entrega<br>Dado que el destinatario está conectado<br>Cuando se genera la alerta<br>Entonces la recibe en 5 segundos o menos |


<details>
<summary><strong>HU-049 · Recibir una alerta de nueva emergencia</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-13 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario |
| **Quiero** | Recibir una alerta cuando se registra una nueva emergencia |
| **Para** | Estar al tanto desde el inicio |
| **Descripción** | La alerta incluye título, tipo, nivel y ubicación de la emergencia. |
| **Criterios de aceptación** | Escenario 1: Alerta de nueva emergencia<br>Dado que se registra una emergencia<br>Cuando se guarda<br>Entonces los usuarios reciben una alerta con su título, tipo, nivel y ubicación |

</details>

<details>
<summary><strong>HU-050 · Recibir una alerta de zona sin atender</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-13 |
| **Actor** | Funcionario |
| **Como** | Funcionario |
| **Quiero** | Recibir una alerta cuando una zona sigue sin atender |
| **Para** | Que ninguna zona quede olvidada |
| **Descripción** | La alerta se genera cuando una zona lleva más de 24 horas "sin atender". |
| **Criterios de aceptación** | Escenario 1: Zona sin atender por más de 24 horas<br>Dado que una zona lleva más de 24 horas "sin atender"<br>Cuando el sistema lo detecta<br>Entonces los responsables reciben una alerta<br>Escenario 2: Zona atendida<br>Dado que la zona pasa a "en atención"<br>Cuando cambia su estado<br>Entonces no se generan más alertas para ella |

</details>

<details>
<summary><strong>HU-051 · Recibir una alerta de recursos insuficientes o caso crítico</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-13 |
| **Actor** | Funcionario |
| **Como** | Funcionario |
| **Quiero** | Recibir una alerta cuando faltan recursos o aparece un caso crítico |
| **Para** | Intervenir a tiempo |
| **Descripción** | Recursos insuficientes: lo disponible no alcanza para las necesidades pendientes. Caso crítico: se registra una necesidad o zona crítica. |
| **Criterios de aceptación** | Escenario 1: Recursos insuficientes<br>Dado que lo disponible no alcanza para las necesidades<br>Cuando el sistema lo detecta<br>Entonces genera una alerta de recursos insuficientes<br>Escenario 2: Caso crítico<br>Dado que se registra una necesidad con prioridad "crítica"<br>Cuando se guarda<br>Entonces se genera una alerta de caso crítico |

</details>

<details>
<summary><strong>HU-052 · Recibir una notificación de cambio de estado</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-13 |
| **Actor** | Funcionario, Administrador |
| **Como** | Funcionario o administrador |
| **Quiero** | Ser notificado cuando cambia el estado de una asignación, entrega o emergencia |
| **Para** | Estar al tanto de los avances |
| **Descripción** | Se notifica a los usuarios relacionados con el elemento que cambió. |
| **Criterios de aceptación** | Escenario 1: Notificación de cambio<br>Dado que cambia el estado de una asignación<br>Cuando se guarda el cambio<br>Entonces los usuarios involucrados reciben una notificación |

</details>

<details>
<summary><strong>HU-053 · Consultar mis alertas y notificaciones</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-13 |
| **Actor** | Usuarios (Común, Funcionario, Administrador) |
| **Como** | Usuario |
| **Quiero** | Ver en un solo lugar mis alertas y notificaciones |
| **Para** | No perder ningún aviso |
| **Descripción** | Bandeja con avisos leídos y pendientes, del más reciente al más antiguo. |
| **Criterios de aceptación** | Escenario 1: Ver bandeja<br>Dado que tengo alertas y notificaciones<br>Cuando abro la bandeja<br>Entonces las veo de la más reciente a la más antigua<br>Escenario 2: Marcar como leída<br>Dado que abro un aviso<br>Cuando lo leo<br>Entonces queda marcado como leído |

</details>

</details>

<details>
<summary><strong>EP-14 · Reportes en PDF</strong></summary>

| Campo | Información |
| --- | --- |
| **Actor** | Funcionario, Administrador |
| **Como** | Funcionario o administrador |
| **Quiero** | Generar y descargar reportes en PDF |
| **Para** | Compartir la gestión de la emergencia con otras entidades |
| **Descripción** | Contenido: emergencias, zonas, personas afectadas, recursos, ayudas entregadas y donaciones. El PDF se genera en 10 segundos o menos. |
| **Criterios de aceptación** | Escenario 1: Generar reporte<br>Dado que elegí el contenido y los filtros<br>Cuando genero el reporte<br>Entonces se descarga el PDF en 10 segundos o menos<br>Escenario 2: Sin datos<br>Dado que los filtros no tienen datos<br>Cuando genero el reporte<br>Entonces veo "No hay información disponible"<br>Escenario 3: Sin permiso<br>Dado que soy usuario común<br>Cuando intento generar un reporte<br>Entonces el sistema no me lo permite |


<details>
<summary><strong>HU-054 · Elegir el contenido y los filtros de un reporte</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-14 |
| **Actor** | Funcionario, Administrador |
| **Como** | Funcionario o administrador |
| **Quiero** | Elegir qué información incluir en el reporte |
| **Para** | Obtener solo lo que necesito compartir |
| **Descripción** | Se puede elegir una o varias categorías y un rango de fechas. |
| **Criterios de aceptación** | Escenario 1: Seleccionar contenido<br>Dado que abro el generador de reportes<br>Cuando selecciono una o varias categorías<br>Entonces puedo generar la vista previa<br>Escenario 2: Sin categorías<br>Dado que no selecciono ninguna categoría<br>Cuando intento generar el reporte<br>Entonces el sistema me pide elegir al menos una |

</details>

<details>
<summary><strong>HU-055 · Generar y descargar el reporte en PDF</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-14 |
| **Actor** | Funcionario, Administrador |
| **Como** | Funcionario o administrador |
| **Quiero** | Descargar el reporte en PDF |
| **Para** | Compartirlo con otras entidades |
| **Descripción** | El PDF incluye la fecha de generación y los filtros aplicados. |
| **Criterios de aceptación** | Escenario 1: Descarga exitosa<br>Dado que elegí contenido con datos<br>Cuando presiono "Descargar PDF"<br>Entonces se descarga el reporte con esa información<br>Escenario 2: Cifras correctas<br>Dado que se generó el PDF<br>Cuando lo reviso<br>Entonces sus cifras coinciden con las del sistema |

</details>

<details>
<summary><strong>HU-056 · Generar el informe de una emergencia</strong></summary>


| Campo | Información |
| --- | --- |
| **Épica** | EP-14 |
| **Actor** | Administrador |
| **Como** | Administrador |
| **Quiero** | Generar un informe completo de una emergencia |
| **Para** | Documentar su gestión |
| **Descripción** | El informe incluye zonas, población, necesidades, recursos, ayudas entregadas y donaciones. Se genera también al cerrar la emergencia. |
| **Criterios de aceptación** | Escenario 1: Generar informe<br>Dado que selecciono una emergencia<br>Cuando genero su informe<br>Entonces se descarga un PDF con toda su información<br>Escenario 2: Sección sin datos<br>Dado que la emergencia no tiene datos en una sección<br>Cuando genero el informe<br>Entonces esa sección indica "No hay información registrada" |

</details>

</details>

## Tecnologías y versiones

### Frontend

| Tecnología | Versión / Uso |
| ---------- | ------------- |
| React | 18.0 |
| TypeScript | Tipado estático |
| Vite | 6.0 |
| React Router | 6.0 |
| CSS propio | Hojas de estilo con variables CSS |
| Chart.js | Gráficas del dashboard |
| Lucide | Iconografía |
| Inter | Tipografía |

### Mapa

| Tecnología | Uso |
| ---------- | --- |
| Leaflet | Librería de mapas interactivos |
| React-Leaflet | Integración de Leaflet con React |
| react-leaflet-cluster | Agrupación de marcadores |
| OpenStreetMap | Capa base de mapas |
| Nominatim | Geocodificación de direcciones |

### Backend

| Tecnología | Versión / Uso |
| ---------- | ------------- |
| Node.js | 20.0 o superior |
| Express | 4.0 |
| TypeScript | Modo estricto |
| express-session | Manejo de sesiones |
| connect-mongo | Almacenamiento de sesiones en MongoDB |
| Helmet | Cabeceras HTTP de seguridad |
| CORS | Control de orígenes permitidos |
| express-rate-limit | Limitación de peticiones |
| Multer | Carga de archivos |
| PDFKit | Generación de reportes en PDF |
| Nodemailer | Envío de correos electrónicos |
| bcrypt | Cifrado de contraseñas |

### Base de datos

| Tecnología | Versión |
| ---------- | ------- |
| MongoDB | Base de datos NoSQL orientada a documentos |
| Mongoose | 8.0 |

## Arquitectura

El sistema está construido con una **arquitectura por capas**, orientada a garantizar bajo acoplamiento y alta cohesión, y aplicando los **principios SOLID**.

| Capa | Responsabilidad |
| ---- | --------------- |
| Presentación | Punto de entrada al sistema y contacto con el usuario (interfaz en React y controladores HTTP). |
| Aplicación | Define las acciones del sistema, verifica permisos según el rol y emite eventos y notificaciones. |
| Dominio | Contiene las reglas de negocio y validaciones (por ejemplo, magnitudes, grupos de edad y cálculo de saldos). |
| Infraestructura | Implementación técnica: acceso a datos con Mongoose/MongoDB, cifrado, hashing de contraseñas y gestión de sesiones. |

## Diagrama de Arquitectura

```mermaid
flowchart TB
    subgraph FE["Frontend"]
        direction TB
        UI["Interfaz de Usuario"] --> COMP["Componentes"]
        COMP --> SAPI["Servicios API"]
    end

    subgraph BE["Backend"]
        direction TB

        subgraph PRES["Presentación"]
            direction TB
            RUTAS["Rutas API"] --> MID["Middlewares"]
            RUTAS --> CTRL["Controladores"]
        end

        subgraph APP["Aplicación"]
            direction TB
            SAPP["Servicios de Aplicación"] --> CU["Casos de Uso"]
        end

        subgraph DOM["Dominio"]
            direction LR
            REG["Reglas de Negocio"]
            EST["Estrategias"]
            ESTA["Estados"]
            CONT["Contratos"]
            ENT["Entidades"]
        end

        subgraph INF["Infraestructura"]
            direction LR
            SEG["Seguridad"]
            NOT["Notificaciones"]
            REPO["Repositorios"] --> MAP["Mapeadores"]
        end
    end

    DB[("MongoDB")]

    SAPI --> RUTAS
    CTRL --> SAPP
    CU --> REG
    CU --> EST
    CU --> ESTA
    CU --> CONT
    CU --> ENT
    CONT --> REPO
    REPO --> DB

    classDef nodo fill:#f2f2f2,stroke:#333,stroke-width:1px,color:#111
    classDef base fill:#ffffff,stroke:#333,stroke-width:1px,color:#111
    class UI,COMP,SAPI,RUTAS,MID,CTRL,SAPP,CU,REG,EST,ESTA,CONT,ENT,SEG,NOT,REPO,MAP nodo
    class DB base
```

## Diagrama de Secuencias

```mermaid
sequenceDiagram
    participant N as Navegador (React)
    participant M as Express (middlewares)
    participant S as Servicios (casos de uso)
    participant D as MongoDB

    Note over N,D: 1 · Inicio de sesión
    N->>M: POST /auth/inicio-sesion
    M->>S: iniciar_sesion()
    S->>D: buscar usuario
    D-->>S: hash y rol
    M-->>N: cookie sgricn.sid + token CSRF

    Note over N,D: 2 · Operación protegida: PATCH de una emergencia
    N->>M: PATCH /emergencias/:id
    M->>D: releer usuario (rol vigente)
    D-->>M: usuario vigente
    M->>S: actualizar(id, cuerpo)
    S->>D: actualizar_si()
    D-->>S: retornar exito
    S-->>N: emergencia actualizada
```

## Patrones de diseño

### Service Layer

Concentra la lógica de negocio en una capa de servicios que es consumida por los controladores. De esta forma los controladores se limitan a recibir la petición y devolver la respuesta, mientras que las reglas, validaciones y el acceso a los repositorios se gestionan desde los servicios.

### Strategy

Cada tipo de emergencia (terremoto, inundación, entre otros) requiere validaciones y cálculos de gravedad distintos. Cada tipo se implementa como una estrategia independiente, lo que permite agregar nuevos tipos sin modificar los controladores ni los servicios existentes, en cumplimiento del principio Abierto/Cerrado.

### State

Controla que las emergencias avancen únicamente por transiciones válidas, sin saltos indebidos ni ediciones manuales directas del campo estado:

```mermaid
stateDiagram-v2
    direction LR
    [*] --> activa
    activa --> en_atencion
    en_atencion --> controlada
    controlada --> finalizada
    finalizada --> [*]
```

## Estructura de carpetas

```
SGRICN/
├── src/                    # Backend (Node.js + Express + TypeScript)
│   ├── controllers/        # Capa de presentación: manejo de peticiones HTTP
│   ├── routes/             # Definición de rutas de la API (/api)
│   ├── services/           # Capa de aplicación: lógica de negocio (Service Layer)
│   ├── domain/             # Reglas de negocio, estrategias y estados
│   │   ├── strategies/     # Patrón Strategy por tipo de emergencia
│   │   └── states/         # Patrón State del ciclo de vida de la emergencia
│   ├── models/             # Esquemas de Mongoose
│   ├── middlewares/        # Autenticación, roles, seguridad y manejo de errores
│   ├── config/             # Configuración de base de datos, sesiones y correo
│   └── server.ts           # Punto de entrada del backend
├── frontend/               # Frontend (React + TypeScript + Vite)
│   ├── src/
│   │   ├── components/     # Componentes reutilizables
│   │   ├── pages/          # Vistas de cada módulo
│   │   ├── services/       # Consumo de la API
│   │   ├── styles/         # CSS propio con variables
│   │   └── main.tsx        # Punto de entrada del frontend
│   ├── package.json
│   └── vite.config.ts
├── package.json
├── tsconfig.json
└── README.md
```

## Requisitos previos

- Node.js 20 o superior
- npm
- MongoDB (instancia local o MongoDB Atlas)

## Instalación y ejecución

1. Instalar las dependencias e iniciar el backend desde la raíz del proyecto:

```bash
npm install
npm run dev
```

2. En otra terminal, instalar las dependencias e iniciar el frontend:

```bash
cd frontend
npm install
npm run dev
```

3. Abrir en el navegador:

```text
http://localhost:5173
```

Vite redirige las peticiones a `/api` hacia el backend, que se ejecuta en el puerto `5000`.

Al iniciar, el backend siembra en MongoDB los catálogos, la configuración del sistema y los artículos de ayuda **sólo si están vacíos**, y los carga desde la base. Después se administran desde *Administración › Catálogos y contenido* (rol administrador). Para preparar una base nueva sin arrancar la API: `cd backend && npm run sembrar-datos`.

## Recursos útiles

- [Documentación de React](https://react.dev/)
- [Documentación de Vite](https://vite.dev/)
- [Documentación de TypeScript](https://www.typescriptlang.org/docs/)
- [React Router](https://reactrouter.com/)
- [Chart.js](https://www.chartjs.org/docs/)
- [Lucide Icons](https://lucide.dev/)
- [Leaflet](https://leafletjs.com/)
- [React-Leaflet](https://react-leaflet.js.org/)
- [Nominatim](https://nominatim.org/release-docs/latest/)
- [Express](https://expressjs.com/)
- [Mongoose](https://mongoosejs.com/docs/)
- [MongoDB](https://www.mongodb.com/docs/)
- [Helmet](https://helmetjs.github.io/)
- [PDFKit](https://pdfkit.org/)
- [Nodemailer](https://nodemailer.com/)
- [Refactoring Guru - Patrones de diseño](https://refactoring.guru/es/design-patterns)

## Autores

| Nombre |
| ------ |
| Mateo Monsalve Pino |
| Nataly Iriarte Castillo |
| Jesber Nair Quinto Córdoba |
| Juan Andrés García Sepúlveda |
| María Geraldine Tequia Rivera |

Proyecto desarrollado para la asignatura Construcción de Software, Politécnico Colombiano Jaime Isaza Cadavid, 2026-2.

Proyecto realizado por estudiantes para fines educativos.



