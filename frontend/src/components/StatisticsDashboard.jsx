import { useCallback, useEffect, useState } from 'react'

const STATS_URL = 'http://localhost:3000/api/thong-ke'

async function fetchStats(signal) {
  let response
  try {
    response = await fetch(STATS_URL, { signal })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new Error('Không thể kết nối tới backend (http://localhost:3000).')
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.error || data?.details || `Lỗi máy chủ (HTTP ${response.status})`)
  }
  return data
}

function formatNum(value) {
  return Number(value || 0).toLocaleString('vi-VN')
}

function formatVnd(value) {
  return `${formatNum(value)} ₫`
}

function getHealthBarClass(status) {
  if (status === 'Tốt') return 'progress-fill progress-fill--good'
  if (status === 'Cần theo dõi') return 'progress-fill progress-fill--warn'
  if (status === 'Đang điều trị') return 'progress-fill progress-fill--danger'
  return 'progress-fill progress-fill--neutral'
}

function getHealthPillClass(status) {
  if (status === 'Tốt') return 'status-pill status-pill--good'
  if (status === 'Cần theo dõi') return 'status-pill status-pill--warn'
  if (status === 'Đang điều trị') return 'status-pill status-pill--danger'
  return 'status-pill status-pill--neutral'
}

export default function StatisticsDashboard() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  const handleRefresh = useCallback(async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const data = await fetchStats()
      setStats(data)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetchStats(controller.signal)
      .then((data) => {
        setStats(data)
        setErrorMsg('')
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        setErrorMsg(err.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [])

  const tq = stats?.tongQuan ?? {}
  const tongDongVat = Number(tq.TONG_DONG_VAT || 0)
  const tongSucChua = Number(tq.TONG_SUC_CHUA || 0)
  const tyLeChung = tongSucChua > 0 ? ((tongDongVat * 100) / tongSucChua).toFixed(1) : '0'

  return (
    <div className="tab-content">
      <div className="topbar">
        <div className="topbar-left">
          <h1>Thống kê tổng quan</h1>
          <span className="source-tag source-tag--live">API Oracle</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleRefresh}
          disabled={loading}
        >
          {loading ? 'Đang tải...' : 'Làm mới'}
        </button>
      </div>

      {errorMsg && (
        <div className="alert-error" role="alert">
          <span>{errorMsg}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRefresh}
            disabled={loading}
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && !stats ? (
        <div className="card empty-cell">Đang tải dữ liệu thống kê...</div>
      ) : stats ? (
        <>
          {/* Hàng KPI tổng quan */}
          <section className="kpi-grid" aria-label="Chỉ số tổng quan">
            <div className="card kpi-card">
              <span className="kpi-label">Khu nuôi</span>
              <strong className="kpi-value">{formatNum(tq.TONG_KHU_NUOI)}</strong>
              <span className="kpi-sub">
                {formatNum(tq.TONG_DIEN_TICH)} m² · Sức chứa {formatNum(tq.TONG_SUC_CHUA)}
              </span>
            </div>

            <div className="card kpi-card">
              <span className="kpi-label">Loài động vật</span>
              <strong className="kpi-value">{formatNum(tq.TONG_LOAI)}</strong>
              <span className="kpi-sub">
                {(stats.theoCheDoAn ?? []).length} nhóm chế độ ăn
              </span>
            </div>

            <div className="card kpi-card">
              <span className="kpi-label">Động vật</span>
              <strong className="kpi-value">{formatNum(tq.TONG_DONG_VAT)}</strong>
              <span className="kpi-sub">Lấp đầy {tyLeChung}% sức chứa</span>
            </div>

            <div className="card kpi-card">
              <span className="kpi-label">Nhân viên</span>
              <strong className="kpi-value">{formatNum(tq.TONG_NHAN_VIEN)}</strong>
              <span className="kpi-sub">Quỹ lương {formatVnd(tq.TONG_QUY_LUONG)}</span>
            </div>

            <div className="card kpi-card">
              <span className="kpi-label">Lịch chăm sóc</span>
              <strong className="kpi-value">{formatNum(tq.TONG_LICH_CHAM_SOC)}</strong>
              <span className="kpi-sub">Chi phí {formatVnd(tq.TONG_CHI_PHI_CHAM_SOC)}</span>
            </div>
          </section>

          {/* Hàng 2: Khu nuôi & Sức khỏe / Chế độ ăn */}
          <section className="stats-grid">
            <div className="card stats-card">
              <h2 className="stats-card-title">Mức lấp đầy theo khu nuôi</h2>
              {(stats.theoKhuNuoi ?? []).length === 0 ? (
                <p className="stats-empty">Chưa có dữ liệu khu nuôi.</p>
              ) : (
                <div className="bar-list">
                  {stats.theoKhuNuoi.map((khu) => {
                    const pct = Math.min(100, Number(khu.TY_LE_LAP_DAY || 0))
                    return (
                      <div key={khu.MA_KHU} className="bar-item">
                        <div className="bar-item-head">
                          <div className="bar-item-label">
                            <span className="code">{khu.MA_KHU}</span>
                            <span className="name">{khu.TEN_KHU}</span>
                          </div>
                          <span className="bar-item-meta">
                            {formatNum(khu.SO_DONG_VAT)} / {formatNum(khu.SUC_CHUA)} ({khu.TY_LE_LAP_DAY}%)
                          </span>
                        </div>
                        <div className="progress-track">
                          <div className="progress-fill progress-fill--good" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="card stats-card">
              <h2 className="stats-card-title">Sức khỏe động vật</h2>
              {(stats.theoSucKhoe ?? []).length === 0 ? (
                <p className="stats-empty">Chưa có dữ liệu động vật.</p>
              ) : (
                <div className="bar-list">
                  {stats.theoSucKhoe.map((item) => {
                    const pct =
                      tongDongVat > 0
                        ? Math.round((Number(item.SO_LUONG || 0) * 1000) / tongDongVat) / 10
                        : 0
                    return (
                      <div key={item.SUC_KHOE} className="bar-item">
                        <div className="bar-item-head">
                          <span className={getHealthPillClass(item.SUC_KHOE)}>{item.SUC_KHOE}</span>
                          <span className="bar-item-meta">
                            {formatNum(item.SO_LUONG)} cá thể ({pct}%)
                          </span>
                        </div>
                        <div className="progress-track">
                          <div className={getHealthBarClass(item.SUC_KHOE)} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="stats-divider" />

              <h2 className="stats-card-title">Phân bố theo chế độ ăn</h2>
              <div className="diet-grid">
                {(stats.theoCheDoAn ?? []).map((item) => (
                  <div key={item.CHE_DO_AN} className="diet-chip">
                    <span className="diet-name">{item.CHE_DO_AN}</span>
                    <strong className="diet-count">{formatNum(item.SO_DONG_VAT)} ĐV</strong>
                    <span className="diet-sub">{formatNum(item.SO_LOAI)} loài</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Hàng 3: Chi phí chăm sóc & Nhân sự theo chức vụ */}
          <section className="stats-grid">
            <div className="card">
              <div className="stats-table-head">
                <h2 className="stats-card-title">Chi phí chăm sóc theo công việc</h2>
              </div>
              <div className="table-wrap">
                <table className="table table--compact">
                  <thead>
                    <tr>
                      <th>Công việc</th>
                      <th className="num">Số lượt</th>
                      <th className="num">Tổng chi phí</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stats.theoCongViec ?? []).length === 0 ? (
                      <tr>
                        <td colSpan="3" className="empty-cell">
                          Chưa có lịch chăm sóc.
                        </td>
                      </tr>
                    ) : (
                      stats.theoCongViec.map((row) => (
                        <tr key={row.CONG_VIEC}>
                          <td className="name">{row.CONG_VIEC}</td>
                          <td className="num">{formatNum(row.SO_LUOT)}</td>
                          <td className="num">{formatVnd(row.TONG_CHI_PHI)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="stats-table-head">
                <h2 className="stats-card-title">Nhân sự &amp; quỹ lương theo chức vụ</h2>
              </div>
              <div className="table-wrap">
                <table className="table table--compact">
                  <thead>
                    <tr>
                      <th>Chức vụ</th>
                      <th className="num">Số NV</th>
                      <th className="num">Lương TB</th>
                      <th className="num">Tổng lương</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stats.theoChucVu ?? []).length === 0 ? (
                      <tr>
                        <td colSpan="4" className="empty-cell">
                          Chưa có nhân viên.
                        </td>
                      </tr>
                    ) : (
                      stats.theoChucVu.map((row) => (
                        <tr key={row.CHUC_VU}>
                          <td className="name">{row.CHUC_VU}</td>
                          <td className="num">{formatNum(row.SO_NHAN_VIEN)}</td>
                          <td className="num muted">{formatVnd(row.LUONG_TRUNG_BINH)}</td>
                          <td className="num">{formatVnd(row.TONG_LUONG)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}
