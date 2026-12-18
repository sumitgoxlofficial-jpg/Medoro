import Image from "next/image";

const scenes = ["reception","consultation","testing","ward","dispensing"];

export function CareRoute({index}:{index:number}) {
  return <div className="absolute inset-0" aria-hidden>
    {scenes.map((scene,i)=>
      <Image key={scene} src={`/home-media/photos/${scene}.webp`} fill unoptimized alt=""
        className="object-cover motion-safe:transition-opacity duration-700"
        style={{opacity:i===index?1:0,objectPosition:scene==="testing"?"50% 28%":"center"}}/>
    )}
  </div>;
}
