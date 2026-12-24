# Лианозово, Псковская 2 к2

Поездка по району на Three.js (WebGPU, запасной режим WebGL 2).

Открыть: https://jsviking.github.io/hometown/

- `npm run dev` — запустить на http://localhost:5173
- `npm run build` — проверить типы и собрать в `dist/`
- `npm run map` — пересобрать `src/map.json` из `data/osm-raw.json`

Каждый push в `main` публикует сайт через `.github/workflows/pages.yml`.

Стили домов (цвета, окна, лоджии) описаны в `STYLES` в `src/buildings.ts`, солнце — `SUN_DIR` в `src/foliage.ts`.
Все координаты в метрах: x на восток, z на юг, начало у дома 2 к2.

Данные карты © участники OpenStreetMap, лицензия ODbL.
