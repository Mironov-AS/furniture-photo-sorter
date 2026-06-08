import type { ReactNode } from 'react';
import type { WizardStep } from '../../types';

interface WizardProps {
  currentStep: WizardStep;
  children: ReactNode;
}

const STEPS = [
  { number: 1, label: 'Загрузка' },
  { number: 2, label: 'Порядок видов' },
  { number: 3, label: 'Именование' },
  { number: 4, label: 'Проверка' },
  { number: 5, label: 'Результат' },
];

function Wizard({ currentStep, children }: WizardProps) {
  return (
    <div className="wizard-container">
      <div className="wizard-progress">
        <div className="wizard-steps">
          {STEPS.map((step) => {
            const isActive = step.number === currentStep;
            const isCompleted = step.number < currentStep;
            
            return (
              <div
                key={step.number}
                className={`wizard-step ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
              >
                <div className="wizard-step-number">
                  {isCompleted ? '✓' : step.number}
                </div>
                <div className="wizard-step-label">{step.label}</div>
              </div>
            );
          })}
        </div>
      </div>
      
      <div className="wizard-content">
        {children}
      </div>
    </div>
  );
}

export default Wizard;