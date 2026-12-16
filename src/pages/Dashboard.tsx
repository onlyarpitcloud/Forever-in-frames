import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth, isFirebaseConfigured, db } from '../firebase'
import { collection, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore'
import { useNavigate } from 'react-router-dom'
import { blankExperience } from '../data'
import type { Experience, MemoryPhoto } from '../types'

const photoTypes=['image/jpeg','image/png','image/webp']
const maxGalleryPhotos=30
type RecipientAnswer={id:string;responseId:string;questionIndex:number;question:string;answer:string;submittedAt:Date|null}

async function mediaRequest(action:'signed-upload'|'signed-download'|'delete',path:string,expiresIn=3600){
 const token=auth?.currentUser ? await auth.currentUser.getIdToken() : ''
 const response=await fetch('/api/media',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({action,path,expiresIn})})
 const data=await response.json().catch(()=>({error:'Supabase media request failed'}))
 if(!response.ok)throw new Error(data.error||'Supabase media request failed')
 return data as {signedUrl?:string;deleted?:boolean}
}

async function uploadWithProgress(path:string,file:File,onProgress:(percent:number)=>void){
 const signed=await mediaRequest('signed-upload',path)
 if(!signed.signedUrl)throw new Error('Signed upload URL was not returned')
 await new Promise<void>((resolve,reject)=>{
  const request=new XMLHttpRequest()
  request.open('PUT',signed.signedUrl!,true)
  request.setRequestHeader('Content-Type',file.type)
  request.upload.onprogress=(event)=>{if(event.lengthComputable)onProgress(Math.round(event.loaded/event.total*100))}
  request.onload=()=>request.status>=200&&request.status<300?resolve():reject(new Error(request.status===413?'Storage quota or file-size limit exceeded':'Upload failed'))
  request.onerror=()=>reject(new Error('Network error while uploading media'))
  request.send(file)
 })
}

async function signedDownload(path:string){
 const result=await mediaRequest('signed-download',path,3600)
 if(!result.signedUrl)throw new Error('A signed download URL was not returned')
 return result.signedUrl
}

