import { createContext, useContext } from 'react'

export type ToastTone = 'ok' | 'info' | 'bad'
export type ShowToast = (message: string, tone?: ToastTone) => void

export const ToastContext = createContext<ShowToast>(() => undefined)

/** `const toast = useToast(); toast('Saved')` — see ToastProvider. */
export function useToast(): ShowToast {
  return useContext(ToastContext)
}
