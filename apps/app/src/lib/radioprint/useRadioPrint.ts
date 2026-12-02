import { useEffect } from 'react';
import { publishPrint, radioConsent, radioPrintSupported } from './index';
import { sharedRadio } from './shared';
import { api } from '../api';

/** While the app is open and the user opted in, publish a hashed print every 60 s (Android only). */
export function useRadioPrintPublisher(token: string | undefined, demo: boolean | undefined, userId?: string): void {
  useEffect(() => {
    if (!token || demo || !radioPrintSupported() || !radioConsent()) return;
    const radio = sharedRadio();
    if (!radio.available) return;
    let stop = false;
    const tick = () => { if (!stop) void publishPrint(token, { radio, call: api }, userId); };
    tick();
    const t = setInterval(tick, 60_000);
    return () => { stop = true; clearInterval(t); radio.stopAdvertising(); };
  }, [token, demo, userId]);
}
