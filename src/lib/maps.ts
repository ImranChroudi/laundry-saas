/**
 * Google Maps helpers shared by the admin branch form and the public store.
 *
 * Admins paste any Google Maps link (share link, place link or a plain
 * "lat,lng" pair). We extract the coordinates when possible so the store can
 * render an embedded map; otherwise the link is still kept and opened in a new
 * tab.
 */

export type MapCoords = { lat: number; lng: number };

const NUMBER = String.raw`(-?\d{1,3}(?:\.\d+)?)`;

function toCoords(lat: string, lng: string): MapCoords | null {
  const parsed = { lat: Number(lat), lng: Number(lng) };
  if (!Number.isFinite(parsed.lat) || !Number.isFinite(parsed.lng)) return null;
  if (Math.abs(parsed.lat) > 90 || Math.abs(parsed.lng) > 180) return null;
  return parsed;
}

export function parseMapCoords(
  input: string | null | undefined
): MapCoords | null {
  if (!input) return null;
  const text = input.trim();
  if (!text) return null;

  const patterns = [
    // https://www.google.com/maps/@33.5731,-7.5898,15z
    new RegExp(`@${NUMBER},${NUMBER}`),
    // ...!3d33.5731!4d-7.5898
    new RegExp(`!3d${NUMBER}!4d${NUMBER}`),
    // ?q=33.5731,-7.5898 / ?ll= / ?query= / ?destination= / ?center=
    // (commas are often URL-encoded as %2C in share links)
    new RegExp(
      `[?&](?:q|query|ll|destination|center)=${NUMBER}(?:,|%2C)${NUMBER}`,
      "i"
    ),
    // Plain "33.5731,-7.5898"
    new RegExp(`^${NUMBER},${NUMBER}$`),
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const coords = toCoords(match[1], match[2]);
      if (coords) return coords;
    }
  }
  return null;
}

export function mapLink(coords: MapCoords): string {
  return `https://maps.google.com/?q=${coords.lat},${coords.lng}`;
}

export function mapEmbedUrl(coords: MapCoords): string {
  return `https://maps.google.com/maps?q=${coords.lat},${coords.lng}&z=16&output=embed`;
}

/** WhatsApp number in international format, assuming Moroccan numbers. */
export function whatsappNumber(phone: string | null | undefined): string {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `212${digits.slice(1)}`;
  return digits;
}
