import { NotebookPen } from 'lucide-react'

/** Reserved for the future Workspace/Notebook; it says so instead of showing an empty screen. */
export function Workspace() {
  return <section aria-label="Workspace" className="self-start">
    <div className="workspace-empty">
      <NotebookPen size={28} strokeWidth={1.5} aria-hidden="true" />
      <p>Workspace bude místem pro rozpracovanou práci a poznámky ke stránkám. Zatím v něm nic není.</p>
    </div>
  </section>
}
