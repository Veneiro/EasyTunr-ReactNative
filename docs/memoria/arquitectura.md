# Arquitectura

> Borrador para el capítulo 5 (Diseño). Estado a 6 dic 2026. Lo que aún no existe se marca como *pendiente*.

## 1. Visión general

Cliente–servidor. Un único cliente Expo (React Native) para Android, iOS y web, y un backend Flask que expone una API REST y delega el reconocimiento en motores OMR que se ejecutan como subprocesos.

```mermaid
flowchart TB
  subgraph Cliente["Cliente Expo (Android · iOS · web)"]
    UI["Pantallas<br/>(screens/js · views · styles)"]
    LIB["lib/<br/>authFetch · sesión · conversiones"]
    ED["Editor compartido<br/>ScoreView.dom.js + Verovio (WASM)"]
    UI --> LIB
    UI --> ED
  end

  subgraph Servidor["Backend Flask (Docker)"]
    API["api/ · blueprints HTTP<br/>auth · conversions · sheets · docs"]
    SRV["services/<br/>usuarios · almacenamiento · tareas<br/>conversión de imagen y audio"]
    OMR["omr/ · OMREngine<br/>(motor intercambiable, OMR_ENGINE)"]
    API --> SRV --> OMR
  end

  CL["Clarity-OMR<br/>(subproceso Python)"]
  CP["copisteria<br/>(subproceso Python, por defecto)"]
  DB[("MongoDB<br/>usuarios + partituras")]
  FS[("Disco<br/>uploads/ · conversions/")]

  LIB -- "HTTPS · JSON · JWT" --> API
  OMR --> CP
  OMR -.-> CL
  SRV --> DB
  SRV --> FS
```

### Capas del backend
| Capa | Carpeta | Responsabilidad |
|------|---------|-----------------|
| API | `server/api/` | Solo HTTP: validar la petición, llamar al servicio, devolver JSON. Errores siempre como `{"message": ...}`. |
| Servicios | `server/services/` | Lógica de negocio: usuarios y partituras, guardar archivos, registro de tareas, normalizar imágenes, conversión de audio. |
| OMR | `server/omr/` | Motores intercambiables (copisteria, Clarity) detrás de `OMREngine`: los ejecuta como subproceso y traduce sus errores (`OMRError`). |
| Infraestructura | `server/extensions.py`, `config.py` | Mongo, bcrypt, JWT, configuración desde `.env`. |

