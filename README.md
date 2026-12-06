# EasyTunr

Aplicación que convierte fotos o PDF de partituras (y grabaciones de melodías) a **MusicXML**.
Frontend en React Native + Expo (móvil y web) y backend Flask + MongoDB con dos motores de reconocimiento
intercambiables: [copisteria](https://github.com/kobimusic/copisteria) (por defecto) y
[Clarity-OMR](https://github.com/clquwu/Clarity-OMR).

Proyecto de TFG: el alcance y el planning están en [docs/TFG_PLANNING.md](docs/TFG_PLANNING.md).

## Arranque rápido

### 1. Backend + MongoDB

Ver [server/README.md](server/README.md). Resumen con Docker en WSL:

```bash
bash ./wsl-up.sh
```

- API: http://localhost:5000
- Swagger UI: http://localhost:5000/docs

### 2. Frontend

```bash
npm install
npm run web        # navegador
npm run android    # o ios: requiere compilar el cliente nativo
```

Por defecto la app apunta al puerto 5000 del mismo host en web, a `10.0.2.2:5000` en el emulador Android
y a la IP del ordenador que sirve Metro en un móvil físico. Para otra URL, crea `.env.local` con
`EXPO_PUBLIC_API_URL=http://<ip-del-pc>:5000`.

## Calidad de código

```bash
npm run lint           # ESLint
npm run format         # Prettier (format:check para solo comprobar)
npm test               # Pruebas unitarias del editor (Jest)
cd server && ruff check . && ruff format . && python -m pytest   # pip install -r requirements-dev.txt
cd eval && ruff check . && ruff format .   # y python -m pytest (ver eval/README.md)
```

## Documentación

- [docs/TFG_PLANNING.md](docs/TFG_PLANNING.md): planning del TFG
- [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md): estructura y convenciones
- [docs/CONVERSIONS.md](docs/CONVERSIONS.md): cómo funcionan las conversiones
- [server/README.md](server/README.md): backend, variables y endpoints
- [eval/README.md](eval/README.md): evaluación de los motores OMR (conjunto de prueba y métricas)
