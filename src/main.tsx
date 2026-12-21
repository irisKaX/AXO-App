import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { Transfer } from './modules/settings/Transfer'
import { nativeApp } from './core/bridge/bridge'
import { database } from './core/data/database'
import { unsafeIndexMessage } from './core/data/identity'
import { finishPreferences } from './core/data/transfer'

import '@fontsource-variable/outfit'
import './styles.css'
import './design/aurora.css'
import { MotionRoot } from './design/Motion'

const root = createRoot(document.getElementById('root')!)
if (new URLSearchParams(location.search).has('transfer')) root.render(<Transfer />)
else if (nativeApp) database().then(finishPreferences).then(() => root.render(<MotionRoot><App /></MotionRoot>)).catch(error =>
  root.render(<p>{String(error).includes(unsafeIndexMessage) ? unsafeIndexMessage : 'Otevření dat selhalo. Zkontrolujte volné místo a znovu načtěte AXO.'}</p>))
else root.render(<MotionRoot><App /></MotionRoot>)
