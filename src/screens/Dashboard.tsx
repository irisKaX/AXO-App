import { Widget } from '../components/Widget'
import { WidgetToolButton } from '../components/WidgetToolButton'

const widgetTitles = ['Widget 01', 'Widget 02', 'Widget 03', 'Widget 04', 'Widget 05', 'Widget 06']

export function Dashboard() {
  return (
    <section className="dashboard" aria-label="Dashboard">
      <div className="widget-grid">
        {widgetTitles.map((title, index) => (
          <Widget key={title} title={title} action={index > 0 ? <WidgetToolButton /> : undefined} />
        ))}
      </div>
    </section>
  )
}
