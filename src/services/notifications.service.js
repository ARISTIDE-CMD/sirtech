const STORAGE_KEY = 'sirtech:notifications'

const safeParse = (value) => {
  if (!value) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const sortByDateDesc = (items = []) => {
  return [...items].sort((a, b) => {
    const left = new Date(a.created_at || 0).getTime()
    const right = new Date(b.created_at || 0).getTime()
    return right - left
  })
}

const emitNotificationsChanged = (notifications) => {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('sirtech:notifications-changed', { detail: notifications }))
}

const readAll = () => {
  if (typeof window === 'undefined') return []
  return sortByDateDesc(safeParse(window.localStorage.getItem(STORAGE_KEY)))
}

const writeAll = (items = []) => {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sortByDateDesc(items)))
  emitNotificationsChanged(sortByDateDesc(items))
}

export const listNotifications = ({ limit = 20 } = {}) => {
  const rows = readAll()
  return rows.slice(0, Math.max(1, Number(limit) || 20))
}

export const pushNotification = ({ title = '', message = '', type = 'info', meta = null } = {}) => {
  const notification = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    title: String(title || '').trim(),
    message: String(message || '').trim(),
    type,
    meta,
    created_at: new Date().toISOString(),
  }

  const existing = readAll()
  writeAll([notification, ...existing].slice(0, 100))

  return notification
}

export const clearNotifications = () => {
  writeAll([])
}

export const NOTIFICATIONS_STORAGE_KEY = STORAGE_KEY
