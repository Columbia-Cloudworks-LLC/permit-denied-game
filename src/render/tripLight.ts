export const TRIP_LIGHT = {
  'early-morning': 'Sunrise', midday: 'Day', 'golden-hour': 'Sunset', night: 'Night',
} as const;
export type TripLight = keyof typeof TRIP_LIGHT;
export function tripLight(value: string | null): TripLight {
  return value && Object.hasOwn(TRIP_LIGHT, value) ? value as TripLight : 'midday';
}
