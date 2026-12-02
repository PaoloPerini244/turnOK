import { runCron, type Env } from './run.ts';

/** Worker de cron de turnOK (ver 🔌 Servicios externos › Cloudflare Worker). */
export default {
  scheduled(controller, env, ctx) {
    ctx.waitUntil(runCron(controller.cron, env));
  },
} satisfies ExportedHandler<Env>;
