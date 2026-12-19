import type { MockPaymentAttempt, MockPaymentFailure, MockPaymentScenario, Order } from '@/types'

export const mockPaymentScenarios: Record<MockPaymentScenario, string> = {
  success: 'Success',
  declined: 'Declined payment',
  insufficient_funds: 'Insufficient funds',
  timeout: 'Gateway timeout',
}

export const mockPaymentFailures: Record<MockPaymentFailure, { title: string; guidance: string }> = {
  declined: { title: 'Test payment declined', guidance: 'The order is still unpaid. You can retry before checkout expires.' },
  insufficient_funds: { title: 'Insufficient test funds', guidance: 'The simulated payment could not cover this order. You can choose another demo scenario and retry.' },
  timeout: { title: 'Mock gateway timed out', guidance: 'No payment was confirmed. Retry when you’re ready.' },
  checkout_unavailable: { title: 'Checkout became unavailable', guidance: 'No payment was confirmed. Open the latest checkout link from your distributor.' },
}

export function latestMockPayment(order: Order) {
  const attempts = order.paymentAttempts
  return attempts?.[attempts.length - 1]
}

export function mockPaymentStage(attempt: MockPaymentAttempt, now = Date.now()) {
  if (attempt.status !== 'pending') return attempt.status
  return now < Date.parse(attempt.verifyAt) ? 'processing' : 'verifying'
}

export function recordMockPayment(order: Order, attempt: MockPaymentAttempt): Order {
  const attempts = order.paymentAttempts ?? []
  const latest = attempts[attempts.length - 1]
  return { ...order, paymentAttempts: latest?.id === attempt.id ? [...attempts.slice(0, -1), attempt] : [...attempts, attempt] }
}
