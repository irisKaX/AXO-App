import type { ReactNode } from 'react'

/**
 * #94 I1: the shared page context of Page Inspector and Preflight: which page, which evidence, what needs attention.
 * #103: the module name and its actions live in the screen's title band; this block opens the workspace.
 * The Data Bridge status is shown only when it needs attention.
 */
export function PageContext({ title, address, evidence, settings, notice }: {
  /** Title of the analysed page, when evidence exists. */
  title?: string
  address?: string
  /** One line: source, time, completeness. */
  evidence?: ReactNode
  /** Source selection or evaluation settings. */
  settings?: ReactNode
  /** Access, connection and failure notices. */
  notice?: ReactNode
}) {
  return <header className="min-w-0 space-y-2" data-page-context="">
    <div className="min-w-0 space-y-0.5">
      {title && <p className="font-medium [overflow-wrap:anywhere]" data-page-title="">{title}</p>}
      <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{address || 'Vyberte webovou kartu nebo zadejte adresu v horní URL liště.'}</p>
    </div>
    {evidence && <div className="text-sm" data-evidence-line="">{evidence}</div>}
    {settings && <div className="flex min-w-0 flex-wrap items-center gap-3 text-sm">{settings}</div>}
    {notice}
  </header>
}
