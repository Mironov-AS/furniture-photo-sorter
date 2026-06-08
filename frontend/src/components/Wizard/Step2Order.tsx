import { useState, useCallback } from 'react';
import type { ViewType } from '../../types';

interface Step2OrderProps {
  viewTypes: ViewType[];
  onChange: (viewTypes: ViewType[]) => void;
}

function Step2Order({ viewTypes, onChange }: Step2OrderProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [newTypeName, setNewTypeName] = useState('');

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const newViewTypes = [...viewTypes];
    const [removed] = newViewTypes.splice(draggedIndex, 1);
    newViewTypes.splice(index, 0, removed);
    
    // Обновляем порядок
    const reordered = newViewTypes.map((vt, i) => ({
      ...vt,
      order: i + 1,
    }));
    
    onChange(reordered);
    setDraggedIndex(index);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const handleOrderChange = (index: number, newOrder: number) => {
    const newViewTypes = [...viewTypes];
    const item = newViewTypes[index];
    const targetIndex = newOrder - 1;
    
    if (targetIndex < 0 || targetIndex >= newViewTypes.length) return;
    
    // Удаляем элемент и вставляем на новое место
    newViewTypes.splice(index, 1);
    newViewTypes.splice(targetIndex, 0, item);
    
    // Обновляем порядок
    const reordered = newViewTypes.map((vt, i) => ({
      ...vt,
      order: i + 1,
    }));
    
    onChange(reordered);
  };

  const handleAddCustomType = () => {
    if (!newTypeName.trim()) return;
    
    const newType: ViewType = {
      id: `custom-${Date.now()}`,
      name: newTypeName.trim(),
      order: viewTypes.length + 1,
      isCustom: true,
    };
    
    onChange([...viewTypes, newType]);
    setNewTypeName('');
  };

  const handleRemoveCustomType = (id: string) => {
    const filtered = viewTypes
      .filter(vt => vt.id !== id)
      .map((vt, i) => ({ ...vt, order: i + 1 }));
    
    onChange(filtered);
  };

  return (
    <div>
      <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
        Порядок следования видов
      </h2>
      <p style={{ fontSize: '14px', color: 'var(--color-text-secondary)', marginBottom: '24px' }}>
        Перетащите типы для изменения порядка. Это определяет очерёдность в архиве.
      </p>

      <div className="view-types-list">
        {viewTypes.map((viewType, index) => (
          <div
            key={viewType.id}
            className={`view-type-item ${draggedIndex === index ? 'dragging' : ''}`}
            draggable
            onDragStart={() => handleDragStart(index)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDragEnd={handleDragEnd}
          >
            <div className="view-type-drag-handle">⋮⋮</div>
            <div className="view-type-order">{viewType.order}</div>
            <div className="view-type-name">{viewType.name}</div>
           <select
              className="form-select"
              style={{ width: '80px' }}
              value={viewType.order}
              onChange={(e) => handleOrderChange(index, parseInt(e.target.value))}
            >
              {viewTypes.map((_, i) => (
                <option key={i} value={i + 1}>{i + 1}</option>
              ))}
            </select>
            {viewType.isCustom && (
              <button
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '12px' }}
                onClick={() => handleRemoveCustomType(viewType.id)}
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      <div style={{ marginTop: '24px', display: 'flex', gap: '12px' }}>
        <input
          type="text"
          className="form-input"
          placeholder="Новый тип вида..."
          value={newTypeName}
          onChange={(e) => setNewTypeName(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && handleAddCustomType()}
          style={{ flex: 1 }}
        />
        <button 
          className="btn btn-secondary"
          onClick={handleAddCustomType}
          disabled={!newTypeName.trim()}
        >
          + Добавить
        </button>
      </div>
    </div>
  );
}

export default Step2Order;