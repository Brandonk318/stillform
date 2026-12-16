import type {
  BillingPlanId,
  BillingState,
  WearableReading,
  WearableSource,
} from '../types/domain';
import { addMonthsIso, makeId, todayIsoDate } from './format';

export const BILLING_PLANS: {
  id: BillingPlanId;
  name: string;
  priceLabel: string;
  cadence: string;
  amountUsd: number;
  summary: string;
  features: string[];
}[] = [
  {
    id: 'free',
    name: 'Free Forever',
    priceLabel: '$0',
    cadence: 'Always free · No card needed',
    amountUsd: 0,
    summary: 'Transparent access to core routines, safety filters, and eyes-free coaching with zero trial traps.',
    features: [
      'All 8 quick targeted micro-routines',
      'Adaptive daily Head-to-Toe flow & micro-tension guard',
      '100% of injury & contraindication guardrails + accessibility modes',
      'Starter tracks: 15-Day Eye Lift, 28-Day Bed Pilates, Wheelchair & Senior tracks',
    ],
  },
  {
    id: 'studio_monthly',
    name: 'Full Studio Monthly',
    priceLabel: '$9.99',
    cadence: 'per month · Pause or cancel in 1 click',
    amountUsd: 9.99,
    summary: 'Every bootcamp, live studio schedule, and offline pack—with zero hidden silos.',
    features: [
      'All 700+ exercises & 1M+ sequence builder configurations',
      '6-Week Full-Face, 28-Day Wall Pilates & 21-Day Tai Chi tracks',
      'Live & on-demand 3–60 min classes + 1-on-1 coach messaging',
      'Unlimited offline routine downloads & cross-device receipt sync',
    ],
  },
  {
    id: 'studio_annual',
    name: 'Full Studio Annual',
    priceLabel: '$69.00',
    cadence: 'per year ($5.75/mo) · Pause or cancel in 1 click',
    amountUsd: 69,
    summary: 'Best calm yearly rate with identical one-click pause and cancel freedom.',
    features: [
      'Everything in Full Studio Monthly',
      'Save 42% compared to monthly billing',
      'One-click pause up to 3 months without losing streaks or data',
      'Portable JSON backup & cross-platform receipt restore',
    ],
  },
];

export function switchBillingPlan(current: BillingState, planId: BillingPlanId): BillingState {
  if (planId === 'free') {
    return {
      ...current,
      planId: 'free',
      status: 'free',
      renewalDate: null,
      pausedUntil: null,
      pauseMonths: 0,
      canceledAt: null,
    };
  }
  const plan = BILLING_PLANS.find((p) => p.id === planId)!;
  const renewalDate = addMonthsIso(planId === 'studio_annual' ? 12 : 1);
  return {
    ...current,
    planId,
    status: 'active',
    renewalDate,
    pausedUntil: null,
    pauseMonths: 0,
    canceledAt: null,
    receipts: [
      {
        id: makeId('rcpt'),
        date: todayIsoDate(),
        platform: 'web_local',
        description: `${plan.name} (local sandbox receipt)`,
        amountUsd: plan.amountUsd,
        status: 'paid',
      },
      ...current.receipts,
    ],
  };
}

export function pauseBilling(current: BillingState, months: 1 | 2 | 3): BillingState {
  if (current.status !== 'active') return current;
  const pausedUntil = addMonthsIso(months);
  return {
    ...current,
    status: 'paused',
    pausedUntil,
    pauseMonths: months,
    renewalDate: pausedUntil,
    receipts: [
      {
        id: makeId('rcpt'),
        date: todayIsoDate(),
        platform: 'web_local',
        description: `Subscription paused for ${months} month${months > 1 ? 's' : ''} (streak preserved)`,
        amountUsd: 0,
        status: 'paused',
      },
      ...current.receipts,
    ],
  };
}

export function resumeBilling(current: BillingState): BillingState {
  if (current.status !== 'paused' && current.status !== 'canceled') return current;
  const months = current.planId === 'studio_annual' ? 12 : 1;
  return {
    ...current,
    status: current.planId === 'free' ? 'free' : 'active',
    pausedUntil: null,
    pauseMonths: 0,
    canceledAt: null,
    renewalDate: current.planId === 'free' ? null : addMonthsIso(months),
  };
}

