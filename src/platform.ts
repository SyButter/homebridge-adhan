import {
  API,
  Characteristic,
  DynamicPlatformPlugin,
  Logger,
  PlatformAccessory,
  PlatformConfig,
  Service,
} from 'homebridge';
import {
  PLATFORM_NAME,
  PLUGIN_NAME,
  PRAYER_DISPLAY_NAMES,
  PrayerName,
  HomePodTarget,
  resolveHomepods,
  resolveEnabledPrayers,
} from './settings';
import { AdhanPrayerAccessory } from './prayerAccessory';
import { AdhanScheduler } from './adhanScheduler';
import { HomePodPlayer } from './homepodPlayer';

export interface AdhanConfig extends PlatformConfig {
  latitude: number;
  longitude: number;
  /** MWL | ISNA | Egypt | Makkah | Karachi | Tehran | Jafari | Custom */
  method: string;
  /** Fajr angle in degrees, used only when method is "Custom" */
  fajrAngle?: number;
  /** Isha angle in degrees, used only when method is "Custom" */
  ishaAngle?: number;
  /** One or more HomePods to play on simultaneously */
  homepods: HomePodTarget[];
  /** @deprecated use `homepods` instead — kept for backward compatibility */
  homepodId?: string;
  /** @deprecated use `homepods` instead — kept for backward compatibility */
  homepodIp?: string;
  /** Full path to atvremote binary, e.g. /home/user/.local/bin/atvremote */
  atvremotePath?: string;
  /** Optional: path to a folder with custom Adhan MP3 files */
  mediaPath?: string;
  /** Volume level for HomePod playback (0–100, default: 50) */
  volume?: number;
  /** Which prayers to announce/schedule. Defaults to all five. */
  enabledPrayers?: PrayerName[];
  /** Play the after-adhan dua once the adhan finishes. Default true. */
  playDua?: boolean;
  /** Set true to suppress automatic scheduling (manual-trigger only) */
  disableAutoPlay?: boolean;
}

export class AdhanHomePodPlatform implements DynamicPlatformPlugin {
  public readonly Service: typeof Service;
  public readonly Characteristic: typeof Characteristic;

  /** Accessories restored from Homebridge's persistent cache */
  private readonly cachedAccessories: PlatformAccessory[] = [];

  /** Live accessory wrappers, keyed by prayer name */
  private readonly prayerAccessories = new Map<PrayerName, AdhanPrayerAccessory>();

  /** Shared player — one instance, used by both accessories and the scheduler */
  public readonly player: HomePodPlayer;

  constructor(
    public readonly log: Logger,
    public readonly config: AdhanConfig,
    public readonly api: API,
  ) {
    this.Service        = this.api.hap.Service;
    this.Characteristic = this.api.hap.Characteristic;
    this.player         = new HomePodPlayer(this.log, this.config);

    this.log.debug('Plugin initialised:', PLUGIN_NAME);

    // Homebridge fires this once the accessory cache has been loaded
    this.api.on('didFinishLaunching', () => {
      this.validateConfig();
      this.syncAccessories();
      if (!this.config.disableAutoPlay) {
        this.startScheduler();
      } else {
        this.log.info('Auto-play is disabled — accessories are manual-trigger only');
      }
    });
  }

  /** Called by Homebridge for each accessory it finds in its cache */
  configureAccessory(accessory: PlatformAccessory): void {
    this.log.info('Restoring from cache:', accessory.displayName);
    this.cachedAccessories.push(accessory);
  }

  // ─── Private ──────────────────────────────────────────────────────────────

  private validateConfig(): void {
    const c = this.config;
    if (!c.latitude || !c.longitude) {
      this.log.error('latitude and longitude are required in config — plugin will not schedule prayers');
    }
    if (resolveHomepods(c).length === 0) {
      this.log.error('At least one HomePod is required — run `atvremote scan` to find your HomePod Device ID');
    }
  }

  /** Create/restore one Switch accessory for each enabled prayer */
  private syncAccessories(): void {
    const toKeep: string[] = [];
    const enabledPrayers = resolveEnabledPrayers(this.config.enabledPrayers);

    for (const prayer of enabledPrayers) {
      const uuid        = this.api.hap.uuid.generate(`${PLUGIN_NAME}-${prayer}`);
      const displayName = PRAYER_DISPLAY_NAMES[prayer];
      toKeep.push(uuid);

      const cached = this.cachedAccessories.find(a => a.UUID === uuid);

      if (cached) {
        this.log.info('Restoring accessory:', displayName);
        this.prayerAccessories.set(prayer, new AdhanPrayerAccessory(this, cached, prayer));
      } else {
        this.log.info('Registering new accessory:', displayName);
        const accessory = new this.api.platformAccessory(displayName, uuid);
        this.prayerAccessories.set(prayer, new AdhanPrayerAccessory(this, accessory, prayer));
        this.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, [accessory]);
      }
    }

    // Remove any stale cached accessories (e.g. from a previous config)
    const stale = this.cachedAccessories.filter(a => !toKeep.includes(a.UUID));
    if (stale.length) {
      this.api.unregisterPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, stale);
      this.log.info(`Removed ${stale.length} stale accessor(ies) from cache`);
    }
  }

  private startScheduler(): void {
    if (!this.config.latitude || !this.config.longitude || resolveHomepods(this.config).length === 0) {
      this.log.error('Scheduler not started — missing required config values');
      return;
    }

    const scheduler = new AdhanScheduler(this.log, this.config, (prayer: PrayerName) => {
      this.prayerAccessories.get(prayer)?.triggerPlay();
    });

    scheduler.start();
  }
}
