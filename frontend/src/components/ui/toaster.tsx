import { toast, Toaster as SonnerToaster } from 'sonner'

export { toast }
export function Toaster() {
  return <SonnerToaster position="bottom-right" richColors closeButton />
}
