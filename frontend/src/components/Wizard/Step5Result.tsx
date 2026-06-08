import type { UploadedFile } from '../../types';

interface Step5ResultProps {
  files: UploadedFile[];
  downloadUrl: string | null;
  onRestart: () => void;
}

function Step5Result({ files, downloadUrl, onRestart }: Step5ResultProps) {
  return (
    <div className="result-container">
      <div className="result-icon">✅</div>
      <h2 className="result-title">Обработка завершена!</h2>
      <p className="result-description">
        Фотографии отсортированы и переименованы согласно настройкам.
      </p>

      <div className="stats-grid">
        <div className="stat-item">
          <div className="stat-value">{files.length}</div>
          <div className="stat-label">Фотографий</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">ZIP</div>
          <div className="stat-label">Архив готов</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">7</div>
          <div className="stat-label">Типов видов</div>
        </div>
      </div>

      {downloadUrl ? (
        <a
          href={downloadUrl}
          download
          className="btn btn-success"
          style={{ fontSize: '16px', padding: '14px 32px' }}
        >
          📥 Скачать ZIP архив
        </a>
      ) : (
        <div className="alert alert-error">
          Ошибка создания архива. Попробуйте ещё раз.
        </div>
      )}

      <div style={{ marginTop: '32px' }}>
        <button className="btn btn-secondary" onClick={onRestart}>
          🔄 Начать новую сессию
        </button>
      </div>
    </div>
  );
}

export default Step5Result;