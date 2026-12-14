import { useEffect, useRef, useState } from 'react'

export default function SketchReveal({src}:{src:string}){
 const canvasRef=useRef<HTMLCanvasElement>(null); const [ready,setReady]=useState(false)
 useEffect(()=>{const canvas=canvasRef.current;if(!canvas)return;const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return;const img=new Image();img.onload=()=>{const max=900;const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);ctx.fillStyle='#f3efe8';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.filter='grayscale(1) contrast(1.22)';ctx.drawImage(img,0,0,canvas.width,canvas.height);ctx.filter='none';const data=ctx.getImageData(0,0,canvas.width,canvas.height);const p=data.data;for(let i=0;i<p.length;i+=4){const v=p[i];p[i]=246-v*.92;p[i+1]=242-v*.92;p[i+2]=234-v*.92}ctx.putImageData(data,0,0);setReady(true)};img.src=src},[src])
 return <div className="sketch-wrap"><div className={ready?'sketch-paper ready':'sketch-paper'}><canvas ref={canvasRef}/></div>{!src&&<p className="muted-copy">The special photograph has not been added yet.</p>}</div>
}
