# EasyTunr — Estructura del proyecto

```
EasyTunr-ReactNative/
├── App.js                      # Navegación, rutas públicas/privadas y ciclo de vida de la sesión
├── lib/                        # Lógica de cliente sin interfaz
│   ├── api.js                  # URL base del backend (según plataforma o EXPO_PUBLIC_API_URL)
│   ├── authSession.js          # Token JWT en AsyncStorage, renovación y cierre por inactividad
│   ├── http.js                 # authFetch: peticiones con token y gestión del 401
│   ├── conversions.js          # Subida de archivos y espera de la conversión asíncrona
│   ├── authImage.js            # Descarga de imágenes protegidas por JWT (data URI)
│   ├── exportFormats.js        # Formatos de exportación (PDF, MIDI, MusicXML) y nombre del archivo
│   ├── exportScore.js          # Exportar: descarga en web (.native.js: menú de compartir del móvil)
│   ├── useScoreExport.js       # Estado de la exportación (menú «Exportar» y exportación directa)
│   ├── useSheets.js            # Biblioteca del usuario, recargada al volver a cada pantalla
│   ├── sheetInfo.js            # Estado, páginas, fecha relativa, búsqueda y recuentos de las partituras
│   ├── session.js              # Contexto de sesión (correo, cerrar sesión), nombre y saludo
│   ├── passwordStrength.js     # Seguridad orientativa de la contraseña (registro)
│   └── notify.js               # Avisos y confirmaciones (web y nativo)
├── screens/
│   ├── js/                     # Lógica (estado y handlers) de cada pantalla
│   ├── views/                  # JSX de cada pantalla (solo presentación)
│   ├── styles/                 # StyleSheets + theme.js (fichas de diseño: colores, tipografía, espaciado…)
│   └── components/             # Componentes compartidos y el editor:
│       ├── ui/                 #   sistema visual: AppText, Button, TextField, Sheet, Screen, useLayout…
│       ├── AppNavigation.js    #   barra inferior (móvil) o menú lateral (pantalla ancha) de las pestañas
│       ├── AuthLayout.js       #   maqueta de acceso y registro
│       ├── SheetRow.js / SheetCard.js / SheetActions.js  #   partitura en lista, en cuadrícula y sus acciones
│       ├── ScoreView.dom.js    #   editor (componente web; DOM component en nativo): dibujo y gestos
│       ├── scoreModel.js       #   operaciones sobre el DOM del MusicXML (el modelo del editor)
│       ├── scoreInput.js       #   modo escritura de notas con cursor (como en MuseScore)
│       ├── scoreMarks.js       #   lo que no son notas: dinámicas, barras, repeticiones, clave, armadura, compases
│       ├── scoreTuplets.js     #   grupos irregulares (tresillos…): convertir, agrupar, separar, fundir
│       ├── scoreBeams.js       #   barras de unión (automática, empezar, unir, sin barra)
│       ├── scoreClipboard.js   #   copiar, pegar y repetir compases
│       ├── EditorPalettes.js   #   paletas del editor (F9), como las de MuseScore
│       ├── editorKeys.js       #   atajos de teclado de MuseScore → acciones del editor
│       ├── editorIcons.js      #   iconos SVG de la barra (figuras, silencio, ligadura)
│       ├── editHistory.js      #   deshacer/rehacer (patrón Command)
│       ├── scoreConfidence.js  #   compases dudosos a partir de la confianza del OMR
│       ├── PageImageView.js    #   imagen original con zoom al compás seleccionado
│       ├── ExportMenu.js       #   menú para elegir el formato de exportación
│       └── __tests__/          #   pruebas con Jest (npm test)
│
├── server/                     # Backend Flask
│   ├── server.py               # Punto de entrada: create_app() (app factory)
│   ├── config.py               # Lectura y validación de server/.env
│   ├── extensions.py           # Instancias compartidas: mongo, bcrypt, jwt, tareas, pipeline OMR
│   ├── api/                    # Rutas HTTP (blueprints)
│   │   ├── auth.py             #   /register, /login, /user, /auth/refresh
│   │   ├── conversions.py      #   /upload/photo, /upload/audio, /conversion_status/<id>
│   │   ├── sheets.py           #   /sheets (listar, reordenar, borrar, exportar) y descargas /uploads/*
│   │   ├── docs.py             #   /health, /openapi.json, /docs (Swagger UI)
│   │   └── openapi.py          #   Especificación OpenAPI
│   ├── services/               # Lógica de negocio (sin Flask)
│   │   ├── image_conversion.py #   Imagen/PDF/varias fotos → MusicXML (normalización, páginas, motor OMR)
│   │   ├── score_merge.py      #   Unión de las páginas en una partitura (MusicXML y confianza)
│   │   ├── scores.py           #   Lectura del MusicXML y versiones corregidas
│   │   ├── score_export.py     #   Exportación a MusicXML, MIDI y PDF (Verovio + CairoSVG)
│   │   ├── image_preprocess.py #   Corrección de fotos con OpenCV (perspectiva, inclinación, luz)
│   │   ├── audio_conversion.py #   Audio → MusicXML (pYIN)
│   │   ├── tasks.py            #   Estado de las conversiones en segundo plano (MongoDB)
│   │   ├── users.py            #   Usuarios y partituras en MongoDB
│   │   └── storage.py          #   Archivos en disco
│   ├── omr/                    # Motores OMR intercambiables (patrón Strategy)
│   │   ├── base.py             #   Interfaz OMREngine, OMRResult, OMRError
│   │   ├── copisteria.py       #   Motor copisteria (por defecto)
│   │   └── clarity.py          #   Motor Clarity-OMR
│   ├── clarity/                # Código de Clarity-OMR (los pesos no se versionan)
│   ├── tests/                  # Pruebas del backend (pytest + mongomock)
│   ├── requirements.txt        # Dependencias Python (única fuente)
│   ├── requirements-dev.txt    # Pruebas y estilo (pytest, mongomock, ruff)
│   ├── pyproject.toml          # Configuración de Ruff y pytest
│   ├── Dockerfile
│   └── .env.example            # Plantilla de server/.env
│
├── eval/                       # Evaluación de los motores OMR (ver eval/README.md)
│   ├── predict.py              #   convierte el conjunto de prueba con un motor (en el contenedor)
│   ├── evaluate.py             #   OMR-NED (musicdiff) + F1 de notas → results/summary.md
│   ├── metrics.py              #   F1 de notas alineando con LCS
│   ├── dataset/manifest.csv    #   páginas del conjunto (imágenes y referencias, fuera de git)
│   └── tests/                  #   pruebas de las métricas (pytest)
├── android/ ios/               # Proyectos nativos (Expo prebuild)
├── .github/workflows/ci.yml   # Integración continua: lint y pruebas en cada push
├── docker-compose.yml          # MongoDB 7 + backend (docker-compose.gpu.yml para NVIDIA)
├── wsl-up.sh / wsl-down.sh / wsl-logs.sh / wsl-setup-gpu.sh
└── docs/
    ├── TFG_PLANNING.md         # Planning, decisiones y registro de progreso
    ├── memoria/                # Material para la memoria (requisitos, arquitectura, decisiones, experimentos, diseño de la interfaz)
    ├── diseno/                 # Bocetos del rediseño: HTML autónomo y captura PNG de cada pantalla
    └── capturas/               # Capturas de la interfaz actual (antes del rediseño), en ordenador y en móvil
```

