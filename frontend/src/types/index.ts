export type Separator = "-" | "_" | " ";

export interface ViewType {
	id: string;
	name: string;
	order: number;
	isCustom: boolean;
}

export interface Color {
	id: string;
	name: string;
}

export interface SuggestedColor {
	name: string;
	rgb: number[];
	confidence: number;
}

export interface UploadedFile {
	id: string;
	filename: string;
	originalName: string;
	size: number;
	uploadedAt: string;
	previewUrl: string;
	viewType: string; // Тип вида, выбранный пользователем
	order: number; // Порядковый номер
	colorId: string; // ID цвета
	suggestedColor?: SuggestedColor; // Предложенный CV цвет
}

export interface ClassificationResult {
	fileId: string;
	viewType: string;
	confidence: number;
	needsReview: boolean;
	reasoning?: string;
}

export interface ProcessingSettings {
	viewTypes: ViewType[];
	colors: Color[];
	article: string;
	includeArticle: boolean;
	includeViewType: boolean;
	separator: Separator;
	groupByColor: boolean;
}

export interface Session {
	id: string;
	files: UploadedFile[];
	classifications: ClassificationResult[];
	settings: ProcessingSettings;
	createdAt: string;
	expiresAt: string;
	isClassifying: boolean;
	isProcessing: boolean;
}

export interface Template {
	id: string;
	name: string;
	viewTypes: ViewType[];
	settings: {
		article: string;
		includeArticle: boolean;
		includeViewType: boolean;
		separator: Separator;
	};
	createdAt: string;
}

export type WizardStep = 1 | 2 | 3 | 4 | 5;
