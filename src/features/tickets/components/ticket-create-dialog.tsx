import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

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

import { TICKET_CATEGORIES, type TicketCategory } from '../api'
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

  const reset = () => {
    setTitle('')
    setCategory('other')
    setBody('')
  }

  const submit = async () => {
    const trimmedTitle = title.trim()
    const trimmedBody = body.trim()

    if (!trimmedTitle || !trimmedBody) {
      toast.error(t('Title and description are required'))
      return
    }

    try {
      await create.mutateAsync({
        title: trimmedTitle,
        category,
        body: trimmedBody,
      })
      toast.success(t('Ticket submitted'))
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
      </div>
    </Dialog>
  )
}
