import { useEffect, useState } from 'react'

const LANGUAGE_KEY = 'sirtech:language'

const getStoredLanguage = () => {
  if (typeof window === 'undefined') return 'fr'
  return window.localStorage.getItem(LANGUAGE_KEY) || 'fr'
}

export const useUiLanguage = () => {
  const [language, setLanguage] = useState(getStoredLanguage)

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === LANGUAGE_KEY && event.newValue) {
        setLanguage(event.newValue)
      }
    }

    const handleLanguageChanged = (event) => {
      if (!event.detail) return
      setLanguage(event.detail)
    }

    window.addEventListener('storage', handleStorage)
    window.addEventListener('sirtech:language-changed', handleLanguageChanged)

    return () => {
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('sirtech:language-changed', handleLanguageChanged)
    }
  }, [])

  return language
}

