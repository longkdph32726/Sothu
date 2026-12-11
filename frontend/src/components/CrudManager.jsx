import { useCallback, useEffect, useRef, useState } from 'react'

async function apiRequest(url, options = {}) {
  let response
  try {
    response = await fetch(url, options)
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

function buildEmptyForm(fields) {
  return fields.reduce((acc, field) => {
    acc[field.name] =
      field.type === 'select' && field.required && Array.isArray(field.options) && field.options.length > 0
        ? field.options[0]
        : ''
    return acc
  }, {})
}

function toDateInputValue(val) {
  if (!val) return ''
  const str = String(val)
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str
  const date = new Date(str)
  if (Number.isNaN(date.getTime())) return ''
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatDateDisplay(val) {
  const iso = toDateInputValue(val)
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

function getStatusClass(val) {
  if (val === 'Tốt') return 'status-pill status-pill--good'
  if (val === 'Cần theo dõi') return 'status-pill status-pill--warn'
  if (val === 'Đang điều trị') return 'status-pill status-pill--danger'
  return ''
}

function renderCellValue(field, value) {
  if (value === null || value === undefined || value === '') return '—'

  if (field.isCode) {
    return <span className="code">{value}</span>
  }
  if (field.statusBadge) {
    return <span className={getStatusClass(value)}>{value}</span>
  }
  if (field.type === 'date') {
    return formatDateDisplay(value)
  }
  if (field.type === 'number') {
    const formatted = Number(value).toLocaleString('vi-VN')
    return field.currency ? `${formatted} ₫` : formatted
  }
  return value
}

export default function CrudManager({ config, localRows, onLocalRowsChange }) {
  const isApiMode = Boolean(config.apiUrl)
  const pk = config.primaryKey

  const [apiRows, setApiRows] = useState([])
  const [remoteOptions, setRemoteOptions] = useState({})
  const [loading, setLoading] = useState(isApiMode)
  const [submitting, setSubmitting] = useState(false)
  const [deletingKey, setDeletingKey] = useState(null)
  const [formData, setFormData] = useState(() => buildEmptyForm(config.fields))
  const [editingKey, setEditingKey] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  const formRef = useRef(null)
  const rows = isApiMode ? apiRows : localRows

  useEffect(() => {
    const apiSelectFields = config.fields.filter((f) => f.optionsApi)
    if (apiSelectFields.length === 0) return undefined

    const controller = new AbortController()
    Promise.all(
      apiSelectFields.map(async (field) => {
        try {
          const list = await apiRequest(field.optionsApi.url, { signal: controller.signal })
          const items = Array.isArray(list)
            ? list.map((item) => ({
                value: String(item[field.optionsApi.valueKey] ?? ''),
                label: `${item[field.optionsApi.valueKey]} - ${item[field.optionsApi.labelKey] ?? ''}`,
              }))
            : []
          return [field.name, items]
        } catch {
          return [field.name, []]
        }
      }),
    ).then((entries) => {
      if (controller.signal.aborted) return
      setRemoteOptions(Object.fromEntries(entries))
    })

    return () => controller.abort()
  }, [config.fields])

  const refreshApiList = useCallback(async () => {
    if (!config.apiUrl) return
    setLoading(true)
    setErrorMsg('')
    try {
      const data = await apiRequest(config.apiUrl)
      setApiRows(Array.isArray(data) ? data : [])
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setLoading(false)
    }
  }, [config.apiUrl])

  useEffect(() => {
    if (!config.apiUrl) return undefined
    const controller = new AbortController()
    apiRequest(config.apiUrl, { signal: controller.signal })
      .then((data) => {
        setApiRows(Array.isArray(data) ? data : [])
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
  }, [config.apiUrl])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (errorMsg) setErrorMsg('')
  }

  const handleReset = () => {
    setFormData(buildEmptyForm(config.fields))
    setEditingKey(null)
    setErrorMsg('')
  }

  const validateAndBuildPayload = () => {
    const payload = {}

    for (const field of config.fields) {
      const raw = formData[field.name]
      const trimmed = typeof raw === 'string' ? raw.trim() : raw

      if (field.required && (trimmed === '' || trimmed === null || trimmed === undefined)) {
        return { error: `Vui lòng nhập ${field.label.toLowerCase()}.` }
      }

      if (trimmed === '' || trimmed === null || trimmed === undefined) {
        payload[field.name] = null
        continue
      }

      if (field.type === 'number') {
        const num = Number(trimmed)
        if (!Number.isFinite(num)) {
          return { error: `${field.label} không hợp lệ.` }
        }
        if (field.integer && !Number.isInteger(num)) {
          return { error: `${field.label} phải là số nguyên.` }
        }
        if (field.min !== undefined && num < field.min) {
          return { error: `${field.label} phải lớn hơn hoặc bằng ${field.min}.` }
        }
        if (field.max !== undefined && num > field.max) {
          return { error: `${field.label} tối đa ${field.max.toLocaleString('vi-VN')}.` }
        }
        payload[field.name] = num
      } else {
        const val = field.uppercase ? String(trimmed).toUpperCase() : String(trimmed)
        if (field.maxLength && val.length > field.maxLength) {
          return { error: `${field.label} tối đa ${field.maxLength} ký tự.` }
        }
        payload[field.name] = val
      }
    }

    if (editingKey !== null) {
      payload[pk] = editingKey
    }

    if (!isApiMode) {
      if (editingKey === null) {
        const dupPk = rows.some(
          (row) => String(row[pk] ?? '').toLowerCase() === String(payload[pk]).toLowerCase(),
        )
        if (dupPk) {
          return { error: `Mã "${payload[pk]}" đã tồn tại.` }
        }
      }

      for (const field of config.fields) {
        if (!field.unique || !payload[field.name]) continue
        const dupUnique = rows.some(
          (row) =>
            String(row[pk]) !== String(editingKey) &&
            String(row[field.name] ?? '').toLowerCase() ===
              String(payload[field.name]).toLowerCase(),
        )
        if (dupUnique) {
          return { error: `${field.label} "${payload[field.name]}" đã tồn tại.` }
        }
      }
    }

    return { payload }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    const { error, payload } = validateAndBuildPayload()
    if (error) {
      setErrorMsg(error)
      return
    }

    if (!isApiMode) {
      if (editingKey !== null) {
        onLocalRowsChange(
          rows.map((row) => (String(row[pk]) === String(editingKey) ? payload : row)),
        )
      } else {
        onLocalRowsChange([...rows, payload])
      }
      handleReset()
      return
    }

    setSubmitting(true)
    setErrorMsg('')
    try {
      if (editingKey !== null) {
        await apiRequest(`${config.apiUrl}/${encodeURIComponent(editingKey)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      } else {
        await apiRequest(config.apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      }

      handleReset()
      const freshData = await apiRequest(config.apiUrl)
      setApiRows(Array.isArray(freshData) ? freshData : [])
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleEdit = (row) => {
    const nextForm = {}
    for (const field of config.fields) {
      const val = row[field.name]
      if (field.type === 'date') {
        nextForm[field.name] = toDateInputValue(val)
      } else {
        nextForm[field.name] = val != null ? String(val) : ''
      }
    }
    setFormData(nextForm)
    setEditingKey(row[pk])
    setErrorMsg('')
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const handleDelete = async (row) => {
    const id = row[pk]
    const confirmed = window.confirm(`Bạn có chắc muốn xóa bản ghi "${id}"?`)
    if (!confirmed) return

    if (!isApiMode) {
      onLocalRowsChange(rows.filter((item) => String(item[pk]) !== String(id)))
      if (editingKey !== null && String(editingKey) === String(id)) {
        handleReset()
      }
      return
    }

    setDeletingKey(id)
    setErrorMsg('')
    try {
      await apiRequest(`${config.apiUrl}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (editingKey !== null && String(editingKey) === String(id)) {
        handleReset()
      }
      const freshData = await apiRequest(config.apiUrl)
      setApiRows(Array.isArray(freshData) ? freshData : [])
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setDeletingKey(null)
    }
  }

  return (
    <div className="tab-content">
      <div className="topbar">
        <div className="topbar-left">
          <h1>{config.title}</h1>
          <span className={`source-tag ${isApiMode ? 'source-tag--live' : 'source-tag--local'}`}>
            {isApiMode ? 'API Oracle' : 'Frontend'}
          </span>
        </div>
        <span className="topbar-meta">{rows.length} bản ghi</span>
      </div>

      {errorMsg && (
        <div className="alert-error" role="alert">
          <span>{errorMsg}</span>
          {isApiMode && rows.length === 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={refreshApiList}
              disabled={loading}
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      {/* Form thêm / sửa */}
      <form className="card form-card" ref={formRef} onSubmit={handleSubmit} noValidate>
        <div className={`form-grid form-grid--${config.gridVariant}`}>
          {config.fields.map((field) => {
            const isPkField = field.name === pk
            const fieldSpanClass = field.span === 2 ? 'field--span2' : ''

            return (
              <div key={field.name} className={`field ${fieldSpanClass}`}>
                <label htmlFor={`${config.id}-${field.name}`}>{field.label}</label>
                {field.type === 'select' ? (
                  <select
                    id={`${config.id}-${field.name}`}
                    name={field.name}
                    value={formData[field.name]}
                    onChange={handleChange}
                    disabled={submitting}
                  >
                    {(!field.required || field.optionsApi) && (
                      <option value="">-- Chọn {field.label.toLowerCase()} --</option>
                    )}
                    {field.optionsApi
                      ? (remoteOptions[field.name] ?? []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))
                      : (field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                  </select>
                ) : (
                  <input
                    id={`${config.id}-${field.name}`}
                    name={field.name}
                    type={field.type}
                    maxLength={field.maxLength}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    placeholder={field.placeholder}
                    value={formData[field.name]}
                    onChange={handleChange}
                    disabled={(isPkField && editingKey !== null) || submitting}
                  />
                )}
              </div>
            )
          })}
        </div>

        <div className="form-footer">
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? 'Đang lưu...'
                : editingKey !== null
                  ? 'Lưu thay đổi'
                  : `Thêm ${config.label.toLowerCase()}`}
            </button>
            {editingKey !== null && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleReset}
                disabled={submitting}
              >
                Hủy
              </button>
            )}
          </div>
          {editingKey !== null && (
            <span className="editing-hint">Đang sửa: {editingKey}</span>
          )}
        </div>
      </form>

      {/* Bảng danh sách */}
      <section className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {config.fields.map((field) => (
                  <th
                    key={field.name}
                    className={field.align === 'right' ? 'num' : undefined}
                  >
                    {field.label}
                  </th>
                ))}
                <th className="actions-cell">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={config.fields.length + 1} className="empty-cell">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={config.fields.length + 1} className="empty-cell">
                    Chưa có dữ liệu.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const rowKey = String(row[pk])
                  const isEditing = editingKey !== null && String(editingKey) === rowKey
                  const isDeleting = deletingKey !== null && String(deletingKey) === rowKey

                  return (
                    <tr key={rowKey} className={isEditing ? 'row-editing' : ''}>
                      {config.fields.map((field) => {
                        const cellClasses = [
                          field.align === 'right' ? 'num' : '',
                          field.emphasize ? 'name' : '',
                          field.muted ? 'muted' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')

                        return (
                          <td key={field.name} className={cellClasses || undefined}>
                            {renderCellValue(field, row[field.name])}
                          </td>
                        )
                      })}
                      <td className="actions-cell">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-edit"
                            onClick={() => handleEdit(row)}
                            disabled={submitting || isDeleting}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-delete"
                            onClick={() => handleDelete(row)}
                            disabled={submitting || isDeleting}
                          >
                            {isDeleting ? '...' : 'Xóa'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
