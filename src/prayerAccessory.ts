import {
  PlatformAccessory,
  Service,
  CharacteristicValue,
} from 'homebridge';
import { AdhanHomePodPlatform } from './platform';
import { PrayerName } from './settings';

/**
 * One HomeKit Switch accessory per prayer (Fajr, Dhuhr, Asr, Maghrib, Isha).
 *
 * Behaviour:
 *  - Tapping ON in the Home app triggers immediate HomePod playback.
 *  - The switch auto-turns OFF when playback finishes.
 *  - The automatic scheduler also calls triggerPlay() at prayer time,
 *    which momentarily flips the switch ON → OFF so automations fire too.
 */
export class AdhanPrayerAccessory {
  private readonly service: Service;
  private isPlaying = false;

  constructor(
    private readonly platform: AdhanHomePodPlatform,
    private readonly accessory: PlatformAccessory,
    private readonly prayer: PrayerName,
  ) {
    // Accessory info
    accessory
      .getService(platform.Service.AccessoryInformation)!
      .setCharacteristic(platform.Characteristic.Manufacturer, 'homebridge-adhan')
      .setCharacteristic(platform.Characteristic.Model, 'Adhan Prayer Switch')
      .setCharacteristic(platform.Characteristic.SerialNumber, `adhan-${prayer}`);

    // Switch service
    this.service =
      accessory.getService(platform.Service.Switch) ??
      accessory.addService(platform.Service.Switch);

    this.service.getCharacteristic(platform.Characteristic.On)
      .onGet(this.handleGet.bind(this))
      .onSet(this.handleSet.bind(this));
  }

  /** Called by the scheduler when prayer time fires. */
  triggerPlay(): void {
    if (this.isPlaying) {
      this.platform.log.warn(`[${this.prayer}] Already playing — skipping duplicate trigger`);
      return;
    }

    this.isPlaying = true;
    this.service.updateCharacteristic(this.platform.Characteristic.On, true);

    this.platform.player
      .play(this.prayer)
      .finally(() => {
        this.isPlaying = false;
        this.service.updateCharacteristic(this.platform.Characteristic.On, false);
      });
  }

  // ─── HomeKit handlers ────────────────────────────────────────────────────

  private handleGet(): CharacteristicValue {
    return this.isPlaying;
  }

  private handleSet(value: CharacteristicValue): void {
    if (value as boolean) {
      // User tapped ON — start playback
      this.triggerPlay();
    }
    // Tapping OFF while playing is ignored (atvremote doesn't support mid-stream stop cleanly)
  }
}
