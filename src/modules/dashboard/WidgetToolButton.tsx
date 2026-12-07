export function WidgetToolButton() {
  return (
    <button type="button" title="Otevřít nástroj" aria-label="Otevřít nástroj" aria-disabled="true" tabIndex={-1}
      className="widget-tool-button absolute end-0 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-neutral-700">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 17 17 7M7 7h10v10" />
      </svg>
    </button>
  )
}
