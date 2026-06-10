import type { UploadedFile, ViewType, Color } from "../../types";

interface Props {
	files: UploadedFile[];
	viewTypes: ViewType[];
	colors: Color[];
	onFileViewTypeChange: (fileId: string, viewType: string) => void;
}

export default function Step3Classify({
	files,
	viewTypes,
	colors,
	onFileViewTypeChange,
}: Props) {
	// Группируем файлы по типу для отображения
	const filesByType: Record<string, UploadedFile[]> = {};
	viewTypes.forEach((vt) => {
		filesByType[vt.name] = files.filter((f) => f.viewType === vt.name);
	});

	const getColorName = (colorId: string) => {
		const color = colors.find((c) => c.id === colorId);
		return color?.name || "";
	};

	return (
		<div className="step">
			<h2>🏷️ Выбор типа для каждой фотографии</h2>
			<p>Укажите тип ракурса для каждой фотографии.</p>

			<div className="classify-container">
				{files.map((file, index) => (
					<div key={file.id} className="classify-item">
						<div className="classify-number">{index + 1}</div>
						<img
							src={file.previewUrl}
							alt={file.originalName}
							className="classify-preview"
						/>
						<div className="classify-info">
							<div className="classify-name">{file.originalName}</div>
							{getColorName(file.colorId) && (
								<div className="classify-color">
									🎨 {getColorName(file.colorId)}
								</div>
								)}
							<select
								className="classify-select"
								value={file.viewType}
								onChange={(e) =>
									onFileViewTypeChange(file.id, e.target.value)
								}
							>
								<option value="">Выберите тип...</option>
								{viewTypes.map((vt) => (
									<option key={vt.id} value={vt.name}>
										{vt.order}. {vt.name}
									</option>
								))}
							</select>
						</div>
					</div>
				))}
			</div>

			{files.length === 0 && (
				<div className="empty-state">
					<p>Загрузите файлы на предыдущем шаге</p>
				</div>
			)}

			<div className="classify-summary">
				<h3>Распределение по типам:</h3>
				<div className="summary-grid">
					{viewTypes.map((vt) => {
						const count = filesByType[vt.name]?.length || 0;
						return (
							<div key={vt.id} className="summary-item">
								<span className="summary-order">{vt.order}</span>
								<span className="summary-name">{vt.name}</span>
								<span className="summary-count">{count}</span>
							</div>
						);
					})}
				</div>
			</div>
		</div>
	);
}
