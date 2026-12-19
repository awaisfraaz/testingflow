import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Send } from 'lucide-react'
import { MessageLink } from '@/components/message-link'
import { ProjectLogo } from '@/components/project-logo'
import { conversationLinks } from '@/lib/conversation-links'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toaster'
import { moneyPKR } from '@/lib/utils'
import { inquiryProduct } from '@/lib/web-inquiry'
import { useDemoState, submitWebInquiry } from '@/services/demoStore'

const example = 'Assalamualaikum bhai, 100 Type-C cables, 50 Samsung 25W chargers aur 30 iPhone 14 covers chahiye.'

export default function ChatPage() {
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [params, setParams] = useSearchParams()
  const { conversations, messages, products, webInquiries, slips, orders } = useDemoState()
  const threads = conversations.filter((item) => item.channel === 'webchat')
  const conversation = threads.find((item) => item.id === params.get('conversation'))
  const inquiry = conversation ? webInquiries[conversation.id] : undefined
  const slip = slips.find((item) => item.id === inquiry?.slipId)
  const transcript = conversation ? messages[conversation.id] ?? [] : []
  const links = conversationLinks(transcript, slips, orders)
  const transcriptRef = useRef<HTMLDivElement>(null)
  const messageInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const panel = transcriptRef.current
    if (panel) panel.scrollTop = panel.scrollHeight
  }, [conversation?.id, transcript.length])

  async function send(text: string) {
    if (sending || !text.trim()) return
    setSending(true)
    try {
      const id = await submitWebInquiry(conversation?.id, text)
      if (!id) return
      if (id !== conversation?.id) setParams({ conversation: id })
      setInput('')
    } catch {
      toast.error('The message could not be saved. Try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="bg-bg sm:min-h-dvh sm:px-4 sm:py-6">
      <main className="mx-auto flex h-dvh min-h-[14rem] max-w-3xl flex-col bg-surface sm:h-[88dvh] sm:min-h-[22rem] sm:rounded-card sm:border sm:border-border">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-3 sm:gap-3 sm:px-5 sm:py-4">
          <div className="flex items-center gap-3">
            <ProjectLogo />
            <div>
              <h1 className="font-semibold text-text">TijaratFlow Order Assistant</h1>
              <p className="text-xs text-muted">Demo chat · English and Roman Urdu</p>
            </div>
          </div>
          {conversation && <Button variant="outline" size="sm" onClick={() => { setParams({}); setInput(''); messageInput.current?.focus() }}>
            <Plus className="mr-1 h-4 w-4" />New inquiry
          </Button>}
          {threads.length > 0 && (
            <select aria-label="Conversation history" className="w-full min-w-0 max-w-full rounded-input border border-border bg-surface p-2 text-base sm:w-auto sm:max-w-64 sm:text-xs"
              value={conversation?.id ?? ''}
              onChange={(event) => { setParams(event.target.value ? { conversation: event.target.value } : {}); setInput('') }}>
              <option value="" disabled>Past inquiries</option>
              {threads.map((thread) => {
                const initial = messages[thread.id]?.find((message) => message.sender === 'customer')?.text
                return <option key={thread.id} value={thread.id}>{initial?.slice(0, 55) ?? thread.customerName}</option>
              })}
            </select>
          )}
        </header>
        <div ref={transcriptRef} role="log" aria-label="Chat transcript" tabIndex={0}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:p-4">
          {!conversation && (
            <div className="max-w-lg rounded-xl border border-border bg-bg p-3 text-sm text-text">
              <p>Assalamualaikum. Tell me what products you need and how many of each.</p>
              <Button type="button" size="sm" variant="outline" className="mt-3" disabled={sending}
                onClick={() => { setInput(example); messageInput.current?.focus() }}>Use example inquiry</Button>
            </div>
          )}
          {transcript.map((message) => (
            <div key={message.id} className={message.sender === 'customer' ? 'flex justify-end' : 'flex justify-start'}>
              <div className={message.sender === 'customer'
                ? 'max-w-[85%] rounded-xl bg-primary p-3 text-sm text-white'
                : 'max-w-[85%] rounded-xl border border-border bg-bg p-3 text-sm text-text'}>
                {message.sender === 'staff' && <span className="text-xs font-medium text-muted">Staff</span>}
                <p className="break-words whitespace-pre-wrap">{message.text}</p>
                <MessageLink action={links.get(message.id)} />
              </div>
            </div>
          ))}
          {inquiry?.lines.length && inquiry.status === 'clarifying' ? (
            <section aria-label="Items in this inquiry" className="rounded-card border border-border bg-surface p-3 text-sm">
              <h2 className="mb-2 text-xs font-semibold text-muted">Items in this inquiry</h2>
              <ul className="divide-y divide-border">
                {inquiry.lines.map((line, index) => {
                  const product = inquiryProduct(line, products)
                  const quantity = line.confirmed ?? line.requested
                  return (
                    <li key={index} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                      <div>
                        <p className="font-medium">{product?.name ?? line.label}</p>
                        {product && <p className="font-mono text-xs text-muted">{product.sku}</p>}
                      </div>
                      <span className="text-xs text-muted">
                        {line.removed ? 'Removed'
                          : line.confirmed !== undefined ? line.confirmed + ' confirmed · ' + line.requested + ' requested'
                          : quantity ? quantity + ' ' + line.unit + 's requested' : 'Quantity needed'}
                        {inquiry.prompt?.type === 'review' && product && quantity && !line.removed ? ' · ' + moneyPKR(product.priceWholesale) + ' each' : ''}
                      </span>
                      {!line.removed && inquiry.prompt?.type === 'review' && !conversation?.staffControlled && (
                        <Button type="button" size="sm" variant="ghost" aria-label={'Change ' + (product?.name ?? line.label)} disabled={sending}
                          onClick={() => send('Change item ' + (index + 1))}>Change</Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
          {slip?.status === 'pending_approval' && <p className="text-sm font-medium text-approval">Awaiting staff approval</p>}
          {conversation?.status === 'resolved' && <p className="text-sm text-muted">This conversation is resolved. Send another message to reopen it for staff.</p>}
          {conversation?.staffControlled && conversation.status !== 'resolved' && <p className="text-sm text-muted">A staff member is handling this conversation.</p>}
          {inquiry?.prompt?.choices && !conversation?.staffControlled && conversation?.status !== 'resolved' && (
            <div className="flex flex-wrap gap-2" aria-label="Reply options">
              {inquiry.prompt.choices.map((choice) => (
                <Button type="button" key={choice.value} size="sm" variant="outline" disabled={sending} onClick={() => send(choice.value)}>{choice.label}</Button>
              ))}
            </div>
          )}
        </div>
        <form onSubmit={(event) => { event.preventDefault(); send(input) }}
          className="flex shrink-0 items-center gap-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
          <input ref={messageInput} aria-label="Message" type="text" placeholder="Type a message…" value={input}
            onChange={(event) => setInput(event.target.value)} maxLength={1800}
            className="h-11 min-w-0 flex-1 rounded-input border border-border px-3 text-base sm:h-10 sm:text-sm" />
          <Button type="submit" aria-label="Send message" disabled={sending || !input.trim()} className="h-11 w-11 shrink-0 p-0 sm:h-10 sm:w-10">
            <Send className="h-4 w-4" aria-hidden />
          </Button>
        </form>
      </main>
    </div>
  )
}
