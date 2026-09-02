import { Logger } from 'homebridge';
import * as adhan from 'adhan';
import { PrayerName, resolveEnabledPrayers } from './settings';
import { AdhanConfig } from './platform';

/**
 * Maps the Pi repo's method strings → adhan npm package calculation params.
 * Same seven presets, plus a "Custom" method that uses user-supplied angles.
 */
function getCalculationParams(method: string, config: AdhanConfig): adhan.CalculationParameters {
  const m = (method || 'ISNA').toUpperCase();

  switch (m) {
    case 'MWL':     return adhan.CalculationMethod.MuslimWorldLeague();
    case 'ISNA':    return adhan.CalculationMethod.NorthAmerica();
    case 'EGYPT':   return adhan.CalculationMethod.Egyptian();
    case 'MAKKAH':  return adhan.CalculationMethod.UmmAlQura();
    case 'KARACHI': return adhan.CalculationMethod.Karachi();
    case 'TEHRAN':  return adhan.CalculationMethod.Tehran();
    case 'JAFARI': {
      // Shia Ithna Ashari — not a built-in preset; use custom angles matching praytimes.py
      const p = new adhan.CalculationParameters('Other', 16, 14);
      p.maghribAngle = 4;
      return p;
    }
    case 'CUSTOM': {
      const fajrAngle = config.fajrAngle ?? 18;
      const ishaAngle = config.ishaAngle ?? 17;
      return new adhan.CalculationParameters('Other', fajrAngle, ishaAngle);
    }
    default:
      return adhan.CalculationMethod.NorthAmerica();
  }
}

export class AdhanScheduler {
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(
    private readonly log: Logger,
    private readonly config: AdhanConfig,
    /** Called when a prayer time fires — triggers HomeKit switch + HomePod playback */
    private readonly onPrayer: (prayer: PrayerName) => void,
  ) {}

  /** Start scheduling. Call once from platform's didFinishLaunching handler. */
  start(): void {
    this.scheduleDay();
    this.scheduleMidnightRefresh();
  }

  // ─── Private ──────────────────────────────────────────────────────────────

  private scheduleDay(): void {
    this.clearTimers();

    const coords = new adhan.Coordinates(this.config.latitude, this.config.longitude);
    const params = getCalculationParams(this.config.method, this.config);
    const now    = new Date();
    const times  = new adhan.PrayerTimes(coords, now, params);

    const enabledPrayers = resolveEnabledPrayers(this.config.enabledPrayers);

    this.log.info('─── Prayer schedule for today ──────────────────');
    for (const prayer of enabledPrayers) {
      const prayerDate = times[prayer] as Date;
      const msUntil    = prayerDate.getTime() - now.getTime();

      if (msUntil <= 0) {
        this.log.info(`  ${prayer.padEnd(7)} ${prayerDate.toLocaleTimeString()} (already passed)`);
        continue;
      }

      const minUntil = Math.round(msUntil / 60_000);
      this.log.info(`  ${prayer.padEnd(7)} ${prayerDate.toLocaleTimeString()} (in ${minUntil} min)`);

      const timer = setTimeout(() => {
        this.log.info(`⏰ Prayer time: ${prayer}`);
        this.onPrayer(prayer);
      }, msUntil);

      this.timers.push(timer);
    }
    this.log.info('────────────────────────────────────────────────');
  }

  /** Recalculates at 00:01 each night so times are always fresh. */
  private scheduleMidnightRefresh(): void {
    const now      = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 1, 0);
    const msUntil  = tomorrow.getTime() - now.getTime();

    setTimeout(() => {
      this.log.info('Midnight refresh — recalculating prayer times');
      this.scheduleDay();
      this.scheduleMidnightRefresh(); // re-arm for the following night
    }, msUntil);
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }
}
