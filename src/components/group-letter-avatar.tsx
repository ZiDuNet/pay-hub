import { getAvatarColorClass } from '@/lib/colors'
import { cn } from '@/lib/utils'

/** 取分组名的首字；跳过空白与常见分隔符，拉丁字母转大写。 */
function getGroupInitial(group: string | null | undefined): string {
  const name = typeof group === 'string' ? group.trim() : ''
  if (!name) return ''

  const first = [...name].find((char) => !/[\s\-_./\\|]/.test(char))
  return first ? first.toUpperCase() : ''
}

/**
 * 分组没有品牌图标时的兜底头像：取分组名首字，配一个按名字哈希出来的固定色。
 *
 * 同一个分组在任何位置、任何时候都是同一个颜色，方便肉眼建立"这个颜色=这个分组"
 * 的联想。`CMB-视频模型` 取 `C`，`国模` 取 `国`，`default` 取 `D`。
 */
export function GroupLetterAvatar(props: {
  group: string
  /** 直径，单位 px */
  size?: number
  className?: string
}) {
  const initial = getGroupInitial(props.group)
  const size = props.size ?? 16

  if (!initial) return null

  return (
    <span
      aria-hidden='true'
      data-slot='group-letter-avatar'
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full leading-none font-semibold select-none',
        getAvatarColorClass(props.group),
        props.className
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.58),
      }}
    >
      {initial}
    </span>
  )
}
