import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function notifyListeners() {
  listeners.forEach((listener) => listener())
}

function checkStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    notifyListeners()
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    notifyListeners()
  })
}

export function usePwaInstall() {
  const [hasPrompt, setHasPrompt] = useState(() => Boolean(deferredPrompt))
  const [isInstalled, setIsInstalled] = useState(() => checkStandalone())

  useEffect(() => {
    const sync = () => {
      setHasPrompt(Boolean(deferredPrompt))
      setIsInstalled(checkStandalone())
    }
    listeners.add(sync)

    const mq = window.matchMedia('(display-mode: standalone)')
    const onMqChange = () => sync()
    mq.addEventListener('change', onMqChange)

    const onInstalled = () => setIsInstalled(true)
    window.addEventListener('appinstalled', onInstalled)

    return () => {
      listeners.delete(sync)
      mq.removeEventListener('change', onMqChange)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function installApp(): Promise<'accepted' | 'dismissed' | 'manual'> {
    if (!deferredPrompt) return 'manual'
    const promptEvent = deferredPrompt
    deferredPrompt = null
    notifyListeners()
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice.outcome === 'accepted') {
      setIsInstalled(true)
    }
    return choice.outcome
  }

  return { isInstalled, hasPrompt, installApp }
}
