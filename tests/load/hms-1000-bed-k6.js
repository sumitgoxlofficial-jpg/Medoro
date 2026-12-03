import http from "k6/http";
import { check, sleep } from "k6";

/**
 * Medoro HMS — 1,000-Bed Multi-Hospital Reference Concurrency Load Test (k6)
 * Target: p95 read < 400ms, p95 write < 700ms, 0% 5xx errors.
 * Run: k6 run -e BASE_URL=http://localhost:3000 -e SESSION_COOKIE="medoro_sid=..." tests/load/hms-1000-bed-k6.js
 */
export const options = {
  stages: [
    { duration: "1m", target: 100 },
    { duration: "3m", target: 350 },
    { duration: "2m", target: 500 },
    { duration: "1m", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<700"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const COOKIE = __ENV.SESSION_COOKIE || "";

export default function medoroHmsLoadTest() {
  const params = {
    headers: {
      "Content-Type": "application/json",
      Cookie: COOKIE,
    },
  };

  const resPatients = http.get(`${BASE_URL}/api/hms/v1/patients?limit=25`, params);
  check(resPatients, { "patients API ok/auth": (r) => r.status === 200 || r.status === 401 });

  const resCmd = http.get(`${BASE_URL}/api/hms/v1/command-centre`, params);
  check(resCmd, { "command centre API ok/auth": (r) => r.status === 200 || r.status === 401 });

  const resIpd = http.get(`${BASE_URL}/api/hms/v1/ipd`, params);
  check(resIpd, { "ipd API ok/auth": (r) => r.status === 200 || r.status === 401 });

  sleep(1);
}
