import { useState } from 'react'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../firebase'
import { useNavigate } from 'react-router-dom'

export default function Login() {
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [error,setError]=useState('')
  const navigate=useNavigate()
  async function submit(e:React.FormEvent){e.preventDefault();setError(''); if(!isFirebaseConfigured||!auth){setError('Firebase is not configured yet. Copy .env.example to .env and add your Firebase web-app credentials.');return} try{await signInWithEmailAndPassword(auth,email,password);navigate('/dashboard')}catch(err){setError(err instanceof Error?err.message:'Sign-in failed')}}
  return <main className="auth-shell"><section className="auth-card"><div className="brand-mark">♡</div><p className="eyebrow">Creator access</p><h1>Forever in Frames</h1><form onSubmit={submit}><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required /></label>{error&&<p className="error">{error}</p>}<button className="primary" type="submit">Enter dashboard</button></form></section></main>
}
