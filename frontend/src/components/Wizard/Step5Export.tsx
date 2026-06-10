import type { UploadedFile, ViewType, Separator, Color } from "../../types";

interface Props {
	files: UploadedFile[];
	viewTypes: ViewType[];
	colors: Color[];
	groupByColor: boolean;
	article: string;
	includeArticle: boolean;
	includeViewType: boolean;
	separator: Separator;
	downloadUrl: string | null;
	onRestart: () => void;
}

function getFileName(
	file: UploadedFile,
	index: number,
	article: string,
	includeArticle: boolean,
	includeViewType: boolean,
	separator: Separator,
): string {
	const parts: string[] = [];
	if (includeArticle && article) parts.push(article);
	parts.push(String(index + 1).padStart(2, "0"));
	if (includeViewType && file.viewType) {
		const clean = file.viewType
			.replace(/\s*\([^)]*\)\s*/g, "")
			.trim()
			.replace(/\s+/g, separator);
		if (clean) parts.push(clean);
	}
	const ext = file.originalName.split(".").pop()?.toLowerCase() || "jpg";
	return parts.join(separator) + "." + ext;
}

export default function Step5Export({
	files,
	viewTypes,
	colors,
	groupByColor,
	article,
	includeArticle,
	includeViewType,
	separator,
	downloadUrl,
	onRestart,
}: Props) {
	// Сортировка: по порядку типов в шаблоне, затем по порядку файлов
	const sortedFiles = [...files].sort((a, b) => {
		const aVtIndex = viewTypes.findIndex((vt) => vt.name === a.viewType);
		const bVtIndex = viewTypes.findIndex((vt) => vt.name === b.viewType);
		if (aVtIndex !== bVtIndex) return aVtIndex - bVtIndex;
		return a.order - b.order;
	});

	// Группировка по цветам для отображения структуры
	const filesByColor: Record<string, UploadedFile[]> = {};
	if (groupByColor && colors.length > 0) {
		for (const color of colors) {
			filesByColor[color.name] = sortedFiles.filter((f) => {
				const fileColor = colors.find((c) => c.id === f.colorId);
				return fileColor?.id === color.id;
			});
		}
		// Файлы без цвета
		const noColorFiles = sortedFiles.filter((f) => !f.colorId);
		if (noColorFiles.length > 0) {
			filesByColor["(без цвета)"] = noColorFiles;
		}
	}

	const getColorName = (colorId: string) => {
		const color = colors.find((c) => c.id === colorId);
		return color?.name || "";
	};

	return (
		<div className="step">
			<h2>📦 Готовый архив</h2>
			<p>Все файлы отсортированы в порядке шаблона и упакованы в архив.</p>

			<div className="export-summary">
				<div className="summary-card">
					<span className="summary-number">{files.length}</span>
					<span className="summary-label">фотографий</span>
				</div>
				{colors.length > 0 && groupByColor && (
					<div className="summary-card">
						<span className="summary-number">{colors.length}</span>
						<span className="summary-label">цветов</span>
					</div>
				)}
			</div>

			{groupByColor && colors.length > 0 && (
				<div className="folder-structure">
					<h3>Структура архива:</h3>
					<div className="folder-tree">
						{Object.entries(filesByColor).map(([colorName, colorFiles]) => (
							<div key={colorName} className="folder-item">
								<div className="folder-name">
									📁 {colorName} ({colorFiles.length} файлов)
								</div>
							</div>
						))}
					</div>
				</div>
			)}

			<h3>Итоговый порядок и именование:</h3>
			<div className="export-list">
				{sortedFiles.map((file, index) => (
					<div key={file.id} className="export-item">
						<span className="export-number">{index + 1}</span>
						<img
							src={file.previewUrl}
							alt={file.originalName}
							className="export-thumb"
						/>
						<div className="export-info">
							<code className="preview-name">
								{getFileName(
									file,
									index,
									article,
									includeArticle,
									includeViewType,
									separator,
								)}
							</code>
							<span className="export-type">{file.viewType}</span>
							{getColorName(file.colorId) && (
								<span className="export-color">
									🎨 {getColorName(file.colorId)}
								</span>
							)}
						</div>
					</div>
				))}
			</div>

			<div className="export-actions">
				{downloadUrl ? (
					<a href={downloadUrl} className="btn btn-primary btn-lg" download>
						⬇️ Скачать архив
					</a>
				) : (
					<button className="btn btn-secondary" disabled>
						Архив ещё не создан
					</button>
				)}

				<button className="btn btn-outline" onClick={onRestart}>
					🔄 Начать заново
				</button>
			</div>
		</div>
	);
}
