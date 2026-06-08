import { useState, useEffect } from "react";
import type { ViewType, Template } from "../../types";
import { getViewTypes, getTemplates, deleteTemplate } from "../../api/client";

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
					{activeTab === "viewTypes" && (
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
					)}

					{activeTab === "templates" && (
						<div className="templates-manager">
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
											<button
												className="btn-icon btn-delete"
												onClick={() => handleDeleteTemplate(template.id)}
												title="Удалить"
											>
												✕
											</button>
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
