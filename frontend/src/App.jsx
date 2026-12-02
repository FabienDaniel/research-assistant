import { Route, Routes, useParams } from 'react-router-dom'
import Shell from './Shell'
import Chat from './screens/Chat'
import Home from './screens/Home'
import Settings from './screens/Settings'

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        {/* key resets the chat state when switching threads */}
        <Route path="t/:threadId" element={<ChatRoute />} />
        <Route path="settings" element={<Settings />} />
      </Route>
    </Routes>
  )
}

function ChatRoute() {
  const { threadId } = useParams()
  return <Chat key={threadId} threadId={threadId} />
}
