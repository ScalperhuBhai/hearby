import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { NativeRadioPrint } from './src-types';

/** The Kotlin module on Android, null everywhere else (web, iOS, Expo Go, tests). */
export function loadNative(): NativeRadioPrint | null {
  if (Platform.OS !== 'android') return null;
  try { return requireOptionalNativeModule<NativeRadioPrint>('RadioPrint'); } catch { return null; }
}
