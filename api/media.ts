import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'GET') return res.status(200).json({
    ok: true,
    supabaseUrlConfigured: Boolean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL),
    supabaseServerKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY),
    firebaseAdminConfigured: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
  })

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  if (!supabaseUrl) return res.status(500).json({ error: 'Server Supabase URL is not configured' })
  if (!serviceRoleKey) return res.status(500).json({ error: 'Server Supabase secret/service-role key is not configured' })
  if (serviceRoleKey.startsWith('sb_publishable_')) return res.status(500).json({ error: 'A publishable key cannot authorize server-side storage operations' })

  const { action, path, expiresIn = 3600, shareToken } = req.body as { action?: string; path?: string; expiresIn?: number; shareToken?: string }
  if (!path || typeof path !== 'string') return res.status(400).json({ error: 'Storage path is required' })
  if (!/^experiences\/[^/]+\/(photos|special|music)\/[^/]+$/.test(path)) return res.status(400).json({ error: 'Invalid media storage path' })

  const admin = createClient(supabaseUrl, serviceRoleKey)
  try {
    if (action === 'signed-download' && shareToken) {
      const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
      if (!serviceAccountJson) return res.status(500).json({ error: 'Server Firebase credentials are not configured' })
      const firebaseApp = getApps()[0] || initializeApp({ credential: cert(JSON.parse(serviceAccountJson)) })
      const snap = await getFirestore(firebaseApp).doc(`experiences/${shareToken}`).get()
      const experience = snap.data()
      if (!snap.exists || experience?.published !== true) return res.status(403).json({ error: 'This experience is not published' })
      const ownerUid = experience.ownerUid
      if (!path.startsWith(`experiences/${ownerUid}/`)) return res.status(403).json({ error: 'This media is not associated with the published experience' })
    } else if (action === 'signed-upload' || action === 'delete' || action === 'signed-download') {
      const authorization = req.headers.authorization
      if (!authorization?.startsWith('Bearer ')) return res.status(401).json({ error: 'Authentication required' })
      const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
      if (!serviceAccountJson) return res.status(500).json({ error: 'Server Firebase credentials are not configured' })
      const firebaseApp = getApps()[0] || initializeApp({ credential: cert(JSON.parse(serviceAccountJson)) })
      const decoded = await getAuth(firebaseApp).verifyIdToken(authorization.slice(7))
      if (!path.startsWith(`experiences/${decoded.uid}/`)) return res.status(403).json({ error: 'You cannot modify another creator’s media' })
    } else {
      return res.status(400).json({ error: 'Unsupported media action or missing share token' })
    }

    if (action === 'signed-upload') {
      const { data, error } = await admin.storage.from('love-memories').createSignedUploadUrl(path)
      if (error) throw error
      return res.status(200).json({ signedUrl: data.signedUrl })
    }
    if (action === 'signed-download') {
      const { data, error } = await admin.storage.from('love-memories').createSignedUrl(path, expiresIn)
      if (error) throw error
      return res.status(200).json({ signedUrl: data.signedUrl })
    }
    const { error } = await admin.storage.from('love-memories').remove([path])
    if (error) throw error
    return res.status(200).json({ deleted: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Supabase media operation failed'
    if (/not published|not associated|cannot modify|Authentication required/.test(message)) return res.status(message.includes('Authentication required') ? 401 : 403).json({ error: message })
    return res.status(500).json({ error: message })
  }
}
