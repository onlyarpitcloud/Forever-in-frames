import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useParams } from 'react-router-dom'
import { sampleExperience } from '../data'
import type { Experience as ExperienceType } from '../types'
import { db, isFirebaseConfigured } from '../firebase'
import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore'
import SketchReveal from '../components/SketchReveal'

const questions=["What do you think makes our story special?","What's your favourite memory of us?","If you could relive one moment, which would it be?","What is one thing you never want to forget?","Ready for a little surprise?"]

function heartPoints(count:number,width:number,height:number){
 const samples=1440
 const curve=Array.from({length:samples+1},(_,index)=>{
  const t=index/samples*Math.PI*2
  const x=16*Math.sin(t)**3
  const y=13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)
  return {x:width*(.07+(x+16)/32*.86),y:height*(.07+(9-y)/26*.86)}
 })
 const distances=[0]
 for(let index=1;index<curve.length;index++){
  const dx=curve[index].x-curve[index-1].x
  const dy=curve[index].y-curve[index-1].y
  distances.push(distances[index-1]+Math.hypot(dx,dy))
 }
 const perimeter=distances[distances.length-1]
 const points:{x:number;y:number}[]=[]
 let segment=1
 for(let index=0;index<count;index++){
  const target=perimeter*index/count
  while(segment<distances.length-1&&distances[segment]<target)segment++
  const segmentLength=distances[segment]-distances[segment-1]
  const ratio=segmentLength===0?0:(target-distances[segment-1])/segmentLength
  const x=curve[segment-1].x+(curve[segment].x-curve[segment-1].x)*ratio
  const y=curve[segment-1].y+(curve[segment].y-curve[segment-1].y)*ratio
  points.push({x:x/width*100,y:y/height*100})
 }
 return points
}

