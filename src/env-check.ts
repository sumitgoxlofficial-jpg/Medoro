/**
 * Vercel preview deployments: the app's own address is the preview's (links, sign-in origin checks), unless APP_URL
 * is set for previews. Called once at startup, before the checks below.
 */
export function previewDefaults(env: NodeJS.ProcessEnv = process.env) {
  if (env.VERCEL_ENV === "preview" && !env.APP_URL) {
    const host = env.VERCEL_BRANCH_URL || env.VERCEL_URL;
    if (host) env.APP_URL = `https://${host}`;
  }
}

// Fails fast in production when required settings are missing or weak. Names only, never values.
export function checkEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  const problems: string[] = [];
  if (env.ABDM_ENABLED === "true") {
    if (env.ABDM_ENVIRONMENT !== "sandbox" || env.ABDM_SANDBOX_SERVICE !== "true")
      problems.push("ABDM activation requires the isolated sandbox. Production exchange is unavailable.");
    if (env.ABDM_GATEWAY_BASE_URL && env.ABDM_GATEWAY_BASE_URL !== "https://dev.abdm.gov.in")
      problems.push("ABDM_GATEWAY_BASE_URL must use the sandbox gateway.");
    if (env.ABDM_ABHA_BASE_URL && env.ABDM_ABHA_BASE_URL !== "https://abhasbx.abdm.gov.in")
      problems.push("ABDM_ABHA_BASE_URL must use the sandbox ABHA service.");
  }
  if (Object.keys(env).some(k => /^NEXT_PUBLIC_ABDM_/.test(k)))
    problems.push("Keep ABDM configuration server-side.");
  const need = (k: string, why: string) => { if (!env[k]) problems.push(`${k} is not set (${why}).`); };
  need("DATABASE_URL", "PostgreSQL connection");
  if ((env.SESSION_SECRET ?? "").length < 32) problems.push("SESSION_SECRET must be at least 32 characters.");
  if ((env.HOST_KEY ?? "").length < 32) problems.push(`HOST_KEY must be at least 32 characters (seals integration secrets and backup keys).${env.HOST_KEY ? " Upgrading from a shorter key? Move it to HOST_KEY_PREVIOUS and set a new HOST_KEY (docs/DEPLOYMENT.md)." : ""}`);
  else if (env.HOST_KEY === env.SESSION_SECRET) problems.push("HOST_KEY must differ from SESSION_SECRET, so rotating sessions doesn't lock stored secrets.");
  else if (env.HOST_KEY === env.HOST_KEY_PREVIOUS) problems.push("HOST_KEY_PREVIOUS is the old key and must differ from HOST_KEY.");
  if (env.VERCEL || env.RENDER === "true" || env.RENDER_SERVICE_ID) {
    if (env.ABDM_SANDBOX_SERVICE === "true" && !env.APP_URL && env.RENDER_EXTERNAL_URL &&
        /^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(env.RENDER_EXTERNAL_URL)) {
      env.APP_URL = env.RENDER_EXTERNAL_URL;
    }
    previewDefaults(env);
    need("APP_URL", "public address used in links and webhooks");
    need("DIRECT_URL", "session-mode database URL for migrations and live updates");
    if (!!env.SUPABASE_URL !== !!env.SUPABASE_SECRET_KEY) problems.push("Set both SUPABASE_URL and SUPABASE_SECRET_KEY for bucket storage, or neither (files are then kept in the database).");
    if ((env.CRON_SECRET ?? "").length < 16) problems.push("CRON_SECRET must be at least 16 characters (daily backups).");
  }
  if (env.SETUP_TOKEN && env.SETUP_TOKEN.trim().length < 16) problems.push("SETUP_TOKEN must be at least 16 characters; it guards creating the owner account.");
  if (env.RAZORPAY_KEY_ID && (env.RAZORPAY_WEBHOOK_SECRET ?? "").length < 16) problems.push("RAZORPAY_WEBHOOK_SECRET must be set (16+ characters) with RAZORPAY_KEY_ID, or payments are never confirmed.");
  if (env.LICENSE_SERVER_URL && !env.LICENSE_PUBLIC_KEY) problems.push("LICENSE_PUBLIC_KEY is not set, so licences from LICENSE_SERVER_URL can't be verified.");
  for (const k of Object.keys(env)) {
    if (k.startsWith("NEXT_PUBLIC_") && /SECRET|KEY|TOKEN|PASSWORD/.test(k) && k !== "NEXT_PUBLIC_SW") problems.push(`${k} looks like a secret but NEXT_PUBLIC_ variables are sent to browsers. Rename it.`);
  }
  // Sign-in providers: each one is optional, but a half-configured one would fail at the moment someone needs it.
  const needAll = (what: string, ...ks: string[]) => { const miss = ks.filter((k) => !env[k]); if (miss.length) problems.push(`${what} needs ${miss.join(", ")}.`); };
  const mail = (env.MAIL_PROVIDER ?? "").trim().toLowerCase();
  if (mail === "console") problems.push("MAIL_PROVIDER=console prints emails (with reset codes) to the log; use resend, sendgrid or http in production.");
  else if (mail === "resend") needAll("MAIL_PROVIDER=resend", "RESEND_API_KEY", "MAIL_FROM");
  else if (mail === "sendgrid") needAll("MAIL_PROVIDER=sendgrid", "SENDGRID_API_KEY", "MAIL_FROM");
  else if (mail === "http" || mail === "smtp-http") needAll(`MAIL_PROVIDER=${mail}`, "MAIL_HTTP_URL", "MAIL_FROM");
  else if (mail) problems.push(`MAIL_PROVIDER "${mail}" is not one of resend, sendgrid, http.`);
  // DigiLocker (API Setu AuthPartner verification for employees and reference partners): optional, but half-set would fail.
  if (env.DIGILOCKER_CLIENT_ID || env.DIGILOCKER_CLIENT_SECRET || env.DIGILOCKER_BASE) {
    needAll("DigiLocker", "DIGILOCKER_CLIENT_ID", "DIGILOCKER_CLIENT_SECRET", "DIGILOCKER_BASE");
    if (!env.DIGILOCKER_REDIRECT_URI && !env.APP_URL) problems.push("DigiLocker needs APP_URL (or DIGILOCKER_REDIRECT_URI), so DigiLocker knows where to send people back.");
    if (env.DIGILOCKER_SCOPES) {
      const allowed = new Set(["openid", "profile", "address", "files.issueddocs", "issued_docs", "eaadhaar", "partners.PANCR", "partners.ADHAR"]);
      const bad = env.DIGILOCKER_SCOPES.split(/[\s,]+/).map((s) => s.trim()).filter((s) => s && !allowed.has(s));
      if (bad.length) problems.push(`DIGILOCKER_SCOPES includes unapproved or unnecessary scope(s): ${bad.join(", ")}.`);
    }
  }
  if (env.PAN_VERIFY_URL && !(env.APISETU_APP_CLIENT_ID && (env.APISETU_APP_CLIENT_SECRET || env.APISETU_API_KEY))) {
    problems.push("PAN_VERIFY_URL needs APISETU_APP_CLIENT_ID and APISETU_APP_CLIENT_SECRET or APISETU_API_KEY.");
  }
  return problems;
}
