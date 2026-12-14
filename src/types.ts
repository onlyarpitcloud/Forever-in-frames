export type MemoryPhoto = { id: string; name: string; url: string; path: string; order: number; size: number; lastModified?: number }
export type MediaAsset = { name: string; url: string; path: string; size: number }
export type Experience = {
  id: string
  ownerUid?: string
  partnerName: string
  nickname: string
  openingMessage: string
  favouriteMemory: string
  specialThings: string
  finalMessage: string
  photos: MemoryPhoto[]
  specialPhotoUrl?: string
  specialPhotoPath?: string
  specialPhotoName?: string
  specialPhotoSize?: number
  musicUrl?: string
  musicPath?: string
  musicName?: string
  musicSize?: number
  published: boolean
  shareToken?: string
  createdAt?: number
  updatedAt?: number
}
