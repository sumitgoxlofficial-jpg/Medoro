"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

const PRIVATE_PREFIXES = [
  "/app",
  "/staff",
  "/hms",
  "/dist",
  "/portal",
  "/operating-partner",
  "/certificate",
  "/print",
  "/device",
  "/support",
  "/offline",
  "/offer",
  "/globalcare/portal",
  "/pharmacy/dashboard",
  "/pharmacy/admin",
  "/pharmacy/counters",
  "/pharmacy/kiosk",
  "/pharmacy/orders",
  "/pharmacy/reports",
  "/pharmacy/book",
  "/pharmacy/display",
  "/pharmacy/track",
];

function isPublicSeoPath(path: string | null): boolean {
  if (!path) return true;
  return !PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Loads configured GA4, GTM, or Microsoft Clarity tags strictly on public marketing/SEO pages,
 * passing the server-generated CSP nonce so strict CSP remains intact and private clinical/app screens
 * never leak telemetry to third-party scripts.
 */
export function AnalyticsScripts({
  nonce,
  gaId,
  gtmId,
  clarityId,
}: {
  nonce: string;
  gaId: string | null;
  gtmId: string | null;
  clarityId: string | null;
}) {
  const pathname = usePathname();
  if (!isPublicSeoPath(pathname)) return null;
  if (!gaId && !gtmId && !clarityId) return null;

  return (
    <>
      {gaId ? (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" nonce={nonce} />
          <Script id="medoro-ga4" strategy="afterInteractive" nonce={nonce}>
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}',{anonymize_ip:true});`}
          </Script>
        </>
      ) : null}

      {gtmId ? (
        <Script id="medoro-gtm" strategy="afterInteractive" nonce={nonce}>
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`}
        </Script>
      ) : null}

      {clarityId ? (
        <Script id="medoro-clarity" strategy="afterInteractive" nonce={nonce}>
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityId}");`}
        </Script>
      ) : null}
    </>
  );
}
