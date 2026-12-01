import { Container, getContainer } from "@cloudflare/containers";

export interface Env {
  AI_SERVICE: DurableObjectNamespace<AiService>;
  CLOUDFLARE_ACCOUNT_ID: string;
  CLOUDFLARE_API_TOKEN: string;
  AZURE_SPEECH_KEY: string;
  AZURE_SPEECH_REGION: string;
  MEDORO_AI_TOKEN: string;
  CF_ASR_LANGUAGE?: string;
}

/** The live-call engine (FastAPI + WebSocket) from ai-service/Dockerfile.cloud. Secrets are handed to the process at start, never baked into the image. */
export class AiService extends Container<Env> {
  defaultPort = 8090;
  sleepAfter = "30m";                 // stop after 30 minutes without traffic; the next call starts it again (a few seconds)
  enableInternet = true;              // it calls api.cloudflare.com and Azure Speech

  constructor(ctx: ConstructorParameters<typeof Container<Env>>[0], env: Env) {
    super(ctx, env);
    this.envVars = {
      CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID,
      CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN,
      AZURE_SPEECH_KEY: env.AZURE_SPEECH_KEY,
      AZURE_SPEECH_REGION: env.AZURE_SPEECH_REGION,
      MEDORO_AI_TOKEN: env.MEDORO_AI_TOKEN,
      CF_ASR_LANGUAGE: env.CF_ASR_LANGUAGE ?? "multi",
    };
  }
}

const instance = (env: Env) => getContainer(env.AI_SERVICE, "main");

export default {
  /** Everything, including the `/realtime` WebSocket upgrade, goes to the one engine instance. The service checks its own tokens and call tickets. */
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!env.CLOUDFLARE_API_TOKEN || !env.MEDORO_AI_TOKEN) return new Response("AI service secrets are not set", { status: 503 });
    return instance(env).fetch(request);
  },
  /** Optional keep-warm: enable the cron in wrangler.jsonc to avoid the cold start before calls. */
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    await instance(env).fetch(new Request("http://container/docs", { method: "HEAD" })).catch(() => {});
  },
} satisfies ExportedHandler<Env>;
