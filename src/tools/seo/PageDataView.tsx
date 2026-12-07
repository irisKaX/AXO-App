import { PageCapture, type PageCaptureProps } from '../../components/PageCapture'
import { CategoryTabs } from '../../components/CategoryTabs'
import { Metadata } from './Metadata'
import { OpenGraph } from './OpenGraph'
import { Headings } from './Headings'
import { Links } from './Links'
import { StructuredData } from './StructuredData'

const seoScreens = ['Metadata', 'OG', 'Nadpisy', 'Odkazy', 'Strukturovaná data'] as const
export type PageDataScreen = (typeof seoScreens)[number]

const screens = {
  Metadata,
  OG: OpenGraph,
  Nadpisy: Headings,
  Odkazy: Links,
  'Strukturovaná data': StructuredData,
}

export function PageDataView({ active, onSelect, hidden, ...page }: PageCaptureProps & {
  active: PageDataScreen | null
  onSelect: (tab: PageDataScreen) => void
  hidden: boolean
}) {
  return (
    <CategoryTabs title="SEO/GEO" tabs={seoScreens} active={active} onSelect={onSelect} hidden={hidden}
      renderPanel={(tab) => {
        const Content = screens[tab]
        return <PageCapture {...page}>{(data) => <Content data={data} />}</PageCapture>
      }} />
  )
}
