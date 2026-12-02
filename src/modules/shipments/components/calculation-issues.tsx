'use client';
import type { Calculation, ShipmentData } from '../types';
import { inputIssues, recordErrors, type InputIssue } from '../calculations/input-issues';
import { useShipmentI18n } from '../i18n';
export function CalculationIssues({ shipment, cost, onEdit }: {
  shipment: ShipmentData;
  cost: Calculation;
  onEdit?: (issue: InputIssue) => void;
}) {
  const { t } = useShipmentI18n();
  if (!cost.errors.length) return null;
  const issues = inputIssues(shipment);
  return <div className="sh-notice" role="status">
    <strong>{t('Complete these fields to calculate landed costs')}</strong>
    <p>{t('Known purchase and expense amounts are shown. Landed cost and funding totals remain unavailable until all required inputs are complete.')}</p>
    {cost.errors.filter(error => !issues.length || !recordErrors.has(error)).map(error => <p key={error}>{t(error)}</p>)}
    <ul className="sh-input-issues">{issues.map(issue => <li key={`${issue.scope}:${issue.id}`}>
      <span><strong>{issue.name || t(issue.scope === 'wine' ? 'Wine / Vintage' : 'Expense')}</strong>: {issue.fields.map(t).join(', ')}
        {issue.fields.some(field => field === 'Customs duty' || field === 'VAT') && <small>{t('Enter 0 only if there is no charge; blank means unknown.')}</small>}
      </span>
      {onEdit && <button type="button" className="sh-button" aria-label={`${t('Edit')}: ${issue.name}`} onClick={() => onEdit(issue)}>{t('Edit')}</button>}
    </li>)}</ul>
  </div>;
}
