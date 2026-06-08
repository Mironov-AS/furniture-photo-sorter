import { useState, useCallback } from "react";
import type { UploadedFile } from "../../types";

interface Props {
	files: UploadedFile[];
	onReorder: (files: UploadedFile[]) => void;
	onDelete: (fileId: string) => void;
}

export default function Step2Sort({ files, onReorder, onDelete }: Props) {
	const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

	const handleDragStart = useCallback((e: React.DragEvent, index: number) => {
		setDraggedIndex(index);
		e.dataTransfer.effectAllowed = "move";
	}, []);

	const handleDragOver = useCallback(
		(e: React.DragEvent, index: number) => {
			e.preventDefault();
			if (draggedIndex === null || draggedIndex === index) return;

			const newFiles = [...files];
			const draggedFile = newFiles[draggedIndex];
			newFiles.splice(draggedIndex, 1);
			newFiles.splice(index, 0, draggedFile);

			onReorder(newFiles);
			setDraggedIndex(index);
		},
		[draggedIndex, files, onReorder],
	);

	const handleDragEnd = useCallback(() => {
		setDraggedIndex(null);
	}, []);

	return (
		<div className="step">
			<h2>📋 Сортировка файлов</h2>
			<p>
				Перетащите файлы в нужном порядке. Это определит нумерацию в архиве.
			</p>

			<div className="sortable-list">
				{files.map((file, index) => (
					<div
						key={file.id}
						className={`sortable-item ${draggedIndex === index ? "dragging" : ""}`}
						draggable
						onDragStart={(e) => handleDragStart(e, index)}
						onDragOver={(e) => handleDragOver(e, index)}
						onDragEnd={handleDragEnd}
					>
						<span className="sort-handle">☰</span>
						<span className="sort-number">{index + 1}</span>
						<img
							src={`/api/files/preview/${file.filename}`}
							alt={file.originalName}
							className="sort-preview"
						/>
						<span className="sort-name">{file.originalName}</span>
						<button
							className="btn-icon btn-delete"
							onClick={() => onDelete(file.id)}
							title="Удалить"
						>
							✕
						</button>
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
