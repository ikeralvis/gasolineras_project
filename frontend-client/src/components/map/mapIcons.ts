import L from "leaflet";
import { formatPrice, initialsOf, type PriceTier } from "../../lib/stations";

interface PinOptions {
  price: number | null;
  tier: PriceTier;
  logo: string | null;
  name: string;
  selected: boolean;
  /** A zoom medio se muestra solo el precio; con zoom alto, logo + precio. */
  compact: boolean;
  /** Marca favorita o de socio del usuario. */
  highlighted: boolean;
}

// Los valores interpolados son números formateados, iniciales sin símbolos o URLs de
// imágenes del propio bundle, nunca texto libre de la API.
export function stationPinIcon(o: PinOptions): L.DivIcon {
  const classes = [
    "tg-pin",
    `tg-pin--${o.tier}`,
    o.selected ? "tg-pin--selected" : "",
    o.compact ? "tg-pin--compact" : "",
    o.highlighted ? "tg-pin--member" : "",
  ].filter(Boolean).join(" ");
  const mark = o.compact
    ? ""
    : o.logo
      ? `<span class="tg-pin__logo"><img src="${o.logo}" alt="" draggable="false"></span>`
      : `<span class="tg-pin__logo tg-pin__logo--text">${initialsOf(o.name)}</span>`;
  const width = o.compact ? 62 : 92;
  return L.divIcon({
    className: "tg-pin-wrap",
    html: `<div class="${classes}">${mark}<span class="tg-pin__price">${formatPrice(o.price)}</span></div>`,
    iconSize: [width, 38],
    iconAnchor: [width / 2, 38],
  });
}

export function clusterIcon(count: number, minPrice: number | null, tier: PriceTier): L.DivIcon {
  const size = Math.round(Math.min(46 + Math.log2(count + 1) * 3.2, 74));
  const label = count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1).replace(".", ",")}k` : String(count);
  const from = minPrice === null ? "" : `<small>${formatPrice(minPrice, 2)}</small>`;
  return L.divIcon({
    className: "tg-cluster-wrap",
    html: `<div class="tg-cluster tg-cluster--${tier}" style="--s:${size}px"><b>${label}</b>${from}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export const userLocationIcon = L.divIcon({
  className: "tg-user-wrap",
  html: `<div class="tg-user"><span class="tg-user__pulse"></span><span class="tg-user__dot"></span></div>`,
  iconSize: [44, 44],
  iconAnchor: [22, 22],
});

export const searchPinIcon = L.divIcon({
  className: "tg-search-wrap",
  html: `<div class="tg-search-pin"></div>`,
  iconSize: [30, 38],
  iconAnchor: [15, 36],
});
