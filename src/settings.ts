export const PLATFORM_NAME = 'AdhanHomePod';
export const PLUGIN_NAME = 'homebridge-adhan';

export const PRAYER_NAMES = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerName = typeof PRAYER_NAMES[number];

export const PRAYER_DISPLAY_NAMES: Record<PrayerName, string> = {
  fajr:    'Fajr Adhan',
  dhuhr:   'Dhuhr Adhan',
  asr:     'Asr Adhan',
  maghrib: 'Maghrib Adhan',
  isha:    'Isha Adhan',
};
