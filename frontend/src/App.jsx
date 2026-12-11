import { useState } from 'react'
import CrudManager from './components/CrudManager'
import { TABLES_CONFIG } from './tablesConfig'
import './App.css'

const INITIAL_LOCAL_STORE = TABLES_CONFIG.reduce((acc, table) => {
  if (!table.apiUrl) {
    acc[table.id] = table.sampleData
  }
  return acc
}, {})

function App() {
  const [activeTabId, setActiveTabId] = useState(TABLES_CONFIG[0].id)
  const [localStore, setLocalStore] = useState(INITIAL_LOCAL_STORE)

  const activeTable = TABLES_CONFIG.find((t) => t.id === activeTabId) ?? TABLES_CONFIG[0]

  const handleLocalRowsChange = (nextRows) => {
    setLocalStore((prev) => ({
      ...prev,
      [activeTable.id]: nextRows,
    }))
  }

  return (
    <div className="app-shell">
      <nav className="navbar" aria-label="Điều hướng bảng dữ liệu">
        <div className="navbar-inner">
          <div className="navbar-brand">
            <span className="brand-dot" aria-hidden="true" />
            <span>Quản lý Sở Thú</span>
          </div>

          <div className="nav-tabs" role="tablist">
            {TABLES_CONFIG.map((tab) => {
              const isActive = tab.id === activeTable.id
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
        <CrudManager
          key={activeTable.id}
          config={activeTable}
          localRows={localStore[activeTable.id] ?? []}
          onLocalRowsChange={handleLocalRowsChange}
        />
      </main>
    </div>
  )
}

export default App
