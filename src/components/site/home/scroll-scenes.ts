import gsap from "gsap";

// Values follow the position of each section, so reversing the scroll rewinds it.
export function scrollScenes() {
  function track(selector:string, from:gsap.TweenVars | ((index:number)=>gsap.TweenVars), to:gsap.TweenVars,
    end="top 52%", start="top 96%") {
    gsap.utils.toArray<HTMLElement>(".home-architectural "+selector).forEach((el,index)=>{
      gsap.fromTo(el,typeof from==="function"?from(index):from,{...to,ease:"none",scrollTrigger:{
        trigger:el.parentElement, start,end,scrub:.42,invalidateOnRefresh:true,
      }});
    });
  }

  track("#hero [data-dashboard]",{yPercent:0,scale:1},{yPercent:-4,scale:.975},"bottom top","top top");
  track("[data-photo-rail] button",(i:number)=>({clipPath:"inset(0 0 85% 0 round 18px)",
    y:18+i*12}),{clipPath:"inset(0 0 0% 0 round 18px)",y:0},"top 58%");
  track("#about dt",{clipPath:"inset(100% 0 0 0)",y:12},{clipPath:"inset(0% 0 0 0)",y:0},"top 74%");
  track("#product-demo [data-device-stage]",{rotateX:7,transformPerspective:1300,scale:.94},{rotateX:0,scale:1},"top 38%");
  track("#videos article",(i:number)=>({xPercent:i?6:-6,rotate:i?2:-2}),{xPercent:0,rotate:0});
  track("#technology [data-backdrop]",{yPercent:-6,scale:1.15},{yPercent:6,scale:1.15},"bottom top","top bottom");
  track("#contact [data-backdrop]",{scale:1.18,xPercent:-3},{scale:1,xPercent:0},"bottom 52%");
  track("footer [data-signature]",{yPercent:50,letterSpacing:".06em"},{yPercent:0,letterSpacing:"-.05em"},"bottom bottom","top bottom");

  // A photographic fan settles into an aligned directory of care settings.
  const desktop=gsap.matchMedia();
  desktop.add("(min-width: 1100px)",()=>{
    track("#serve [data-setting]",(i:number)=>({
      rotate:((i%4)-1.5)*5,
      xPercent:(1.5-i%4)*24,
      yPercent:Math.abs((i%4)-1.5)*17,
      transformOrigin:"50% 110%",
    }),{rotate:0,xPercent:0,yPercent:0},"top 50%");
  });

  // Reveal whole lines with a moving mask, keeping the original heading markup.
  gsap.utils.toArray<HTMLElement>(".home-architectural main section:not(#story) h2").forEach(title=>{
    gsap.fromTo(title,{clipPath:"inset(0 0 100% 0)",y:18},{
      clipPath:"inset(0 0 -8% 0)",y:0,duration:.86,ease:"power3.out",
      clearProps:"clipPath,transform",scrollTrigger:{trigger:title,start:"top 94%",once:true},
    });
  });
  gsap.utils.toArray<HTMLElement>(".home-architectural details").forEach(row=>{
    gsap.from(row,{x:24,opacity:.25,duration:.62,ease:"power2.out",
      clearProps:"opacity,transform",scrollTrigger:{trigger:row,start:"top 95%",once:true}});
  });
}
