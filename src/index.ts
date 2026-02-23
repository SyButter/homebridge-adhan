import { API } from 'homebridge';
import { AdhanHomePodPlatform } from './platform';
import { PLATFORM_NAME } from './settings';

/**
 * Entry point — called by Homebridge on startup.
 * Registers the platform so Homebridge knows how to instantiate it.
 */
export default (api: API): void => {
  api.registerPlatform(PLATFORM_NAME, AdhanHomePodPlatform);
};
