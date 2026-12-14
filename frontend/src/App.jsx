import { useState } from 'react'
import CrudManager from './components/CrudManager'
import StatisticsDashboard from './components/StatisticsDashboard'
import { TABLES_CONFIG } from './tablesConfig'
import './App.css'

const STATS_TAB_ID = 'thong-ke'

const NAV_TABS = [
  ...TABLES_CONFIG.map((t) => ({ id: t.id, label: t.label })),
  { id: STATS_TAB_ID, label: 'Thống kê' },
]

const INITIAL_LOCAL_STORE = TABLES_CONFIG.reduce((acc, table) => {
  if (!table.apiUrl) {
    acc[table.id] = table.sampleData
  }
  return acc
}, {})

function App() {
  const [activeTabId, setActiveTabId] = useState(TABLES_CONFIG[0].id)
  const [localStore, setLocalStore] = useState(INITIAL_LOCAL_STORE)

  const activeTable = TABLES_CONFIG.find((t) => t.id === activeTabId)

  const handleLocalRowsChange = (nextRows) => {
    if (!activeTable) return
    setLocalStore((prev) => ({
      ...prev,
      [activeTable.id]: nextRows,
    }))
  }

  return (
    <div className="app-shell">
      <nav className="navbar" aria-label="Điều hướng hệ thống">
        <div className="navbar-inner">
          <div className="navbar-brand">
            <span className="brand-dot" aria-hidden="true" />
            <span>Quản lý Sở Thú</span>
          </div>

          <div className="nav-tabs" role="tablist">
            {NAV_TABS.map((tab) => {
              const isActive = tab.id === activeTabId
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`nav-tab ${isActive ? 'nav-tab--active' : ''}`}
                  onClick={() => setActiveTabId(tab.id)}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>
      </nav>

      <main className="page">
        {activeTabId === STATS_TAB_ID ? (
          <StatisticsDashboard />
        ) : activeTable ? (
          <CrudManager
            key={activeTable.id}
            config={activeTable}
            localRows={localStore[activeTable.id] ?? []}
            onLocalRowsChange={handleLocalRowsChange}
          />
        ) : null}
      </main>
    </div>
  )
}

export default App