### Cliente
- **Lógica, vista y estilos separados** en cada pantalla (`screens/js`, `screens/views`, `screens/styles`).
- **Navegación adaptable (D15):** una pila con las pestañas principales (Inicio, Biblioteca, Nueva conversión, Audio, Cuenta) y el editor encima a pantalla completa. Las pestañas se ven como barra inferior en el móvil y como menú lateral a partir de 1024 px (`screens/components/AppNavigation.js`).
- **Sistema visual:** fichas de diseño en `screens/styles/theme.js` y componentes comunes en `screens/components/ui/`; la lógica de presentación que no dibuja (estado de una partitura, fechas relativas, búsqueda) está en `lib/sheetInfo.js`, probada con Jest.
- **Toda petición autenticada** pasa por `lib/http.js` (`authFetch`), que añade el token, lo renueva y cierra la sesión si caduca.
- **Editor:** un componente web (`'use dom'`). En web es un componente React normal; en Android/iOS, Expo lo monta en un WebView. El estado de la edición vive dentro del componente; la parte nativa solo le pasa el MusicXML y recibe avisos (ver [decisiones.md](decisiones.md#d3)).

## 2. Flujo de una conversión

```mermaid
sequenceDiagram
  actor U as Usuario
  participant App as App (móvil/web)
  participant API as API Flask
  participant T as Tareas (Mongo)
  participant W as Hilo de conversión
  participant OMR as Motor OMR
  participant DB as MongoDB

  U->>App: Captura y confirma
  App->>API: POST /upload/photo (imagen, varias fotos o PDF)
  API->>T: crear tarea (dueño = usuario)
  API->>W: lanzar hilo
  API-->>App: 202 {task_id}
  W->>W: corregir las fotos (opcional, D21), normalizar imágenes o renderizar el PDF (≤3500 px, PNG por página)
  loop cada página
    W->>T: processing + "Página i de n"
    W->>OMR: transcribir (subproceso)
    OMR-->>W: MusicXML de la página
  end
  W->>W: unir páginas (score_merge)
  loop cada pocos segundos
    App->>API: GET /conversion_status/{task_id}
    API->>T: estado (solo si es del usuario)
    API-->>App: pending / processing (+ progreso)
  end
  W->>DB: añadir partitura a la biblioteca
  W->>T: completed + URL del MusicXML
  App->>API: GET /conversion_status/{task_id}
  API-->>App: completed
  App-->>U: Aviso y abrir en el editor
```

**Estado de las tareas (D4):** se guarda en la colección `tasks` de MongoDB, con dueño, mensaje, progreso por página y caducidad (índice TTL, 7 días). Sobrevive a un reinicio: al arrancar, las tareas que estaban a medias pasan a `failed` con un mensaje que pide volver a subir el archivo, en lugar de desaparecer. Las conversiones siguen en hilos de un único proceso de Gunicorn (1 worker, 4 hilos), que es lo que conviene: el motor OMR ocupa la memoria (o la GPU) y convierte una página cada vez.

**Varias páginas:** un PDF o un escaneo de varias páginas se transcribe página a página (así hay progreso) y `services/score_merge.py` une el resultado: empareja las partes por orden, renumera los compases, quita los cambios de clave, armadura y compás que el motor repite al principio de cada página, y rellena con silencios las partes que falten en alguna. Las páginas que el motor no puede leer (una portada) se saltan y se avisa de ellas.

## 3. Despliegue

```mermaid
flowchart LR
  subgraph Movil["Móvil"]
    APP["App Expo<br/>(Expo Go o development build)"]
  end
  subgraph PC["PC de desarrollo (Windows)"]
    METRO["Metro (Expo)<br/>:8081"]
    NAV["Navegador<br/>(versión web)"]
    subgraph WSL["WSL 2 · Ubuntu"]
      subgraph DC["Docker Compose"]
        S["easytunr-server<br/>Gunicorn + Flask + copisteria/Clarity<br/>:5000"]
        M[("easytunr-mongo<br/>mongo:7")]
      end
    end
  end
  APP -- "bundle JS" --> METRO
  APP -- "API :5000 (red local)" --> S
  NAV --> METRO
  NAV -- "API :5000" --> S
  S --> M
```

- **Backend:** `docker-compose.yml` (servidor + Mongo) y, opcionalmente, `docker-compose.gpu.yml` para usar la GPU NVIDIA. Se gestiona con `wsl-up.sh`, `wsl-down.sh` y `wsl-logs.sh`.
- **Pesos del modelo:** no están en git (tamaño); hay que copiarlos a `server/clarity/` en cada máquina.
- **Cliente nativo:** `android/` e `ios/` no se versionan; se generan desde `app.json` con `npx expo prebuild` (Continuous Native Generation).
- **Pendiente:** despliegue en un servidor accesible desde internet (semanas I–J).

## 4. Modelo de datos

MongoDB, colección `users`. Las partituras van embebidas en el usuario (una lista ordenada; el orden es el de la biblioteca).

```mermaid
classDiagram
  class User {
    ObjectId _id
    string email
    string password  // hash bcrypt
    Sheet[] sheets
  }
  class Sheet {
    string type  // "omr" | "audio"
    string name
    string filename  // imagen original en uploads/
    string omr  // metadatos (.omr.json: motor, origen, fecha) en conversions/
    string musicxml  // salida del OMR en conversions/ (nunca se modifica)
    string engine  // motor que la generó (copisteria | clarity-omr)
    string reading  // copisteria: confianza por símbolo (.reading.json)
    string confidence  // copisteria: confianza y caja de cada compás (.confidence.json, D9)
    string[] pages  // varias páginas o PDF: imagen de cada página leída (<base>.p<n>.png)
    int[] skipped_pages  // páginas que el motor no pudo leer (desde 1)
    Version[] versions  // correcciones del usuario, de la más antigua a la más reciente
    Review review  // estado de la revisión que manda el editor (D18)
    datetime created_at
  }
  class Version {
    string musicxml  // <base>.v<n>.musicxml en conversions/
    datetime saved_at
  }
  class Review {
    datetime opened_at  // primera vez que se abrió en el editor
    datetime updated_at
    int warnings  // avisos sin resolver en la versión guardada
    string[] dismissed  // avisos ignorados, "<compás>:<tipo>"
  }
  class Task {
    string _id  // uuid
    string owner  // id del usuario
    string status  // pending | processing | completed | failed
    string message
    object progress  // {done, total}: páginas convertidas
    object result  // {sheet_key, musicxml_url, skipped_pages}
    datetime created_at
    datetime updated_at
    datetime expires_at  // índice TTL
  }
  User "1" *-- "0..*" Sheet
  Sheet "1" *-- "0..*" Version
  Sheet "1" *-- "0..1" Review
  User "1" -- "0..*" Task
```

- **Identificador de partitura (`sheet_key`):** se deriva de sus archivos; lo usan el borrado y el reordenado.
- **Versiones:** guardar desde el editor añade una versión (archivo nuevo) y el editor abre siempre la última; la salida del OMR se conserva para las métricas y para medir cuánto corrige el usuario (diferencia entre la salida del OMR y la última versión).
- **Tareas (`tasks`):** colección aparte, porque su vida es corta (caducan a los 7 días) y se consultan por id cada 3 s.
- **Pendiente:** si las versiones crecen, conviene sacar las partituras a su propia colección.

## 5. API REST

Especificación completa en `/docs` (Swagger UI) y `/openapi.json`.

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/register` | Crear cuenta. |
| POST | `/login` | Iniciar sesión → token JWT. |
| GET | `/user` | Usuario actual. |
| POST | `/auth/refresh` | Renovar el token. |
| POST | `/upload/photo` | Subir imagen o PDF y lanzar la conversión → `202 {task_id}`. |
| POST | `/upload/audio` | Subir audio y lanzar la conversión (fuera de alcance, se mantiene). |
| GET | `/conversion_status/<task_id>` | Estado de una conversión (solo del propio usuario). Al terminar, `result` incluye la `sheet_key` de la partitura nueva, para abrirla en el editor. |
| GET | `/sheets` | Biblioteca del usuario. |
| PATCH | `/sheets/reorder` | Reordenar (`sheet_keys`). |
| DELETE | `/sheets/<sheet_key>` | Borrar partitura y archivos. |
| GET | `/sheets/<sheet_key>/score` | MusicXML vigente (última versión guardada o salida del OMR), la salida original del OMR si hay versiones (para saber qué compases están corregidos), confianza por compás y ruta de la imagen de la página, para el editor. |
| PUT | `/sheets/<sheet_key>/musicxml` | Guardar el MusicXML corregido como versión nueva (valida que sea MusicXML bien formado) y, opcionalmente, el estado de la revisión; si el MusicXML no cambia no crea versión. |
| PUT | `/sheets/<sheet_key>/review` | Apuntar el estado de la revisión al abrir el editor: avisos sin resolver y avisos ignorados (D18). |
| GET | `/sheets/<sheet_key>/export/<formato>` | Exportar la versión vigente a MusicXML, MIDI o PDF (D14). |
| GET | `/uploads/sheets/<f>` · `/uploads/conversions/<f>` | Descargar imagen original o MusicXML, original o corregido (autenticado). |
| GET | `/health` | Comprobación de vida (Docker). |

## 6. Patrones y decisiones de diseño
- **Strategy** para los motores OMR: `OMREngine` con `CopisteriaEngine` y `ClarityEngine`, elegidos con `OMR_ENGINE` (D8).
- **Command** para deshacer/rehacer en el editor: cada edición es un comando (`editElement`) que guarda una copia del elemento del MusicXML (el compás o, si cambian las divisiones, la parte) antes y después del cambio, y lo localiza por su posición en el documento (D10). `EditHistory` lleva las pilas de deshacer y rehacer y sabe si hay cambios sin guardar (`screens/components/editHistory.js`).
- **Modelo separado del dibujo:** las operaciones sobre el MusicXML (`scoreModel.js`), el modo escritura (`scoreInput.js`) y la tabla de atajos (`editorKeys.js`) no saben nada de Verovio ni de React, así que se prueban con Jest sin navegador.
- **Manejo de MuseScore:** mismos atajos, modo escritura con cursor y barra de herramientas que MuseScore 4, sobre el motor propio (D12).
- **Fuente de verdad única en el editor:** el DOM del MusicXML; Verovio solo dibuja. Así el formato que se guarda y se exporta es el mismo que se edita.
- **Proceso asíncrono con sondeo** (`202` + `task_id` + `GET` de estado) en vez de mantener abierta la petición durante la conversión.
- **Componente web compartido** (DOM component) para no escribir el editor dos veces.

Detalle y alternativas descartadas en [decisiones.md](decisiones.md).
