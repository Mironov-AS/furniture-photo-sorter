import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import type { UploadedFile } from "../../types";

interface Props {
	files: UploadedFile[];
	onUpload: (files: File[]) => void;
	onDelete: (fileId: string) => void;
	isLoading: boolean;
	progress: number;
}

function formatFileSize(bytes: number): string {
	if (bytes < 1024) return bytes + " Б";
	if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " КБ";
	return (bytes / (1024 * 1024)).toFixed(1) + " МБ";
}

export default function Step2Upload({
	files,
	onUpload,
	onDelete,
	isLoading,
	progress,
}: Props) {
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
				<div className="file-list">
					<div className="file-list-header">
						<span className="file-list-title">
							Загружено: {files.length} файл(ов)
						</span>
					</div>

					<div className="file-grid">
						{files.map((file, index) => (
							<div key={file.id} className="file-item">
								<img
									src={file.previewUrl}
									alt={file.originalName}
									className="file-preview"
								/>
								<div className="file-info">
									<div className="file-number">#{index + 1}</div>
									<div className="file-name">{file.originalName}</div>
									<div className="file-size">{formatFileSize(file.size)}</div>
									<div className="file-type">{file.viewType}</div>
									<button
										className="btn btn-secondary file-remove"
										onClick={() => onDelete(file.id)}
									>
										Удалить
									</button>
								</div>
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
}