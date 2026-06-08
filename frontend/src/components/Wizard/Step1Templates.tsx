import { useState } from "react";
import type { Template, ViewType } from "../../types";
import { DEFAULT_VIEW_TYPES } from "../../api/client";

interface Props {
	templates: Template[];
	selectedTemplate: Template | null;
	onSelect: (template: Template) => void;
	onCreate: (name: string, viewTypes: ViewType[]) => Promise<Template | null>;
	onDelete: (templateId: string) => void;
	isLoading: boolean;
}

export default function Step1Templates({
	templates,
	selectedTemplate,
	onSelect,
	onCreate,
	onDelete,
	isLoading,
}: Props) {
	const [isCreating, setIsCreating] = useState(false);
	const [newTemplateName, setNewTemplateName] = useState("");
	const [newViewTypes, setNewViewTypes] = useState<ViewType[]>(DEFAULT_VIEW_TYPES);

	const handleCreateTemplate = async () => {
		if (!newTemplateName.trim()) return;

		const template = await onCreate(newTemplateName, newViewTypes);
		if (template) {
			setNewTemplateName("");
			setNewViewTypes(DEFAULT_VIEW_TYPES);
			setIsCreating(false);
			onSelect(template);
		}
	};

	const toggleViewType = (viewType: ViewType) => {
		const isSelected = newViewTypes.some((v) => v.id === viewType.id);
		if (isSelected) {
			setNewViewTypes((prev) => prev.filter((v) => v.id !== viewType.id));
		} else {
			setNewViewTypes((prev) => [...prev, { ...viewType, order: prev.length + 1 }]);
		}
	};

	const moveViewType = (index: number, direction: "up" | "down") => {
		const newList = [...newViewTypes];
		const targetIndex = direction === "up" ? index - 1 : index + 1;

		if (targetIndex < 0 || targetIndex >= newList.length) return;

		[newList[index], newList[targetIndex]] = [newList[targetIndex], newList[index]];

		// Обновляем порядок
		setNewViewTypes(newList.map((v, i) => ({ ...v, order: i + 1 })));
	};

	return (
		<div className="step">
			<h2>📋 Выбор шаблона</h2>
			<p>Выберите шаблон с порядком видов или создайте новый.</p>

			{templates.length > 0 && (
				<div className="template-section">
					<h3>Сохранённые шаблоны</h3>
					<div className="template-list">
						{templates.map((template) => (
							<div
								key={template.id}
								className={`template-card ${
									selectedTemplate?.id === template.id ? "selected" : ""
								}`}
								onClick={() => !isLoading && onSelect(template)}
							>
								<div className="template-info">
									<span className="template-name">{template.name}</span>
									<span className="template-count">
										{template.viewTypes.length} видов
									</span>
								</div>
								<div className="template-views">
									{template.viewTypes.slice(0, 5).map((vt) => (
										<span key={vt.id} className="view-tag">
											{vt.order}. {vt.name}
										</span>
									))}
									{template.viewTypes.length > 5 && (
										<span className="view-more">
											+{template.viewTypes.length - 5}
										</span>
									)}
								</div>
								<button
									className="btn-icon btn-delete"
									onClick={(e) => {
										e.stopPropagation();
										onDelete(template.id);
									}}
									title="Удалить"
								>
									✕
								</button>
							</div>
						))}
					</div>
				</div>
			)}

			<div className="template-section">
				<h3>{isCreating ? "Новый шаблон" : "Создать новый шаблон"}</h3>

				{!isCreating ? (
					<button
						className="btn btn-secondary"
						onClick={() => setIsCreating(true)}
					>
						+ Создать шаблон
					</button>
				) : (
					<div className="create-template-form">
						<div className="form-group">
							<label>Название шаблона:</label>
							<input
								type="text"
								value={newTemplateName}
								onChange={(e) => setNewTemplateName(e.target.value)}
								placeholder="Например: Стандартный набор"
								className="form-input"
							/>
						</div>

						<div className="form-group">
							<label>Порядок видов (клик для добавления/удаления):</label>
							<div className="view-types-grid">
								{DEFAULT_VIEW_TYPES.map((vt) => {
									const isSelected = newViewTypes.some((v) => v.id === vt.id);
									return (
										<button
											key={vt.id}
											className={`view-type-btn ${
												isSelected ? "selected" : ""
											}`}
											onClick={() => toggleViewType(vt)}
										>
											{vt.name}
										</button>
									);
								})}
							</div>
						</div>

						{newViewTypes.length > 0 && (
							<div className="form-group">
								<label>Порядок:</label>
								<div className="view-order-list">
									{newViewTypes.map((vt, index) => (
										<div key={vt.id} className="view-order-item">
											<span className="view-order-number">{index + 1}</span>
											<span className="view-order-name">{vt.name}</span>
											<div className="view-order-actions">
												<button
													className="btn-icon"
													onClick={() => moveViewType(index, "up")}
													disabled={index === 0}
												>
													↑
												</button>
												<button
													className="btn-icon"
													onClick={() => moveViewType(index, "down")}
													disabled={index === newViewTypes.length - 1}
												>
													↓
												</button>
											</div>
										</div>
									))}
								</div>
							</div>
						)}

						<div className="form-actions">
							<button
								className="btn btn-secondary"
								onClick={() => {
									setIsCreating(false);
									setNewTemplateName("");
									setNewViewTypes(DEFAULT_VIEW_TYPES);
								}}
							>
								Отмена
							</button>
							<button
								className="btn btn-primary"
								onClick={handleCreateTemplate}
								disabled={!newTemplateName.trim() || newViewTypes.length === 0}
							>
								Создать и выбрать
							</button>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}