import type { Point } from "./hive-state";

export function readPin(value: unknown): Point | null {
  if (typeof value !== "string") return null;
  try {
    const [lat, lng] = JSON.parse(value);
    if (
      Number.isFinite(lat) &&
      Math.abs(lat) <= 90 &&
      Number.isFinite(lng) &&
      Math.abs(lng) <= 180
    )
      return { lat, lng };
  } catch {}
  return null;
}

// Only numeric coordinates enter this isolated map. No journal or address data.
export function mapHtml(point: Point | null, german: boolean) {
  const center = point ? [Number(point.lat), Number(point.lng)] : [51, 10];
  return `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin>
<style>body{margin:0;font:15px system-ui}#map{height:100vh}</style>
<div id="map">${german ? "Karte benötigt Internet" : "Для карты нужен интернет"}</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin></script>
<script>
const center=${JSON.stringify(center)};
if(window.L){
document.querySelector('#map').textContent='';
const map=L.map('map',{attributionControl:false}).setView(center,${point ? 16 : 6});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).addTo(map);
const marker=L.circleMarker(center,{radius:8,color:'#382809',fillColor:'#ffb421',fillOpacity:1});
if(${!!point})marker.addTo(map);
map.on('click',e=>{
 const p=e.latlng.wrap();
 marker.setLatLng(e.latlng).addTo(map);
 const msg=JSON.stringify([p.lat,p.lng]);
 if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(msg);
 else parent.postMessage(msg,'*');
});
}</script>`;
}
