"use client";

import { useEffect, useState, useRef, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import styles from "./solution-gallery.module.css";

const images = [
  "/home-media/photos/consultation.webp",
  "/home-media/photos/reception.webp",
  "/home-media/photos/dispensing.webp",
  "/home-media/photos/pharmacy.webp",
  "/home-media/photos/warehouse.webp",
];

export function SolutionGallery({names,children}:{names:string[]; children:ReactNode[]}) {
  const t=useT();
  const [active,setActive]=useState(0);
  const rail=useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = rail.current!;
    let timer: number;
    const onScroll = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (container.scrollWidth <= container.clientWidth) return;
        const center = container.scrollLeft + container.clientWidth / 2;
        const cards = Array.from(container.querySelectorAll("button"));
        const distance = (card: HTMLButtonElement) =>
          Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
        const nearest = cards.reduce((a, b) => distance(a) < distance(b) ? a : b);
        setActive(cards.indexOf(nearest));
      }, 150);
    };
    container.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      container.removeEventListener("scroll", onScroll);
    };
  }, []);

  function select(position:number) {
    const next=(position+names.length)%names.length;
    setActive(next);
    const container=rail.current;
    const button=container?.children[next] as HTMLElement | undefined;
    if(container && button && container.scrollWidth>container.clientWidth){
      container.scrollTo({left:button.offsetLeft-(container.clientWidth-button.offsetWidth)/2,
        behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    }
  }
  return <div className={styles.gallery}>
    <div data-photo-rail className={styles.pictures} ref={rail}>
      {names.map((name,i)=><button type="button" key={name} aria-pressed={active===i}
        aria-controls="solution-overview" onClick={()=>select(i)}>
        <span className={styles.image} style={{backgroundImage:`url(${images[i]})`}}/>
        <span className={styles.number}>0{i+1}</span>
        <span className={styles.title}>{name}</span>
      </button>)}
    </div>
    <div className={styles.navigation}>
      <span>0{active+1} / 0{names.length}</span>
      <div><span style={{transform:`translateX(${active*100}%)`}}/></div>
      <button type="button" aria-label={t("Previous solution")} onClick={()=>select(active-1)}><ArrowLeft size={18}/></button>
      <button type="button" aria-label={t("Next solution")} onClick={()=>select(active+1)}><ArrowRight size={18}/></button>
    </div>
    <div id="solution-overview" aria-live="polite" className={styles.overview}>
      <div key={active}>{children[active]}</div>
    </div>
  </div>;
}
