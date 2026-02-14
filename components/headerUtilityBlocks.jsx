import React, { useEffect, useMemo, useRef, useState } from 'react'
import { authService, notificationsService } from '../src/services'

const STORAGE_KEYS = {
  language: 'sirtech:language',
  theme: 'sirtech:theme',
}

const DEFAULT_LANGUAGE = 'fr'
const DEFAULT_THEME = 'light'

const LABELS = {
  fr: {
    notifications: 'Notifications',
    newNotifications: (count) => `${count} nouvelles`,
    latestNotifications: 'Dernieres notifications',
    noNotifications: 'Aucune notification',
    clearNotifications: 'Effacer',
    adminRole: 'Administrateur',
    profilePhoto: 'Photo de profil',
    changePhoto: 'Changer photo',
    removePhoto: 'Supprimer',
    language: 'Langue',
    theme: 'Theme',
    light: 'Clair',
    dark: 'Sombre',
    system: 'Systeme',
    logout: 'Deconnexion',
    uploading: 'Envoi...',
    signingOut: '...',
    uploadError: "Impossible d'envoyer la photo de profil.",
    removeError: 'Impossible de supprimer la photo de profil.',
    signOutError: 'Erreur de deconnexion',
    languageFr: 'Francais',
    languageEn: 'English',
  },
  en: {
    notifications: 'Notifications',
    newNotifications: (count) => `${count} new`,
    latestNotifications: 'Latest notifications',
    noNotifications: 'No notifications',
    clearNotifications: 'Clear',
    adminRole: 'Administrator',
    profilePhoto: 'Profile photo',
    changePhoto: 'Change photo',
    removePhoto: 'Remove',
    language: 'Language',
    theme: 'Theme',
    light: 'Light',
    dark: 'Dark',
    system: 'System',
    logout: 'Sign out',
    uploading: 'Uploading...',
    signingOut: '...',
    uploadError: 'Unable to upload profile photo.',
    removeError: 'Unable to remove profile photo.',
    signOutError: 'Sign out error',
    languageFr: 'French',
    languageEn: 'English',
  },
}

const getInitials = (email = '') => {
  const localPart = String(email || '').split('@')[0] || ''
  const tokens = localPart.split(/[._-\s]+/).filter(Boolean)
  const first = tokens[0]?.[0] || localPart[0] || 'U'
  const second = tokens[1]?.[0] || localPart[1] || ''
  return `${first}${second}`.toUpperCase()
}

const getEffectiveTheme = (themeSetting) => {
  if (themeSetting === 'dark') return 'dark'
  if (themeSetting === 'light') return 'light'
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const applyTheme = (themeSetting) => {
  if (typeof document === 'undefined') return 'light'
  const root = document.documentElement
  const effective = getEffectiveTheme(themeSetting)
  root.classList.remove('theme-light', 'theme-dark')
  root.classList.add(`theme-${effective}`)
  root.setAttribute('data-theme', effective)
  root.setAttribute('data-theme-setting', themeSetting)
  return effective
}

const emitPreferenceChange = (type, value) => {
  window.dispatchEvent(new CustomEvent(`sirtech:${type}-changed`, { detail: value }))
}

const formatNotificationTime = (rawDate, language) => {
  if (!rawDate) return '-'

  const date = new Date(rawDate)
  if (Number.isNaN(date.getTime())) return '-'

  const diffMs = Date.now() - date.getTime()
  const diffMins = Math.floor(diffMs / (1000 * 60))
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 1) return language === 'en' ? 'Just now' : "A l'instant"
  if (diffMins < 60) return language === 'en' ? `${diffMins} min ago` : `Il y a ${diffMins} min`
  if (diffHours < 24) return language === 'en' ? `${diffHours} h ago` : `Il y a ${diffHours} h`
  if (diffDays < 7) return language === 'en' ? `${diffDays} d ago` : `Il y a ${diffDays} j`

  return date.toLocaleString(language === 'en' ? 'en-GB' : 'fr-FR')
}

const getNotificationToneClass = (type) => {
  if (type === 'success') return 'border-green-200 bg-green-50'
  if (type === 'error') return 'border-red-200 bg-red-50'
  if (type === 'warning') return 'border-amber-200 bg-amber-50'
  return 'border-gray-100 bg-white'
}

