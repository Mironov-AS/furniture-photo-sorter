import type { UploadedFile } from "../../types";

interface Props {
	files: UploadedFile[];
	downloadUrl: string | null;
	onRestart: () => void;
}

export default function Step5Export({ files, downloadUrl, onRestart }: Props) {
	// Группируем файлы по типу
	const filesByType: Record<string, UploadedFile[]> = {};
	files.forEach((file) => {
		const type = file.viewType || "Без типа";
		if (!filesByType[type]) {
			filesByType[type] = [];
		}
		filesByType[type].push(file);
	});

	return (
		<div className="step">
			<h2>📦 Готовый архив</h2>
			<p>Архив создан. Файлы отсортированы по папкам с типом вида.</p>

			<div className="export-summary">
				<div className="summary-card">
					<span className="summary-number">{files.length}</span>
					<span className="summary-label">файлов</span>
				</div>
				<div className="summary-card">
					<span className="summary-number">
						{Object.keys(filesByType).length}
					</span>
					<span className="summary-label">типов вида</span>
				</div>
			</div>

			<h3>Содержимое архива:</h3>
			<div className="export-structure">
				{Object.entries(filesByType).map(([type, typeFiles]) => (
					<div key={type} className="export-folder">
						<div className="export-folder-name">📁 {type}</div>
						<div className="export-files">
							{typeFiles.map((file, idx) => (
								<span key={file.id} className="export-file">
									{idx + 1}. {file.originalName}
								</span>
							))}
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
