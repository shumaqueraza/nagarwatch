import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSignedImageUrl } from '../lib/signedUrl'
import type { ReportListItem } from '../lib/types'
import { categoryLabel } from '../lib/categories'
import { StatusBadge } from './StatusBadge'
import { formatDate } from '../lib/dates'
import { shortId } from '../lib/ids'
import { CategoryGlyph } from './CategoryGlyph'

export interface ReportRowProps {
  report: ReportListItem
  /** Link target for the row (citizen vs admin detail route). */
  detailHref: string
}

/** A report row/card used by Home, My reports and the admin queue on phones. */
export function ReportRow({ report, detailHref }: ReportRowProps) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const apply = async () => {
      if (!report.photo_path) {
        if (active) setThumbUrl(null)
        return
      }
      const url = await getSignedImageUrl(report.photo_path)
      if (active) setThumbUrl(url)
    }
    void apply()
    return () => {
      active = false
    }
  }, [report.photo_path])

  return (
    <article className="report-row">
      {report.photo_path ? (
        thumbUrl ? (
          <img className="thumb" src={thumbUrl} alt={`Photo attached to report ${shortId(report.id)}`} />
        ) : (
          <div className="thumb-empty" aria-hidden="true">
            <CategoryGlyph category={report.category} />
          </div>
        )
      ) : (
        <div className="thumb-empty thumb-category" aria-hidden="true">
          <CategoryGlyph category={report.category} />
        </div>
      )}
      <div className="row-main">
        <h3 style={{ fontSize: '1.0625rem' }}>
          <Link to={detailHref}>
            {categoryLabel(report.category)} - {shortId(report.id)}
          </Link>
        </h3>
        {report.description && <p className="row-desc">{report.description}</p>}
        <div className="row-meta">
          <StatusBadge status={report.status} />
          <span>Submitted {formatDate(report.created_at)}</span>
          {report.last_public_update_at && <span>Last update {formatDate(report.last_public_update_at)}</span>}
        </div>
      </div>
    </article>
  )
}