export default function HeaderUtilityBlocks({ className = '' } = {}) {
  const [userEmail, setUserEmail] = useState('')
  const [profileAvatar, setProfileAvatar] = useState('')
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE)
  const [themeSetting, setThemeSetting] = useState(DEFAULT_THEME)
  const [isAvatarUploading, setIsAvatarUploading] = useState(false)
  const [avatarError, setAvatarError] = useState('')
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [notifications, setNotifications] = useState([])

  const notificationsRef = useRef(null)
  const profileRef = useRef(null)
  const fileInputRef = useRef(null)

  const t = useMemo(() => LABELS[language] || LABELS.fr, [language])

  useEffect(() => {
    let isMounted = true

    const loadProfile = async () => {
      try {
        const session = await authService.getSession()
        const user = session?.user || null
        if (!isMounted) return
        setUserEmail(user?.email || 'admin@sir-tech.local')

        const avatarPath = user?.user_metadata?.avatar_path || ''
        const avatarBucket = user?.user_metadata?.avatar_bucket || undefined
        if (!avatarPath) {
          setProfileAvatar('')
          return
        }

        const avatarUrl = await authService.getProfileAvatarUrl(avatarPath, avatarBucket)
        if (!isMounted) return
        setProfileAvatar(avatarUrl)
      } catch {
        if (!isMounted) return
        setUserEmail('admin@sir-tech.local')
      }
    }

    loadProfile()
    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    setNotifications(notificationsService.listNotifications({ limit: 30 }))
  }, [])

  useEffect(() => {
    const storedLanguage = window.localStorage.getItem(STORAGE_KEYS.language) || DEFAULT_LANGUAGE
    setLanguage(storedLanguage)
    document.documentElement.lang = storedLanguage

    const storedTheme = window.localStorage.getItem(STORAGE_KEYS.theme) || DEFAULT_THEME
    setThemeSetting(storedTheme)
    applyTheme(storedTheme)
  }, [])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const onSystemThemeChange = () => {
      if (themeSetting === 'system') {
        applyTheme('system')
      }
    }

    mediaQuery.addEventListener('change', onSystemThemeChange)
    return () => mediaQuery.removeEventListener('change', onSystemThemeChange)
  }, [themeSetting])

  useEffect(() => {
    const handlePointerDown = (event) => {
      const target = event.target
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setIsNotificationsOpen(false)
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setIsProfileMenuOpen(false)
      }
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsNotificationsOpen(false)
        setIsProfileMenuOpen(false)
      }
    }

    const handleStorage = (event) => {
      if (event.key === STORAGE_KEYS.language && event.newValue) {
        setLanguage(event.newValue)
        document.documentElement.lang = event.newValue
      }
      if (event.key === STORAGE_KEYS.theme && event.newValue) {
        setThemeSetting(event.newValue)
        applyTheme(event.newValue)
      }
      if (event.key === notificationsService.NOTIFICATIONS_STORAGE_KEY) {
        setNotifications(notificationsService.listNotifications({ limit: 30 }))
      }
    }

    const onLanguageChanged = (event) => {
      const nextLanguage = event.detail
      if (!nextLanguage) return
      setLanguage(nextLanguage)
      document.documentElement.lang = nextLanguage
    }

    const onThemeChanged = (event) => {
      const nextThemeSetting = event.detail
      if (!nextThemeSetting) return
      setThemeSetting(nextThemeSetting)
      applyTheme(nextThemeSetting)
    }

    const onNotificationsChanged = (event) => {
      if (Array.isArray(event.detail)) {
        setNotifications(event.detail.slice(0, 30))
        return
      }
      setNotifications(notificationsService.listNotifications({ limit: 30 }))
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleEscape)
    window.addEventListener('storage', handleStorage)
    window.addEventListener('sirtech:language-changed', onLanguageChanged)
    window.addEventListener('sirtech:theme-changed', onThemeChanged)
    window.addEventListener('sirtech:notifications-changed', onNotificationsChanged)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleEscape)
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('sirtech:language-changed', onLanguageChanged)
      window.removeEventListener('sirtech:theme-changed', onThemeChanged)
      window.removeEventListener('sirtech:notifications-changed', onNotificationsChanged)
    }
  }, [])

  const initials = useMemo(() => getInitials(userEmail), [userEmail])

  const handleAvatarUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      setIsAvatarUploading(true)
      setAvatarError('')
      const result = await authService.uploadProfileAvatar(file)
      setProfileAvatar(result.avatarUrl || '')
    } catch (error) {
      setAvatarError(error?.message || t.uploadError)
    } finally {
      setIsAvatarUploading(false)
      event.target.value = ''
    }
  }

  const removeAvatar = async () => {
    try {
      setIsAvatarUploading(true)
      setAvatarError('')
      await authService.removeProfileAvatar()
      setProfileAvatar('')
    } catch (error) {
      setAvatarError(error?.message || t.removeError)
    } finally {
      setIsAvatarUploading(false)
    }
  }

  const handleLanguageChange = (event) => {
    const nextLanguage = event.target.value
    setLanguage(nextLanguage)
    document.documentElement.lang = nextLanguage
    window.localStorage.setItem(STORAGE_KEYS.language, nextLanguage)
    emitPreferenceChange('language', nextLanguage)
  }

  const handleThemeChange = (event) => {
    const nextThemeSetting = event.target.value
    setThemeSetting(nextThemeSetting)
    applyTheme(nextThemeSetting)
    window.localStorage.setItem(STORAGE_KEYS.theme, nextThemeSetting)
    emitPreferenceChange('theme', nextThemeSetting)
  }

  const handleLogout = async () => {
    try {
      setIsSigningOut(true)
      setLogoutError('')
      await authService.signOut()
    } catch (error) {
      setLogoutError(error?.message || t.signOutError)
    } finally {
      setIsSigningOut(false)
    }
  }

  const handleClearNotifications = () => {
    notificationsService.clearNotifications()
  }

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="relative hidden sm:block" ref={notificationsRef}>
        <button
          type="button"
          onClick={() => {
            setIsNotificationsOpen((value) => !value)
            setIsProfileMenuOpen(false)
          }}
          className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M15 17h5l-1.4-1.4a2 2 0 0 1-.6-1.4V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5" />
              <path d="M9.5 17a2.5 2.5 0 0 0 5 0" />
            </svg>
          </span>
          <div className="leading-tight text-left">
            <p className="text-[11px] uppercase tracking-wide text-gray-500">{t.notifications}</p>
            <p className="text-sm font-semibold text-gray-900">{t.newNotifications(notifications.length)}</p>
          </div>
        </button>

        {isNotificationsOpen && (
          <div className="absolute right-0 mt-2 w-80 rounded-xl border border-gray-200 bg-white p-3 shadow-lg z-30">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs uppercase tracking-wide text-gray-500">{t.latestNotifications}</p>
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearNotifications}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  {t.clearNotifications}
                </button>
              )}
            </div>
            <div className="space-y-2">
              {notifications.length === 0 && (
                <div className="rounded-lg border border-gray-100 px-3 py-3">
                  <p className="text-sm text-gray-500">{t.noNotifications}</p>
                </div>
              )}
              {notifications.map((item) => (
                <div key={item.id} className={`rounded-lg border px-3 py-2 ${getNotificationToneClass(item.type)}`}>
                  <p className="text-sm font-medium text-gray-900">{item.title || item.label || '-'}</p>
                  {item.message && <p className="text-xs text-gray-600 mt-0.5">{item.message}</p>}
                  <p className="text-xs text-gray-500 mt-1">{formatNotificationTime(item.created_at || item.time, language)}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="relative" ref={profileRef}>
        <button
          type="button"
          onClick={() => {
            setIsProfileMenuOpen((value) => !value)
            setIsNotificationsOpen(false)
          }}
          className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2"
        >
          {profileAvatar ? (
            <img src={profileAvatar} alt="Profil admin" className="h-9 w-9 rounded-full object-cover border border-teal-200" />
          ) : (
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-sm font-semibold text-white">
              {initials}
            </span>
          )}
          <div className="hidden md:block leading-tight text-left">
            <p className="text-sm font-semibold text-gray-900 truncate max-w-40">{userEmail}</p>
            <p className="text-xs text-gray-500">{t.adminRole}</p>
          </div>
          <svg className="h-4 w-4 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        {isProfileMenuOpen && (
          <div className="absolute right-0 mt-2 w-80 rounded-xl border border-gray-200 bg-white p-4 shadow-lg z-30">
            <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
              {profileAvatar ? (
                <img src={profileAvatar} alt="Profil admin" className="h-12 w-12 rounded-full object-cover border border-teal-200" />
              ) : (
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-teal-700 text-base font-semibold text-white">
                  {initials}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{userEmail}</p>
                <p className="text-xs text-gray-500">{t.adminRole}</p>
              </div>
            </div>

            <div className="pt-3 space-y-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">{t.profilePhoto}</p>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isAvatarUploading}
                    className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-60"
                  >
                    {isAvatarUploading ? t.uploading : t.changePhoto}
                  </button>
                  {profileAvatar && (
                    <button
                      type="button"
                      onClick={removeAvatar}
                      disabled={isAvatarUploading}
                      className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                    >
                      {t.removePhoto}
                    </button>
                  )}
                </div>
                {avatarError && <p className="text-xs text-red-600 mt-1">{avatarError}</p>}
              </div>

              <div>
                <label className="text-xs uppercase tracking-wide text-gray-500 block mb-1">{t.language}</label>
                <select
                  value={language}
                  onChange={handleLanguageChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                >
                  <option value="fr">{t.languageFr}</option>
                  <option value="en">{t.languageEn}</option>
                </select>
              </div>

              <div>
                <label className="text-xs uppercase tracking-wide text-gray-500 block mb-1">{t.theme}</label>
                <select
                  value={themeSetting}
                  onChange={handleThemeChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none"
                >
                  <option value="light">{t.light}</option>
                  <option value="dark">{t.dark}</option>
                  <option value="system">{t.system}</option>
                </select>
              </div>

              <div className="pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isSigningOut}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-60"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M10 4H5v16h5" />
                    <path d="M14 16l4-4-4-4M8 12h10" />
                  </svg>
                  {isSigningOut ? t.signingOut : t.logout}
                </button>
                {logoutError && <p className="text-xs text-red-600 mt-2">{logoutError}</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
