import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import styles from "./campus-intro.module.css";

export function CampusIntro({finish}:{finish:()=>void}) {
  const t=useT();
  const doors=useRef<HTMLVideoElement>(null);
  const [inside,setInside]=useState(false);
  useEffect(()=>{
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    const video=doors.current;
    if(!video || motion.matches || location.hash || scrollY>80){finish();return;}
    let active=true;
    let entered=false;
    let timeout=setTimeout(finish,5500);
    const enter=()=>{
      if(!active || entered)return;
      entered=true;
      setInside(true);
      clearTimeout(timeout);
      timeout=setTimeout(finish,4700);
    };
    const advance=()=>{if(video.currentTime>=2.95)enter();};
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")finish();};
    const scroll=()=>{if(scrollY>80)finish();};
    video.addEventListener("timeupdate",advance);
    video.addEventListener("ended",enter);
    video.src=matchMedia("(orientation: portrait)").matches
      ? "/home-media/entrance-phone.mp4" : "/home-media/entrance.mp4";
    video.play().catch(()=>{if(active)finish();});
    window.addEventListener("keydown",escape);
    window.addEventListener("scroll",scroll,{passive:true});
    motion.addEventListener("change",finish);
    return ()=>{
      active=false;
      clearTimeout(timeout);
      video.removeEventListener("timeupdate",advance);
      video.removeEventListener("ended",enter);
      video.pause();
      window.removeEventListener("keydown",escape);
      window.removeEventListener("scroll",scroll);
      motion.removeEventListener("change",finish);
    };
  },[finish]);

  return <div className={styles.intro} data-running={inside || undefined}>
    <div className={styles.chart} aria-hidden/>
    <div className={styles.title} aria-hidden>
      <span>{t("Medoro HMS")}</span>
      <strong>{t("Care begins at check‑in.")}</strong>
    </div>
    <video ref={doors} muted playsInline aria-hidden className={styles.doors}/>
    <button type="button" onClick={finish}>{t("Skip intro")} <ArrowRight size={16}/></button>
  </div>;
}
