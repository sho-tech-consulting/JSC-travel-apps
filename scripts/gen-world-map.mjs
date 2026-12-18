// ログイン・社員登録画面の背景用の世界地図 SVG を作る（Natural Earth のデータ／パブリックドメイン）
// 使い方: npm i world-atlas@2 topojson-client d3-geo d3-geo-projection を入れたフォルダで
//   node gen-world-map.mjs web/public/world-map.svg
import { readFileSync, writeFileSync } from 'node:fs';
import { feature, mesh } from 'topojson-client';
import { geoPath, geoGraticule10, geoInterpolate } from 'd3-geo';
import { geoNaturalEarth2 } from 'd3-geo-projection';

const out = process.argv[2];
const W = 1600, H = 900;
const land50 = JSON.parse(readFileSync('node_modules/world-atlas/land-110m.json', 'utf8'));
const c110 = JSON.parse(readFileSync('node_modules/world-atlas/countries-110m.json', 'utf8'));
const c50 = JSON.parse(readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8'));

const land = feature(land50, land50.objects.land);
const borders = mesh(c110, c110.objects.countries, (a, b) => a !== b);
const japan = feature(c50, c50.objects.countries).features.find((f) => f.properties.name === 'Japan');

// 日本がカードの右上に来るよう、東経78度を中心にする
const projection = geoNaturalEarth2().rotate([-78, 0]).fitExtent([[-40, 20], [W + 40, H + 60]], { type: 'Sphere' });
const path = geoPath(projection).digits(0);

const naha = [127.68, 26.21];
const tokyo = [139.69, 35.69];
const cities = [
  [151.21, -33.87], // シドニー
  [-122.42, 37.77], // サンフランシスコ
  [-157.86, 21.31], // ホノルル
  [103.82, 1.35], // シンガポール
  [121.47, 31.23], // 上海
  [126.98, 37.57], // ソウル
  [100.5, 13.75], // バンコク
  [77.21, 28.61], // デリー
  [2.35, 48.86], // パリ
  [114.17, 22.32], // 香港
];
const arc = (a, b) => {
  const f = geoInterpolate(a, b);
  const pts = Array.from({ length: 64 }, (_, i) => f(i / 63));
  return path({ type: 'LineString', coordinates: pts });
};
const dot = (lnglat, r, cls) => {
  const p = projection(lnglat);
  return p ? `<circle class="${cls}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r}"/>` : '';
};
const arcs = cities.map((c, i) => `<path class="arc" d="${arc(i % 3 === 0 ? tokyo : naha, c)}"/>`).join('');
const cityDots = cities.map((c) => dot(c, 2.6, 'city')).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
<defs>
<radialGradient id="sea" cx="62%" cy="38%" r="80%"><stop offset="0" stop-color="#2a5a4a"/><stop offset=".55" stop-color="#1f4237"/><stop offset="1" stop-color="#132a22"/></radialGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#f3d27a" stop-opacity=".9"/><stop offset="1" stop-color="#d4a52c" stop-opacity="0"/></radialGradient>
<style>
.grat{fill:none;stroke:#fff;stroke-opacity:.06;stroke-width:.7}
.land{fill:#3b7a64;fill-opacity:.55;stroke:#d4a52c;stroke-opacity:.35;stroke-width:.6}
.border{fill:none;stroke:#f3f2ed;stroke-opacity:.12;stroke-width:.5}
.jp{fill:#d4a52c;fill-opacity:.85;stroke:#f3d27a;stroke-width:.6}
.arc{fill:none;stroke:#f3d27a;stroke-opacity:.45;stroke-width:1.1;stroke-dasharray:3 5;stroke-linecap:round}
.city{fill:#f3f2ed;fill-opacity:.85}
.hub{fill:#fff}
</style>
</defs>
<rect width="${W}" height="${H}" fill="url(#sea)"/>
<path class="grat" d="${path(geoGraticule10())}"/>
<path class="land" d="${path(land)}"/>
<path class="border" d="${path(borders)}"/>
<path class="jp" d="${path(japan)}"/>
${arcs}
${cityDots}
${(() => { const p = projection(naha); return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="26" fill="url(#glow)"/>`; })()}
${dot(naha, 3.6, 'hub')}${dot(tokyo, 3.2, 'hub')}
</svg>`;
writeFileSync(out, svg);
console.log(out, (svg.length / 1024).toFixed(0) + 'KB');
