import { useOutletContext } from 'react-router-dom'
import { Button, Card, Helper, PageTitle } from '../ui'

export default function Home() {
  const { newThread } = useOutletContext()
  return (
    <>
      <PageTitle>Welcome</PageTitle>
      <div style={{ padding: 32 }}>
        <Card style={{ maxWidth: 520, padding: 24, display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'flex-start' }}>
          <div style={{ fontSize: 'var(--t-15)', fontWeight: 500 }}>Ask a research question</div>
          <Helper>
            Each thread keeps its own conversation. Papers, entities and workflows found in one thread are
            remembered and reused by the others. Pick a thread on the left, or start a new one.
          </Helper>
          <Button onClick={newThread}>New thread</Button>
        </Card>
      </div>
    </>
  )
}
