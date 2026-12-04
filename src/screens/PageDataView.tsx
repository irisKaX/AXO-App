import { PageCapture, type PageCaptureProps } from '../components/PageCapture'
import { Metadata } from './Metadata'
import { Headings } from './Headings'
import { Links } from './Links'

export const seoScreens = ['Metadata', 'Nadpisy', 'Odkazy'] as const
export type PageDataScreen = (typeof seoScreens)[number]

const screens = {
  Metadata,
  Nadpisy: Headings,
  Odkazy: Links,
}

export function PageDataView({ screen, ...page }: PageCaptureProps & { screen: PageDataScreen }) {
  const Content = screens[screen]

  return (
    <section className="self-start space-y-4">
      <h1 className="screen-title">{screen}</h1>
      <PageCapture {...page}>{(data) => <Content data={data} />}</PageCapture>
    </section>
  )
}
