/** Raw result from the native module. Raw ids stay in JS memory only until hashed. */
export interface RawHit { id: string; rssi: number; hearby?: boolean }

export interface NativeRadioPrint {
  isSupported(): boolean;
  scanWifi(): Promise<RawHit[]>;
  getCells(): Promise<RawHit[]>;
  scanBle(durationMs: number): Promise<RawHit[]>;
  startAdvertising(tokenHex: string): Promise<boolean>;
  stopAdvertising(): void;
}
