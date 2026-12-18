"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, BatteryFull, Camera, CheckCheck, EllipsisVertical, Mic, Paperclip, Pause, Phone, Play, RotateCcw, Signal, Smile, Wifi } from "lucide-react";
import { useLang } from "@/lib/i18n-client";
import styles from "./patient-phone.module.css";

type Props = {
  product: "automation" | "pharmaflow";
  onInteract?: () => void;
};

export function PatientPhone({product,onInteract}:Props) {
  const hindi=useLang()==="hi";
  const tr=(en:string,hi:string)=>hindi?hi:en;
  const pharmacy=product==="pharmaflow";
  const [step,setStep]=useState(0);
  const [later,setLater]=useState(false);
  const [paused,setPaused]=useState(false);
  const [visible,setVisible]=useState(false);
  const stage=useRef<HTMLDivElement>(null);
  const chat=useRef<HTMLDivElement>(null);
  const choices=pharmacy
    ? [tr("Collect now","अभी लें"),tr("Today · 12:30","आज · 12:30")]
    : ["10:30 AM","11:00 AM"];
  const slot=choices[later?1:0];
  const name=pharmacy?"City General Hospital":"Medoro City Hospital";

  // Compact versions of the patient conversations on /hospital/automation and /pharmaflow.
  const lines=pharmacy?[
    tr("Hi Anjali, Main OPD Pharmacy received your prescription from Dr. Mehta.","अंजलि, मुख्य ओपीडी फ़ार्मेसी को डॉ. मेहता का पर्चा मिल गया है।"),
    tr("All 3 medicines are in stock. When would you like to collect them?","तीनों दवाएँ उपलब्ध हैं। आप कब लेना चाहेंगी?"),
    slot,
    later?tr("Pickup booked for 12:30 today.","आज 12:30 बजे का समय बुक हो गया।"):tr("Token C-014 confirmed. Estimated wait: 12 min.","टोकन C-014 मिला। अनुमानित प्रतीक्षा 12 मिनट।"),
    tr("Your pharmacist has verified the prescription and is preparing your medicines.","फ़ार्मासिस्ट ने पर्चा जाँच लिया है। दवाएँ तैयार हो रही हैं।"),
    tr("Medicines ready ✓\nToken C-014 · Counter 2","दवाएँ तैयार हैं ✓\nटोकन C-014 · काउंटर 2"),
  ]:[
    tr("Hi, I’d like to book a cardiology appointment.","मुझे हृदय रोग विशेषज्ञ से मिलना है।"),
    tr("Dr. Ananya Sharma is available today. Choose a time.","डॉ. अनन्या शर्मा आज उपलब्ध हैं। समय चुनें।"),
    slot,
    tr("Appointment confirmed ✓\nDr. Ananya Sharma · ","अपॉइंटमेंट पक्का ✓\nडॉ. अनन्या शर्मा · ")+slot,
    tr("Your token is A-012. Please check in at OPD 204.","आपका टोकन A-012 है। ओपीडी 204 में चेक इन करें।"),
    tr("You’re next, Rahul. Please proceed to OPD 204.","राहुल, अगला नंबर आपका है। ओपीडी 204 जाएँ।"),
  ];
  const times=pharmacy?["10:12","10:12","10:15","10:15",later?"11:40":"10:17",later?"12:28":"10:24"]
    :["09:12","09:12","09:13","09:13","09:13",later?"10:58":"10:28"];
  const phases=pharmacy
    ? [tr("Prescription received","पर्चा मिला"),tr("Pickup time","दवा लेने का समय"),tr("Pharmacist review","पर्चे की जाँच"),tr("Ready for pickup","दवाएँ तैयार")]
    : [tr("Doctor booking","डॉक्टर की बुकिंग"),tr("Available slots","उपलब्ध समय"),tr("Booking confirmed","बुकिंग पक्की"),tr("Queue update","कतार की जानकारी")];
  const phase=step===0?0:step<=2?1:step<5?2:3;
  const done=step===5;
  const outgoing=(i:number)=>i===2||(!pharmacy&&i===0);

  useEffect(()=>{
    const preference=matchMedia("(prefers-reduced-motion: reduce)");
    let first=true;
    const observer=new IntersectionObserver(([entry])=>{
      if(first && preference.matches){
        setPaused(true);
        setStep(1);
      }
      first=false;
      setVisible(entry.isIntersecting);
    },{threshold:.25});
    const motionChanged=()=>{if(preference.matches)setPaused(true);};
    preference.addEventListener("change",motionChanged);
    observer.observe(stage.current!);
    return ()=>{
      observer.disconnect();
      preference.removeEventListener("change",motionChanged);
    };
  },[]);
  useEffect(()=>{
    if(!visible||paused||done)return;
    const timer=setTimeout(()=>setStep(i=>Math.min(5,i+1)),step===1?4500:step===2?900:1450);
    return ()=>clearTimeout(timer);
  },[step,visible,paused,done]);
  useEffect(()=>{
    const el=chat.current;
    if(el)el.scrollTop=el.scrollHeight;
  },[step,paused,visible]);

  function choose(index:number){
    onInteract?.();
    setLater(index===1);
    setStep(2);
    setPaused(false);
  }
  function toggle(){
    onInteract?.();
    if(done){setStep(0);setLater(false);setPaused(false);}
    else setPaused(!paused);
  }
  const action=done?tr("Replay","दोबारा देखें"):paused?tr("Play","चलाएँ"):tr("Pause","रोकें");
  return <div className={styles.stage} ref={stage} data-phone={product}
    style={{backgroundImage:`linear-gradient(90deg,rgba(2,29,34,.91),rgba(4,32,35,.32)),url(/home-media/photos/${pharmacy?"dispensing":"reception"}.webp)`}}>
    <div className={styles.note}>
      <span>WhatsApp · {tr("Demo","डेमो")}</span>
      <strong>{phases[phase]}</strong>
      <div className={styles.progress} aria-hidden>{phases.map((label,i)=><i key={label} data-lit={i<=phase}/>)}</div>
      <button type="button" onClick={toggle}>
        {done?<RotateCcw size={14}/>:paused?<Play size={14}/>:<Pause size={14}/>}{action}
      </button>
    </div>
    <div className={styles.device}>
      <div className={styles.status} aria-hidden>{times[step]}<i/><Signal size={13}/><Wifi size={13}/><BatteryFull size={16}/></div>
      <div className={styles.header}>
        <ArrowLeft size={16}/><div className={styles.avatar}>✚</div>
        <div><b>{name}</b><small>{!paused&&!done&&!outgoing(step+1)?tr("typing…","लिख रहे हैं…"):tr("Business account","बिज़नेस अकाउंट")}</small></div>
        <Phone size={15}/><EllipsisVertical size={15}/>
      </div>
      <div ref={chat} className={styles.chat} role="log" aria-live="off" aria-label={name}>
        <div className={styles.day}>{tr("Today","आज")}</div>
        {lines.slice(0,step+1).map((line,i)=><div key={i} className={styles.bubble} data-sent={outgoing(i)}>
          {line}<small>{times[i]} {outgoing(i)&&<CheckCheck size={14} color="#158bc2"/>}</small>
        </div>)}
        {step===1&&<div className={styles.choices}>{choices.map((choice,i)=>
          <button type="button" key={choice} onClick={()=>choose(i)}>{choice}</button>)}</div>}
        {!done&&!paused&&!outgoing(step+1)&&<div className={styles.typing} aria-hidden><i/><i/><i/></div>}
      </div>
      <div className={styles.composer} aria-hidden><div><Smile size={17}/>{tr("Message","संदेश")}<Paperclip size={15}/><Camera size={16}/></div><Mic size={16}/></div>
    </div>
  </div>;
}
