import { useState, useEffect } from "react";
import type { ViewType, Template } from "../../types";
import {
	getViewTypes,
	getTemplates,
	saveTemplate,
	deleteTemplate,
} from "../../api/client";

interface Props {
	isOpen: boolean;
	onClose: () => void;
}

export default function SettingsModal({ isOpen, onClose }: Props) {
	const [activeTab, setActiveTab] = useState<"viewTypes" | "templates">(
		"viewTypes",
	);
	const [viewTypes, setViewTypes] = useState<ViewType[]>([]);
	const [templates, setTemplates] = useState<Template[]>([]);
	const [newViewType, setNewViewType] = useState("");

	// Состояние для создания/редактирования шаблона
	const [showTemplateForm, setShowTemplateForm] = useState(false);
	const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
	const [templateName, setTemplateName] = useState("");
	const [selectedViewTypes, setSelectedViewTypes] = useState<ViewType[]>([]);

	useEffect(() => {
		if (isOpen) {
			loadData();
		}
	}, [isOpen]);

	const loadData = async () => {
		try {
			const [vt, t] = await Promise.all([getViewTypes(), getTemplates()]);
			setViewTypes(vt);
			setTemplates(t);
		} catch (err) {
			console.error("Ошибка загрузки:", err);
		}
	};

	const handleAddViewType = () => {
		if (!newViewType.trim()) return;

		const newType: ViewType = {
			id: String(Date.now()),
			name: newViewType.trim(),
			order: viewTypes.length + 1,
			isCustom: true,
		};

		setViewTypes([...viewTypes, newType]);
		setNewViewType("");
	};

	const handleDeleteViewType = (id: string) => {
		setViewTypes(viewTypes.filter((vt) => vt.id !== id));
	};

	const handleDeleteTemplate = async (templateId: string) => {
		try {
			await deleteTemplate(templateId);
			setTemplates(templates.filter((t) => t.id !== templateId));
		} catch (err) {
			console.error("Ошибка удаления:", err);
		}
	};

	const handleEditTemplate = (template: Template) => {
		setEditingTemplate(template);
		setTemplateName(template.name);
		setSelectedViewTypes(template.viewTypes || []);
		setShowTemplateForm(true);
	};

	const handleNewTemplate = () => {
		setEditingTemplate(null);
		setTemplateName("");
		setSelectedViewTypes([]);
		setShowTemplateForm(true);
	};

	const toggleViewTypeInTemplate = (vt: ViewType) => {
		const isSelected = selectedViewTypes.some((v) => v.id === vt.id);
		if (isSelected) {
			setSelectedViewTypes(selectedViewTypes.filter((v) => v.id !== vt.id));
		} else {
			setSelectedViewTypes([
				...selectedViewTypes,
				{ ...vt, order: selectedViewTypes.length + 1 },
			]);
		}
	};

	const moveViewType = (index: number, direction: "up" | "down") => {
		const newList = [...selectedViewTypes];
		const targetIndex = direction === "up" ? index - 1 : index + 1;
		if (targetIndex < 0 || targetIndex >= newList.length) return;
		[newList[index], newList[targetIndex]] = [
			newList[targetIndex],
			newList[index],
		];
		setSelectedViewTypes(newList.map((v, i) => ({ ...v, order: i + 1 })));
	};

	const handleSaveTemplate = async () => {
		if (!templateName.trim() || selectedViewTypes.length === 0) return;

		try {
			const template = await saveTemplate({
				name: templateName.trim(),
				viewTypes: selectedViewTypes.map((v, i) => ({ ...v, order: i + 1 })),
				settings: {
					article: "",
					includeArticle: true,
					separator: "_",
				},
			} as any);

			if (editingTemplate) {
				setTemplates(
					templates.map((t) => (t.id === editingTemplate.id ? template : t)),
				);
			} else {
				setTemplates([...templates, template]);
			}

			setShowTemplateForm(false);
			setEditingTemplate(null);
			setTemplateName("");
			setSelectedViewTypes([]);
		} catch (err) {
			console.error("Ошибка сохранения шаблона:", err);
		}
	};

	const handleCancelTemplate = () => {
		setShowTemplateForm(false);
		setEditingTemplate(null);
		setTemplateName("");
		setSelectedViewTypes([]);
	};

	if (!isOpen) return null;

	return (
		<div className="modal-overlay" onClick={onClose}>
			<div className="modal-content" onClick={(e) => e.stopPropagation()}>
				<div className="modal-header">
					<h2>⚙️ Настройки</h2>
					<button className="modal-close" onClick={onClose}>
						✕
					</button>
				</div>

				<div className="modal-tabs">
					<button
						className={`tab-btn ${activeTab === "viewTypes" ? "active" : ""}`}
						onClick={() => setActiveTab("viewTypes")}
					>
						📋 Справочник видов
					</button>
					<button
						className={`tab-btn ${activeTab === "templates" ? "active" : ""}`}
						onClick={() => setActiveTab("templates")}
					>
						📑 Шаблоны
					</button>
				</div>

				<div className="modal-body">
					{showTemplateForm ? (
						<div className="template-form">
							<h3>
								{editingTemplate ? "Редактирование шаблона" : "Новый шаблон"}
							</h3>

							<div className="form-group">
								<label>Название:</label>
								<input
									type="text"
									value={templateName}
									onChange={(e) => setTemplateName(e.target.value)}
									placeholder="Название шаблона"
									className="form-input"
								/>
							</div>

							<div className="form-group">
								<label>Выберите виды (в порядке съёмки):</label>
								<div className="view-types-grid">
									{viewTypes.map((vt) => {
										const isSelected = selectedViewTypes.some(
											(v) => v.id === vt.id,
										);
										return (
											<button
												key={vt.id}
												className={`view-type-btn ${isSelected ? "selected" : ""}`}
												onClick={() => toggleViewTypeInTemplate(vt)}
											>
												{vt.name}
											</button>
										);
									})}
								</div>
							</div>

							{selectedViewTypes.length > 0 && (
								<div className="form-group">
									<label>Порядок:</label>
									<div className="view-order-list">
										{selectedViewTypes.map((vt, index) => (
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
														disabled={index === selectedViewTypes.length - 1}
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
									onClick={handleCancelTemplate}
								>
									Отмена
								</button>
								<button
									className="btn btn-primary"
									onClick={handleSaveTemplate}
									disabled={
										!templateName.trim() || selectedViewTypes.length === 0
									}
								>
									Сохранить
								</button>
							</div>
						</div>
					) : activeTab === "viewTypes" ? (
						<div className="view-types-manager">
							<div className="add-view-type">
								<input
									type="text"
									value={newViewType}
									onChange={(e) => setNewViewType(e.target.value)}
									placeholder="Новый тип вида..."
									className="form-input"
									onKeyDown={(e) => e.key === "Enter" && handleAddViewType()}
								/>
								<button className="btn btn-primary" onClick={handleAddViewType}>
									Добавить
								</button>
							</div>

							<div className="view-types-list">
								{viewTypes.map((vt) => (
									<div key={vt.id} className="view-type-item">
										<span className="view-type-order">{vt.order}</span>
										<span className="view-type-name">{vt.name}</span>
										{vt.isCustom && (
											<span className="view-type-badge">кастом</span>
										)}
										<button
											className="btn-icon btn-delete"
											onClick={() => handleDeleteViewType(vt.id)}
											title="Удалить"
										>
											✕
										</button>
									</div>
								))}
							</div>
						</div>
					) : (
						<div className="templates-manager">
							<button
								className="btn btn-primary"
								onClick={handleNewTemplate}
								style={{ marginBottom: "16px" }}
							>
								+ Создать шаблон
							</button>

							{templates.length === 0 ? (
								<div className="empty-state">
									<p>Нет сохранённых шаблонов</p>
								</div>
							) : (
								<div className="template-list">
									{templates.map((template) => (
										<div key={template.id} className="template-card">
											<div className="template-info">
												<span className="template-name">{template.name}</span>
												<span className="template-count">
													{template.viewTypes?.length || 0} видов
												</span>
											</div>
											<div className="template-views">
												{template.viewTypes?.slice(0, 4).map((vt) => (
													<span key={vt.id} className="view-tag">
														{vt.order}. {vt.name}
													</span>
												))}
												{(template.viewTypes?.length || 0) > 4 && (
													<span className="view-more">
														+{(template.viewTypes?.length || 0) - 4}
													</span>
												)}
											</div>
											<div className="template-actions">
												<button
													className="btn-icon"
													onClick={() => handleEditTemplate(template)}
													title="Редактировать"
												>
													✏️
												</button>
												<button
													className="btn-icon btn-delete"
													onClick={() => handleDeleteTemplate(template.id)}
													title="Удалить"
												>
													✕
												</button>
											</div>
										</div>
									))}
								</div>
							)}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
