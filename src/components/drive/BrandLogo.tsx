import { useId } from 'react'
import { cn } from '@/lib/utils'

export function BrandLogo({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, '')
  const bgId = `kdrive-logo-bg-${uid}`
  const kId = `kdrive-logo-k-${uid}`
  const starId = `kdrive-logo-star-${uid}`

  return (
    <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl shadow-lg shadow-indigo-500/25', className)}>
      <svg viewBox="0 0 128 128" className="h-full w-full" role="img" aria-label="kdrive logo">
        <defs>
          <linearGradient id={bgId} x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4f46e5" />
            <stop offset="48%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
          <linearGradient id={kId} x1="36" y1="28" x2="96" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="70%" stopColor="#e0f2fe" />
            <stop offset="100%" stopColor="#a5f3fc" />
          </linearGradient>
          <linearGradient id={starId} x1="78" y1="22" x2="106" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#34d399" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="120" height="120" rx="28" fill={`url(#${bgId})`} />
        <path d="M28 84c-4-16 4-35 20-45 14-9 32-8 44 2" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="4" strokeLinecap="round" />
        <path d="M38 32a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v27.5L78.5 31a6 6 0 0 1 4.6-2.1h6.4c4.9 0 7.6 5.7 4.4 9.5L70.5 65.5l24.2 28.1c3.3 3.8.6 9.7-4.4 9.7h-6.8a6 6 0 0 1-4.6-2.2L54 71.8V97a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6V32Z" fill={`url(#${kId})`} />
        <path d="M96 20l2.6 7.4L106 30l-7.4 2.6L96 40l-2.6-7.4L86 30l7.4-2.6L96 20Z" fill={`url(#${starId})`} />
      </svg>
    </div>
  )
}
