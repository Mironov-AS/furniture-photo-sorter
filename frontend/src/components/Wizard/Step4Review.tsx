import type { UploadedFile, ClassificationResult, ViewType } from '../../types';

interface Step4ReviewProps {
  files: UploadedFile[];
  classifications: ClassificationResult[];
  viewTypes: ViewType[];
  onUpdateClassification: (fileId: string, viewType: string) => void;
  isClassifying: boolean;
}

function Step4Review({
  files,
  classifications,
  viewTypes,
  onUpdateClassification,
  isClassifying,
}: Step4ReviewProps) {
  const needsReviewCount = classifications.filter(c => c.needsReview).length;

  const getConfidenceClass = (confidence: number) => {
    if (confidence >= 70) return 'high';
    if (confidence >= 40) return 'medium';
    return 'low';
  };

  const getConfidenceLabel = (confidence: number) => {
    if (confidence >= 70) return `${confidence}% ✓`;
    if (confidence >= 40) return `${confidence}% ⚠`;
    return `${confidence}% ✗`;
  };

  if (isClassifying) {
    return (
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔄</div>
        <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
          Анализ изображений...
        </h2>
        <p style={{ color: 'var(--color-text-secondary)' }}>
          ИИ классифицирует фотографии. Это может занять некоторое время.
        </p>
        <div className="progress-bar" style={{ marginTop: '24px', maxWidth: '300px', margin: '24px auto' }}>
          <div className="progress-bar-fill" style={{ width: '60%', animation: 'pulse 1.5s infinite' }} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
        Проверка и корректировка
      </h2>
      <p style={{ fontSize: '14px', color: 'var(--color-text-secondary)', marginBottom: '24px' }}>
        Просмотрите назначенные типы видов и при необходимости скорректируйте.
</p>

      {needsReviewCount > 0 && (
        <div className="alert alert-warning">
          ⚠ {needsReviewCount} фото требуют проверки (уверенность ИИ ниже 70%)
        </div>
      )}

      <div className="photo-grid">
        {files.map((file) => {
          const classification = classifications.find(c => c.fileId === file.id);
          
          return (
            <div
              key={file.id}
              className={`photo-card ${classification?.needsReview ? 'needs-review' : ''}`}
            >
              <img
                src={file.previewUrl}
                alt={file.originalName}
                className="photo-preview"
              />
              <div className="photo-info">
                <div className="photo-header">
                  <div className="photo-name">{file.originalName}</div>
                  <span className={`photo-badge ${getConfidenceClass(classification?.confidence || 0)}`}>
                    {getConfidenceLabel(classification?.confidence || 0)}
                  </span>
                </div>
                
                <select
                  className="photo-select"
                  value={classification?.viewType || ''}
                  onChange={(e) => onUpdateClassification(file.id, e.target.value)}
                >
                  <option value="">— Выберите тип —</option>
                  {viewTypes.map((vt) => (
                    <option key={vt.id} value={vt.name}>
                      {vt.name}
                    </option>
                  ))}
                  <option value="Неопределённая">Пропустить</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default Step4Review;