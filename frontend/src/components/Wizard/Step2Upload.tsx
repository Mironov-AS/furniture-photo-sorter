import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import type { UploadedFile, Color } from "../../types";

interface Props {
	files: UploadedFile[];
	colors: Color[];
	onUpload: (files: File[]) => void;
	onDelete: (fileId: string) => void;
	onAddColor: (name: string) => void;
	onRemoveColor: (colorId: string) => void;
	onFileColorChange: (fileId: string, colorId: string) => void;
	isLoading: boolean;
	progress: number;
}

function formatFileSize(bytes: number): string {
	if (bytes < 1024) return bytes + " Б";
	if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " КБ";
	return (bytes / (1024 * 1024)).toFixed(1) + " МБ";
}

function rgbToCss(rgb: number[] | undefined): string {
	if (!rgb || rgb.length < 3) return "transparent";
	return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export default function Step2Upload({
	files,
	colors,
	onUpload,
	onDelete,
	onAddColor,
	onRemoveColor,
	onFileColorChange,
	isLoading,
	progress,
}: Props) {
	const [newColorName, setNewColorName] = useState("");

	const onDrop = useCallback(
		(acceptedFiles: File[]) => {
			onUpload(acceptedFiles);
		},
		[onUpload],
	);

	const { getRootProps, getInputProps, isDragActive } = useDropzone({
		onDrop,
		accept: {
			"image/jpeg": [".jpg", ".jpeg"],
			"image/png": [".png"],
			"image/webp": [".webp"],
		},
		maxSize: 10 * 1024 * 1024,
		disabled: isLoading,
	});

	const handleAddColor = () => {
		if (newColorName.trim()) {
			onAddColor(newColorName.trim());
			setNewColorName("");
		}
	};

	return (
		<div className="step">
			<h2>📷 Загрузка фотографий</h2>
			<p>Загрузите фотографии диванов. JPG, PNG, WEBP до 10 МБ.</p>

			<div
				{...getRootProps()}
				className={`dropzone ${isDragActive ? "active" : ""}`}
			>
				<input {...getInputProps()} />
				<div className="dropzone-icon">📁</div>
				<div className="dropzone-text">
					{isDragActive
						? "Отпустите файлы для загрузки"
						: "Перетащите фотографии сюда или нажмите для выбора"}
				</div>
				<div className="dropzone-hint">JPG, PNG, WEBP • до 10 МБ каждый</div>
			</div>

			{isLoading && progress > 0 && progress < 100 && (
				<div style={{ marginTop: "16px" }}>
					<div className="progress-bar">
						<div
							className="progress-bar-fill"
							style={{ width: `${progress}%` }}
						/>
					</div>
				</div>
			)}

			{files.length > 0 && (
				<>
					<div className="color-manager" style={{ marginTop: "24px" }}>
						<h3>🎨 Цвета модели</h3>
						<p>Добавьте цвета, чтобы сгруппировать фото в архиве по папкам.</p>

						<div className="color-input-row">
							<input
								type="text"
								value={newColorName}
								onChange={(e) => setNewColorName(e.target.value)}
								placeholder="Название цвета, например: Белый"
								className="form-input"
								onKeyDown={(e) => e.key === "Enter" && handleAddColor()}
							/>
							<button className="btn btn-primary" onClick={handleAddColor}>
								Добавить
							</button>
						</div>

						{colors.length > 0 && (
							<div className="color-tags">
								{colors.map((color) => (
									<span key={color.id} className="color-tag">
										{color.name}
										<button
											className="color-tag-remove"
											onClick={() => onRemoveColor(color.id)}
											title="Удалить"
										>
											×
										</button>
									</span>
								))}
							</div>
						)}
					</div>

					<div className="file-list">
						<div className="file-list-header">
							<span className="file-list-title">
								Загружено: {files.length} файл(ов)
							</span>
						</div>

						<div className="file-grid">
							{files.map((file, index) => {
								const suggested = file.suggestedColor;
								const suggestedColorId = suggested
									? colors.find(
												(c) =>
													c.name.toLowerCase() ===
													suggested.name.toLowerCase(),
										)?.id
									: undefined;
								return (
									<div key={file.id} className="file-item">
										<img
											src={file.previewUrl}
											alt={file.originalName}
											className="file-preview"
										/>
										<div className="file-info">
											<div className="file-number">#{index + 1}</div>
											<div className="file-name">
												{file.originalName}
											</div>
											<div className="file-size">
												{formatFileSize(file.size)}
											</div>
											<div className="file-type">
												{file.viewType}
											</div>

											{/* Предложенный CV цвет */}
											{suggested && suggested.name !== "Другой" && (
												<div className="suggested-color">
													<span
														className="color-dot"
														style={{
															backgroundColor: rgbToCss(
																suggested.rgb,
															),
														}}
													/>
													<span className="suggested-name">
														{suggested.name}{" "}
														{Math.round(
																suggested.confidence * 100,
															)}%
													</span>
													{suggestedColorId &&
														file.colorId !== suggestedColorId && (
															<button
																className="btn-suggest"
																onClick={() =>
																	onFileColorChange(
																		file.id,
																		suggestedColorId,
																	)
																}
															>
																Применить
															</button>
														)}
												</div>
											)}

											{colors.length > 0 && (
												<select
													className="form-select color-select"
													value={file.colorId}
													onChange={(e) =>
														onFileColorChange(
															file.id,
															e.target.value,
														)
													}
												>
													<option value="">Без цвета</option>
													{colors.map((color) => (
														<option
															key={color.id}
															value={color.id}
														>
															{color.name}
														</option>
													))}
												</select>
											)}

											<button
												className="btn btn-secondary file-remove"
												onClick={() => onDelete(file.id)}
											>
												Удалить
											</button>
										</div>
									</div>
								);
							})}
						</div>
					</div>
				</>
			)}
		</div>
	);
}
