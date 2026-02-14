import { createPortal } from 'react-dom'

export default function TopBarPortal({ children }) {
  const target = typeof document !== 'undefined'
    ? document.getElementById('admin-topbar-slot')
    : null
  if (!target) return null
  return createPortal(children, target)
}