## Convenciones

- **Frontend:** Prettier (`npm run format`), ESLint con la configuración de Expo (`npm run lint`) y pruebas
  unitarias con Jest (`npm test`, preset `jest-expo/web` para tener DOM). La lógica del editor que no dibuja va
  en módulos aparte para poder probarla.
  Cada pantalla se divide en lógica (`screens/js`), vista (`screens/views`) y estilos (`screens/styles`).
  Las peticiones autenticadas pasan siempre por `lib/http.js`.
- **Backend:** Ruff como linter y formateador (`ruff check .` y `ruff format .` en `server/`), PEP 8 con líneas
  de 120 caracteres. Las rutas solo validan la petición y delegan en `services/`.
- **Errores de la API:** siempre `{"message": "..."}` (los errores de JWT añaden un código `error`).
- **Idioma:** comentarios, docstrings y mensajes al usuario en español; identificadores en inglés.

## Tech stack

- **Frontend:** React Native 0.88, Expo 58, React 19.3, React Navigation 7 (pila y pestañas), expo-font (Inter y Plus Jakarta Sans), Material Design Icons, dnd-kit (web).
- **Backend:** Flask 3, flask-jwt-extended, PyMongo, copisteria y Clarity-OMR (PyTorch), librosa, music21, Gunicorn.
- **Infra:** Docker Compose (MongoDB 7 + backend), scripts para WSL.

## Problemas frecuentes

- **El emulador Android no llega a la API:** usa `10.0.2.2:5000` (el valor por defecto) o define
  `EXPO_PUBLIC_API_URL`.
- **`RuntimeError: JWT_SECRET_KEY no está configurada`:** falta `server/.env`; cópialo de `.env.example`.
- **Error 503 de MongoDB:** `docker compose ps` para comprobar que `easytunr-mongo` está *healthy*.
- **"No se encuentra Clarity-OMR":** revisa que `server/clarity/omr.py` exista y que los pesos estén copiados.
