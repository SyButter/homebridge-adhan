# homebridge-adhan

A [Homebridge](https://homebridge.io) plugin that plays the adhan on a **HomePod** at all five daily prayer times via AirPlay.

- Calculates prayer times from your coordinates using any of the seven major methods
- Automatically plays adhan at each prayer time — no cron, no Pi, no relay
- Five HomeKit switches (one per prayer) appear in the Home app for manual on-demand triggering
- Randomly rotates between multiple adhan recordings for variety
- Plays the after-adhan dua after each adhan

**Requirements:** [pyatv](https://pyatv.dev) must be installed on the Homebridge host.

---

## Installation

### 1. Install pyatv on the Homebridge host

```bash
pip3 install pyatv
```

Verify:
```bash
atvremote --version
```

If `atvremote` is not found after installing, note its full path — you'll need it in the config:
```bash
which atvremote          # e.g. /home/user/.local/bin/atvremote
```

### 2. Find your HomePod's Device ID

```bash
atvremote scan
```

Look for your HomePod in the output and copy its **Device ID** (format: `AA:BB:CC:DD:EE:FF`) and **IP address**.

### 3. Pair with your HomePod (one-time)

Run this as the **same user that Homebridge runs as** — credentials are stored per-user:

```bash
atvremote --id AA:BB:CC:DD:EE:FF --protocol airplay pair
```

A PIN will appear on the HomePod. Enter it when prompted. You should only need to do this once.

> **Proxmox / LXC users:** Check which user Homebridge runs as (`ps aux | grep homebridge`), then `su` to that user before running the pair command.

### 4. Install the plugin

Via the Homebridge UI: **Plugins → search "adhan-homepod" → Install**

Or via CLI:
```bash
npm install -g homebridge-adhan
```

### 5. Configure

Add the platform to your Homebridge `config.json`, or use the Homebridge UI config editor:

```json
{
  "platforms": [
    {
      "platform": "AdhanHomePod",
      "name": "Adhan HomePod",
      "latitude": 40.7128,
      "longitude": -74.0060,
      "method": "ISNA",
      "homepodId": "AA:BB:CC:DD:EE:FF",
      "homepodIp": "192.168.1.42"
    }
  ]
}
```

Restart Homebridge. Five switches — **Fajr Adhan**, **Dhuhr Adhan**, **Asr Adhan**, **Maghrib Adhan**, **Isha Adhan** — will appear in the Home app.

---

## Configuration Reference

| Field | Required | Description |
|---|---|---|
| `latitude` | ✅ | Your latitude (e.g. `40.7128`) |
| `longitude` | ✅ | Your longitude (e.g. `-74.0060`) |
| `method` | ✅ | Calculation method (see below) |
| `homepodId` | ✅ | HomePod Device ID from `atvremote scan` |
| `homepodIp` | — | HomePod LAN IP — optional but speeds up discovery |
| `atvremotePath` | — | Full path to `atvremote` binary if not in Homebridge's `$PATH` |
| `mediaPath` | — | Path to a folder with custom MP3 files (defaults to bundled files) |
| `disableAutoPlay` | — | `true` to suppress automatic scheduling (manual switches only) |

### Calculation Methods

| Value | Description |
|---|---|
| `ISNA` | Islamic Society of North America *(default)* |
| `MWL` | Muslim World League |
| `Egypt` | Egyptian General Authority of Survey |
| `Makkah` | Umm al-Qura University |
| `Karachi` | University of Islamic Sciences, Karachi |
| `Tehran` | Institute of Geophysics, University of Tehran |
| `Jafari` | Shia Ithna Ashari |

---

## Custom Audio Files

By default the plugin uses the bundled recordings in `media/`:

| File | Used for |
|---|---|
| `Adhan-fajr.mp3` | Fajr (preferred) |
| `Adhan-Makkah1.mp3` | Regular prayers |
| `Adhan-Madinah.mp3` | Regular prayers (rotated randomly) |
| `Adhan-MarwanAlQasas.mp3` | Regular prayers (rotated randomly) |
| `Adhan-OmarHishamAlArabi.mp3` | Regular prayers (rotated randomly) |
| `after-adhan-dua.mp3` | Played after every adhan |

To use your own files, set `mediaPath` to a folder containing any combination of:
- `Adhan*.mp3` — any file starting with `Adhan` is eligible for random selection
- Files with `fajr` in the name are preferred for Fajr prayer
- `after-adhan-dua.mp3` — dua played after each adhan

---

## Troubleshooting

**Switches appear but nothing plays**
- Check the Homebridge log for `[HomePod]` and `[atvremote]` lines
- Run the `atvremote` command manually from the terminal to confirm it works:
  ```bash
  atvremote --id AA:BB:CC:DD:EE:FF --protocol airplay stream_file /path/to/Adhan-Makkah1.mp3
  ```

**`atvremote: command not found` in Homebridge log**
- Set `atvremotePath` in config to the full path returned by `which atvremote`

**Auth/credentials error**
- Re-run the pair command **as the user Homebridge runs as** (see installation step 3)

**Wrong prayer times**
- Double-check `latitude`, `longitude`, and `method` in config
- Make sure the system timezone on the Homebridge host is set correctly:
  ```bash
  timedatectl          # Linux
  ```

---

## Architecture

```
Homebridge (your LXC / host)
  ├── adhanScheduler.ts  — calculates times, fires setTimeout for each prayer
  ├── prayerAccessory.ts — one HomeKit Switch per prayer
  ├── homepodPlayer.ts   — spawns atvremote to stream MP3 via AirPlay
  └── media/             — bundled MP3 files
         ↓
      atvremote  →  HomePod (AirPlay)
```

Prayer times are recalculated daily at 00:01. The scheduler only needs Homebridge to be running — no cron jobs, no Raspberry Pi.
