import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ImagePlus, Send, Trash2, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { handleServerError } from '@/lib/handle-server-error'
import { cn } from '@/lib/utils'

import {
  TICKET_CATEGORY_LABEL,
  TICKET_STATUS_META,
  useDeleteTicket,
  usePostTicketMessage,
  useTicket,
  useUpdateTicketStatus,
  useUploadAttachment,
} from '../hooks'

type Props = {
  ticketId: number
}

const MAX_BODY = 5000

/**
 * 工单详情：用户和管理员共用。
 *
 * 差别只在气泡样式（管理员靠右）和后端权限——同一个 URL，同一套组件。
 */
export function TicketDetailPage(props: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [deleted, setDeleted] = useState(false)
  const detail = useTicket(props.ticketId, !deleted)
  const postMessage = usePostTicketMessage(props.ticketId)
  const updateStatus = useUpdateTicketStatus(props.ticketId)
  const remove = useDeleteTicket()
  const upload = useUploadAttachment(props.ticketId)

  const [draft, setDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const ticket = detail.data?.ticket
  const messages = detail.data?.messages ?? []
  const attachments = detail.data?.attachments ?? []
  const closed = ticket?.status === 'closed'

  const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
  const MAX_UPLOAD_FILES = 6

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return

    const picked = [...files].slice(0, MAX_UPLOAD_FILES)

    for (const file of picked) {
      if (!file.type.startsWith('image/')) {
        toast.error(t('Only images are supported'))
        continue
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(t('Each image must be under 10 MB'))
        continue
      }

      try {
        await upload.mutateAsync(file)
      } catch (error) {
        handleServerError(error)
      }
    }
  }

  const send = async () => {
    const body = draft.trim()
    if (!body) return

    try {
      await postMessage.mutateAsync(body)
      setDraft('')
    } catch (error) {
      handleServerError(error)
    }
  }

  const toggleClosed = async () => {
    if (!ticket) return
    try {
      await updateStatus.mutateAsync(closed ? 'open' : 'closed')
      toast.success(closed ? t('Ticket reopened') : t('Ticket closed'))
    } catch (error) {
      handleServerError(error)
    }
  }

  const doDelete = async () => {
    try {
      // 先停查询，再发起删除：否则 removeQueries 之后组件还会 refetch 一次
      setDeleted(true)
      await remove.mutateAsync(props.ticketId)
      toast.success(t('Ticket deleted'))
      setConfirmDelete(false)
      void navigate({ to: '/tickets' })
    } catch (error) {
      setDeleted(false)
      handleServerError(error)
    }
  }

  if (detail.isPending) {
    return (
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('Ticket')}</SectionPageLayout.Title>
        <SectionPageLayout.Content>
          <Skeleton className='h-64 w-full' />
        </SectionPageLayout.Content>
      </SectionPageLayout>
    )
  }

  if (!ticket) {
    return (
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('Ticket')}</SectionPageLayout.Title>
        <SectionPageLayout.Content>
          <p className='text-muted-foreground text-sm'>
            {t('Ticket not found')}
          </p>
        </SectionPageLayout.Content>
      </SectionPageLayout>
    )
  }

  const meta = TICKET_STATUS_META[ticket.status]

  return (
    <>
      <SectionPageLayout>
        <SectionPageLayout.Title>
          <span className='flex items-center gap-2'>
            <Button
              variant='ghost'
              size='icon'
              aria-label={t('Back')}
              render={<Link to='/tickets' />}
            >
              <ArrowLeft className='h-4 w-4' />
            </Button>
            #{ticket.id} {ticket.title}
          </span>
        </SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          <Button variant='outline' size='sm' onClick={toggleClosed}>
            <XCircle className='h-4 w-4' />
            {closed ? t('Reopen') : t('Close ticket')}
          </Button>
          <Button
            variant='outline'
            size='sm'
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className='h-4 w-4' />
            {t('Delete')}
          </Button>
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <div className='space-y-3'>
            <div className='text-muted-foreground flex flex-wrap items-center gap-2 text-xs'>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 font-medium',
                  meta.className
                )}
              >
                {t(meta.labelKey)}
              </span>
              <span>{ticket.username}</span>
              <span>·</span>
              <span>{t(TICKET_CATEGORY_LABEL[ticket.category])}</span>
              <span>·</span>
              <span className='tabular-nums'>
                {new Date(ticket.createdAt).toLocaleString()}
              </span>
            </div>

            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  'flex',
                  message.authorRole === 'admin'
                    ? 'justify-end'
                    : 'justify-start'
                )}
              >
                <Card
                  className={cn(
                    'max-w-[85%]',
                    message.authorRole === 'admin' &&
                      'bg-primary/5 border-primary/20'
                  )}
                >
                  <CardContent className='space-y-1 py-3'>
                    <div className='text-muted-foreground flex items-center gap-2 text-xs'>
                      <span className='font-medium'>{message.authorName}</span>
                      {message.authorRole === 'admin' && (
                        <span className='bg-primary/10 text-primary rounded px-1 text-[10px]'>
                          {t('Staff')}
                        </span>
                      )}
                      <span className='tabular-nums'>
                        {new Date(message.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className='text-sm whitespace-pre-wrap'>
                      {message.body}
                    </p>
                  </CardContent>
                </Card>
              </div>
            ))}

            {attachments.length > 0 && (
              <Card>
                <CardContent className='py-3'>
                  <div className='text-muted-foreground mb-2 text-xs'>
                    {t('Attachments')}
                  </div>
                  <div className='flex flex-wrap gap-2'>
                    {attachments.map((file) => (
                      <a
                        key={file.id}
                        href={file.url}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='border-border hover:border-primary/40 block overflow-hidden rounded-md border'
                      >
                        <img
                          src={file.url}
                          alt={file.name}
                          className='h-24 w-24 object-cover'
                        />
                      </a>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {closed ? (
              <p className='text-muted-foreground rounded-md border border-dashed p-3 text-center text-sm'>
                {t(
                  'This ticket is closed. Reopen it to continue the conversation.'
                )}
              </p>
            ) : (
              <Card>
                <CardContent className='space-y-2 py-3'>
                  <textarea
                    value={draft}
                    maxLength={MAX_BODY}
                    placeholder={t('Type your reply')}
                    className='border-input focus-visible:ring-ring min-h-24 w-full rounded-md border bg-transparent p-2 text-sm outline-none focus-visible:ring-2'
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  <div className='flex items-center justify-between'>
                    <div className='flex items-center gap-2'>
                      <Button
                        variant='outline'
                        size='sm'
                        disabled={upload.isPending}
                        onClick={() =>
                          document.getElementById('ticket-upload')?.click()
                        }
                      >
                        <ImagePlus className='h-4 w-4' />
                        {t('Add images')}
                      </Button>
                      <input
                        id='ticket-upload'
                        type='file'
                        accept='image/*'
                        multiple
                        className='hidden'
                        onChange={(event) => {
                          void handleFiles(event.target.files)
                          event.target.value = ''
                        }}
                      />
                      <span className='text-muted-foreground text-xs tabular-nums'>
                        {draft.length}/{MAX_BODY}
                      </span>
                    </div>
                    <Button
                      size='sm'
                      onClick={send}
                      disabled={postMessage.isPending || !draft.trim()}
                    >
                      <Send className='h-4 w-4' />
                      {t('Send')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </SectionPageLayout.Content>
      </SectionPageLayout>

      <Dialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('Delete this ticket?')}
        description={t(
          'The conversation and its attachments will be removed permanently.'
        )}
        footer={
          <div className='flex justify-end gap-2'>
            <Button variant='outline' onClick={() => setConfirmDelete(false)}>
              {t('Cancel')}
            </Button>
            <Button
              variant='destructive'
              onClick={doDelete}
              disabled={remove.isPending}
            >
              {t('Delete')}
            </Button>
          </div>
        }
      >
        <span />
      </Dialog>
    </>
  )
}
