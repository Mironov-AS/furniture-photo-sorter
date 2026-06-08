import type { UploadedFile } from "../../types";

interface Props {
	files: UploadedFile[];
	downloadUrl: string | null;
	onRestart: () => void;
}

export default function Step5Export({ files, downloadUrl, onRestart }: Props) {
	// Сортируем файлы в порядке шаблона
	const sortedFiles = [...files].sort((a, b) => {
		const aIndex = files.findIndex((f) => f.id === a.id);
		const bIndex = files.findIndex((f) => f.id === b.id);
		return aIndex - bIndex;
	});

	return (
		<div className="step">
			<h2>📦 Готовый архив</h2>
			<p>Все файлы отсортированы в порядке шаблона и упакованы в архив.</p>

			<div className="export-summary">
				<div className="summary-card">
					<span className="summary-number">{files.length}</span>
					<span className="summary-label">фотографий</span>
				</div>
			</div>

			<h3>Порядок файлов в архиве:</h3>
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
							<span className="export-original">{file.originalName}</span>
							<span className="export-type">{file.viewType}</span>
						</div>
					</div>
				))}
			</div>

			<div className="export-actions">
				{downloadUrl ? (
					<a
						href={downloadUrl}
						className="btn btn-primary btn-lg"
						download
					>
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