export default function Dashboard(){
 const navigate=useNavigate(); const [ready,setReady]=useState(false); const [uid,setUid]=useState(''); const [experience,setExperience]=useState<Experience>(blankExperience()); const [notice,setNotice]=useState(''); const [progress,setProgress]=useState<Record<string,number>>({}); const [uploading,setUploading]=useState(false); const [recipientAnswers,setRecipientAnswers]=useState<RecipientAnswer[]>([]); const [answersLoading,setAnswersLoading]=useState(false); const [answersError,setAnswersError]=useState(''); const uploadInProgress=useRef(false)
 useEffect(()=>{if(!isFirebaseConfigured||!auth||!db){navigate('/login');return}const firestore=db;return onAuthStateChanged(auth,async u=>{if(!u){navigate('/login');return}setUid(u.uid);setRecipientAnswers([]);setAnswersLoading(false);setAnswersError('');try{const draftRef=doc(firestore,'experiences',`draft_${u.uid}`);const snap=await getDoc(draftRef);if(snap.exists()){const data=snap.data() as Partial<Experience>;const photos=Array.isArray(data.photos)?data.photos.sort((a,b)=>a.order-b.order):[];const refreshedPhotos=await Promise.all(photos.map(async photo=>photo.path?{...photo,url:await signedDownload(photo.path).catch(()=>photo.url)}:photo));let refreshedSpecial=data.specialPhotoUrl;let refreshedMusic=data.musicUrl;if(data.specialPhotoPath)refreshedSpecial=await signedDownload(data.specialPhotoPath).catch(()=>data.specialPhotoUrl);if(data.musicPath)refreshedMusic=await signedDownload(data.musicPath).catch(()=>data.musicUrl);setExperience({...blankExperience(),...data,id:snap.id,ownerUid:u.uid,photos:refreshedPhotos,specialPhotoUrl:refreshedSpecial,musicUrl:refreshedMusic});if(data.shareToken){setAnswersLoading(true);try{const answerSnapshot=await getDocs(query(collection(firestore,'experiences',data.shareToken,'recipientAnswers'),orderBy('submittedAt','asc')));setRecipientAnswers(answerSnapshot.docs.map(answerDoc=>{const answer=answerDoc.data();return{id:answerDoc.id,responseId:typeof answer.responseId==='string'?answer.responseId:answerDoc.id,questionIndex:typeof answer.questionIndex==='number'?answer.questionIndex:0,question:typeof answer.question==='string'?answer.question:'Question',answer:typeof answer.answer==='string'?answer.answer:'',submittedAt:answer.submittedAt&&typeof answer.submittedAt.toDate==='function'?answer.submittedAt.toDate():null}}))}catch(err){setAnswersError(err instanceof Error?`Could not load recipient answers: ${err.message}`:'Could not load recipient answers.')}finally{setAnswersLoading(false)}}}}catch(err){setNotice(err instanceof Error?`Could not load saved content: ${err.message}`:'Could not load saved content.')}finally{setReady(true)}})},[navigate])
 function draftId(userUid:string){return `draft_${userUid}`}
 async function persist(next:Experience){if(!db||!uid){setNotice('Firebase is not configured or the creator session is unavailable.');return false}try{await setDoc(doc(db,'experiences',draftId(uid)),{...next,id:draftId(uid),ownerUid:uid,updatedAt:serverTimestamp()},{merge:true});return true}catch(err){setNotice(err instanceof Error?`Could not save: ${err.message}`:'Could not save the draft.');return false}}
 async function saveDraft(){const saved=await persist(experience);if(saved)setNotice('Draft saved permanently in Firebase.')}
 function update(field:keyof Experience,value:string){const next={...experience,[field]:value};setExperience(next);void persist(next)}
 function validateFiles(files:FileList){return Array.from(files).filter(f=>photoTypes.includes(f.type)&&f.size<=12*1024*1024)}
 async function addPhotos(files:FileList){
  if(!db||!uid){setNotice('Supabase Storage and Firestore must be configured before uploading.');return}
  if(uploadInProgress.current){setNotice('Wait for the current upload to finish before adding more media.');return}
  const valid=validateFiles(files)
  if(valid.length!==files.length)setNotice('Only JPG, PNG or WebP files up to 12 MB are accepted.')
  const allowed=maxGalleryPhotos-experience.photos.length
  if(allowed<=0){setNotice(`The Memory Gallery already has ${maxGalleryPhotos} photographs.`);return}
  const filesToUpload=valid.slice(0,allowed)
  if(filesToUpload.length<valid.length)setNotice(`The Memory Gallery holds up to ${maxGalleryPhotos} photographs. Only ${filesToUpload.length} more can be added.`)
  uploadInProgress.current=true
  setUploading(true)
  let nextPhotos=[...experience.photos]
  try{
   for(const file of filesToUpload){
    if(nextPhotos.some(p=>p.name===file.name&&p.size===file.size&&p.lastModified===file.lastModified)){setNotice('A matching photograph was already added; duplicate uploads were skipped.');continue}
    const photoId=crypto.randomUUID()
    const path=`experiences/${uid}/photos/${photoId}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`
    try{
     await uploadWithProgress(path,file,percent=>setProgress(v=>({...v,[photoId]:percent})))
     const url=await signedDownload(path)
     const photo:MemoryPhoto={id:photoId,name:file.name,url,path,order:nextPhotos.length,size:file.size,lastModified:file.lastModified}
     nextPhotos=[...nextPhotos,photo].map((p,i)=>({...p,order:i}))
     setExperience(v=>({...v,photos:nextPhotos}))
     await persist({...experience,photos:nextPhotos})
    }catch(err){
     setNotice(err instanceof Error?`Photo upload failed: ${err.message}`:'A photograph could not be uploaded. Storage quota or network availability may be the cause.')
    }
   }
  }finally{
   uploadInProgress.current=false
   setUploading(false)
  }
 }
 async function setSpecial(file?:File){
  if(!file||!db||!uid)return
  if(uploadInProgress.current){setNotice('Wait for the current upload to finish before adding more media.');return}
  if(!photoTypes.includes(file.type)||file.size>12*1024*1024){setNotice('Choose a JPG, PNG or WebP image up to 12 MB.');return}
  uploadInProgress.current=true
  setUploading(true)
  try{
   const oldPath=experience.specialPhotoPath
   const id=crypto.randomUUID()
   const path=`experiences/${uid}/special/${id}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`
   await uploadWithProgress(path,file,percent=>setProgress(v=>({...v,special:percent})))
   const url=await signedDownload(path)
   const next={...experience,specialPhotoUrl:url,specialPhotoPath:path,specialPhotoName:file.name,specialPhotoSize:file.size}
   setExperience(next)
   if(await persist(next) && oldPath)await mediaRequest('delete',oldPath).catch(()=>undefined)
  }catch(err){setNotice(err instanceof Error?`Special photograph failed: ${err.message}`:'The special photograph could not be uploaded.')}
  finally{uploadInProgress.current=false;setUploading(false)}
 }
 async function setMusic(file?:File){
  if(!file||!db||!uid)return
  if(uploadInProgress.current){setNotice('Wait for the current upload to finish before adding more media.');return}
  if(!/^audio\/(mpeg|mp4|aac|wav|ogg|webm)/.test(file.type)||file.size>20*1024*1024){setNotice('Choose an audio file up to 20 MB.');return}
  uploadInProgress.current=true
  setUploading(true)
  try{
   const id=crypto.randomUUID()
   const path=`experiences/${uid}/music/${id}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`
   await uploadWithProgress(path,file,percent=>setProgress(v=>({...v,music:percent})))
   const url=await signedDownload(path)
   const next={...experience,musicUrl:url,musicPath:path,musicName:file.name,musicSize:file.size}
   setExperience(next)
   await persist(next)
  }catch(err){setNotice(err instanceof Error?`Audio upload failed: ${err.message}`:'The background music could not be uploaded.')}finally{uploadInProgress.current=false;setUploading(false)}
 }
 async function removePhoto(photo:MemoryPhoto){if(!db||!uid)return;const next={...experience,photos:experience.photos.filter(p=>p.id!==photo.id).map((p,i)=>({...p,order:i}))};setExperience(next);await persist(next);try{await mediaRequest('delete',photo.path)}catch(err){setNotice(err instanceof Error?`The photograph was removed from the dashboard, but cloud cleanup failed: ${err.message}`:'The photograph was removed, but cloud cleanup may need attention.')}}
function movePhoto(index:number,direction:-1|1){setExperience(v=>{const photos=[...v.photos];const next=index+direction;if(next<0||next>=photos.length)return v;[photos[index],photos[next]]=[photos[next],photos[index]];const reordered=photos.map((p,i)=>({...p,order:i}));void persist({...v,photos:reordered});return {...v,photos:reordered}})}
 async function generateLink(){if(!db||!uid){setNotice('Firebase is required to generate a permanent private link.');return}if(uploadInProgress.current){setNotice('Wait for all media uploads to finish before generating a private link.');return}if(experience.photos.length<10||experience.photos.some(photo=>!photo.path)){setNotice('Add at least 10 Memory Gallery photographs and wait for each upload to finish before generating a private link.');return}const token=crypto.randomUUID().replace(/-/g,'');const next={...experience,published:true,shareToken:token};try{await setDoc(doc(db,'experiences',draftId(uid)),{...next,ownerUid:uid,updatedAt:serverTimestamp()},{merge:true});await setDoc(doc(db,'experiences',token),{...next,id:token,ownerUid:uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});setExperience(next);setRecipientAnswers([]);setAnswersLoading(false);setAnswersError('');setNotice('Private experience published successfully.')}catch(err){setNotice(err instanceof Error?`Publishing failed: ${err.message}`:'Publishing failed.')}}
 async function logout(){if(auth)await signOut(auth);navigate('/login')}
 const recipientAnswerGroups=recipientAnswers.reduce((groups,answer)=>{const response=groups.get(answer.responseId)||[];response.push(answer);groups.set(answer.responseId,response);return groups},new Map<string,RecipientAnswer[]>())
 if(!ready)return <main className="auth-shell"><div className="loader"><span/><p>Preparing your space…</p></div></main>
 return <main className="dashboard">
  <aside><div className="brand-mark">♡</div><h2>Forever in Frames</h2><button onClick={()=>navigate('/experience/preview')} className="nav-action">Preview experience</button><button onClick={logout} className="nav-action muted">{isFirebaseConfigured?'Sign out':'Local mode'}</button></aside>
  <div className="dashboard-content">
   <header><div><p className="eyebrow">Creator studio</p><h1>Create a little world</h1></div><button onClick={saveDraft} className="secondary-button">Save draft</button></header>
   {notice&&<div className="notice">{notice}</div>}
   {uploading&&<div className="upload-progress"><span>Uploading…</span><div className="progress-bars">{Object.entries(progress).map(([id,value])=><div key={id}><i style={{width:`${value}%`}}/></div>)}</div></div>}
   <section className="panel"><h3>Personal details</h3><div className="form-grid"><label>Partner’s name<input value={experience.partnerName} onChange={e=>update('partnerName',e.target.value)} /></label><label>Affectionate nickname<input value={experience.nickname} onChange={e=>update('nickname',e.target.value)} /></label><label className="wide">Opening message<textarea value={experience.openingMessage} onChange={e=>update('openingMessage',e.target.value)} /></label><label className="wide">Favourite memory<textarea value={experience.favouriteMemory} onChange={e=>update('favouriteMemory',e.target.value)} /></label><label className="wide">What makes this person special?<textarea value={experience.specialThings} onChange={e=>update('specialThings',e.target.value)} /></label><label className="wide">Final personal message<textarea value={experience.finalMessage} onChange={e=>update('finalMessage',e.target.value)} /></label></div></section>
   <section className="panel"><div className="section-heading"><div><h3>Memory Gallery</h3><p>10–30 photographs · JPG, PNG or WebP · 12 MB max</p></div><label className="upload-button">Add photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading} onChange={e=>e.target.files&&addPhotos(e.target.files)} /></label></div><div className="photo-grid">{experience.photos.map((photo,index)=><article className="photo-card" key={photo.id}><img src={photo.url} alt={photo.name}/><div><button onClick={()=>movePhoto(index,-1)} disabled={index===0}>←</button><button onClick={()=>void removePhoto(photo)}>×</button><button onClick={()=>movePhoto(index,1)} disabled={index===experience.photos.length-1}>→</button></div></article>)}</div>{experience.photos.length===0&&<div className="empty">No photographs added yet.</div>}</section>
   <section className="panel split"><div><h3>Special Photograph</h3><p>Used for the cinematic pencil-sketch reveal.</p><label className="upload-button">{experience.specialPhotoUrl?'Replace photograph':'Choose photograph'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={e=>setSpecial(e.target.files?.[0])}/></label>{experience.specialPhotoUrl&&<img className="special-preview" src={experience.specialPhotoUrl} alt="Special photograph preview"/>}</div><div><h3>Background Music</h3><p>Optional · 20 MB max</p><label className="upload-button">{experience.musicUrl?'Replace audio':'Choose audio'}<input type="file" accept="audio/*" disabled={uploading} onChange={e=>setMusic(e.target.files?.[0])}/></label>{experience.musicUrl&&<audio controls src={experience.musicUrl}/>}</div></section>
   <section className="publish-panel"><div><p className="eyebrow">Private sharing</p><h3>Ready when you are</h3></div><button className="primary" onClick={generateLink} disabled={uploading}>Generate private link</button></section>
   {experience.shareToken&&<div className="link-card"><span>{`${location.origin}/experience/${experience.shareToken}`}</span><button onClick={()=>navigator.clipboard.writeText(`${location.origin}/experience/${experience.shareToken}`)}>Copy</button></div>}
   <section className="panel">
    <h3>Recipient Answers</h3>
    <p>Answers submitted through the current private link.</p>
    {!experience.shareToken&&<div className="empty">Generate a private link to collect recipient answers.</div>}
    {experience.shareToken&&answersLoading&&<p>Loading recipient answers…</p>}
    {answersError&&<p className="error" role="alert">{answersError}</p>}
    {experience.shareToken&&!answersLoading&&!answersError&&recipientAnswers.length===0&&<div className="empty">No recipient answers yet.</div>}
    {Array.from(recipientAnswerGroups.entries()).map(([responseId,response],index)=><article key={responseId}><p className="eyebrow">Response {index+1}{response[0].submittedAt?` · ${response[0].submittedAt.toLocaleString()}`:''}</p>{[...response].sort((a,b)=>a.questionIndex-b.questionIndex).map(item=><div key={item.id}><h4>{item.question}</h4><p>{item.answer||'No written response.'}</p>{item.submittedAt&&<time dateTime={item.submittedAt.toISOString()}>Submitted {item.submittedAt.toLocaleString()}</time>}</div>)}</article>)}
   </section>
  </div>
 </main>
}
