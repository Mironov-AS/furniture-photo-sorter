import { useState, useCallback, useEffect } from "react";
import type {
	Session,
	WizardStep,
	ViewType,
	Separator,
	UploadedFile,
} from "./types";
import {
	createSession,
	updateSettings,
	uploadFiles,
	deleteFile,
	processSession,
	getDownloadUrl,
	DEFAULT_VIEW_TYPES,
} from "./api/client";
import Wizard from "./components/Wizard/Wizard";
import Step1Upload from "./components/Wizard/Step1Upload";
import Step2Sort from "./components/Wizard/Step2Sort";
import Step3Classify from "./components/Wizard/Step3Classify";
import Step4Naming from "./components/Wizard/Step4Naming";
import Step5Export from "./components/Wizard/Step5Export";

const DEFAULT_SETTINGS = {
	viewTypes: DEFAULT_VIEW_TYPES,
	article: "",
	includeArticle: true,
	separator: "_" as Separator,
};

function App() {
	const [step, setStep] = useState<WizardStep>(1);
	const [session, setSession] = useState<Session | null>(null);
	const [files, setFiles] = useState<UploadedFile[]>([]);
	const [viewTypes, setViewTypes] = useState<ViewType[]>(DEFAULT_VIEW_TYPES);
	const [article, setArticle] = useState("");
	const [includeArticle, setIncludeArticle] = useState(true);
	const [separator, setSeparator] = useState<Separator>("_");
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [isProcessing, setIsProcessing] = useState(false);
	const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
	const [uploadProgress, setUploadProgress] = useState(0);

	// Создаём сессию при монтировании
	useEffect(() => {
		initSession();
	}, []);

	const initSession = async () => {
		try {
			setIsLoading(true);
			setError(null);
			const newSession = await createSession(DEFAULT_SETTINGS);
			setSession(newSession);
		} catch (err) {
			setError("Ошибка создания сессии");
			console.error(err);
		} finally {
			setIsLoading(false);
		}
	};

	const handleFilesUpload = useCallback(
		async (uploadedFiles: File[]) => {
			if (!session) return;

			try {
				setIsLoading(true);
				setError(null);
				setUploadProgress(0);

				const result = await uploadFiles(session.id, uploadedFiles);

				if (result.errors.length > 0) {
					setError(`Ошибки загрузки: ${result.errors.join(", ")}`);
				}

				// Добавляем файлы с дефолтным типом
				const newFiles = result.uploaded.map((f, idx) => ({
					...f,
					viewType: viewTypes[0]?.name || "Прямой вид",
					order: files.length + idx + 1,
				}));

				setFiles((prev) => [...prev, ...newFiles]);
				setUploadProgress(100);
			} catch (err) {
				setError("Ошибка загрузки файлов");
				console.error(err);
			} finally {
				setIsLoading(false);
			}
		},
		[session, viewTypes, files.length],
	);

	const handleFileDelete = useCallback(
		async (fileId: string) => {
			if (!session) return;

			try {
				await deleteFile(session.id, fileId);
				setFiles((prev) => prev.filter((f) => f.id !== fileId));
			} catch (err) {
				setError("Ошибка удаления файла");
				console.error(err);
			}
		},
		[session],
	);

	const handleReorder = useCallback((newOrder: UploadedFile[]) => {
		setFiles(newOrder.map((f, idx) => ({ ...f, order: idx + 1 })));
	}, []);

	const handleFileViewTypeChange = useCallback(
		(fileId: string, viewType: string) => {
			setFiles((prev) =>
				prev.map((f) => (f.id === fileId ? { ...f, viewType } : f)),
			);
		},
		[],
	);

	const handleNext = useCallback(async () => {
		if (!session) return;

		try {
			// Сохраняем настройки
			await updateSettings(session.id, {
				viewTypes,
				article,
				includeArticle,
				separator,
			});

			if (step === 1) {
				setStep(2);
			} else if (step === 2) {
				setStep(3);
			} else if (step === 3) {
				setStep(4);
			} else if (step === 4) {
				// Запускаем обработку
				setIsProcessing(true);
				setError(null);

				await processSession(session.id);
				setDownloadUrl(getDownloadUrl(session.id));
				setIsProcessing(false);
				setStep(5);
			}
		} catch (err: any) {
			setError(err.response?.data?.detail || "Ошибка");
			setIsProcessing(false);
			console.error(err);
		}
	}, [session, step, viewTypes, article, includeArticle, separator]);

	const handleBack = useCallback(() => {
		if (step > 1) {
			setStep((prev) => (prev - 1) as WizardStep);
		}
	}, [step]);

	const handleRestart = useCallback(() => {
		setFiles([]);
		setViewTypes(DEFAULT_VIEW_TYPES);
		setArticle("");
		setIncludeArticle(true);
		setSeparator("_");
		setDownloadUrl(null);
		setStep(1);
		initSession();
	}, []);

	const canProceed = () => {
		switch (step) {
			case 1:
				return files.length > 0;
			case 2:
				return files.length > 0;
			case 3:
				return files.length > 0;
			case 4:
				return files.length > 0;
			default:
				return false;
		}
	};

	const renderStep = () => {
		switch (step) {
			case 1:
				return (
					<Step1Upload
						files={files}
						onUpload={handleFilesUpload}
						onDelete={handleFileDelete}
						isLoading={isLoading}
						progress={uploadProgress}
					/>
				);
			case 2:
				return (
					<Step2Sort
						files={files}
						onReorder={handleReorder}
						onDelete={handleFileDelete}
					/>
				);
			case 3:
				return (
					<Step3Classify
						files={files}
						viewTypes={viewTypes}
						onFileViewTypeChange={handleFileViewTypeChange}
					/>
				);
			case 4:
				return (
					<Step4Naming
						files={files}
						article={article}
						onArticleChange={setArticle}
						includeArticle={includeArticle}
						onIncludeArticleChange={setIncludeArticle}
						separator={separator}
						onSeparatorChange={setSeparator}
					/>
				);
			case 5:
				return (
					<Step5Export
						files={files}
						downloadUrl={downloadUrl}
						onRestart={handleRestart}
					/>
				);
			default:
				return null;
		}
	};

	if (isLoading && !session) {
		return (
			<div className="app">
				<div
					className="app-content"
					style={{ textAlign: "center", paddingTop: "100px" }}
				>
					<p>Загрузка...</p>
				</div>
			</div>
		);
	}

	return (
		<div className="app">
			<header className="app-header">
				<h1>📷 Сортировщик фотографий мебели</h1>
				<p>Ручная сортировка и именование файлов</p>
			</header>

			<main className="app-content">
				<Wizard currentStep={step}>{renderStep()}</Wizard>

				{error && (
					<div className="alert alert-error" style={{ marginTop: "16px" }}>
						{error}
					</div>
				)}

				{step < 5 && (
					<div className="wizard-footer">
						<button
							className="btn btn-secondary"
							onClick={handleBack}
							disabled={step === 1}
						>
							← Назад
						</button>

						<button
							className="btn btn-primary"
							onClick={handleNext}
							disabled={!canProceed() || isProcessing}
						>
							{isProcessing
								? "Обработка..."
								: step === 4
									? "Создать архив"
									: "Далее →"}
						</button>
					</div>
				)}
			</main>
		</div>
	);
}

export default App;
