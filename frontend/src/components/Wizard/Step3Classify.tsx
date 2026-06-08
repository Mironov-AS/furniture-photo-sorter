import type { UploadedFile, ViewType } from "../../types";

interface Props {
	files: UploadedFile[];
	viewTypes: ViewType[];
	onFileViewTypeChange: (fileId: string, viewType: string) => void;
}

export default function Step3Classify({
	files,
	viewTypes,
	onFileViewTypeChange,
}: Props) {
	return (
		<div className="step">
			<h2>🏷️ Выбор типа вида</h2>
			<p>Для каждого файла укажите тип ракурса съёмки.</p>

			<div className="classify-list">
				{files.map((file, index) => (
					<div key={file.id} className="classify-item">
						<span className="classify-number">{index + 1}</span>
						<img
							src={`/api/files/preview/${file.filename}`}
							alt={file.originalName}
							className="classify-preview"
						/>
						<div className="classify-info">
							<span className="classify-name">{file.originalName}</span>
							<select
								className="classify-select"
								value={file.viewType}
								onChange={(e) => onFileViewTypeChange(file.id, e.target.value)}
							>
								{viewTypes.map((vt) => (
									<option key={vt.id} value={vt.name}>
										{vt.name}
									</option>
								))}
							</select>
						</div>
					</div>
				))}
			</div>

			{files.length === 0 && (
				<div className="empty-state">
					<p>Загрузите файлы на первом шаге</p>
				</div>
			)}
		</div>
	);
}
