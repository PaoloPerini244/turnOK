import { z } from 'zod';

export const healthLiveSchema = z.object({ status: z.literal('OK') });
export type HealthLive = z.infer<typeof healthLiveSchema>;

export const healthReadySchema = z.object({
  status: z.literal('OK'),
  database: z.literal('UP'),
});
export type HealthReady = z.infer<typeof healthReadySchema>;