export default function Experience(){const {token}=useParams();const [experience,setExperience]=useState<ExperienceType>(sampleExperience());const [loading,setLoading]=useState(true);const [loadError,setLoadError]=useState('');const [screen,setScreen]=useState(0);const [question,setQuestion]=useState(0);const [answers,setAnswers]=useState<string[]>([]);const [answer,setAnswer]=useState('');const [savingAnswer,setSavingAnswer]=useState(false);const [answerError,setAnswerError]=useState('');const [shown,setShown]=useState(0);const [selectedPhotoIndex,setSelectedPhotoIndex]=useState<number|null>(null);const [muted,setMuted]=useState(false);const [audioError,setAudioError]=useState('');const audioRef=useRef<HTMLAudioElement>(null);const responseId=useRef('');const closeLightboxRef=useRef<HTMLButtonElement>(null)
 useEffect(()=>{let mounted=true;async function load(){responseId.current=crypto.randomUUID();setLoading(true);setLoadError('');try{let data:ExperienceType;if(token==='preview'){const raw=localStorage.getItem('forever-in-frames-draft');data=raw?JSON.parse(raw) as ExperienceType:sampleExperience()}else{if(!isFirebaseConfigured||!db)throw new Error('This private experience is unavailable. Please ask the creator to share a new link.');const snap=await getDoc(doc(db,'experiences',token||''));if(!snap.exists())throw new Error('This private experience could not be found.');const raw={id:snap.id,...snap.data()} as ExperienceType;if(raw.published!==true)throw new Error('This private experience is not published.');const savedPhotos=Array.isArray(raw.photos)?raw.photos:[];const photos=await Promise.all(savedPhotos.map(async photo=>photo.path?{...photo,url:await recipientSignedUrl(photo.path,token||'')}:photo));let specialPhotoUrl=raw.specialPhotoUrl;let musicUrl=raw.musicUrl;if(raw.specialPhotoPath)specialPhotoUrl=await recipientSignedUrl(raw.specialPhotoPath,token||'');if(raw.musicPath)musicUrl=await recipientSignedUrl(raw.musicPath,token||'');data={...raw,photos,specialPhotoUrl,musicUrl}}if(mounted)setExperience(data)}catch(error){if(mounted)setLoadError(error instanceof Error?error.message:'This private experience could not be loaded.')}finally{if(mounted)setLoading(false)}}void load();return()=>{mounted=false}},[token])
 const tileCount=experience.photos.length===0?0:Math.max(20,experience.photos.length)
 const points=useMemo(()=>heartPoints(tileCount,360,430),[tileCount])
 const galleryTiles=useMemo(()=>experience.photos.length===0?[]:points.map((point,index)=>({photo:experience.photos[index%experience.photos.length],photoIndex:index%experience.photos.length,point,slot:index})),[experience.photos,points])
 useEffect(()=>{if(screen!==2||galleryTiles.length===0)return;const timer=window.setInterval(()=>setShown(v=>Math.min(v+1,galleryTiles.length)),250);return()=>clearInterval(timer)},[screen,galleryTiles.length])
 const lightboxOpen=selectedPhotoIndex!==null
 useEffect(()=>{if(!lightboxOpen)return;const previousOverflow=document.body.style.overflow;const previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;function handleKeyDown(event:KeyboardEvent){if(event.key==='Escape')setSelectedPhotoIndex(null);if(event.key==='ArrowRight')setSelectedPhotoIndex(index=>index===null?index:(index+1)%experience.photos.length);if(event.key==='ArrowLeft')setSelectedPhotoIndex(index=>index===null?index:(index-1+experience.photos.length)%experience.photos.length)}document.body.style.overflow='hidden';window.addEventListener('keydown',handleKeyDown);closeLightboxRef.current?.focus();return()=>{window.removeEventListener('keydown',handleKeyDown);document.body.style.overflow=previousOverflow;previousFocus?.focus()}},[lightboxOpen,experience.photos.length])
 function moveLightbox(direction:-1|1){setSelectedPhotoIndex(index=>index===null?index:(index+direction+experience.photos.length)%experience.photos.length)}
 function heartTileSize(slot:number,count:number){const distanceFromCleft=Math.min(slot,count-slot);const distanceFromTip=Math.abs(slot-count/2);return Math.min(distanceFromCleft,distanceFromTip)<1.1?'clamp(30px,8vw,42px)':'clamp(36px,10vw,52px)'}
 function begin(){setScreen(1);if(experience.musicUrl&&audioRef.current){setAudioError('');void audioRef.current.play().catch(()=>setAudioError('Background music could not be started. Use the sound control to try again.'))}}function toggleMuted(){const nextMuted=!muted;setMuted(nextMuted);if(!nextMuted&&experience.musicUrl&&audioRef.current){setAudioError('');void audioRef.current.play().catch(()=>setAudioError('Background music could not be started.'))}}async function nextQuestion(){const submittedAnswer=question===questions.length-1?'Yes':answer.trim();if(token!=='preview'){if(!db){setAnswerError('Your answer could not be saved because this experience is unavailable.');return}setSavingAnswer(true);setAnswerError('');try{await addDoc(collection(db,'experiences',experience.id,'recipientAnswers'),{responseId:responseId.current,questionIndex:question,question:questions[question],answer:submittedAnswer,submittedAt:serverTimestamp()})}catch(error){setAnswerError(error instanceof Error?`Your answer could not be saved: ${error.message}`:'Your answer could not be saved. Please try again.');return}finally{setSavingAnswer(false)}}const nextAnswers=[...answers,submittedAnswer];setAnswers(nextAnswers);setAnswer('');setAnswerError('');if(question<questions.length-1)setQuestion(v=>v+1);else{setScreen(2);try{localStorage.setItem(`forever-response-${experience.id}`,JSON.stringify(nextAnswers))}catch(error){console.warn('Could not save recipient responses on this device.',error)}}}function replay(){setScreen(0);setQuestion(0);setAnswers([]);setAnswer('');setShown(0);setAnswerError('');responseId.current=crypto.randomUUID()}
 if(loading)return <main className="experience"><div className="loader"><span/><p>Preparing something just for you…</p></div></main>
 if(loadError)return <main className="experience"><section className="screen"><p className="error" role="alert">{loadError}</p></section></main>
 return <main className="experience"><audio ref={audioRef} loop src={experience.musicUrl} muted={muted} onError={()=>setAudioError('Background music could not be loaded.')}/><button className="sound-button" onClick={toggleMuted} aria-label={muted?'Unmute music':'Mute music'}>{muted?'♪ off':'♪ on'}</button>{audioError&&<p className="error" role="status" style={{position:'fixed',zIndex:20,right:18,top:58,maxWidth:'min(320px, calc(100vw - 36px))'}}>{audioError}</p>}<AnimatePresence mode="wait">
 {screen===0&&<motion.section key="welcome" className="screen welcome" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,y:-20}}>
  <motion.div initial={{scale:.94,opacity:0}} animate={{scale:1,opacity:1}} transition={{duration:1.2}}>
   <div className="floating-heart">♡</div>
   <p className="eyebrow">{experience.nickname?`For ${experience.nickname}`:'A private little world'}</p>
   {experience.openingMessage&&<p className="opening">{experience.openingMessage}</p>}
   <h1>Some memories deserve more than just a photograph.</h1>
   <p className="subtitle">A little world, made just for you.</p>
   <button className="primary begin" onClick={begin}>Begin the Experience <span>❤️</span></button>
  </motion.div>
 </motion.section>}
 {screen===1&&<motion.section key="questions" className="screen questions" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
  <motion.div key={question} initial={{opacity:0,x:30}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-30}}>
   <p className="progress-label">{question+1} of {questions.length}</p>
   <div className="progress"><span style={{width:`${((question+1)/questions.length)*100}%`}}/></div>
   <h2>{questions[question]}</h2>
   {question===1&&experience.favouriteMemory&&<p className="opening">{experience.favouriteMemory}</p>}
   {question===2&&experience.specialThings&&<p className="opening">{experience.specialThings}</p>}
   {question<4&&<textarea autoFocus maxLength={5000} disabled={savingAnswer} value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Write from your heart…"/>}
   {answerError&&<p className="error" role="alert">{answerError}</p>}
   <button className="primary" onClick={nextQuestion} disabled={savingAnswer}>{savingAnswer?'Saving…':question===4?'Show my surprise':'Continue'}</button>
  </motion.div>
 </motion.section>}
 {screen===2&&<motion.section key="heart" className="screen heart-screen" initial={{opacity:0}} animate={{opacity:1}}>
  <div className="heart-stage">
   <p className="eyebrow">A few moments of us</p>
   {experience.photos.length>0
    ?<div className="heart-canvas" style={{width:'min(92vw, 440px)',height:'auto',aspectRatio:'360 / 430',animation:shown===galleryTiles.length?'heartGlow 2.4s ease-in-out infinite alternate':'none'}}>
      {galleryTiles.slice(0,shown).map(({photo,photoIndex,point,slot})=><motion.img key={`${photo.id}-${slot}`} src={photo.url} alt={photo.name} role="button" tabIndex={0} aria-haspopup="dialog" aria-label={`Open photo ${photoIndex+1} of ${experience.photos.length}`} onClick={()=>setSelectedPhotoIndex(photoIndex)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelectedPhotoIndex(photoIndex)}}} initial={{opacity:0,scale:.2}} animate={{opacity:1,scale:1}} transition={{duration:.6,ease:'easeOut'}} style={{left:`${point.x}%`,top:`${point.y}%`,translate:'-50% -50%',width:heartTileSize(slot,galleryTiles.length),height:heartTileSize(slot,galleryTiles.length)}}/> )}
     </div>
    :<div className="empty-heart"><span>♡</span><p>No gallery photographs were saved to this link. Please ask the creator to generate a new private link.</p></div>}
  </div>
  {shown===galleryTiles.length&&experience.photos.length>0&&<motion.p className="heart-message" initial={{opacity:0}} animate={{opacity:1}}>Every picture holds a memory, but every memory leads me back to you.</motion.p>}
  {shown===galleryTiles.length&&experience.photos.length>0&&<motion.button className="primary continue-heart" initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} onClick={()=>setScreen(3)}>One more thing</motion.button>}
 </motion.section>}
 {screen===3&&<motion.section key="sketch" className="screen sketch-screen" initial={{opacity:0}} animate={{opacity:1}} transition={{duration:1.2}}><motion.p className="eyebrow" initial={{opacity:0}} animate={{opacity:1}} transition={{delay:.4}}>And there's one more thing…</motion.p><motion.div className="sketch-reveal" initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.4,duration:1.8}}><SketchReveal src={experience.specialPhotoUrl||''}/></motion.div><motion.button className="primary continue-heart" initial={{opacity:0}} animate={{opacity:1}} transition={{delay:4}} onClick={()=>setScreen(4)}>Read my message</motion.button></motion.section>}
 {screen===4&&<motion.section key="final" className="screen final" initial={{opacity:0}} animate={{opacity:1}}><motion.div initial={{opacity:0,y:25}} animate={{opacity:1,y:0}} transition={{duration:1.5}}><p className="eyebrow">Always &amp; forever</p>{experience.finalMessage&&<h1>{experience.finalMessage}</h1>}<p className="signature">Forever yours <span>❤️</span></p><button className="ghost-button" onClick={replay}>Replay the experience</button></motion.div></motion.section>}
 </AnimatePresence>
 {selectedPhotoIndex!==null&&experience.photos[selectedPhotoIndex]&&<div className="photo-lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={()=>setSelectedPhotoIndex(null)}>
  <button ref={closeLightboxRef} className="photo-lightbox-close" type="button" aria-label="Close photo viewer" onClick={()=>setSelectedPhotoIndex(null)}>×</button>
  <button className="photo-lightbox-previous" type="button" aria-label="Previous photo" onClick={event=>{event.stopPropagation();moveLightbox(-1)}}>‹</button>
  <figure onClick={event=>event.stopPropagation()}>
   <img src={experience.photos[selectedPhotoIndex].url} alt={experience.photos[selectedPhotoIndex].name}/>
   <figcaption>{experience.photos[selectedPhotoIndex].name} · {selectedPhotoIndex+1} of {experience.photos.length}</figcaption>
  </figure>
  <button className="photo-lightbox-next" type="button" aria-label="Next photo" onClick={event=>{event.stopPropagation();moveLightbox(1)}}>›</button>
 </div>}
 </main>
}

async function recipientSignedUrl(path:string,shareToken:string){
 const response=await fetch('/api/media',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'signed-download',path,shareToken,expiresIn:3600})})
 const data=await response.json().catch(()=>({error:'Could not load private media'}))
 if(!response.ok)throw new Error(data.error||'Could not load private media')
 if(typeof data.signedUrl!=='string'||!data.signedUrl)throw new Error('A signed media URL was not returned')
 return data.signedUrl
}
