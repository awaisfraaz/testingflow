import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowDown, Send } from 'lucide-react'
import { ConversationConsole } from '@/components/conversation-console'
import { Badge } from '@/components/ui/badge'
import { MessageLink } from '@/components/message-link'
import { conversationLinks, type ConversationLink } from '@/lib/conversation-links'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/context/AuthContext'
import {
  assignConversation, canManageConversation, canReplyToConversation, markConversationRead, replyFromStaff,
  updateConversation, useDemoState, type ConversationAction, type DemoMessage,
} from '@/services/demoStore'
import { mockAgentRuns } from '@/services/mockData'
import { canHandleChannel } from '@/lib/staff-access'
import { channelLabel as channelName, isActiveConversation, needsConversationAttention } from '@/lib/work-queues'
import { relativeTime } from '@/lib/utils'
import type { Conversation, User } from '@/types'

const status = {
  open: { label: 'Open', variant: 'info' },
  needs_approval: { label: 'Needs approval', variant: 'fuzzy' },
  escalated: { label: 'Escalated', variant: 'fuzzy' },
  resolved: { label: 'Resolved', variant: 'exact' },
} as const

const filters = [
  ['all', 'All'], ['active', 'Active'], ['attention', 'Needs attention'], ['unread', 'Unread'], ['mine', 'Mine'], ['unassigned', 'Unassigned'],
  ['needs_approval', 'Needs approval'], ['escalated', 'Escalated'], ['resolved', 'Resolved'],
] as const
type Filter = typeof filters[number][0]

function matchesFilter(item: Conversation, filter: Filter, userId?: string) {
  switch (filter) {
    case 'all': return true
    case 'active': return isActiveConversation(item)
    case 'attention': return needsConversationAttention(item)
    case 'unread': return item.unreadCount > 0
    case 'mine': return item.assignedTo === userId
    case 'unassigned': return !item.assignedTo
    default: return item.status === filter
  }
}

function Transcript({ messages, links }: { messages: DemoMessage[]; links: Map<string, ConversationLink> }) {
  const scrollArea = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const panel = scrollArea.current
    if (panel) panel.scrollTop = panel.scrollHeight
  }, [messages.length])

  return (
    <div ref={scrollArea} role="log" aria-label="Conversation transcript" tabIndex={0}
      className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary max-xl:max-h-[55dvh] sm:p-5">
      {messages.length === 0 && <p className="text-sm text-muted">No messages yet.</p>}
      {messages.map((message) => (
        <div key={message.id} className={'rounded-input border border-border p-3 text-sm ' + (message.sender === 'staff' ? 'bg-primary/5' : 'bg-surface')}>
          <p className="mb-1 text-xs font-medium text-muted">
            {message.author ?? (message.sender === 'assistant' ? 'Demo assistant' : message.sender === 'customer' ? 'Customer' : 'Staff')} · {relativeTime(message.at)}
          </p>
          <p className="break-words whitespace-pre-wrap">{message.text}</p>
          <MessageLink action={links.get(message.id)} />
        </div>
      ))}
    </div>
  )
}

function ReplyComposer({ conversation, user }: { conversation: Conversation; user: User | null }) {
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const canReply = canReplyToConversation(user, conversation)
  const hint = conversation.status === 'resolved' ? 'Reopen the conversation before replying.'
    : user && !canHandleChannel(user, conversation.channel) ? 'This channel is outside your assigned channels.'
    : conversation.aiActive ? 'Take over before replying so the assistant pauses.'
    : !canReply ? 'Claim this conversation or ask an admin to assign it to you.'
    : conversation.channel === 'whatsapp' ? 'Demo WhatsApp transcript' : undefined

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!canReply || !input.trim() || sending) return
    setSending(true)
    const error = await replyFromStaff(conversation.id, input, user)
    setSending(false)
    if (error) toast.error(error)
    else setInput('')
  }

  return (
    <form onSubmit={send} className="space-y-2 border-t border-border p-4">
      <div className="flex items-center gap-2">
        <Input aria-label="Staff reply" placeholder="Type a reply…" value={input} disabled={!canReply || sending}
          maxLength={1800} className="min-w-0" onChange={(event) => setInput(event.target.value)} />
        <Button type="submit" variant="primary" size="default" aria-label="Send reply" disabled={!canReply || sending || !input.trim()}>
          <Send className="h-4 w-4" />
        </Button>
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </form>
  )
}

