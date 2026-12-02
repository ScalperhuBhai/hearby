import { Platform } from 'react-native';
import { createRadioPrint } from '../../../modules/radioprint';
import { loadNative } from '../../../modules/radioprint/native';
import { RADIOPRINT_FLAG } from './index';

let shared: ReturnType<typeof createRadioPrint> | null = null;
/** One radio per app run. Only this file reaches the native binding (kept out of unit tests). */
export function sharedRadio() {
  shared ??= createRadioPrint({ native: loadNative(), platform: Platform.OS, enabled: RADIOPRINT_FLAG });
  return shared;
}
