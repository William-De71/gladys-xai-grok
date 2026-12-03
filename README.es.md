# Gladys xAI Grok

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-xai-grok?sort=semver)](https://github.com/William-De71/gladys-xai-grok/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-xai-grok/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-xai-grok/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![xAI Grok para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) que hace funcionar el asistente de Gladys con los **modelos Grok de xAI**, a través de la API oficial de xAI (Responses API) y su propia clave de API. Una vez elegida en Ajustes → Inteligencia artificial, Grok responde al chat, controla sus dispositivos, crea escenas, responde a la acción de escena «preguntar a la IA» y redacta el resumen semanal — sin cuenta de Gladys Plus: usted paga a xAI directamente, por uso. Una acción de escena añade aquello por lo que Grok es conocido: respuestas sacadas de una **búsqueda en directo en la web o en X**.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

No afiliada a xAI. **Todavía no probada con una clave real de xAI**: las solicitudes siguen la referencia oficial de la API de xAI, y las pruebas se ejecutan contra una API falsa. Sus comentarios son bienvenidos.

## Funciones

- **Proveedor de IA** (`type: "ai"`, Gladys 5.3+): cada solicitud de IA de Gladys va a Grok — el chat con sus llamadas a herramientas, el enrutador de intención, la acción de escena «preguntar a la IA», el resumen semanal.
- **Dos modelos**: un modelo de chat (Grok 4.7 por defecto) y un modelo de enrutador rápido (Grok 4.3 sin razonamiento por defecto), o cualquier otro identificador de modelo Grok.
- **Nivel de razonamiento** del modelo del chat (ninguno, bajo, medio, alto), adaptado a lo que acepta cada modelo.
- **Razonamiento conservado** entre las llamadas a herramientas de un turno: los elementos de razonamiento cifrados se devuelven, como aconseja xAI.
- **Acción de escena «preguntar con búsqueda web o en X»**: una respuesta corta en texto plano y sus fuentes, de la web, de las publicaciones de X o de ambas, limitadas si hace falta a ciertos sitios o cuentas de X.
- **Disparadores de escena**: el asistente falla (clave rechazada, créditos o límite de gasto, límite de solicitudes, modelo no disponible, API inaccesible) y vuelve a responder — una vez por fallo.
- **Widget del panel**: solicitudes, tokens y **coste facturado por xAI** del día, coste del mes, tokens por día durante 30 días, modelos, última respuesta y último error.
- Botón **Probar la conexión**; la pantalla de configuración indica si xAI acepta la clave y los modelos.
- Solicitudes enviadas sin almacenamiento (`store: false`). Inglés, francés, alemán y español.

## Funcionamiento

![Arquitectura: Gladys habla con el contenedor de la integración, que habla con la API de xAI por HTTPS (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "solicitud de IA (formato Chat Completions), acción de escena, por WebSocket" --> I[contenedor gladys-xai-grok]
  I -- "respuesta, resultado de acción, eventos de escena, widget" --> G
  I -- "HTTPS POST /v1/responses" --> M[API de xAI api.x.ai]
  I -- "HTTPS GET /v1/models/{id} (estado, sin tokens)" --> M
```

Todo el bucle agéntico (prompts, herramientas, historial, redimensionado de imágenes) se queda en Gladys; la integración traduce cada solicitud y su respuesta:

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant M as xAI
  U->>G: «Enciende el salón»
  G->>I: solicitud del enrutador (purpose intent-classification)
  I->>M: Grok 4.3, razonamiento none
  M-->>I: «devices»
  I-->>G: respuesta
  G->>I: solicitud de chat con las herramientas de los dispositivos, tool_choice required
  I->>M: Grok 4.7, tool_choice required, razonamiento low
  M-->>I: elemento de razonamiento (cifrado) + function_call device_set_value
  I-->>G: respuesta con tool_calls (razonamiento guardado por la integración)
  G->>G: ejecuta la herramienta, añade el resultado
  G->>I: solicitud de chat con el resultado de la herramienta
  I->>M: mismo modelo, razonamiento + function_call + function_call_output
  M-->>I: «El salón está encendido.»
  I-->>G: solo texto
  G->>U: «El salón está encendido.»
```

Por qué la API Responses: Gladys habla el formato Chat Completions, pero xAI mantiene Chat Completions como API heredada, y solo la API Responses transporta el razonamiento cifrado de Grok entre los pasos de un turno con llamadas a herramientas. La traducción se ocupa de: los mensajes en elementos `message` (developer pasa a system), las llamadas a herramientas en elementos `function_call` y sus resultados en `function_call_output` (emparejados por `call_id`, un identificador provisional de Gladys sustituido por uno estable, una llamada sin resultado cerrada), las imágenes en data URL en `input_image`, las herramientas aplanadas, `max_tokens` en `max_output_tokens` (solo texto visible en xAI), la respuesta en una sola completion con el uso y el coste. Un límite de solicitudes o un 5xx se reintenta mientras el tiempo de espera del núcleo lo permita (18 s para el enrutador, 110 s para el chat), respetando `Retry-After`; un rechazo de facturación (sin crédito, límite de gasto) falla enseguida.

**Elementos de razonamiento**: Grok devuelve su razonamiento cifrado (siempre con Grok 4.7, con `include: ["reasoning.encrypted_content"]` en los demás), y xAI pide reenviarlo con los resultados de las herramientas del mismo turno. Gladys solo conserva los campos de Chat Completions, así que la integración guarda estos elementos en memoria, por identificador de llamada, durante seis horas, y los vuelve a colocar. Una llamada que nunca vio (tras un reinicio, o un historial hecho por otro proveedor) va sin ellos: se acepta, a costa de algo de calidad.

**Coste**: cada respuesta de xAI incluye su coste exacto (`usage.cost_in_usd_ticks`, 10^10 ticks por dólar, búsquedas en el servidor incluidas). El widget suma estos importes: ninguna tabla de precios que mantener.

### Transporte

`transports: ["cloud"]`: todo va a `api.x.ai` por HTTPS, la clave en la cabecera `Authorization`. **xAI ve cada mensaje del chat, el historial, las definiciones y resultados de las herramientas (el estado de los dispositivos que consulta Grok), las imágenes del chat y las preguntas de la acción de búsqueda**, y sus respuestas controlan sus dispositivos y escenas. xAI no entrena con los datos de la API sin su permiso; las respuestas no se almacenan (`store: false`), pero solicitudes y respuestas se conservan 30 días para controles de abuso, salvo que la retención cero esté activada para el equipo. Gladys nunca recurre a Gladys Plus cuando xAI falla: el chat dice qué ocurre. `/data` solo guarda los contadores de consumo del widget.

## Modelos

| Modelo                    | Identificador de API           | Uso                                                          | Razonamiento                         | Precio entrada / salida por millón de tokens |
| ------------------------- | ------------------------------ | ------------------------------------------------------------ | ------------------------------------ | -------------------------------------------- |
| Grok 4.7                  | `grok-4.7`                     | Chat (por defecto): el más potente en herramientas y escenas | bajo a alto (nunca desactivado)      | 2 $ / 6 $                                    |
| Grok 4.6                  | `grok-4.6`                     | Chat: la versión anterior                                    | bajo a alto (nunca desactivado)      | 2 $ / 6 $                                    |
| Grok 4.3                  | `grok-4.3`                     | Enrutador (por defecto) o chat más barato                    | ninguno a medio                      | 1,25 $ / 2,50 $                              |
| Grok 4.20 (non-reasoning) | `grok-4.20-0309-non-reasoning` | Enrutador sin ningún razonamiento                            | ninguno (sin parámetro)              | 1,25 $ / 2,50 $                              |
| Otro modelo               | su identificador               | Un modelo más reciente, un alias: debe llamar a funciones    | como se pida, retirado si se rechaza | —                                            |

Identificadores, niveles de razonamiento y precios comprobados en la documentación de xAI (docs.grok.com) el 3 de diciembre de 2026; los precios se duplican a partir de 200 000 tokens de prompt, muy por encima de lo que envía Gladys. `xhigh` existe en Grok 4.6 y 4.7 pero es demasiado lento para un asistente doméstico: no se ofrece. Grok 4.7 no se ofrece como enrutador: no puede desactivar el razonamiento.

## Escenas y widget

![El widget de consumo: solicitudes, tokens y coste del día, coste del mes, errores, tokens por día, modelos, última solicitud y último error (ilustración generada, no una captura de pantalla)](docs/assets/widgets.es.png)

- **Acción «Grok: preguntar con búsqueda web o en X»**: campos `question` (se admiten variables de escena), `source` (`web`, `x` o `web_x`), `domains` (hasta 5 sitios), `x_handles` (hasta 20 cuentas de X), `instructions`; salidas `answer` (texto plano, citas en línea retiradas) y `sources` (una dirección por línea, las citadas primero). Usa el modelo del chat con razonamiento bajo, como máximo 5 turnos de búsqueda, localizada con la zona horaria de Gladys. xAI factura 5 $ por 1000 búsquedas web o publicaciones de X leídas, además de los tokens; el coste llega al widget.
- **Disparador «xAI: el asistente falla»**: variables `kind` (`auth`, `billing`, `rate_limit`, `model`, `unreachable`, `timeout`, `server`), `message`, `use` (`chat`, `router`, `digest`, `web`), `model`; filtro por tipo. Una solicitud rechazada (HTTP 400, una respuesta detenida por los sistemas de seguridad) solo afecta a esa solicitud y no dispara nada.
- **Disparador «xAI: el asistente vuelve a responder»**: variable `down_minutes`.
- **Widget «Consumo Grok»**: contado por la integración a partir del `usage` de cada respuesta; las solicitudes hechas fuera de Gladys con la misma clave no están incluidas. La página de uso de la consola de xAI sigue siendo la referencia para la factura.

Ejemplos:

- _Cada día a las 7:00_ → preguntar en la web «¿Cuáles son las tres noticias principales del día?» → enviar la respuesta por Telegram.
- _Cuando el nivel del río supera su umbral de alerta_ → preguntar en X, limitado a las cuentas de los servicios de crecidas → enviar la respuesta y sus fuentes.
- _Cuando el asistente falla_ (tipo `billing`) → enviar un mensaje al administrador con `{{triggerEvent.data.message}}`; _cuando vuelve a responder_ → «Grok ha vuelto tras `{{triggerEvent.data.down_minutes}}` min».

## Requisitos previos

- Gladys Assistant **5.3.0** o posterior (proveedores de IA); las instancias más antiguas no pueden instalar la integración.
- Una cuenta en la [consola de xAI](https://console.x.ai) con créditos, y una clave de API.

### Costes y límites

- **Pago por uso**, en dólares estadounidenses. Un intercambio en el chat de Gladys hace al menos dos solicitudes (enrutador y luego chat), más cuando se llaman herramientas; los tokens de razonamiento se facturan como salida, y los tokens de prompt en caché cuestan una cuarta parte o menos.
- **Límite de gasto**: fíjelo en la consola. Cuando se agotan los créditos o el límite, xAI rechaza la solicitud: la integración no reintenta y el disparador `error` salta con el tipo `billing`.
- **Límites de solicitudes**: dependen del nivel del equipo, que sube con su gasto (el nivel 0 ya permite 150 solicitudes por segundo con Grok 4.7); un 429 se reintenta dentro del tiempo que espera Gladys, una espera más larga pedida por xAI falla enseguida con su motivo.

## Instalación

- **Desde la tienda**: Integraciones → xAI Grok → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-xai-grok`.
- **Modo desarrollador**: ejecute `npm start` con las variables que da Gladys (vea Desarrollo).

## Configuración

| Campo o botón                 | Por defecto | Función                                                                    |
| ----------------------------- | ----------- | -------------------------------------------------------------------------- |
| Clave de API de xAI           | —           | Obligatoria, secreta: no se vuelve a mostrar ni se registra                |
| Modelo del chat               | Grok 4.7    | Chat, creación de escenas, resumen semanal, acción de búsqueda             |
| Modelo del enrutador          | Grok 4.3    | Clasifica cada mensaje antes de la respuesta, en menos de 20 s             |
| Identificador del otro modelo | —           | Se usa cuando un modelo está en «Otro modelo»                              |
| Razonamiento                  | bajo        | Del modelo del chat; el enrutador usa el mínimo que acepta su modelo       |
| Longitud máxima               | 8000 tokens | Solo texto visible; auméntela si los registros indican max_tokens          |
| Probar la conexión            | —           | Una respuesta corta de cada modelo, con su tiempo (consume algunos tokens) |

## Uso

1. En Gladys (Integraciones → xAI Grok → Configuración): pegue la clave de API, elija los modelos y pulse **Probar la conexión**.
2. Ajustes → **Inteligencia artificial**: elija **xAI Grok** como proveedor.
3. Hable con Gladys en el chat; añada el widget a un panel; use la acción de búsqueda y los disparadores en sus escenas.

## Desarrollo

```bash
npm install
npm test                       # node --test, una API de xAI falsa en 127.0.0.1, nunca la red
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg a partir de docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (que Gladys da en modo desarrollador), y la integración lee `TZ`. `DEBUG=gladys-integration-sdk` muestra los registros del SDK.

Las pruebas cubren el cliente HTTP (cuerpos de error de xAI, rechazos de facturación, reintentos, plazos), la conversión en ambos sentidos (`validateAiCompletion` del SDK), el emparejamiento de llamadas y resultados, los elementos de razonamiento, el coste, el gestor del chat (modelos por uso, razonamiento, parámetros rechazados, respuestas cortadas), la acción de búsqueda, los disparadores, los contadores de consumo, el widget (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de release y toda la integración contra el Gladys falso del SDK. `test/structure.test.js` congela todas las claves que guardan los usuarios.

## Proceso de release

![Pipeline de release (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor antes de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de release, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). Nunca edite `CHANGELOG.md` a mano.
- 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar nada.
- **Rama protegida**: unos rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La publicación hace push con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución lanzada desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la publicación los llama, o lánzelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una publicación.
- Tras la primera release, haga público el paquete `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Vea [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys y de la integración, los modelos elegidos, el nivel de su equipo y el mensaje de **Probar la conexión**. No pegue nunca su clave de API.

## Contribuir

Las issues y pull requests son bienvenidas, sobre todo de personas con una clave de xAI: una solicitud que falla (sin la clave) ayuda mucho. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y no cambie ninguna clave guardada (vea [CLAUDE.md](CLAUDE.md)).

## Seguridad

Vea [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. La clave de API es un campo `secret`: nunca se registra, nunca se escribe en `/data`, solo se envía a `api.x.ai` por HTTPS, en una cabecera; una clave citada en un mensaje de error se enmascara.

## Capturas pendientes

Las imágenes de arriba son ilustraciones, no capturas de pantalla. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (la configuración con su estado), `ai-settings.png` (xAI Grok elegido en Ajustes → Inteligencia artificial), `chat.png` (un chat que enciende un dispositivo), `search-scene.png` (una escena con la acción de búsqueda).

## Licencia

[Licencia Apache 2.0](LICENSE) — vea también [NOTICE](NOTICE). xAI, Grok y X son marcas de sus respectivos propietarios; este proyecto no está afiliado a ellos ni cuenta con su aprobación o patrocinio. Gracias a la documentación y al SDK de Gladys, y a la documentación de la API de xAI.
