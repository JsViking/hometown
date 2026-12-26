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

## Модели машин

В `public/cars` лежат изменённые модели с Sketchfab по лицензии [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): упрощены и перекрашены, номера заменены, X-Trail переделан под второе поколение (T31): перед, фонари, рейлинги, салон; у BMW заменены колёса.

- [Nissan X-Trail](https://sketchfab.com/3d-models/nissan-x-trail-11073bb28ecf42d3855457d61ea116bd) — [🇷🇴シRuletăシ🇷🇴](https://sketchfab.com/romanian_guy_0069)
- [UAZ 452 (Classic-Bukhanochka)](https://sketchfab.com/3d-models/uaz-452-classic-bukhanochka-7d032b2a497d47e9aa3759520c76b8b9) — [zhe_kan](https://sketchfab.com/zhe_kan)
- [Kia Carnival 2011](https://sketchfab.com/3d-models/kia-carnival-2011-855c464351f244cbaafa8269a5d472df) — [Doz3](https://sketchfab.com/Doz3)
- [sorento](https://sketchfab.com/3d-models/sorento-5f0c0292414f412ea62f41881f7e072a) — [GARAGISTA](https://sketchfab.com/-garagista1753d1)
- [Bmw 5 Series Touring E34 1995](https://sketchfab.com/3d-models/bmw-5-series-touring-e34-1995-ffb294ae749d48739b1cbe61a6426863) — [szymonpasterczyk734](https://sketchfab.com/szymonpasterczyk734)

Исходные файлы лежат в `models/` (не в репозитории). `tools/models/serve.py` готовит их, `node tools/models/publish.mjs` переносит в `public/cars` те, которые можно распространять.
