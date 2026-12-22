import { MouseEvent, useLayoutEffect, useRef } from 'react'

interface RemoteHtmlProps {
  html: string
  className?: string
}

/** Shows HTML from a server. Links open in the browser. */
export function RemoteHtml({ html, className }: RemoteHtmlProps) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    // Drops scripts and everything else that is not safe
    const element = ref.current as unknown as { setHTML(html: string): void }
    element.setHTML(html)
  }, [html])

  const onClick = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a')
    if (!link) return
    event.preventDefault()
    if (/^https?:/.test(link.href)) window.api.openExternalUrl(link.href)
  }

  return <div ref={ref} className={className} onClick={onClick} />
}
