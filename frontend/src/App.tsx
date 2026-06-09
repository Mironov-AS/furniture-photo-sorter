import { useState, useCallback, useEffect } from "react";
import type {
	Session,
	WizardStep,
	ViewType,
	Separator,
	UploadedFile,
	Template,
} from "./types";
import {
	createSession,
	updateSettings,
	uploadFiles,
	deleteFile,
	updateFile,
	processSession,
	getDownloadUrl,
	getTemplates,
	getViewTypes,
} from "./api/client";
import Wizard from "./components/Wizard/Wizard";
import Step1Templates from "./components/Wizard/Step1Templates";
import Step2Upload from "./components/Wizard/Step2Upload";
import Step3Classify from "./components/Wizard/Step3Classify";
import Step4Naming from "./components/Wizard/Step4Naming";
import Step5Export from "./components/Wizard/Step5Export";
import SettingsModal from "./components/Settings/SettingsModal";
import "./components/Settings/SettingsModal.css";

function App() {
	const [step, setStep] = useState<WizardStep>(1);
	const [session, setSession] = useState<Session | null>(null);
	const [templates, setTemplates] = useState<Template[]>([]);
	const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(
		null,
	);
	const [allViewTypes, setAllViewTypes] = useState<ViewType[]>([]);
	const [files, setFiles] = useState<UploadedFile[]>([]);
	const [article, setArticle] = useState("");
	const [includeArticle, setIncludeArticle] = useState(true);
	const [includeViewType, setIncludeViewType] = useState(true);
	const [separator, setSeparator] = useState<Separator>("_");
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [isProcessing, setIsProcessing] = useState(false);
	const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
	const [uploadProgress, setUploadProgress] = useState(0);
	const [showSettings, setShowSettings] = useState(false);

	// Загружаем шаблоны и справочник видов при старте
	useEffect(() => {
		loadTemplates();
		loadViewTypes();
	}, []);

	const loadTemplates = async () => {
		try {
			const t = await getTemplates();
			setTemplates(t);
		} catch (err) {
			console.error("Ошибка загрузки шаблонов:", err);
		}
	};

	const loadViewTypes = async () => {
		try {
			const vt = await getViewTypes();
			setAllViewTypes(vt);
		} catch (err) {
			console.error("Ошибка загрузки справочника видов:", err);
		}
	};

	const handleTemplateSelect = useCallback(async (template: Template) => {
		setSelectedTemplate(template);
		setIsLoading(true);
		setError(null);

		try {
			// Создаём сессию с настройками шаблона
			const newSession = await createSession({
				viewTypes: template.viewTypes,
				article: template.settings?.article || "",
				includeArticle: template.settings?.includeArticle ?? true,
				includeViewType: template.settings?.includeViewType ?? true,
				separator: template.settings?.separator || "_",
			});
			setSession(newSession);
			setArticle(template.settings?.article || "");
			setIncludeArticle(template.settings?.includeArticle ?? true);
			setIncludeViewType(template.settings?.includeViewType ?? true);
			setSeparator(template.settings?.separator || "_");
			setStep(2);
		} catch (err) {
			setError("Ошибка создания сессии");
			console.error(err);
		} finally {
			setIsLoading(false);
		}
	}, []);

	const handleFilesUpload = useCallback(
		async (uploadedFiles: File[]) => {
			if (!session) return;

			try {
				setIsLoading(true);
				setError(null);

				// Добавляем файлы с дефолтным типом из шаблона
				const defaultViewType =
					selectedTemplate?.viewTypes[0]?.name || "Прямой вид";
				const result = await uploadFiles(
					session.id,
					uploadedFiles,
					defaultViewType,
				);

				if (result.errors.length > 0) {
					setError(`Ошибки загрузки: ${result.errors.join(", ")}`);
				}

				const newFiles = result.uploaded.map((f, idx) => ({
					...f,
					viewType: defaultViewType,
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
		[session, selectedTemplate, files.length],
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

	const handleFileViewTypeChange = useCallback(
		async (fileId: string, viewType: string) => {
			setFiles((prev) =>
				prev.map((f) => (f.id === fileId ? { ...f, viewType } : f)),
			);

			// Сохраняем на бэкенде
			if (session) {
				try {
					await updateFile(session.id, fileId, viewType);
				} catch (err) {
					console.error("Ошибка сохранения типа:", err);
				}
			}
		},
		[session],
	);

	const handleNext = useCallback(async () => {
		if (!session) return;

		try {
			if (step === 2) {
				// Сохраняем настройки именования
				await updateSettings(session.id, {
					viewTypes: selectedTemplate?.viewTypes || [],
					article,
					includeArticle,
					includeViewType,
					separator,
				});
				setStep(3);
			} else if (step === 3) {
				setStep(4);
			} else if (step === 4) {
				// Сохраняем финальные настройки
				await updateSettings(session.id, {
					viewTypes: selectedTemplate?.viewTypes || [],
					article,
					includeArticle,
					includeViewType,
					separator,
				});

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
	}, [session, step, selectedTemplate, article, includeArticle, separator]);

	const handleBack = useCallback(() => {
		if (step > 1) {
			setStep((prev) => (prev - 1) as WizardStep);
		}
	}, [step]);

	const handleRestart = useCallback(() => {
		setFiles([]);
		setSelectedTemplate(null);
		setSession(null);
		setArticle("");
		setIncludeArticle(true);
		setIncludeViewType(true);
		setSeparator("_");
		setDownloadUrl(null);
		setStep(1);
	}, []);

	const canProceed = () => {
		switch (step) {
			case 1:
				return selectedTemplate !== null;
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
					<Step1Templates
						templates={templates}
						selectedTemplate={selectedTemplate}
						onSelect={handleTemplateSelect}
						isLoading={isLoading}
					/>
				);
			case 2:
				return (
					<Step2Upload
						files={files}
						onUpload={handleFilesUpload}
						onDelete={handleFileDelete}
						isLoading={isLoading}
						progress={uploadProgress}
					/>
				);
			case 3:
				return (
					<Step3Classify
						files={files}
						viewTypes={
							allViewTypes.length > 0
								? allViewTypes
								: selectedTemplate?.viewTypes || []
						}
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
						includeViewType={includeViewType}
						onIncludeViewTypeChange={setIncludeViewType}
						separator={separator}
						onSeparatorChange={setSeparator}
					/>
				);
			case 5:
				return (
					<Step5Export
						files={files}
						viewTypes={selectedTemplate?.viewTypes || []}
						article={article}
						includeArticle={includeArticle}
						includeViewType={includeViewType}
						separator={separator}
						downloadUrl={downloadUrl}
						onRestart={handleRestart}
					/>
				);
			default:
				return null;
		}
	};

	return (
		<div className="app">
			<button
				className="settings-btn"
				onClick={() => setShowSettings(true)}
				title="Настройки"
			>
				⚙️
			</button>

			<SettingsModal
				isOpen={showSettings}
				onClose={() => setShowSettings(false)}
			/>

			<header className="app-header">
				<h1>📷 Сортировщик фотографий мебели</h1>
				<p>Загрузите фото, укажите типы и скачайте готовый архив</p>
			</header>

			<main className="app-content">
				<Wizard currentStep={step}>{renderStep()}</Wizard>

				{error && (
					<div className="alert alert-error" style={{ marginTop: "16px" }}>
						{error}
					</div>
				)}

				{step > 1 && (
					<div className="wizard-footer">
						<button className="btn btn-secondary" onClick={handleBack}>
							← Назад
						</button>

						{step < 5 && (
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
						)}
					</div>
				)}
			</main>
		</div>
	);
}

export default App;
