import type { ReactNode } from 'react'

/**
 * #94 I1: the shared context bar of Page Inspector and Preflight. What page, which evidence, what to do next.
 * The Data Bridge status is shown only when it needs attention.
 */
export function PageContext({ module, title, address, evidence, settings, action, links, notice }: {
  module: string
  /** Title of the analysed page, when evidence exists. */
  title?: string
  address?: string
  /** One line: source, time, completeness. */
  evidence?: ReactNode
  /** Source selection or evaluation settings. */
  settings?: ReactNode
  /** The primary action: analyse or check again. */
  action?: ReactNode
  /** Navigation to the related modules. */
  links?: ReactNode
  /** Access, connection and failure notices. */
  notice?: ReactNode
}) {
  return <header className="widget min-w-0 space-y-2" data-page-context="">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <h1 className="text-xl font-semibold">{module}</h1>
        {title && <p className="font-medium [overflow-wrap:anywhere]" data-page-title="">{title}</p>}
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{address || 'Vyberte webovou kartu nebo zadejte adresu v horní URL liště.'}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">{action}{links}</div>
    </div>
    {evidence && <div className="text-sm" data-evidence-line="">{evidence}</div>}
    {settings && <div className="flex min-w-0 flex-wrap items-center gap-3 text-sm">{settings}</div>}
    {notice}
  </header>
}
