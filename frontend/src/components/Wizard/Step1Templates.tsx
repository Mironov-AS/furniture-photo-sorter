import type { Template } from "../../types";

interface Props {
	templates: Template[];
	selectedTemplate: Template | null;
	onSelect: (template: Template) => void;
	isLoading: boolean;
}

export default function Step1Templates({
	templates,
	selectedTemplate,
	onSelect,
	isLoading,
}: Props) {
	return (
		<div className="step">
			<h2>📋 Выбор шаблона</h2>
			<p>Выберите шаблон с порядком видов для съёмки.</p>

			{templates.length === 0 ? (
				<div className="empty-state">
					<p>Нет доступных шаблонов.</p>
					<p>Создайте шаблон в настройках (⚙️).</p>
				</div>
			) : (
				<div className="template-section">
					<div className="template-list">
						{templates.map((template) => (
							<div
								key={template.id}
								className={`template-card ${selectedTemplate?.id === template.id ? "selected" : ""}`}
								onClick={() => !isLoading && onSelect(template)}
							>
								<div className="template-info">
									<span className="template-name">{template.name}</span>
									<span className="template-count">
										{template.viewTypes?.length || 0} видов
									</span>
								</div>
								<div className="template-views">
									{template.viewTypes?.slice(0, 6).map((vt) => (
										<span key={vt.id} className="view-tag">
											{vt.order}. {vt.name}
										</span>
									))}
									{(template.viewTypes?.length || 0) > 6 && (
										<span className="view-more">
											+{(template.viewTypes?.length || 0) - 6}
										</span>
									)}
								</div>
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
