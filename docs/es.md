# xAI Grok

## Presentación

Esta integración hace funcionar el asistente de Gladys con los **modelos Grok de xAI**, a través de la API oficial de xAI (API Responses) y su propia clave de API. Una vez elegida en **Ajustes → Inteligencia artificial**, cada solicitud de IA de Gladys va a Grok: el chat y los dispositivos que controla, las escenas que crea, la acción de escena «preguntar a la IA» y el resumen semanal. Funciona sin cuenta de Gladys Plus: usted paga a xAI directamente, por uso.

También añade una acción de escena que pregunta a Grok con una **búsqueda en la web o en X** (noticias, tráfico, lo que se dice de un evento), dos disparadores de escena (el asistente falla, el asistente vuelve a responder) y un widget del panel con su consumo, con el coste que xAI factura por cada respuesta.

No afiliada a xAI. Todavía no probada con una clave real de xAI: sus comentarios son bienvenidos.

## Requisitos previos

- Gladys Assistant 5.3.0 o posterior.
- Una cuenta en la [consola de xAI](https://console.x.ai) con créditos (Billing) y una clave de API: **API Keys**, **Create API key**. La clave empieza por `xai-`.
- **Costes**: se factura por token, en dólares estadounidenses. Grok 4.7 cuesta 2 $ por millón de tokens de entrada y 6 $ por millón de salida (razonamiento incluido), Grok 4.3 1,25 $ / 2,50 $; la entrada en caché cuesta menos. Un intercambio en el chat cuesta una fracción de céntimo. La acción de búsqueda añade 5 $ por 1000 búsquedas web o publicaciones de X leídas. Fije un límite de gasto en la consola: la integración se detiene limpiamente cuando se alcanza.
- **Sus datos**: xAI no entrena con los datos de la API sin su permiso, pero conserva solicitudes y respuestas 30 días para controles de abuso, salvo que la retención cero (ZDR) esté activada para su equipo. La integración envía cada solicitud sin almacenamiento (`store: false`): las respuestas no pueden recuperarse más tarde.
- Lo que sale de su casa: cada mensaje del chat, el historial, las herramientas que Gladys ofrece y sus resultados (el estado de los dispositivos que consulta Grok), las imágenes del chat y las preguntas de la acción de búsqueda van a xAI por HTTPS. Las respuestas controlan sus dispositivos y crean escenas.

## Configuración

| Campo o botón                             | Por defecto | Función                                                                                                  |
| ----------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| Clave de API de xAI                       | —           | Obligatoria. No se vuelve a mostrar ni se registra                                                       |
| Modelo del chat                           | Grok 4.7    | Responde al chat, crea escenas, redacta el resumen semanal, ejecuta la acción de búsqueda                |
| Modelo del enrutador                      | Grok 4.3    | Clasifica cada mensaje antes de la respuesta y debe contestar en menos de 20 segundos (sin razonamiento) |
| Identificador del otro modelo             | —           | Solo si un modelo está en «Otro modelo»: el identificador exacto (debe poder llamar a herramientas)      |
| Razonamiento del modelo del chat          | Bajo        | Más razonamiento, mejores escenas, respuestas más lentas y caras                                         |
| Longitud máxima de una respuesta (tokens) | 8000        | Solo el texto visible: xAI no cuenta el razonamiento en ella                                             |
| Probar la conexión                        | —           | Una respuesta corta de cada modelo con su tiempo; consume algunos tokens                                 |

El estado de la pantalla de configuración indica si xAI acepta la clave y los dos modelos, sin consumir tokens. Leer un modelo no prueba que el equipo pueda pagar (sin crédito, límite de gasto): **Probar la conexión** sí.

## Uso

1. Integraciones → **xAI Grok** → Configuración: pegue la clave de API, mantenga los modelos por defecto y pulse **Probar la conexión**.
2. Ajustes → **Inteligencia artificial**: elija **xAI Grok**.
3. Hable con Gladys en el chat: «enciende el salón», «¿qué temperatura hay en el dormitorio?», «crea una escena que cierre las persianas al atardecer».

### Elegir los modelos

Precios por millón de tokens, entrada / salida, a 3 de diciembre de 2026:

- **Grok 4.7** (por defecto para el chat, 2 $ / 6 $): el más potente, el mejor para llamar a herramientas y crear escenas. Siempre razona (como mínimo bajo).
- **Grok 4.6** (2 $ / 6 $): la versión anterior, al mismo precio.
- **Grok 4.3** (enrutador por defecto, 1,25 $ / 2,50 $): más rápido y barato, el único que puede desactivar el razonamiento; menos fiable para crear escenas.
- **Grok 4.20 (non-reasoning)** (enrutador, 1,25 $ / 2,50 $): sin ningún razonamiento.
- **Otro modelo**: un modelo más reciente o un alias como `grok-4.7-latest`. Si rechaza los parámetros de razonamiento, la integración se los envía sin ellos a partir de entonces.

Grok 4.7 y 4.6 no pueden desactivar el razonamiento: **Ninguno** pasa a **bajo** para ellos. El enrutador usa siempre el menor razonamiento que acepta su modelo. Grok devuelve su razonamiento cifrado; la integración se lo reenvía con los resultados de las herramientas del mismo turno, para que el modelo no pierda el hilo entre dos acciones sobre los dispositivos.

### Widget del panel

El widget **Consumo Grok** muestra las solicitudes, tokens y coste del día, el coste del mes, los errores del día, los tokens por día durante 30 días, si Grok responde, los modelos, la última solicitud y el último error. El coste es el que xAI devuelve con cada respuesta (búsquedas web incluidas), en dólares estadounidenses; la página de uso de la consola de xAI sigue siendo la referencia para la factura.

![El widget de consumo: solicitudes, tokens y coste del día, coste del mes, errores, tokens por día, modelos, última solicitud y último error (ilustración generada, no una captura de pantalla)](https://raw.githubusercontent.com/William-De71/gladys-xai-grok/main/docs/assets/widgets.es.png)

### Escenas

- **Acción «Grok: preguntar con búsqueda web o en X»**: una pregunta (se admiten variables de escena), dónde buscar (la web, las publicaciones de X o ambas), si hace falta hasta 5 sitios o 20 cuentas de X e instrucciones adicionales. Devuelve una respuesta corta en texto plano y sus fuentes (una dirección por línea), para usar en un mensaje o un aviso de voz. Como máximo 5 turnos de búsqueda por pregunta.
- **Disparador «xAI: el asistente falla»**: una vez por fallo (clave rechazada, créditos o límite de gasto, límite de solicitudes, modelo no disponible, API inaccesible, demasiado lento, error de xAI), con el tipo, el mensaje, la solicitud y el modelo.
- **Disparador «xAI: el asistente vuelve a responder»**: la primera respuesta tras un fallo, con los minutos de fallo.

Ejemplos:

- Cada mañana a las 7:00, preguntar en la web «¿Cuáles son las tres noticias principales del día en España?» y enviar la respuesta por Telegram.
- Cuando el sensor de nivel del río supera su umbral de alerta, preguntar en X «¿Qué dicen hoy las autoridades sobre las crecidas?» y enviar la respuesta con sus fuentes.
- Cuando el asistente falla por los créditos o el límite de gasto, enviar un mensaje al administrador; cuando vuelve a responder, enviar otro con los minutos de fallo.

## Solución de problemas

- **«xAI ha rechazado la clave de API»**: vuelva a copiar la clave desde la página API Keys; una clave revocada o bloqueada da el mismo mensaje. xAI responde a una clave errónea con un HTTP 400 «Incorrect API key provided».
- **«xAI se niega a ejecutar …: no queda crédito o se ha alcanzado el límite de gasto»**: añada créditos en Billing o suba el límite. Esperar no sirve: la integración no reintenta.
- **«Límite de solicitudes alcanzado»**: los límites dependen del nivel del equipo, que sube con lo que ha gastado. Un intercambio en el chat hace al menos dos solicitudes.
- **«… no está disponible para esta clave de API»**: el identificador es erróneo, el modelo se ha retirado o no está abierto a su equipo o a su región; elija otro.
- **El chat responde sin hacer nada**: mantenga Grok 4.7 con razonamiento bajo o medio; Grok 4.3 es menos fiable con muchas herramientas.
- **«The answer was cut at max_tokens»**: aumente la longitud máxima de una respuesta.
- **«content_filter»**: los sistemas de seguridad de xAI han bloqueado la solicitud o la respuesta; reformúlela.
- **La acción de búsqueda responde sin fuentes**: la pregunta no necesitaba búsqueda, o los sitios o cuentas elegidos no tenían nada; amplíelos.
- Registros: Ajustes → Supervisión, los registros de la integración. No comparta nunca su clave de API.
