import type { UploadedFile, Separator } from "../../types";

interface Props {
	files: UploadedFile[];
	article: string;
	onArticleChange: (article: string) => void;
	includeArticle: boolean;
	onIncludeArticleChange: (include: boolean) => void;
	separator: Separator;
	onSeparatorChange: (separator: Separator) => void;
}

export default function Step4Naming({
	files,
	article,
	onArticleChange,
	includeArticle,
	onIncludeArticleChange,
	separator,
	onSeparatorChange,
}: Props) {
	const getFileName = (file: UploadedFile, index: number): string => {
		const parts: string[] = [];

		if (includeArticle && article) {
			parts.push(article);
		}

		// Номер с ведущим нулем
		parts.push(String(index + 1).padStart(2, "0"));

		// Тип вида (только буквы и пробелы)
		const viewTypeClean = file.viewType
			.replace(/\s*\([^)]*\)\s*/g, "")
			.trim()
			.replace(/\s+/g, "_");
		parts.push(viewTypeClean);

		// Расширение
		const ext = file.originalName.split(".").pop()?.toLowerCase() || "jpg";
		return parts.join(separator) + "." + ext;
	};

	return (
		<div className="step">
			<h2>✏️ Наименование файлов</h2>
			<p>Настройте правила формирования имён файлов в архиве.</p>

			<div className="naming-settings">
				<div className="setting-group">
					<label>
						<span>Артикул (префикс):</span>
						<input
							type="text"
							value={article}
							onChange={(e) => onArticleChange(e.target.value)}
							placeholder="Например: SOFA-001"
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
					<label>
						<span>Разделитель:</span>
						<select
							value={separator}
							onChange={(e) => onSeparatorChange(e.target.value as Separator)}
						>
							<option value="_">Нижнее подчёркивание (_)</option>
							<option value="-">Дефис (-)</option>
							<option value=" ">Пробел ( )</option>
						</select>
					</label>
				</div>
			</div>

			<h3>Превью имён файлов:</h3>
			<div className="preview-list">
				{files.slice(0, 10).map((file, index) => (
					<div key={file.id} className="preview-item">
						<span className="preview-number">{index + 1}</span>
						<img
							src={`/api/files/preview/${file.filename}`}
							alt={file.originalName}
							className="preview-thumb"
						/>
						<code className="preview-name">{getFileName(file, index)}</code>
					</div>
				))}
				{files.length > 10 && (
					<div className="preview-more">
						... и ещё {files.length - 10} файлов
					</div>
				)}
			</div>
		</div>
	);
}
