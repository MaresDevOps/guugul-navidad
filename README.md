# GuugulUNAM

Landing del capítulo estudiantil de la Facultad de Ciencias, UNAM.

```bash
npm install
npm run dev
```

## GitHub Pages

El workflow `.github/workflows/pages.yml` compila el sitio y lo publica en GitHub Pages
(en *Settings → Pages → Source* elige **GitHub Actions**). Como Pages no corre el backend,
esa versión usa `VITE_NAVIDAD_LOCAL=1`: el juego abre directo en `/navidad` y los récords
se guardan en el navegador de cada jugador (`localStorage`).
