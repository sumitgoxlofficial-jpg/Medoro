"use client";

import { useEffect, useState, useCallback } from "react";
import { PatientPhone } from "./patient-phone";
import { CampusIntro } from "./campus-intro";
import Image from "next/image";
import { ArrowDown, ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { WA } from "@/components/site/brand";
import { useT } from "@/lib/i18n-client";
import styles from "./landing-hero.module.css";

const products = [
  ["Medoro HMS", "Hospital management", "/hms/live-demo-overview.webp", "/hospital"],
  ["Medoro Pharmacy", "Retail pharmacy", "/site/dashboard.webp", "/pharmacy"],
  ["Medoro Distribution", "Wholesale inventory", "/site/dist-dashboard.webp", "/distribution"],
  ["Hospital Automation", "Patient check-in", "/home-media/photos/reception.webp", "/hospital/automation"],
  ["Medoro PharmaFlow", "Prescription pickup", "/home-media/photos/dispensing.webp", "/pharmaflow"],
];

export function LandingHero() {
  const t = useT();
  const [intro,setIntro] = useState(true);
  const finish = useCallback(()=>setIntro(false),[]);
  const [index,setIndex] = useState(0);
  const [playing,setPlaying] = useState(true);
  const [name,description,src,href] = products[index];
  const phone = href==="/pharmaflow"?"pharmaflow":href==="/hospital/automation"?"automation":null;
  useEffect(()=>{
    if (intro || !playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(()=>setIndex(i=>(i+1)%products.length),phone?14500:8500);
    return ()=>window.clearTimeout(timer);
  },[playing,intro,index,phone]);
  function select(i:number){
    setPlaying(false);
    setIndex((i+products.length)%products.length);
  }
  return <section id="hero" className={styles.hero} data-opening={intro || undefined}>
    {intro && <CampusIntro finish={finish}/>}
    <div className={styles.district} aria-hidden/>
    <div className={styles.content} onFocusCapture={finish}>
      <div className={styles.label}>● {t("Healthcare operations, connected")}</div>
      <h1>{t("Healthcare software for")}<br/><span>{t("every part of care.")}</span></h1>
      <p>{t("From hospitals and pharmacies to distribution and patient automation, Medoro builds software for the people and teams who keep healthcare moving.")}</p>
      <div className={styles.links}>
        <a href={`${WA}?text=Hi%20Medoro%2C%20I%20would%20like%20a%20demo.`}>{t("Book a Free 10-Min Demo")} <ArrowRight size={17}/></a>
        <a href="#products">{t("Explore all products")} <ArrowDown size={16}/></a>
      </div>
      <small>✓ {t("No credit card required")} &nbsp; · &nbsp; <a href="#story">{t("Follow a patient visit")} ↓</a></small>
      <button type="button" className={styles.replay} onClick={()=>{window.scrollTo({top:0,behavior:"instant"});setIntro(true);}}>{t("Replay intro")} ↻</button>
      <div className={styles.mobileStreet} aria-hidden/>
      <div className={styles.controls}>
        {products.map(([title],i)=><button key={title} aria-pressed={i===index} onClick={()=>select(i)}>{t(title)}</button>)}
        <div className={styles.arrows}>
          0{index+1} / 05
          <button aria-label={t("Previous product")} onClick={()=>select(index-1)}><ArrowLeft size={15}/></button>
          <button aria-label={t(playing?"Pause":"Play")} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={13}/>:<Play size={13}/>}</button>
          <button aria-label={t("Next product")} onClick={()=>select(index+1)}><ArrowRight size={15}/></button>
        </div>
      </div>
      <div data-dashboard className={styles.frame}>
        {phone ? <>
          <a href={href} className={styles.bar}><b>● ● ●</b>{t(name)}<span>{t("Explore")} ↗</span></a>
          <PatientPhone key={phone} product={phone} onInteract={()=>setPlaying(false)}/>
        </> : <a href={href} className="block">
        <div className={styles.bar}><b>● ● ●</b> {t(name)} · {t(description)} <span>● {t("Preview")}</span></div>
        <Image key={src} src={src} alt={t(name)} width={1440} height={900} unoptimized priority={index===0}/>
        </a>}
      </div>
    </div>
  </section>;
}
