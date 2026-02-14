import { supabase } from '../lib/supabaseClient'
import { clearServiceCache } from './cacheStore'

const PROFILE_BUCKET = import.meta.env.VITE_SUPABASE_PROFILE_BUCKET || 'profiles'

const sanitizeFileName = (fileName = '') => {
  return String(fileName || 'avatar')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
}

const getFileExtension = (fileName = '') => {
  const normalized = String(fileName || '')
  const index = normalized.lastIndexOf('.')
  if (index <= 0 || index === normalized.length - 1) return 'jpg'
  return normalized.slice(index + 1).toLowerCase()
}

const getFileStem = (fileName = '') => {
  const normalized = String(fileName || '')
  const index = normalized.lastIndexOf('.')
  if (index <= 0) return normalized || 'avatar'
  return normalized.slice(0, index)
}

export const signInWithPassword = async ({ email, password }) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) throw error
  clearServiceCache()
  return data
}

export const signOut = async () => {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
  clearServiceCache()
}

export const getSession = async () => {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session
}

export const getCurrentUser = async () => {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return data.user ?? null
}

export const getProfileAvatarUrl = async (avatarPath, bucketName = PROFILE_BUCKET) => {
  if (!avatarPath) return ''
  const bucket = bucketName || PROFILE_BUCKET

  const signed = await supabase.storage
    .from(bucket)
    .createSignedUrl(avatarPath, 60 * 60 * 24 * 7)

  if (!signed.error && signed.data?.signedUrl) {
    return signed.data.signedUrl
  }

  const publicData = supabase.storage.from(bucket).getPublicUrl(avatarPath)
  return publicData?.data?.publicUrl || ''
}

export const uploadProfileAvatar = async (file) => {
  if (!file) throw new Error('Aucun fichier selectionne.')
  if (!String(file.type || '').startsWith('image/')) {
    throw new Error('Le fichier doit etre une image.')
  }

  const user = await getCurrentUser()
  if (!user?.id) throw new Error('Session utilisateur introuvable.')

  const previousPath = user.user_metadata?.avatar_path || null
  const previousBucket = user.user_metadata?.avatar_bucket || PROFILE_BUCKET
  const extension = getFileExtension(file.name)
  const safeName = sanitizeFileName(getFileStem(file.name))
  const uniqueToken = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const objectPath = `${user.id}/${uniqueToken}-${safeName}.${extension}`
  const targetBucket = previousBucket || PROFILE_BUCKET

  const uploadResult = await supabase.storage
    .from(targetBucket)
    .upload(objectPath, file, { upsert: false, cacheControl: '3600' })

  if (uploadResult.error) {
    const message = String(uploadResult.error.message || '')
    if (message.toLowerCase().includes('bucket')) {
      throw new Error(
        `Bucket "${targetBucket}" introuvable ou inaccessible. Configure VITE_SUPABASE_PROFILE_BUCKET avec le bon nom.`,
      )
    }
    throw uploadResult.error
  }

  const metadata = {
    ...(user.user_metadata || {}),
    avatar_path: objectPath,
    avatar_bucket: targetBucket,
    avatar_updated_at: new Date().toISOString(),
  }

  const { error: updateError } = await supabase.auth.updateUser({ data: metadata })
  if (updateError) {
    throw updateError
  }

  if (previousPath && previousPath !== objectPath) {
    await supabase.storage.from(previousBucket).remove([previousPath])
  }

  const avatarUrl = await getProfileAvatarUrl(objectPath, targetBucket)
  clearServiceCache()
  return {
    avatarPath: objectPath,
    avatarBucket: targetBucket,
    avatarUrl,
  }
}

export const removeProfileAvatar = async () => {
  const user = await getCurrentUser()
  if (!user?.id) throw new Error('Session utilisateur introuvable.')

  const previousPath = user.user_metadata?.avatar_path || null
  const previousBucket = user.user_metadata?.avatar_bucket || PROFILE_BUCKET
  if (previousPath) {
    await supabase.storage.from(previousBucket).remove([previousPath])
  }

  const metadata = { ...(user.user_metadata || {}) }
  delete metadata.avatar_path
  delete metadata.avatar_bucket
  delete metadata.avatar_updated_at

  const { error } = await supabase.auth.updateUser({ data: metadata })
  if (error) throw error
  clearServiceCache()
}

export const onAuthStateChange = (callback) => {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
      clearServiceCache()
    }
    callback?.(session)
  })

  return data.subscription
}
