import { Logger } from 'homebridge';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { HomePodTarget, PrayerName, resolveHomepods } from './settings';
import { AdhanConfig } from './platform';

// MP3 files bundled with the plugin (media/ at repo root)
const BUNDLED_MEDIA_DIR = path.join(__dirname, '..', 'media');

export class HomePodPlayer {
  private readonly mediaDir: string;
  private readonly atvremoteBin: string;

  constructor(
    private readonly log: Logger,
    private readonly config: AdhanConfig,
  ) {
    // Use custom media path from config, or fall back to bundled files
    this.mediaDir = config.mediaPath?.trim()
      ? config.mediaPath.trim()
      : BUNDLED_MEDIA_DIR;

    // Use explicit path if configured (helps when atvremote isn't in $PATH for Homebridge's env)
    this.atvremoteBin = config.atvremotePath?.trim()
      ? config.atvremotePath.trim()
      : 'atvremote';
  }

  /**
   * Stream the adhan + dua to all configured HomePods simultaneously for the given prayer.
   * Resolves when playback is fully complete (adhan then dua, sequentially per device,
   * but all devices play each file in parallel so they stay in sync).
   */
  async play(prayer: PrayerName): Promise<void> {
    const homepods = resolveHomepods(this.config);
    if (homepods.length === 0) {
      this.log.error('[HomePod] No HomePods configured — nothing to play');
      return;
    }

    const isFajr = prayer === 'fajr';
    const adhanFile = this.selectAdhanFile(isFajr);
    const duaFile = path.join(this.mediaDir, 'after-adhan-dua.mp3');
    const playDua = this.config.playDua ?? true;

    this.log.info(`[HomePod] ▶ ${prayer} — ${path.basename(adhanFile)} → ${homepods.map(h => h.name ?? h.id).join(', ')}`);
    await Promise.all(homepods.map(h => this.streamFile(h, adhanFile)));

    if (playDua) {
      if (fs.existsSync(duaFile)) {
        this.log.info('[HomePod] ▶ after-adhan-dua');
        await Promise.all(homepods.map(h => this.streamFile(h, duaFile)));
      } else {
        this.log.warn(`[HomePod] Dua file not found at ${duaFile} — skipping`);
      }
    }

    this.log.info(`[HomePod] ✓ ${prayer} complete`);
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  /**
   * Mirrors the random-selection logic from the Pi repo:
   * fajr prayers prefer fajr-specific files; regular prayers prefer non-fajr files.
   */
  private selectAdhanFile(isFajr: boolean): string {
    let available: string[] = [];

    if (fs.existsSync(this.mediaDir)) {
      available = fs.readdirSync(this.mediaDir)
        .filter(f => f.startsWith('Adhan') && f.endsWith('.mp3'));
    }

    const fajrFiles    = available.filter(f => f.toLowerCase().includes('fajr'));
    const regularFiles = available.filter(f => !f.toLowerCase().includes('fajr'));

    const pick = (arr: string[]) =>
      path.join(this.mediaDir, arr[Math.floor(Math.random() * arr.length)]);

    if (isFajr) {
      if (fajrFiles.length)    return pick(fajrFiles);
      if (regularFiles.length) return pick(regularFiles);
      return path.join(this.mediaDir, 'Adhan-fajr.mp3');
    } else {
      if (regularFiles.length) return pick(regularFiles);
      if (fajrFiles.length)    return pick(fajrFiles);
      return path.join(this.mediaDir, 'Adhan-Makkah1.mp3');
    }
  }

  /**
   * Calls atvremote to stream a single file to one HomePod via AirPlay.
   * Always resolves (never rejects) so one device/file failure doesn't abort the others.
   */
  private streamFile(homepod: HomePodTarget, filePath: string): Promise<void> {
    return new Promise(resolve => {
      const label = homepod.name ?? homepod.id;

      if (!fs.existsSync(filePath)) {
        this.log.error(`[HomePod] File not found: ${filePath}`);
        return resolve();
      }

      // Build: atvremote [--address <ip>] --id <id> --protocol airplay stream_file <file>
      const args: string[] = [];
      if (homepod.ip?.trim()) {
        args.push('--address', homepod.ip.trim());
      }
      const volume = this.config.volume ?? 50;
      args.push(
        '--id', homepod.id,
        '--protocol', 'airplay',
        `set_volume=${volume}`,
        `stream_file=${filePath}`,
      );

      this.log.debug(`[HomePod:${label}] $ ${this.atvremoteBin} ${args.join(' ')}`);

      const proc = spawn(this.atvremoteBin, args, { env: { ...process.env } });

      proc.stdout.on('data', d => this.log.debug(`[atvremote:${label}] ${d.toString().trim()}`));
      proc.stderr.on('data', d => this.log.warn(`[atvremote:${label}] ${d.toString().trim()}`));

      proc.on('error', err => {
        this.log.error(`[HomePod:${label}] Failed to start atvremote: ${err.message}`);
        this.log.error('  → Is pyatv installed? (pip3 install pyatv)');
        this.log.error(`  → Check atvremotePath in config (current: "${this.atvremoteBin}")`);
        resolve();
      });

      proc.on('close', code => {
        if (code !== 0) {
          this.log.warn(`[HomePod:${label}] atvremote exited with code ${code} for ${path.basename(filePath)}`);
        }
        resolve();
      });
    });
  }
}
