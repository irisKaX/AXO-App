import { Widget } from '../components/Widget'

const widgetTitles = ['Widget 01', 'Widget 02', 'Widget 03', 'Widget 04', 'Widget 05']

export function Dashboard() {
  return (
    <section className="dashboard" aria-labelledby="dashboard-title">
      <h1 id="dashboard-title" className="screen-title">Dashboard</h1>
      <div className="widget-grid">
        {widgetTitles.map((title, index) => <Widget key={title} title={title} wide={index === 0} />)}
      </div>
    </section>
  )
}
