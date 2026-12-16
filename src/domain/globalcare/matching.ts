import { z } from "zod";
import type { GcHospitalVerificationStatus } from "@prisma/client";

export const MatchCriteriaSchema = z.object({
  specialtySlug: z.string().min(2),
  preferredCity: z.string().optional(),
  preferredLanguage: z.string().default("English"),
  maxBudgetInr: z.number().positive().optional(),
  requireAccredited: z.boolean().default(true),
});

export type MatchCriteria = z.infer<typeof MatchCriteriaSchema>;

export interface HospitalMatchCandidate {
  id: string;
  tenantId: string;
  code: string;
  displayName: string;
  city: string;
  state: string;
  verificationStatus: GcHospitalVerificationStatus;
  accreditationBody: string | null;
  accreditationRef: string | null;
  specialties: string[];
  languagesSupported: string[];
  intlBedsCount: number;
  avgResponseHours: number;
  responseSlaHours: number;
  packages: {
    id: string;
    slug: string;
    specialtySlug: string;
    procedureName: string;
    priceMinInrMinor: number;
    priceMaxInrMinor: number;
    priceKind: string;
    expectedStayDays: number;
    expectedRecoveryDays: number;
    inclusions: string[];
    exclusions: string[];
  }[];
}

export interface HospitalRecommendation {
  hospital: HospitalMatchCandidate;
  score: number;
  matchReasons: string[];
  matchingPackage: HospitalMatchCandidate["packages"][number] | null;
  indicativeRangeInr: [number, number] | null;
  notice: string;
}

/**
 * Transparent configurable matching engine:
 * - Strictly excludes unverified / rejected hospitals (`verificationStatus !== "verified"`).
 * - Never labels a hospital as "the best" or guarantees any medical outcome.
 */
export function recommendVerifiedHospitals(
  candidates: HospitalMatchCandidate[],
  rawCriteria: unknown,
): HospitalRecommendation[] {
  const criteria = MatchCriteriaSchema.parse(rawCriteria);
  const cityNorm = criteria.preferredCity?.trim().toLowerCase();
  const langNorm = criteria.preferredLanguage.trim().toLowerCase();

  const verified = candidates.filter((h) => h.verificationStatus === "verified");

  const scored: HospitalRecommendation[] = verified
    .filter((h) => h.specialties.includes(criteria.specialtySlug))
    .map((h) => {
      let score = 35; // Verified baseline + specialty clinical department match
      const reasons: string[] = [
        `Active ${criteria.specialtySlug} department verified under GlobalCare network`,
      ];

      if (h.accreditationBody && h.accreditationBody !== "Unverified") {
        score += 20;
        reasons.push(`Accreditation documented: ${h.accreditationBody}${h.accreditationRef ? ` (${h.accreditationRef})` : ""}`);
      } else if (criteria.requireAccredited) {
        score -= 10;
      }

      if (cityNorm && h.city.toLowerCase() === cityNorm) {
        score += 18;
        reasons.push(`Located in preferred city (${h.city})`);
      }

      if (h.languagesSupported.some((l) => l.toLowerCase().includes(langNorm))) {
        score += 10;
        reasons.push(`International desk supports ${criteria.preferredLanguage}`);
      }

      if (h.avgResponseHours <= 24) {
        score += 10;
        reasons.push(`Historical median desk response ≤ ${h.avgResponseHours}h (SLA ${h.responseSlaHours}h)`);
      }

      const pkg = h.packages.find((p) => p.specialtySlug === criteria.specialtySlug) ?? null;
      const rangeInr: [number, number] | null = pkg
        ? [Math.round(pkg.priceMinInrMinor / 100), Math.round(pkg.priceMaxInrMinor / 100)]
        : null;

      if (pkg && criteria.maxBudgetInr && rangeInr && rangeInr[0] <= criteria.maxBudgetInr) {
        score += 12;
        reasons.push(`Indicative package range starts within budget expectation`);
      }

      return {
        hospital: h,
        score: Math.max(0, Math.min(100, score)),
        matchReasons: reasons,
        matchingPackage: pkg,
        indicativeRangeInr: rangeInr,
        notice: "Match score reflects configured capability & logistics criteria; clinical suitability requires hospital doctor review.",
      };
    });

  return scored.sort((a, b) => b.score - a.score);
}
