import axios from "axios";
import type {
	Session,
	ProcessingSettings,
	UploadedFile,
	ClassificationResult,
	Template,
	ViewType,
} from "../types";

const api = axios.create({
	baseURL: "/api",
	headers: {
		"Content-Type": "application/json",
	},
});

// Session API
export async function createSession(
	settings: ProcessingSettings,
): Promise<Session> {
	const response = await api.post("/session", settings);
	return response.data;
}

export async function getSession(sessionId: string): Promise<Session> {
	const response = await api.get(`/session/${sessionId}`);
	return response.data;
}

export async function updateSettings(
	sessionId: string,
	settings: ProcessingSettings,
): Promise<void> {
	await api.put(`/settings/${sessionId}`, settings);
}

// Upload API
export async function uploadFiles(
	sessionId: string,
	files: File[],
	defaultViewType?: string,
): Promise<{ uploaded: UploadedFile[]; errors: string[]; total: number }> {
	const formData = new FormData();
	files.forEach((file) => formData.append("files", file));
	if (defaultViewType) {
		formData.append("default_view_type", defaultViewType);
	}

	const response = await api.post(`/upload/${sessionId}`, formData, {
		headers: { "Content-Type": "multipart/form-data" },
	});
	return response.data;
}

export async function deleteFile(
	sessionId: string,
	fileId: string,
): Promise<void> {
	await api.delete(`/upload/${sessionId}/${fileId}`);
}

export async function getFiles(sessionId: string): Promise<{
	files: UploadedFile[];
	classifications: ClassificationResult[];
}> {
	const response = await api.get(`/files/${sessionId}`);
	return response.data;
}

// Classification API
export async function startClassification(sessionId: string): Promise<{
	status: string;
	results: ClassificationResult[];
}> {
	const response = await api.post(`/classify/${sessionId}`);
	return response.data;
}

export async function getClassificationStatus(sessionId: string): Promise<{
	isClassifying: boolean;
	results: ClassificationResult[];
	total: number;
	classified: number;
}> {
	const response = await api.get(`/classify/status/${sessionId}`);
	return response.data;
}

export async function updateClassification(
	sessionId: string,
	fileId: string,
	viewType: string,
): Promise<void> {
	await api.put(`/classify/${sessionId}/${fileId}`, null, {
		params: { view_type: viewType },
	});
}

export async function batchUpdateClassifications(
	sessionId: string,
	fileIds: string[],
	viewType: string,
): Promise<void> {
	await api.put(`/classify/batch/${sessionId}`, fileIds, {
		params: { view_type: viewType },
	});
}

// Files API
export async function updateFile(
	sessionId: string,
	fileId: string,
	viewType: string,
	order?: number,
	colorId?: string,
): Promise<void> {
	await api.put(`/files/${sessionId}/${fileId}`, {
		view_type: viewType,
		order: order || 0,
		color_id: colorId,
	});
}

// Process API
export async function processSession(sessionId: string): Promise<{
	sessionId: string;
	status: string;
	zipPath: string;
}> {
	const response = await api.post(`/process/${sessionId}`);
	return response.data;
}

export function getDownloadUrl(sessionId: string): string {
	return `/api/download/${sessionId}`;
}

// Templates API
export async function getTemplates(): Promise<Template[]> {
	const response = await api.get("/templates");
	return response.data;
}

export async function saveTemplate(
	template: Omit<Template, "id" | "createdAt">,
): Promise<Template> {
	const response = await api.post("/templates", template);
	return response.data;
}

export async function deleteTemplate(templateId: string): Promise<void> {
	await api.delete(`/templates/${templateId}`);
}

// View Types Reference
export async function getViewTypes(): Promise<ViewType[]> {
	const response = await api.get("/view-types");
	return response.data;
}

// Cleanup
export async function cleanupExpired(): Promise<{ cleaned: number }> {
	const response = await api.post("/cleanup");
	return response.data;
}

// Default view types
export const DEFAULT_VIEW_TYPES: ViewType[] = [
	{ id: "1", name: "Прямой вид", order: 1, isCustom: false },
	{ id: "2", name: "Угловой вид", order: 2, isCustom: false },
	{ id: "3", name: "Вид сверху", order: 3, isCustom: false },
	{ id: "4", name: "Вид сбоку (слева)", order: 4, isCustom: false },
	{ id: "5", name: "Вид сбоку (справа)", order: 5, isCustom: false },
	{ id: "6", name: "Вид сзади", order: 6, isCustom: false },
	{ id: "7", name: "Вид снизу", order: 7, isCustom: false },
];