export default function ConversationsPage() {
  const { aliases, conversations, conversationActivity, employees, slips, orders, messages, products, webInquiries } = useDemoState()
  const { user } = useAuth()
  const staffName = (id: string | null) => employees.find((employee) => employee.id === id)?.name ?? 'Unassigned'
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('conversation')
  const [search, setSearch] = useState('')
  const filter = filters.find(([key]) => key === params.get('filter'))?.[0] ?? 'all'
  const channelParam = params.get('channel')
  const channel = channelParam === 'whatsapp' || channelParam === 'webchat' ? channelParam : 'all'
  const ownOnly = params.get('scope') === 'mine'
  const query = search.trim().toLowerCase()
  const visible = conversations
    .filter((item) => {
      const transcript = messages[item.id] ?? []
      return (!ownOnly || item.assignedTo === user?.id) && (channel === 'all' || item.channel === channel) && matchesFilter(item, filter, user?.id) &&
        [item.customerName, item.customerPhone, staffName(item.assignedTo), ...transcript.map((message) => message.text)]
          .some((value) => value.toLowerCase().includes(query))
    })
    .sort((first, second) => second.lastMessageAt.localeCompare(first.lastMessageAt))

  const explicitlySelected = conversations.find((conversation) => conversation.id === selectedId)
  const selected = explicitlySelected ?? visible[0]
  const queueHeading = useRef<HTMLHeadingElement>(null)
  const threadHeading = useRef<HTMLHeadingElement>(null)
  const mobileBack = useRef<HTMLButtonElement>(null)
  const paneFocus = useRef<'queue' | 'thread' | null>(null)
  const inquiry = selected ? webInquiries[selected.id] : undefined
  const slip = slips.find((item) => item.conversationId === selected?.id)
  const thread = selected ? messages[selected.id] ?? [] : []
  const lastAssistantMessage = [...thread].reverse().find((message) => message.sender === 'assistant' && !message.link)?.text
  const legacyRun = selected?.agentRunId ? mockAgentRuns[selected.agentRunId] : undefined
  const canManage = Boolean(selected && canManageConversation(user, selected))
  const hasPendingSlip = slip?.status === 'pending_approval'
  const isResolved = selected?.status === 'resolved'
  const recentUnread = Boolean(selectedId && selected?.id === selectedId && selected.unreadCount)

  useEffect(() => {
    if (selectedId && recentUnread) void markConversationRead(selectedId, user)
  }, [selectedId, recentUnread, user])

  useEffect(() => {
    const heading = paneFocus.current === 'queue' ? queueHeading.current
      : paneFocus.current === 'thread' && mobileBack.current?.getClientRects().length ? threadHeading.current : null
    if (heading) {
      heading.focus({ preventScroll: true })
      heading.scrollIntoView({ block: 'start' })
    }
    paneFocus.current = null
  }, [selectedId])

  function changeQueueParam(key: string, value?: string) {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    if (key !== 'conversation') next.delete('conversation')
    setParams(next, { replace: key !== 'conversation' || !value })
  }

  async function assign(assignee: string | null) {
    if (!selected) return
    const error = await assignConversation(selected.id, assignee, user)
    if (error) toast.error(error)
    else toast.success(assignee ? 'Conversation assigned' : 'Assignment released')
  }

  async function changeStatus(action: ConversationAction) {
    if (!selected) return
    const error = await updateConversation(selected.id, action, user)
    if (error) toast.error(error)
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 xl:h-[calc(100dvh-8rem)] xl:min-h-[32rem] xl:flex-row xl:overflow-hidden">
      <aside aria-label="Conversation queue" className={(explicitlySelected ? 'hidden xl:flex ' : 'flex ') +
        'w-full min-w-0 flex-col rounded-card border border-border bg-surface xl:w-64 xl:shrink-0'}>
        <div className="flex min-h-14 items-center justify-between gap-2 border-b border-border px-4">
          <h1 ref={queueHeading} tabIndex={-1} className="scroll-mt-3 text-sm font-semibold text-text">Conversations</h1>
          <span className="text-xs text-muted">{visible.length}</span>
        </div>
        <div className="space-y-2 px-3 py-2">
          <Input aria-label="Search conversations" placeholder="Search customers or messages…" value={search}
            onChange={(event) => { setSearch(event.target.value); changeQueueParam('conversation') }} className="xl:h-8 xl:text-xs" />
          <select aria-label="Channel" value={channel} onChange={(event) => { changeQueueParam('channel', event.target.value) }}
            className="h-10 w-full rounded-input border border-border bg-surface px-2 text-sm xl:h-8 xl:text-xs">
            <option value="all">All channels</option><option value="whatsapp">WhatsApp</option><option value="webchat">Website chat</option>
          </select>
          {ownOnly && (
            <p className="text-xs text-muted">Your assignments only · <button type="button" className="text-primary underline"
              onClick={() => changeQueueParam('scope')}>Show all</button></p>
          )}
          <div className="flex flex-wrap gap-1">
            {filters.map(([value, label]) => (
              <button type="button" key={value} aria-pressed={filter === value}
                onClick={() => { changeQueueParam('filter', value) }}
                className={'min-h-9 rounded-full border px-2.5 py-1 text-xs xl:min-h-0 ' +
                  (filter === value ? 'border-primary bg-primary text-white' : 'border-border text-muted hover:bg-bg')}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-1 p-2 xl:overflow-y-auto">
          {visible.length === 0 && <p className="p-3 text-sm text-muted">No conversations match.</p>}
          {visible.map((item) => {
            const thread = messages[item.id] ?? []
            return (
              <button type="button" key={item.id} aria-current={explicitlySelected?.id === item.id ? 'true' : undefined}
                onClick={() => {
                  if (selectedId === item.id) return
                  paneFocus.current = 'thread'
                  changeQueueParam('conversation', item.id)
                }}
                className={'flex w-full items-center gap-2 rounded-input border p-2 text-left focus-visible:outline-offset-[-2px] '
                  + (explicitlySelected?.id === item.id ? 'border-primary/20 bg-primary/10'
                    : 'border-transparent hover:bg-bg ' + (selected?.id === item.id ? 'xl:border-primary/20 xl:bg-primary/10' : ''))}>
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-xs font-semibold">{item.customerName.charAt(0)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold">{item.customerName}</span>
                    {item.unreadCount > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] text-white" aria-label={item.unreadCount + ' unread'}>{item.unreadCount}</span>}
                  </div>
                  <p className="truncate text-xs text-muted">{thread[thread.length - 1]?.text ?? 'No messages yet'}</p>
                  <p className="mt-1 truncate text-[10px] text-muted">{channelName[item.channel]} · {staffName(item.assignedTo)} · {status[item.status].label}</p>
                </div>
              </button>
            )
          })}
        </div>
      </aside>

      {selected ? (
        <div className={(explicitlySelected ? 'flex ' : 'hidden xl:flex ') + 'min-h-0 min-w-0 flex-1 flex-col gap-3 xl:flex-row'}>
          <section aria-label="Selected conversation" className="flex min-h-0 min-w-0 flex-1 flex-col rounded-card border border-border bg-surface">
            <div className="space-y-3 border-b border-border px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2 xl:hidden">
                <button ref={mobileBack} type="button" onClick={() => {
                  paneFocus.current = 'queue'
                  changeQueueParam('conversation')
                }} className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary">
                  <ArrowLeft className="h-4 w-4" aria-hidden /> Back to queue
                </button>
                <a href="#agent-console" className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary">
                  Agent Console <ArrowDown className="h-4 w-4" aria-hidden />
                </a>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 ref={threadHeading} tabIndex={-1} className="scroll-mt-16 break-words text-sm font-bold">{selected.customerName}</h2>
                  <p className="text-xs text-muted">
                    {channelName[selected.channel]}{selected.customerPhone && ' · ' + selected.customerPhone} · {relativeTime(selected.lastMessageAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={status[selected.status].variant}>{status[selected.status].label}</Badge>
                  {selected.aiActive && <Badge variant="ai-accent">Assistant active</Badge>}
                  {!isResolved && selected.staffControlled && <Badge variant="secondary">Staff handling</Badge>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {user?.role === 'Admin' ? (
                  <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted">
                    Assigned to
                    <select className="h-9 max-w-full rounded-input border border-border bg-surface px-2 text-text xl:h-8"
                      value={selected.assignedTo ?? ''} onChange={(event) => assign(event.target.value || null)}>
                      <option value="">Unassigned</option>
                      {employees.filter((employee) => canHandleChannel(employee, selected.channel) || employee.id === selected.assignedTo)
                        .map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                    </select>
                  </label>
                ) : <p className="text-xs text-muted">Assigned to {staffName(selected.assignedTo)}</p>}
                {canManage && !isResolved && (
                  <>
                    {user?.role === 'Salesperson' && !selected.assignedTo && <Button size="sm" variant="outline" onClick={() => assign(user.id)}>Claim</Button>}
                    {user?.role === 'Salesperson' && selected.assignedTo === user.id && <Button size="sm" variant="ghost" onClick={() => assign(null)}>Release</Button>}
                    {(!selected.staffControlled || selected.assignedTo !== user?.id) && (
                      <Button size="sm" variant="outline" onClick={() => changeStatus('takeover')}>Take over</Button>
                    )}
                    {selected.staffControlled && inquiry?.status === 'clarifying' && (
                      <Button size="sm" variant="outline" onClick={() => changeStatus('resume')}>Resume assistant</Button>
                    )}
                    {!hasPendingSlip && selected.status !== 'escalated' && (
                      <Button size="sm" variant="ghost" onClick={() => changeStatus('escalate')}>Escalate</Button>
                    )}
                    {!hasPendingSlip && <Button size="sm" variant="ghost" onClick={() => changeStatus('resolve')}>Resolve</Button>}
                  </>
                )}
                {canManage && isResolved && <Button size="sm" variant="outline" onClick={() => changeStatus('reopen')}>Reopen</Button>}
              </div>
            </div>
            <Transcript key={selected.id} messages={thread} links={conversationLinks(thread, slips, orders)} />
            <ReplyComposer key={selected.id} conversation={selected} user={user} />
          </section>
          <ConversationConsole key={selected.id} inquiry={inquiry} legacyRun={legacyRun} lastAssistantMessage={lastAssistantMessage} products={products}
            aliases={aliases} events={conversationActivity[selected.id] ?? []} slip={slip} staffControlled={selected.staffControlled === true} />
        </div>
      ) : <p className="flex flex-1 items-center justify-center p-8 text-sm text-muted">Select a conversation from the queue.</p>}
    </div>
  )
}
