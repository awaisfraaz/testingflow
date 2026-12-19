import { Link } from 'react-router-dom'
import type { ConversationLink } from '@/lib/conversation-links'

export function MessageLink({ action }: { action?: ConversationLink }) {
  if (!action) return null
  return action.href
    ? <Link to={action.href} className="mt-2 inline-block text-xs font-semibold text-primary underline">{action.label}</Link>
    : <span className="mt-2 block text-xs text-muted">{action.label}</span>
}
