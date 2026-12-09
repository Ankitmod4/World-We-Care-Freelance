/**
 * Photos from the screen designs, bundled with the app. Some belong to one
 * place (the gratitude jar on Home, the coin on Progress); the scene renders
 * stand in as covers for posts, events and clips that have no picture.
 */
import { hashString } from "@/theme";

export const ART = {
  gratitudeJar: require("../../assets/art/gratitude-jar.jpg"),
  lighthouse: require("../../assets/art/lighthouse.jpg"),
  lighthouseTile: require("../../assets/art/lighthouse-tile.jpg"),
  coin: require("../../assets/art/coin.jpg"),
  notebook: require("../../assets/art/notebook.jpg"),
  journalOpen: require("../../assets/art/journal-open.jpg"),
  map: require("../../assets/art/map.jpg"),
  circle: require("../../assets/art/circle.jpg"),
  circleNight: require("../../assets/art/circle-night.jpg"),
  cover: require("../../assets/art/cover.jpg"),
  hourglass: require("../../assets/art/hourglass.jpg"),
  window: require("../../assets/art/window.jpg"),
  nightRoom: require("../../assets/art/night-room.jpg"),
  bedroom: require("../../assets/art/bedroom.jpg"),
  calendar: require("../../assets/art/calendar.jpg"),
  candle: require("../../assets/art/candle.jpg"),
  clock: require("../../assets/art/clock.jpg"),
  soup: require("../../assets/art/soup.jpg"),
  bicycle: require("../../assets/art/bicycle.jpg"),
  classroom: require("../../assets/art/classroom.jpg"),
  beach: require("../../assets/art/beach.jpg"),
  wheelchair: require("../../assets/art/wheelchair.jpg"),
  basket: require("../../assets/art/basket.jpg"),
  lounge: require("../../assets/art/lounge.jpg"),
  table: require("../../assets/art/table.jpg"),
} as const;

export type ArtName = keyof typeof ART;

const COVERS: readonly ArtName[] = ["hourglass", "window", "candle", "circle", "lounge", "calendar", "beach", "basket", "bicycle", "classroom", "soup", "bedroom", "table", "clock"];

/** A steady stand-in cover for something without a picture: the same id always gets the same photo. */
export function fallbackArt(id: string | number | null | undefined): number {
  return ART[COVERS[hashString(String(id ?? "")) % COVERS.length]!];
}
