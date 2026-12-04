/* Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html */
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { MotionType } from '../../domain/decision';
import './motion-type.css';

interface MotionTypeSelectProps {
  value: MotionType;
  onChange: (value: MotionType) => void;
  disabled?: boolean;
}

/** Lets the submitter fix the rule of a motion, or leave it to the model. */
export function MotionTypeSelect({ value, onChange, disabled = false }: MotionTypeSelectProps) {
  const { t } = useTranslation();
  const id = useId();

  return (
    // Not a <label>: the classic page keeps every label of its composer out of sight.
    <span className="motion-type" data-value={value}>
      <span className="motion-type__label" aria-hidden="true">{t('decision.motionType')}</span>
      <select
        id={id}
        aria-label={t('decision.motionType')}
        title={t('decision.motionTypeHelp')}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as MotionType)}
      >
        <option value="auto">{t('decision.motionTypeAuto')}</option>
        <option value="ordinary">{t('decision.normal')}</option>
        <option value="special">{t('verdict.specialTag')}</option>
      </select>
    </span>
  );
}
