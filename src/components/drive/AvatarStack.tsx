const AVATAR_COLORS = [
  'bg-blue-500',
  'bg-emerald-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
]

export function AvatarStack({ count }: { count: number }) {
  return (
    <div className="flex -space-x-2">
      {Array.from({ length: count }).map((_, index) => (
        <span
          key={index}
          aria-label="Member avatar"
          className={`flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white ${AVATAR_COLORS[index % AVATAR_COLORS.length]}`}
        >
          K
        </span>
      ))}
    </div>
  )
}
