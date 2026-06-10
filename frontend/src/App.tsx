import { useState, useCallback, useEffect } from "react";
import type {
	Session,
	WizardStep,
	Separator,
	UploadedFile,
	Template,
	Color,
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

	const [files, setFiles] = useState<UploadedFile[]>([]);
	const [colors, setColors] = useState<Color[]>([]);
	const [groupByColor, setGroupByColor] = useState(true);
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
	}, []);

	const loadTemplates = async () => {
		try {
			const t = await getTemplates();
			setTemplates(t);
		} catch (err) {
			console.error("Ошибка загрузки шаблонов:", err);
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
				colors: [],
				article: template.settings?.article || "",
				includeArticle: template.settings?.includeArticle ?? true,
				includeViewType: template.settings?.includeViewType ?? true,
				separator: template.settings?.separator || "_",
				groupByColor: true,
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

				// Автосоздание цветов из CV предложений
				const newColors: Color[] = [];
				const existingNames = new Set(colors.map((c) => c.name.toLowerCase()));

				for (const f of result.uploaded) {
					if (f.suggestedColor && f.suggestedColor.name !== "Другой") {
						const suggestedName = f.suggestedColor.name;
						if (!existingNames.has(suggestedName.toLowerCase())) {
							const newColor: Color = {
								id: `color-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
								name: suggestedName,
							};
							newColors.push(newColor);
							existingNames.add(suggestedName.toLowerCase());
						}
					}
				}

				if (newColors.length > 0) {
					setColors((prev) => [...prev, ...newColors]);
				}

				// Строим маппинг имена -> colorId (включая новые)
				const allColors = [...colors, ...newColors];
				const nameToId: Record<string, string> = {};
				for (const c of allColors) {
					nameToId[c.name.toLowerCase()] = c.id;
				}

				const newFiles = result.uploaded.map((f, idx) => {
					// Если backend уже назначил colorId — используем его
					// Иначе пытаемся сопоставить suggestedColor
					let colorId = f.colorId || "";
					if (!colorId && f.suggestedColor && f.suggestedColor.name !== "Другой") {
						colorId = nameToId[f.suggestedColor.name.toLowerCase()] || "";
					}
					return {
						...f,
						viewType: defaultViewType,
						order: files.length + idx + 1,
						colorId,
					};
				});

				setFiles((prev) => [...prev, ...newFiles]);
				setUploadProgress(100);
			} catch (err) {
				setError("Ошибка загрузки файлов");
				console.error(err);
			} finally {
				setIsLoading(false);
			}
		},
		[session, selectedTemplate, files.length, colors],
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
					const file = files.find((f) => f.id === fileId);
					await updateFile(
						session.id,
						fileId,
						viewType,
						file?.order,
						file?.colorId,
					);
				} catch (err) {
					console.error("Ошибка сохранения типа:", err);
				}
			}
		},
		[session, files],
	);

	const handleFileColorChange = useCallback(
		async (fileId: string, colorId: string) => {
			setFiles((prev) =>
				prev.map((f) => (f.id === fileId ? { ...f, colorId } : f)),
			);

			if (session) {
				try {
					const file = files.find((f) => f.id === fileId);
					await updateFile(
						session.id,
						fileId,
						file?.viewType || "",
						file?.order,
						colorId,
					);
				} catch (err) {
					console.error("Ошибка сохранения цвета:", err);
				}
			}
		},
		[session, files],
	);

	const handleAddColor = useCallback((name: string) => {
		const newColor: Color = {
			id: `color-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
			name,
		};
		setColors((prev) => [...prev, newColor]);
	}, []);

	const handleRemoveColor = useCallback((colorId: string) => {
		setColors((prev) => prev.filter((c) => c.id !== colorId));
		setFiles((prev) =>
			prev.map((f) => (f.colorId === colorId ? { ...f, colorId: "" } : f)),
		);
	}, []);

	const handleNext = useCallback(async () => {
		if (!session) return;

		try {
			if (step === 2) {
				// Сохраняем настройки именования и цвета
				await updateSettings(session.id, {
					viewTypes: selectedTemplate?.viewTypes || [],
					colors,
					article,
					includeArticle,
					includeViewType,
					separator,
					groupByColor,
				});
				setStep(3);
			} else if (step === 3) {
				setStep(4);
			} else if (step === 4) {
				// Сохраняем финальные настройки
				await updateSettings(session.id, {
					viewTypes: selectedTemplate?.viewTypes || [],
					colors,
					article,
					includeArticle,
					includeViewType,
					separator,
					groupByColor,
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
						colors={colors}
						onUpload={handleFilesUpload}
						onDelete={handleFileDelete}
						onAddColor={handleAddColor}
						onRemoveColor={handleRemoveColor}
						onFileColorChange={handleFileColorChange}
						isLoading={isLoading}
						progress={uploadProgress}
					/>
				);
			case 3:
				return (
					<Step3Classify
						files={files}
						viewTypes={selectedTemplate?.viewTypes || []}
						colors={colors}
						onFileViewTypeChange={handleFileViewTypeChange}
					/>
				);
			case 4:
				return (
					<Step4Naming
						files={files}
						colors={colors}
						article={article}
						onArticleChange={setArticle}
						includeArticle={includeArticle}
						onIncludeArticleChange={setIncludeArticle}
						includeViewType={includeViewType}
						onIncludeViewTypeChange={setIncludeViewType}
						separator={separator}
						onSeparatorChange={setSeparator}
						groupByColor={groupByColor}
						onGroupByColorChange={setGroupByColor}
					/>
				);
			case 5:
				return (
					<Step5Export
						files={files}
						viewTypes={selectedTemplate?.viewTypes || []}
						colors={colors}
						groupByColor={groupByColor}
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