export function cancelBilling(current: BillingState): BillingState {
  if (current.planId === 'free') return current;
  return {
    ...current,
    status: 'canceled',
    canceledAt: todayIsoDate(),
    pausedUntil: null,
    pauseMonths: 0,
  };
}

export function restoreSampleReceipt(current: BillingState, platform: 'ios_app_store' | 'google_play' | 'web_local'): BillingState {
  const renewalDate = addMonthsIso(12);
  return {
    ...current,
    planId: 'studio_annual',
    status: 'active',
    renewalDate,
    pausedUntil: null,
    canceledAt: null,
    receipts: [
      {
        id: makeId('rcpt'),
        date: todayIsoDate(),
        platform,
        description: `Cross-platform receipt restore preview (${platform.replace(/_/g, ' ')})`,
        amountUsd: 0,
        status: 'restored',
      },
      ...current.receipts,
    ],
  };
}

export function simulateWearableSync(source: WearableSource): WearableReading {
  const baseHr = source === 'apple_health' ? 61 : source === 'garmin' ? 58 : 63;
  return {
    source,
    syncedAt: new Date().toISOString(),
    restingHrBpm: baseHr + Math.floor(Math.random() * 4),
    stepsToday: 4280 + Math.floor(Math.random() * 1900),
    mindfulMin: 12,
    sleepHours: 7.4,
    isSimulated: true,
  };
}

export function parseWearableJsonImport(rawText: string, source: WearableSource): WearableReading | null {
  try {
    const obj = JSON.parse(rawText) as Record<string, unknown>;
    const hr = Number(obj.restingHrBpm ?? obj.restingHeartRate ?? obj.heartRate ?? 62);
    const steps = Number(obj.stepsToday ?? obj.steps ?? 0);
    const mindful = Number(obj.mindfulMin ?? obj.mindfulMinutes ?? 0);
    const sleep = Number(obj.sleepHours ?? obj.sleep ?? 7);
    if (Number.isNaN(hr) || Number.isNaN(steps)) return null;
    return {
      source,
      syncedAt: new Date().toISOString(),
      restingHrBpm: Math.max(35, Math.min(140, Math.round(hr))),
      stepsToday: Math.max(0, Math.round(steps)),
      mindfulMin: Math.max(0, Math.round(mindful)),
      sleepHours: Math.max(0, Math.min(18, Number(sleep.toFixed(1)))),
      isSimulated: false,
    };
  } catch {
    return null;
  }
}

export function generateLocalCoachReply(coachName: string, userText: string): string {
  const lower = userText.toLowerCase();
  if (/jaw|tmj|clench|pop|click/.test(lower)) {
    return `[Local preview reply · ${coachName}] Whenever your jaw clicks or feels tight, skip wide-open or resisted moves and lean on Warm Masseter Release, Temple-to-Jaw Vertical Sweep, and Resonant Hum. Keep lips closed and back teeth lightly apart.`;
  }
  if (/neck|pillow|headache|cervical|crunch/.test(lower)) {
    return `[Local preview reply · ${coachName}] Make sure "Neck care" is toggled on in Safety & Settings—that hides all head-lifting bed crunches automatically. Rest the back of your head on a low pillow and try Supine Towel Chin-Support Hold.`;
  }
  if (/oil|slip|serum|skin|red/.test(lower)) {
    return `[Local preview reply · ${coachName}] Any gentle non-comedogenic moisturizer or 2–3 drops of squalane/jojoba oil works well for slip. Pressure for lymphatic gliding should feel barely heavier than a coin resting on skin.`;
  }
  if (/eye|puff|squint|crow/.test(lower)) {
    return `[Local preview reply · ${coachName}] Rest your ring fingers lightly along the outer bony corners during lower-lid lifts so the skin stays calm, and always finish with Warm Eye Palming. Avoid strong squeezing if you have eye-pressure concerns.`;
  }
  return `[Local preview reply · ${coachName}] Thanks for sharing! Keep effort around an easy 4 out of 10 with smooth nasal breathing, and feel free to tap "Swap Move" or "Easier" mid-session anytime. Connect a live backend later to chat directly with a human coach.`;
}
