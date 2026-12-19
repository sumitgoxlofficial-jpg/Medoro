"use client";

import { DashboardPreview } from "@/components/site/dashboard-preview";
import { useEffect, useState, useCallback, useRef } from "react";
import { PatientPhone } from "./patient-phone";
import { CampusIntro } from "./campus-intro";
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
  const [replay, setReplay] = useState(0);
  const [playing,setPlaying] = useState(true);
  const track = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const el = track.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let previous = -1;
    function measure() {
      frame = 0;
      const top = el.getBoundingClientRect().top;
      const distance = Math.max(1, top + window.scrollY - 112);
      const progress = motion.matches ? 0 : Math.max(0, Math.min(1, window.scrollY / distance));
      if (progress !== previous) {
        el.style.setProperty("--expand", String(progress * progress * (3 - 2 * progress)));
        previous = progress;
      }
      setInView(top < innerHeight * .87 && top + el.offsetHeight > 72 && !document.hidden);
      if (top < innerHeight * .49) setOpened(true);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("visibilitychange", schedule);
    motion.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("visibilitychange", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, []);

  const [name,description,src,href] = products[index];
  const phone = href==="/pharmaflow"?"pharmaflow":href==="/hospital/automation"?"automation":null;
  useEffect(()=>{
    if (intro || !inView || !playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(()=>{setOpened(true);setIndex(i=>(i+1)%products.length);},phone?14500:8500);
    return ()=>window.clearTimeout(timer);
  },[playing,intro,index,phone,inView]);
  function select(i:number){
    if (i === index) setReplay(n => n + 1);
    setOpened(true);
    setPlaying(false);
    setIndex((i+products.length)%products.length);
  }
  return <section id="hero" className={styles.hero} data-opening={intro || undefined}>
    {intro && <CampusIntro finish={finish}/>}
    <div className={styles.district} data-moving={playing && !intro && inView} aria-hidden>
      <svg className={styles.pulse} viewBox="0 0 400 70" preserveAspectRatio="none" fill="none">
        <defs><path id="medoro-hero-pulse" pathLength="100" d="M0 42 H38 Q45 29 52 42 H70 L76 49 85 11 94 61 101 42 H130 Q143 24 156 42 H258 Q266 32 274 42 H302 L310 52 318 9 328 60 337 42 H357 Q368 26 379 42 H400" /></defs>
        <use href="#medoro-hero-pulse" opacity=".16" />
        <use href="#medoro-hero-pulse" />
      </svg>
    </div>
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

      <div className={styles.controls}>
        <select className={styles.productPicker} aria-label={t("Products")} value={index}
          onChange={event => select(Number(event.target.value))}>
          {products.map(([title], i) => <option key={title} value={i}>{t(title)}</option>)}
        </select>
        {products.map(([title],i)=><button key={title} aria-pressed={i===index} onClick={()=>select(i)}>{t(title)}</button>)}
        <div className={styles.arrows}>
          <span>0{index+1} / 05</span>
          <button aria-label={t("Previous product")} onClick={()=>select(index-1)}><ArrowLeft size={15}/></button>
          <button aria-label={t(playing?"Pause":"Play")} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={13}/>:<Play size={13}/>}</button>
          <button aria-label={t("Next product")} onClick={()=>select(index+1)}><ArrowRight size={15}/></button>
        </div>
      </div>
      <div ref={track} className={styles.track}>
      <div data-dashboard className={styles.frame}>
        {phone ? <>
          <a href={href} className={styles.bar}><b>● ● ●</b>{t(name)}<span>{t("Explore")} ↗</span></a>
          <PatientPhone key={phone + replay} product={phone} onInteract={()=>setPlaying(false)}/>
        </> : <a href={href} className="block">
        <div className={styles.bar}><b>● ● ●</b> {t(name)} · {t(description)} <span>● {t("Preview")}</span></div>
        <DashboardPreview key={src + replay} src={src} alt={t(name)} launch waiting={intro || !opened} priority={index===0}/>
        </a>}
      </div>
      </div>
    </div>
  </section>;
}
