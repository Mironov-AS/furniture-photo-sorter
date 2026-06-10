import type { UploadedFile, Separator, Color } from "../../types";

interface Props {
	files: UploadedFile[];
	colors: Color[];
	article: string;
	onArticleChange: (article: string) => void;
	includeArticle: boolean;
	onIncludeArticleChange: (include: boolean) => void;
	includeViewType: boolean;
	onIncludeViewTypeChange: (include: boolean) => void;
	separator: Separator;
	onSeparatorChange: (separator: Separator) => void;
	groupByColor: boolean;
	onGroupByColorChange: (group: boolean) => void;
}

export default function Step4Naming({
	files,
	colors,
	article,
	onArticleChange,
	includeArticle,
	onIncludeArticleChange,
	includeViewType,
	onIncludeViewTypeChange,
	separator,
	onSeparatorChange,
	groupByColor,
	onGroupByColorChange,
}: Props) {
	const getFileName = (file: UploadedFile, index: number): string => {
		const parts: string[] = [];

		if (includeArticle && article) {
			parts.push(article);
		}

		// Номер
		parts.push(String(index + 1).padStart(2, "0"));

		// Тип вида (если включено)
		if (includeViewType && file.viewType) {
			const viewTypeClean = file.viewType
				.replace(/\s*\([^)]*\)\s*/g, "")
				.trim()
				.replace(/\s+/g, "_");
			parts.push(viewTypeClean);
		}

		// Расширение
		const ext = file.originalName.split(".").pop()?.toLowerCase() || "jpg";
		return parts.join(separator) + "." + ext;
	};

	const sortedFiles = [...files].sort((a, b) => {
		const aIndex = files.findIndex((f) => f.id === a.id);
		const bIndex = files.findIndex((f) => f.id === b.id);
		return aIndex - bIndex;
	});

	return (
		<div className="step">
			<h2>✏️ Наименование файлов</h2>
			<p>Настройте правила формирования имён файлов.</p>

			<div className="naming-settings">
				<div className="setting-group">
					<label>
						<span>Артикул модели:</span>
						<input
							type="text"
							value={article}
							onChange={(e) => onArticleChange(e.target.value)}
							placeholder="Например: SOFA-001"
							className="form-input"
						/>
					</label>
					<label className="checkbox">
						<input
							type="checkbox"
							checked={includeArticle}
							onChange={(e) => onIncludeArticleChange(e.target.checked)}
						/>
						Включить артикул в имя файла
					</label>
				</div>

				<div className="setting-group">
					<label className="checkbox">
						<input
							type="checkbox"
							checked={includeViewType}
							onChange={(e) => onIncludeViewTypeChange(e.target.checked)}
						/>
						Включить тип вида в имя файла
					</label>
					<label>
						<span>Разделитель:</span>
						<select
							value={separator}
							onChange={(e) => onSeparatorChange(e.target.value as Separator)}
							className="form-select"
						>
							<option value="_">Нижнее подчёркивание (_)</option>
							<option value="-">Дефис (-)</option>
						</select>
					</label>
				</div>

				{colors.length > 0 && (
					<div className="setting-group">
						<label className="checkbox">
							<input
								type="checkbox"
								checked={groupByColor}
								onChange={(e) => onGroupByColorChange(e.target.checked)}
							/>
							Создавать папки по цветам в архиве
						</label>
						<p className="hint">
							В архиве будут созданы папки:{" "}
							{colors.map((c) => c.name).join(", ")}
						</p>
					</div>
				)}
			</div>

			<h3>Превью имён файлов:</h3>
			<div className="preview-list">
				{sortedFiles.slice(0, 15).map((file, index) => (
					<div key={file.id} className="preview-item">
						<span className="preview-number">{index + 1}</span>
						<img
							src={file.previewUrl}
							alt={file.originalName}
							className="preview-thumb"
						/>
						<div className="preview-info">
							<code className="preview-name">{getFileName(file, index)}</code>
							<span className="preview-type">{file.viewType}</span>
						</div>
					</div>
				))}
				{sortedFiles.length > 15 && (
					<div className="preview-more">
						... и ещё {sortedFiles.length - 15} файлов
					</div>
				)}
			</div>
		</div>
	);
}
