import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ImagePlus, X } from 'lucide-react'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { handleServerError } from '@/lib/handle-server-error'

import {
  TICKET_CATEGORIES,
  uploadTicketAttachment,
  type TicketCategory,
} from '../api'
import { TICKET_CATEGORY_LABEL, useCreateTicket } from '../hooks'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const MAX_BODY = 5000

/** 新建工单。提交后直接进详情——用户下一步必然要看对话。 */
export function TicketCreateDialog(props: Props) {
  const { t } = useTranslation()
  const create = useCreateTicket()

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<TicketCategory>('other')
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const fileInput = useRef<HTMLInputElement>(null)

  const reset = () => {
    setTitle('')
    setCategory('other')
    setBody('')
    setFiles([])
  }

  const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
  const MAX_UPLOAD_FILES = 6

  const addFiles = (picked: FileList | null) => {
    if (!picked) return

    const accepted: File[] = []
    for (const file of picked) {
      if (!file.type.startsWith('image/')) {
        toast.error(t('Only images are supported'))
        continue
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(t('Each image must be under 10 MB'))
        continue
      }
      accepted.push(file)
    }

    setFiles((previous) =>
      [...previous, ...accepted].slice(0, MAX_UPLOAD_FILES)
    )
  }

  const submit = async () => {
    const trimmedTitle = title.trim()
    const trimmedBody = body.trim()

    if (!trimmedTitle || !trimmedBody) {
      toast.error(t('Title and description are required'))
      return
    }

    try {
      // 先建工单再挂附件：附件路由需要 ticket id，顺序不能反。
      const ticket = await create.mutateAsync({
        title: trimmedTitle,
        category,
        body: trimmedBody,
      })

      let failed = 0
      for (const file of files) {
        try {
          await uploadTicketAttachment(ticket.id, file)
        } catch {
          failed += 1
        }
      }

      if (failed > 0) {
        toast.warning(
          t('Ticket created, but {{count}} image(s) failed to upload', {
            count: failed,
          })
        )
      } else {
        toast.success(t('Ticket submitted'))
      }

      reset()
      props.onOpenChange(false)
    } catch (error) {
      handleServerError(error)
    }
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) reset()
        props.onOpenChange(open)
      }}
      title={t('New ticket')}
      description={t('Describe the problem and we will get back to you.')}
      footer={
        <div className='flex justify-end gap-2'>
          <Button variant='outline' onClick={() => props.onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button onClick={submit} disabled={create.isPending}>
            {t('Submit ticket')}
          </Button>
        </div>
      }
    >
      <div className='space-y-4'>
        <div className='space-y-1.5'>
          <Label htmlFor='ticket-title'>{t('Title')}</Label>
          <Input
            id='ticket-title'
            value={title}
            maxLength={120}
            placeholder={t('Summarise the issue in one line')}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className='space-y-1.5'>
          <Label>{t('Category')}</Label>
          <Select
            items={TICKET_CATEGORIES.map((key) => ({
              value: key,
              label: t(TICKET_CATEGORY_LABEL[key]),
            }))}
            value={category}
            onValueChange={(value) =>
              value !== null && setCategory(value as TicketCategory)
            }
          >
            <SelectTrigger>
              <SelectValue>{t(TICKET_CATEGORY_LABEL[category])}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {TICKET_CATEGORIES.map((key) => (
                <SelectItem key={key} value={key}>
                  {t(TICKET_CATEGORY_LABEL[key])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='ticket-body'>{t('Description')}</Label>
          <textarea
            id='ticket-body'
            value={body}
            maxLength={MAX_BODY}
            placeholder={t(
              'Model name, token name, error message and time help us locate it faster'
            )}
            className='border-input focus-visible:ring-ring min-h-32 w-full rounded-md border bg-transparent p-2 text-sm outline-none focus-visible:ring-2'
            onChange={(event) => setBody(event.target.value)}
          />
          <div className='text-muted-foreground text-right text-xs tabular-nums'>
            {body.length}/{MAX_BODY}
          </div>
        </div>

        <div className='space-y-1.5'>
          <Label>{t('Attachments')}</Label>
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              variant='outline'
              size='sm'
              disabled={files.length >= MAX_UPLOAD_FILES}
              onClick={() => fileInput.current?.click()}
            >
              <ImagePlus className='h-4 w-4' />
              {t('Add images')}
            </Button>
            <input
              ref={fileInput}
              type='file'
              accept='image/*'
              multiple
              className='hidden'
              onChange={(event) => {
                addFiles(event.target.files)
                event.target.value = ''
              }}
            />
            {files.map((file) => (
              <span
                key={`${file.name}-${file.size}-${file.lastModified}`}
                className='bg-muted flex items-center gap-1 rounded-full px-2 py-1 text-xs'
              >
                {file.name}
                <button
                  type='button'
                  aria-label={t('Remove')}
                  onClick={() =>
                    setFiles((previous) =>
                      previous.filter((item) => item !== file)
                    )
                  }
                >
                  <X className='h-3 w-3' />
                </button>
              </span>
            ))}
          </div>
          <p className='text-muted-foreground text-xs'>
            {t('Up to 6 images, 10 MB each')}
          </p>
        </div>
      </div>
    </Dialog>
  )
}
