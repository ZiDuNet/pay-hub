import { ChevronDown, GripVertical, Plus, Save, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { handleServerError } from '@/lib/handle-server-error'
import { cn } from '@/lib/utils'

import {
  CustomMenusError,
  fetchCustomMenus,
  saveCustomMenus,
} from '../api'
import { CUSTOM_MENUS_QUERY_KEY } from '../hooks'
import { moveItem, reindexOrders } from '../lib/reorder'
import { MENU_ICON_OPTIONS, resolveMenuIcon } from '../menu-icon'
import {
  EMPTY_CUSTOM_MENUS,
  MENU_ROLES,
  resolveMenuEvents,
  MENU_TYPES,
  type CustomMenuGroup,
  type CustomMenuItem,
  type CustomMenusConfig,
  type MenuEvent,
  type MenuRole,
  type MenuType,
} from '../types'

type Issue = { path: string; message: string }

type DropEdge = 'before' | 'after'

type DropHint =
  | { kind: 'group'; index: number; edge: DropEdge }
  | { kind: 'menu'; group: number; index: number; edge: DropEdge }

const MENU_TYPE_LABEL: Record<MenuType, string> = {
  route: 'Internal route',
  link: 'External link',
  iframe: 'Embedded page',
  html: 'HTML page',
}

const MENU_ROLE_LABEL: Record<MenuRole, string> = {
  guest: 'Everyone',
  user: 'Signed-in users',
  admin: 'Administrators',
}

function nextId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).slice(-5)}`
}

function blankMenu(): CustomMenuItem {
  return {
    id: nextId('menu'),
    title: '',
    icon: 'Circle',
    type: 'link',
    url: '',
    enabled: true,
  }
}

function blankGroup(): CustomMenuGroup {
  return {
    id: nextId('group'),
    title: '',
    order: 100,
    menus: [],
  }
}

/**
 * Editor for the operator-defined sidebar.
 *
 * The whole document is submitted on save; the server replaces it wholesale,
 * which keeps ordering and deletion unambiguous.
 */
export function CustomMenusAdmin() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<CustomMenusConfig | null>(null)
  const [saving, setSaving] = useState(false)
  const [issues, setIssues] = useState<Issue[]>([])
  const [drag, setDrag] = useState<
    | { kind: 'group'; index: number }
    | { kind: 'menu'; group: number; index: number }
    | null
  >(null)
  const [dropHint, setDropHint] = useState<DropHint | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  // 来源列表按「每行一个」编辑，但空行会被归一化掉。保留一份原始文本，
  // 否则用户按下回车后下一帧就被 join 回去，永远换不了行。
  const [originsText, setOriginsText] = useState('')

  useEffect(() => {
    let cancelled = false
    fetchCustomMenus()
      .then((config) => {
        if (cancelled) return
        setDraft(config)
        setOriginsText((config.sessionSharing?.origins ?? []).join('\n'))
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadError(error instanceof Error ? error.message : String(error))
        setDraft(EMPTY_CUSTOM_MENUS)
        setOriginsText('')
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!draft) {
    return (
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('Custom Menus')}</SectionPageLayout.Title>
        <SectionPageLayout.Content>
          <Card>
            <CardContent className='text-muted-foreground py-10 text-center text-sm'>
              {loadError ? loadError : t('Loading...')}
            </CardContent>
          </Card>
        </SectionPageLayout.Content>
      </SectionPageLayout>
    )
  }

  const updateGroup = (index: number, patch: Partial<CustomMenuGroup>) => {
    setDraft((prev) => {
      if (!prev) return prev
      const groups = prev.groups.map((group, i) =>
        i === index ? { ...group, ...patch } : group
      )
      return { ...prev, groups }
    })
  }

  const updateMenu = (
    groupIndex: number,
    menuIndex: number,
    patch: Partial<CustomMenuItem>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev
      const groups = prev.groups.map((group, gi) => {
        if (gi !== groupIndex) return group
        return {
          ...group,
          menus: group.menus.map((menu, mi) =>
            mi === menuIndex ? { ...menu, ...patch } : menu
          ),
        }
      })
      return { ...prev, groups }
    })
  }

  const removeMenu = (groupIndex: number, menuIndex: number) => {
    setDraft((prev) => {
      if (!prev) return prev
      const groups = prev.groups.map((group, gi) =>
        gi === groupIndex
          ? { ...group, menus: group.menus.filter((_, mi) => mi !== menuIndex) }
          : group
      )
      return { ...prev, groups }
    })
  }

  const addMenu = (groupIndex: number) => {
    setDraft((prev) => {
      if (!prev) return prev
      const groups = prev.groups.map((group, gi) =>
        gi === groupIndex ? { ...group, menus: [...group.menus, blankMenu()] } : group
      )
      return { ...prev, groups }
    })
  }

  const addGroup = () => {
    setDraft((prev) => (prev ? { ...prev, groups: [...prev.groups, blankGroup()] } : prev))
  }

  const moveGroupTo = (from: number, to: number) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            // Array order alone is not enough: the sidebar sorts by `order`.
            groups: reindexOrders(moveItem(prev.groups, from, to)),
          }
        : prev
    )
  }

  const moveMenuTo = (groupIndex: number, from: number, to: number) => {
    setDraft((prev) => {
      if (!prev) return prev
      const groups = prev.groups.map((group, index) =>
        index === groupIndex
          ? { ...group, menus: moveItem(group.menus, from, to) }
          : group
      )
      return { ...prev, groups }
    })
  }

  const removeGroup = (index: number) => {
    setDraft((prev) =>
      prev ? { ...prev, groups: prev.groups.filter((_, i) => i !== index) } : prev
    )
  }

  const handleSave = async () => {
    if (!draft) return
    setSaving(true)
    setIssues([])
    try {
      const saved = await saveCustomMenus(draft)
      setDraft(saved)
      setOriginsText((saved.sessionSharing?.origins ?? []).join('\n'))
      await queryClient.invalidateQueries({ queryKey: CUSTOM_MENUS_QUERY_KEY })
      toast.success(t('Saved'))
    } catch (error) {
      if (error instanceof CustomMenusError) {
        setIssues(error.issues ?? [])
        toast.error(error.message)
      } else {
        handleServerError(error)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('Custom Menus')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button size='sm' onClick={handleSave} disabled={saving}>
          <Save className='h-4 w-4' />
          {t('Save changes')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='space-y-4'>
          <p className='text-muted-foreground text-sm'>
            {t(
             'Extra sidebar groups for every signed-in user. Entries pointing outside the app open in a new tab.'
            )}
          </p>
          <p className='text-muted-foreground text-sm'>
            {t('Icon names come from lucide.dev. Browse them at https://lucide.dev/icons')}
          </p>

          <Card>
            <CardHeader>
              <div className='text-sm font-medium'>{t('Session sharing')}</div>
              <p className='text-muted-foreground text-xs'>
                {t(
                  'Embedded pages listed below can receive the signed-in user and access token.'
                )}
              </p>
            </CardHeader>
            <CardContent className='space-y-3'>
              <label className='flex items-center gap-2 text-sm'>
                <Checkbox
                  checked={draft.sessionSharing?.enabled === true}
                  onCheckedChange={(checked) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            sessionSharing: {
                              ...prev.sessionSharing,
                              enabled: checked === true,
                            },
                          }
                        : prev
                    )
                  }
                />
                {t('Enable session sharing')}
              </label>
              <div>
                <Label className='text-xs'>
                  {t('Allowed origins (one per line)')}
                </Label>
                <textarea
                  className='border-input focus-visible:ring-ring mt-1 min-h-20 w-full rounded-md border bg-transparent p-2 font-mono text-xs outline-none focus-visible:ring-2'
                  value={originsText}
                  placeholder="https://ai.leefun.top"
                  onChange={(event) => {
                    const raw = event.target.value
                    setOriginsText(raw)
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            sessionSharing: {
                              ...prev.sessionSharing,
                              enabled: prev.sessionSharing?.enabled === true,
                              origins: raw
                                .split('\n')
                                .map((value) => value.trim())
                                .filter(Boolean),
                            },
                          }
                        : prev
                    )
                  }}
                />
              </div>
            </CardContent>
          </Card>

          {issues.length > 0 && (
            <Card className='border-destructive/40'>
              <CardContent className='text-destructive space-y-1 py-3 text-sm'>
                {issues.map((issue) => (
                  <div key={`${issue.path}-${issue.message}`}>
                    <span className='font-mono text-xs'>{issue.path}</span>
                    {': '}
                    {issue.message}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {draft.groups.map((group, groupIndex) => (
            <Card
              key={group.id}
              className={cn(
                'transition-shadow',
                drag?.kind === 'group' &&
                  drag.index === groupIndex &&
                  'opacity-60',
                dropHint?.kind === 'group' &&
                  dropHint.index === groupIndex &&
                  dropHint.edge === 'before' &&
                  'shadow-[inset_0_2px_0_0_var(--color-primary)]',
                dropHint?.kind === 'group' &&
                  dropHint.index === groupIndex &&
                  dropHint.edge === 'after' &&
                  'shadow-[inset_0_-2px_0_0_var(--color-primary)]'
              )}
              onDragOver={(event) => {
                if (drag?.kind !== 'group') return
                event.preventDefault()
                const rect = event.currentTarget.getBoundingClientRect()
                const edge =
                  event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
                setDropHint({ kind: 'group', index: groupIndex, edge })
              }}
              onDragLeave={() => setDropHint(null)}
              onDrop={() => {
                if (drag?.kind === 'group') {
                  const target =
                    dropHint?.kind === 'group' &&
                    dropHint.edge === 'after' &&
                    dropHint.index === groupIndex
                      ? groupIndex + 1
                      : groupIndex
                  moveGroupTo(drag.index, target > drag.index ? target - 1 : target)
                }
                setDrag(null)
                setDropHint(null)
              }}
            >
              <CardHeader className='flex flex-row flex-wrap items-end gap-2'>
                <span
                  draggable
                  onDragStart={() => setDrag({ kind: 'group', index: groupIndex })}
                  onDragEnd={() => setDrag(null)}
                  aria-label={t('Drag to reorder')}
                  className='text-muted-foreground hover:text-foreground mb-1.5 cursor-grab active:cursor-grabbing'
                >
                  <GripVertical className='h-4 w-4' aria-hidden='true' />
                </span>
                <div className='min-w-40 flex-1'>
                  <Label className='text-xs'>{t('Group title')}</Label>
                  <Input
                    value={group.title}
                    placeholder={t('Support')}
                    onChange={(event) =>
                      updateGroup(groupIndex, { title: event.target.value })
                    }
                  />
                </div>
                <div className='w-32'>
                  <Label className='text-xs'>{t('Order')}</Label>
                  <Input
                    type='number'
                    value={group.order ?? 100}
                    onChange={(event) =>
                      updateGroup(groupIndex, {
                        order: Number(event.target.value) || 0,
                      })
                    }
                  />
                </div>
                <Button
                  variant='ghost'
                  size='icon'
                  aria-label={t('Delete group')}
                  onClick={() => removeGroup(groupIndex)}
                >
                  <Trash2 className='h-4 w-4' />
                </Button>
              </CardHeader>
              <CardContent className='space-y-2'>
                {group.menus.map((menu, menuIndex) => (
                  <MenuRow
                    key={menu.id}
                    menu={menu}
                    dragging={
                      drag?.kind === 'menu' &&
                      drag.group === groupIndex &&
                      drag.index === menuIndex
                    }
                    onDragStart={() =>
                      setDrag({
                        kind: 'menu',
                        group: groupIndex,
                        index: menuIndex,
                      })
                    }
                    onDragEnd={() => {
                      setDrag(null)
                      setDropHint(null)
                    }}
                    dropEdge={
                      dropHint?.kind === 'menu' &&
                      dropHint.group === groupIndex &&
                      dropHint.index === menuIndex
                        ? dropHint.edge
                        : null
                    }
                    onRowDragOver={(edge) =>
                      setDropHint({
                        kind: 'menu',
                        group: groupIndex,
                        index: menuIndex,
                        edge,
                      })
                    }
                    onDropHere={() => {
                      if (drag?.kind === 'menu' && drag.group === groupIndex) {
                        const insertAt =
                          dropHint?.kind === 'menu' &&
                          dropHint.index === menuIndex &&
                          dropHint.edge === 'after'
                            ? menuIndex + 1
                            : menuIndex
                        const corrected =
                          insertAt > drag.index ? insertAt - 1 : insertAt
                        moveMenuTo(groupIndex, drag.index, corrected)
                      }
                      setDrag(null)
                      setDropHint(null)
                    }}
                    onChange={(patch) => updateMenu(groupIndex, menuIndex, patch)}
                    onRemove={() => removeMenu(groupIndex, menuIndex)}
                  />
                ))}
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => addMenu(groupIndex)}
                >
                  <Plus className='h-4 w-4' />
                  {t('Add menu')}
                </Button>
              </CardContent>
            </Card>
          ))}

          <Button variant='outline' size='sm' onClick={addGroup}>
            <Plus className='h-4 w-4' />
            {t('Add group')}
          </Button>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}

type MenuRowProps = {
  menu: CustomMenuItem
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onDropHere: () => void
  onRowDragOver: (edge: DropEdge) => void
  dropEdge: DropEdge | null
  onChange: (patch: Partial<CustomMenuItem>) => void
  onRemove: () => void
}

function MenuRow(props: MenuRowProps) {
  const { t } = useTranslation()
  const Icon = resolveMenuIcon(props.menu.icon)
  const isExternal = props.menu.type === 'link' || props.menu.type === 'iframe'
  const menuEventList = resolveMenuEvents(props.menu)
  const selectedCount = menuEventList.length

  const toggleEvent = (event: MenuEvent, checked: boolean) => {
    const next = checked
      ? [...new Set([...menuEventList, event])]
      : menuEventList.filter((item) => item !== event)

    // Keep the legacy boolean in sync so older payloads stay coherent.
    props.onChange({ events: next, shareSession: next.includes('session') })
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2 rounded-lg border p-2',
        props.dragging && 'bg-accent/40 opacity-60',
        props.dropEdge === 'before' &&
          'shadow-[inset_0_2px_0_0_var(--color-primary)]',
        props.dropEdge === 'after' &&
          'shadow-[inset_0_-2px_0_0_var(--color-primary)]'
      )}
      onDragOver={(event) => {
        event.preventDefault()
        const rect = event.currentTarget.getBoundingClientRect()
        props.onRowDragOver(
          event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
        )
      }}
      onDrop={(event) => {
        event.preventDefault()
        props.onDropHere()
      }}
    >
      <span
        draggable
        onDragStart={props.onDragStart}
        onDragEnd={props.onDragEnd}
        aria-label={t('Drag to reorder')}
        className='text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing'
      >
        <GripVertical className='h-4 w-4' aria-hidden='true' />
      </span>
      <Icon className='text-muted-foreground h-4 w-4 shrink-0' aria-hidden='true' />

      <Input
        className='w-40'
        value={props.menu.title}
        placeholder={t('Menu title')}
        onChange={(event) => props.onChange({ title: event.target.value })}
      />

      <Select
        items={MENU_ICON_OPTIONS.map((name) => ({ value: name, label: name }))}
        value={props.menu.icon ?? 'Circle'}
        onValueChange={(value) =>
          value !== null && props.onChange({ icon: value })
        }
      >
        <SelectTrigger className='w-44'>
          <SelectValue>
            <span className='flex items-center gap-2'>
              <Icon className='size-4' />
              {props.menu.icon || 'Circle'}
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {MENU_ICON_OPTIONS.map((name) => {
            const OptionIcon = resolveMenuIcon(name)
            return (
              <SelectItem key={name} value={name}>
                <span className='flex items-center gap-2'>
                  <OptionIcon className='size-4' />
                  {name}
                </span>
              </SelectItem>
            )
          })}
        </SelectContent>
      </Select>

      <Select
        items={MENU_TYPES.map((type) => ({ value: type, label: t(MENU_TYPE_LABEL[type]) }))}
        value={props.menu.type}
        onValueChange={(value) =>
          value !== null && props.onChange({ type: value as MenuType })
        }
      >
        <SelectTrigger className='w-40'>
          <SelectValue>{t(MENU_TYPE_LABEL[props.menu.type])}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {MENU_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {t(MENU_TYPE_LABEL[type])}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      {props.menu.type === 'html' ? (
        <textarea
          className='border-input focus-visible:ring-ring min-h-20 min-w-60 flex-1 rounded-md border bg-transparent p-2 font-mono text-xs outline-none focus-visible:ring-2'
          value={props.menu.html ?? ''}
          placeholder={t('Paste a complete HTML document here')}
          spellCheck={false}
          onChange={(event) => props.onChange({ html: event.target.value })}
        />
      ) : (
        <Input
          className='min-w-60 flex-1 font-mono text-xs'
          value={props.menu.url ?? ''}
          placeholder={isExternal ? 'https://…' : '/dashboard/overview'}
          onChange={(event) => props.onChange({ url: event.target.value })}
        />
      )}

      <Select
        items={MENU_ROLES.map((role) => ({ value: role, label: t(MENU_ROLE_LABEL[role]) }))}
        value={props.menu.minRole ?? 'guest'}
        onValueChange={(value) =>
          value !== null && props.onChange({ minRole: value as MenuRole })
        }
      >
        <SelectTrigger className='w-36'>
          <SelectValue>{t(MENU_ROLE_LABEL[props.menu.minRole ?? 'guest'])}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {MENU_ROLES.map((role) => (
              <SelectItem key={role} value={role}>
                {t(MENU_ROLE_LABEL[role])}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      {props.menu.type === 'iframe' && (
        <DropdownMenu>
          <DropdownMenuTrigger>
            <Button variant='outline' size='sm'>
              {t('Events')}
              {selectedCount > 0 ? ` (${selectedCount})` : ''}
              <ChevronDown className='size-3.5' />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end'>
            <DropdownMenuCheckboxItem
              checked={menuEventList.includes('session')}
              onCheckedChange={(checked) =>
                toggleEvent('session', checked === true)
              }
            >
              {t('Share session')}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={menuEventList.includes('logout')}
              onCheckedChange={(checked) =>
                toggleEvent('logout', checked === true)
              }
            >
              {t('Notify logout')}
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <Button
        variant='ghost'
        size='icon'
        aria-label={t('Delete menu')}
        onClick={props.onRemove}
      >
        <Trash2 className='h-4 w-4' />
      </Button>

    </div>
  )
}
