export const PLATFORM_NAME = 'AdhanHomePod';
export const PLUGIN_NAME = 'homebridge-adhanpod';

export const PRAYER_NAMES = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerName = typeof PRAYER_NAMES[number];

export const PRAYER_DISPLAY_NAMES: Record<PrayerName, string> = {
  fajr:    'Fajr Adhan',
  dhuhr:   'Dhuhr Adhan',
  asr:     'Asr Adhan',
  maghrib: 'Maghrib Adhan',
  isha:    'Isha Adhan',
};

/** Returns the configured prayers to schedule/announce, defaulting to all five. */
export function resolveEnabledPrayers(enabledPrayers?: PrayerName[]): PrayerName[] {
  if (!enabledPrayers || enabledPrayers.length === 0) {
    return [...PRAYER_NAMES];
  }
  return PRAYER_NAMES.filter(p => enabledPrayers.includes(p));
}

export interface HomePodTarget {
  /** Friendly label, e.g. "Kitchen HomePod" — used only for logging */
  name?: string;
  /** Device ID from `atvremote scan` — e.g. "AA:BB:CC:DD:EE:FF" */
  id: string;
  /** Optional but recommended: HomePod's LAN IP for faster discovery */
  ip?: string;
}

/**
 * Resolves the list of HomePods to play on, supporting both the new `homepods`
 * array and the deprecated single `homepodId`/`homepodIp` fields.
 */
export function resolveHomepods(config: {
  homepods?: HomePodTarget[];
  homepodId?: string;
  homepodIp?: string;
}): HomePodTarget[] {
  const configured = (config.homepods ?? []).filter(h => h?.id?.trim());
  if (configured.length > 0) {
    return configured;
  }
  if (config.homepodId?.trim()) {
    return [{ id: config.homepodId.trim(), ip: config.homepodIp?.trim() }];
  }
  return [];
}
