import type { DistanceBand, Trade, BookingState, SignalLevel } from '@hearby/shared';

export type Role = 'resident' | 'worker' | 'both';
export interface SessionUser { id: string; handle: string; role: Role; trade: Trade | null }
export interface Session { token: string; user: SessionUser; lat?: number; lng?: number; demo?: boolean }

export interface ChannelPerson {
  handle: string; role: string; trade: Trade | null; distanceBand: DistanceBand;
  jobs: number; verifiedJobs: number; trustLevel: string;
  /** RadioPrint matched this person's radio sky (Android phones). */
  radioConfirmed?: boolean; radioLevel?: 'building' | 'street' | null;
  /** Average present-verified stars (one decimal), null until rated. */
  rating?: number | null;
}
export interface ChannelInfo { geohash7: string; memberCount: number; signalLevel: SignalLevel; people: ChannelPerson[] }

export interface Offer {
  id: string; jobId: string; trade: Trade; description: string; distanceBand: DistanceBand;
  priceMinPaise: number; priceMaxPaise: number; expiresAt: string;
}

export interface BookingDetail {
  id: string; state: BookingState; proofMethod?: 'radio' | 'sound' | 'code' | null; autopilot?: boolean; pricePaise: number; commissionPaise: number | null;
  workerPayoutPaise: number | null; isOutOfRange: boolean; rating: number | null;
  trade: Trade; description: string; workerHandle: string; residentHandle: string;
  workerTrade: Trade; workerRating: number | null; workerTrustLevel: string; workerVerifiedJobs: number; workerJobs: number;
  acceptedAt: string | null; onTheWayAt: string | null; arrivedAt: string | null; doneAt: string | null;
}

export interface ChatMsg { id: string; senderHandle: string; body: string; sentAt: string }
export interface DemandCellDto { geohash7: string; trade: Trade; jobCount: number; lastJobAt: string }
export interface Earnings {
  today: { payoutPaise: number; commissionPaise: number; jobCount: number };
  allTime: { payoutPaise: number; commissionPaise: number; jobCount: number };
  trustLevel: string; verifiedJobs: number; averageRating: string | null;
}
