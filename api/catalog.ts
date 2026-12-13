import { FEE_SCHEDULE, KYC_TIERS, MIN_TRANSFER_KZ } from './_lib/policy.js';
import { STATIC_AGENTS, STATIC_MERCHANTS } from './_lib/store.js';

export async function GET(): Promise<Response> {
  return Response.json(
    {
      ok: true,
      agents: STATIC_AGENTS,
      merchants: STATIC_MERCHANTS,
      feeSchedule: FEE_SCHEDULE,
      kycTiers: KYC_TIERS,
      minTransferKz: MIN_TRANSFER_KZ,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    }
  );
}
