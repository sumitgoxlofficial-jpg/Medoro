"use client";

import { TrendTrace } from "@/components/ui/trend-trace";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./dashboard-preview.module.css";

// Coordinates are in the original 16:10 demo captures, normalized to 2000 × 1250.
// Reveal the actual bars, preserving the figures and localized labels in the captures.
const captures = {
  pharmacy: { columns: 3, top: 211, bottom: 554, chart: [382, 630, 739, 228], count: 14, split: 1155, lower: 1015 },
  distribution: { columns: 4, top: 201, bottom: 378, chart: [385, 496, 1010, 244], count: 30, split: 1433, lower: 876 },
  hospital: { columns: 4, top: 247, bottom: 376, chart: [450, 469, 823, 258], count: 6, split: 1304, lower: 814 },
};

// Relative bar heights from the two public samples, not live sales amounts.
const retailBars = [35, 37, 40, 41, 50, 49, 37, 37, 39, 35, 76, 82, 0, 178];
const wholesaleBars = [65,196,0,93,148,151,123,144,50,0,93,137,55,191,154,158,0,140,151,158,208,162,154,0,203,112,108,84,68,123];

export function DashboardPreview({ src, alt, priority, waiting = false, launch = false }: {
  src: string; alt: string; priority?: boolean; waiting?: boolean; launch?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(false);
  const hospital = src.startsWith("/hms/");
  const distribution = src.includes("dist-dashboard");
  const { columns, top, bottom, chart, count, split, lower } =
    hospital ? captures.hospital : distribution ? captures.distribution : captures.pharmacy;
  const [x, y, width, height] = chart;

  useEffect(() => {
    if (waiting || !loaded || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.12 });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, [waiting, loaded]);

  return (
    <div ref={frame} className={styles.frame} data-launch={launch || undefined} data-ready={visible && !waiting || undefined}>
      <Image src={src} alt={alt} width={2000} height={1250} unoptimized priority={priority}
        onLoad={() => setLoaded(true)} />
      {hospital ? (
        <svg aria-hidden="true" viewBox="0 0 2000 1250" className={styles.occupancy}>
          <circle cx="1450" cy="607" r="57" stroke="currentColor" strokeWidth="5" opacity=".12" />
          <circle cx="1450" cy="607" r="57" stroke="currentColor" strokeWidth="5" pathLength="100"
            strokeDasharray="100" strokeDashoffset="78" transform="rotate(-90 1450 607)" />
        </svg>
      ) : (
        <div className={distribution ? styles.wholesale : styles.retail}>
          <TrendTrace values={distribution ? wholesaleBars : retailBars} />
        </div>
      )}
      <svg aria-hidden="true" viewBox="0 0 2000 1250" className={styles.layers}>
        {Array.from({ length: columns }, (_, i) => (
          <g key={i} className={styles.tile} transform={`translate(${352 + i * 1610 / columns} ${top})`}
            style={{ animationDelay: (launch ? 520 : 0) + i * 95 + "ms" }}>
            <rect width={1610 / columns} height={bottom - top} />
            {launch && Array.from({ length: hospital || distribution ? 1 : 2 }, (_, row) => (
              <g key={row} transform={`translate(12 ${row * (bottom - top) / 2})`}>
                <rect width={1610 / columns - 24} height={(bottom - top) / (hospital || distribution ? 1 : 2) - 8} rx="14" fill="white" />
                <rect x="24" y="25" width="172" height="17" rx="8" fill="#e8eeee" />
                <rect x="24" y="64" width="111" height="29" rx="9" fill="#d7e6e4" />
              </g>
            ))}
          </g>
        ))}
        <rect className={styles.panel} style={{ animationDelay: launch ? "890ms" : "220ms" }} x={352} y={bottom} width={split - 352} height={lower - bottom} />
        <rect className={styles.panel} x={split} y={bottom} width={1970 - split} height={lower - bottom}
          style={{ animationDelay: launch ? "1040ms" : "320ms" }} />
        <g className={styles.panel} style={{ animationDelay: launch ? "1300ms" : "420ms" }}>
          <rect x="352" y={lower} width="1618" height={1250 - lower} />
          {launch && [0, 1, 2].map(row => (
            <g key={row} transform={`translate(380 ${lower + 42 + row * 60})`} fill="#e1ebea">
              <rect width={280 - row * 42} height="18" rx="9" />
              <rect x="560" width="196" height="18" rx="9" />
              <rect x="995" width="135" height="18" rx="9" />
              <rect x="1390" width="126" height="18" rx="9" />
            </g>
          ))}
        </g>
        {Array.from({ length: count }, (_, i) => (
          <rect key={i} className={styles.bar} x={x + i * width / count} y={y} width={width / count + 1}
            height={height} style={{ animationDelay: (launch ? 1110 : 440) + i * 480 / count + "ms" }} />
        ))}
        {hospital && <circle className={styles.ring} cx="1450" cy="607" r="81"
          pathLength="100" strokeDasharray="100" transform="rotate(-90 1450 607)" />}
        {launch && <>
          <rect className={styles.loading} x="325" y="66" width="1675" height="6" fill="#008875" />
          <g transform={hospital ? undefined : "translate(0 -55)"}>
          <g className={styles.pointer}>
            <circle className={styles.tap} r="36" fill="none" stroke="#008875" strokeWidth="5" />
            <path d="M0 0 L12 53 L22 37 L36 58 L46 51 L32 31 L52 28 Z"
              stroke="white" strokeWidth="4" strokeLinejoin="round" fill="#183432" />
          </g>
          </g>
        </>}
      </svg>
    </div>
  );
}
