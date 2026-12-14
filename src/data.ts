import type { Experience } from './types'

export const blankExperience = (): Experience => ({
  id: `draft-${crypto.randomUUID()}`,
  partnerName: '', nickname: '', openingMessage: '', favouriteMemory: '', specialThings: '', finalMessage: '',
  photos: [], published: false,
})

export const sampleExperience = (): Experience => ({
  id: 'preview', partnerName: 'My love', nickname: 'my favourite person',
  openingMessage: 'Every ordinary moment became extraordinary with you.',
  favouriteMemory: 'That quiet evening when time seemed to stop just for us.',
  specialThings: 'Your kindness, your laugh, and the way you make every place feel like home.',
  finalMessage: 'Among billions of people, my favourite view will always be you.',
  photos: [], published: true, shareToken: 'preview',
})
