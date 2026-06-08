import type { Separator, ViewType } from '../../types';

interface Step3NamingProps {
  article: string;
  onArticleChange: (value: string) => void;
  includeArticle: boolean;
  onIncludeArticleChange: (value: boolean) => void;
  separator: Separator;
  onSeparatorChange: (value: Separator) => void;
  viewTypes: ViewType[];
}

const SEPARATORS: { value: Separator; label: string; example: string }[] = [
  { value: '_', label: 'Нижнее подчёркивание', example: 'file_name.jpg' },
  { value: '-', label: 'Дефис', example: 'file-name.jpg' },
  { value: ' ', label: 'Пробел', example: 'file name.jpg' },
];

function Step3Naming({
  article,
  onArticleChange,
  includeArticle,
  onIncludeArticleChange,
  separator,
  onSeparatorChange,
  viewTypes,
}: Step3NamingProps) {
  // Генерируем пример имени файла
  const generateExample = () => {
    const art = includeArticle && article ? article : 'АРТИКУЛ';
    const num = '01';
    const view = viewTypes[0]?.name || 'ТипВида';
    const viewSlug = view.replace(/ /g, separator);
    
    const parts = [];
    if (includeArticle && article) parts.push(art);
    parts.push(num);
    parts.push(viewSlug);
    
    return parts.join(separator) + '.jpg';
  };

  return (
    <div>
      <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
        Настройка именования
      </h2>
      <p style={{ fontSize: '14px', color: 'var(--color-text-secondary)', marginBottom: '24px' }}>
        Настройте формат именования файлов в архиве.
      </p>

      <div className="form-group">
        <label className="form-label">Артикул / модель изделия</label>
        <input
          type="text"
          className="form-input"
          placeholder="Например: DVN-123"
          value={article}
          onChange={(e) => onArticleChange(e.target.value)}
        />
      </div>

      <div className="form-group">
        <label className="form-checkbox">
          <input
            type="checkbox"
            checked={includeArticle}
            onChange={(e) => onIncludeArticleChange(e.target.checked)}
          />
          <span>Добавлять артикул в начало имени файла</span>
        </label>
      </div>

      <div className="form-group">
        <label className="form-label">Разделитель</label>
        <div className="separator-options">
          {SEPARATORS.map((sep) => (
            <label
              key={sep.value}
              className={`separator-option ${separator === sep.value ? 'selected' : ''}`}
            >
              <input
                type="radio"
                name="separator"
                value={sep.value}
                checked={separator === sep.value}
                onChange={() => onSeparatorChange(sep.value)}
              />
              <span>{sep.label}</span>
              <code style={{ marginLeft: '8px', fontSize: '12px' }}>
                {sep.value === ' ' ? '␣' : sep.value}
              </code>
            </label>
          ))}
        </div>
      </div>

      <div className="naming-preview">
        <div className="naming-preview-title">Пример имени файла:</div>
        <div className="naming-preview-example">{generateExample()}</div>
      </div>

      <div style={{ marginTop: '24px', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
        <strong>Формат:</strong> {[separator === '_' ? '_' : separator === '-' ? '-' : ' ']}
 {includeArticle && article ? '[Артикул]' + separator : ''}
        [Номер]
        {separator}[Тип вида]
        .[Расширение]
      </div>
    </div>
  );
}

export default Step3Naming;