'use client';import {useEffect,useRef} from 'react';
// پرچم ارسالی بدون هیچ تغییری در تصویر، فقط با برش‌های عمودی و جابه‌جایی موجی (مثل پارچه‌ی زیر باد) و سایه‌روشن رسم می‌شود.
export default function WavingFlag({width=320,src='/images/flag.svg',strength=1}:{width?:number;src?:string;strength?:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const cv=ref.current;if(!cv)return;const ctx=cv.getContext('2d');if(!ctx)return;const dpr=Math.min(window.devicePixelRatio||1,2);
  const fw=width,fh=Math.round(width/2),pad=Math.round(width*0.07),CW=fw+14,CH=fh+pad*2+8;
  cv.width=CW*dpr;cv.height=CH*dpr;cv.style.width=CW+'px';cv.style.height=CH+'px';
  const off=document.createElement('canvas');off.width=Math.round(fw*dpr);off.height=Math.round(fh*dpr);
  const img=new Image();let raf=0,ready=false;const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw(t:number){const c=ctx!;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,CW,CH);
   const g=c.createLinearGradient(0,0,10,0);g.addColorStop(0,'#8a8f98');g.addColorStop(.5,'#f4f6f9');g.addColorStop(1,'#6f747d');c.fillStyle=g;c.fillRect(0,4,8,CH-4);c.beginPath();c.arc(4,4,6,0,Math.PI*2);c.fillStyle='#e6c77f';c.fill();
   if(!ready)return;const step=2,x0=10,amp=fh*0.05*strength;
   for(let x=0;x<fw;x+=step){const k=x/fw,env=Math.pow(k,1.1),ph=k*7.5-t*2.6,y=Math.sin(ph)*amp*env+Math.sin(k*3.1-t*1.7)*amp*.5*env,slope=Math.cos(ph)*env;
    c.drawImage(off,Math.round(x*dpr),0,Math.round(step*dpr),off.height,x0+x,pad+y,step+0.6,fh);
    const sh=slope*0.2;c.fillStyle=sh>0?`rgba(255,255,255,${sh*0.5})`:`rgba(10,30,60,${-sh})`;c.fillRect(x0+x,pad+y,step+0.6,fh)}}
  img.onload=()=>{off.getContext('2d')!.drawImage(img,0,0,off.width,off.height);ready=true;if(reduce)draw(1)};img.src=src;
  const loop=(ms:number)=>{draw(ms/1000);raf=requestAnimationFrame(loop)};if(!reduce)raf=requestAnimationFrame(loop);else draw(1);
  return()=>cancelAnimationFrame(raf)},[width,src,strength]);
 return <canvas ref={ref} role="img" aria-label="پرچم" style={{display:'block',margin:'0 auto',filter:'drop-shadow(0 14px 18px rgba(0,0,0,.35))',maxWidth:'100%'}}/>}
