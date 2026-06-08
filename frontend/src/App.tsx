import { useState, useCallback, useEffect } from 'react';
import type { Session, WizardStep, ViewType, Separator, UploadedFile, ClassificationResult } from './types';
import { 
  createSession, 
  getSession, 
  updateSettings,
  uploadFiles,
  deleteFile,
  startClassification,
  getClassificationStatus,
  updateClassification,
  processSession,
  getDownloadUrl,
  DEFAULT_VIEW_TYPES
} from './api/client';
import Wizard from './components/Wizard/Wizard';
import Step1Upload from './components/Wizard/Step1Upload';
import Step2Order from './components/Wizard/Step2Order';
import Step3Naming from './components/Wizard/Step3Naming';
import Step4Review from './components/Wizard/Step4Review';
import Step5Result from './components/Wizard/Step5Result';

const DEFAULT_SETTINGS = {
  viewTypes: DEFAULT_VIEW_TYPES,
  article: '',
  includeArticle: true,
  separator: '_' as Separator,
};

function App() {
  const [step, setStep] = useState<WizardStep>(1);
  const [session, setSession] = useState<Session | null>(null);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [classifications, setClassifications] = useState<ClassificationResult[]>([]);
  const [viewTypes, setViewTypes] = useState<ViewType[]>(DEFAULT_VIEW_TYPES);
  const [article, setArticle] = useState('');
  const [includeArticle, setIncludeArticle] = useState(true);
  const [separator, setSeparator] = useState<Separator>('_');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isClassifying, setIsClassifying] = useState(false);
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
      setError('Ошибка создания сессии');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFilesUpload = useCallback(async (uploadedFiles: File[]) => {
    if (!session) return;
    
    try {
      setIsLoading(true);
      setError(null);
      setUploadProgress(0);
      
      const result = await uploadFiles(session.id, uploadedFiles);
      
      if (result.errors.length > 0) {
        setError(`Ошибки загрузки: ${result.errors.join(', ')}`);
      }
      
      setFiles(prev => [...prev, ...result.uploaded]);
      setUploadProgress(100);
    } catch (err) {
      setError('Ошибка загрузки файлов');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [session]);

  const handleFileDelete = useCallback(async (fileId: string) => {
    if (!session) return;
    
    try {
      await deleteFile(session.id, fileId);
      setFiles(prev => prev.filter(f => f.id !== fileId));
      setClassifications(prev => prev.filter(c => c.fileId !== fileId));
    } catch (err) {
      setError('Ошибка удаления файла');
      console.error(err);
    }
  }, [session]);

  const handleViewTypesChange = useCallback((newViewTypes: ViewType[]) => {
    setViewTypes(newViewTypes);
  }, []);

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
        // Переход к шагу 2 - запускаем классификацию
        setStep(2);
      } else if (step === 2) {
        // Запускаем ИИ-классификацию
        setIsClassifying(true);
        setError(null);
        
        const result = await startClassification(session.id);
        setClassifications(result.results);
        setIsClassifying(false);
        setStep(3);
      } else if (step === 3) {
        setStep(4);
      } else if (step === 4) {
        // Запускаем обработку
        setIsProcessing(true);
        setError(null);
        
        const result = await processSession(session.id);
        setDownloadUrl(getDownloadUrl(session.id));
        setIsProcessing(false);
        setStep(5);
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Ошибка');
      setIsClassifying(false);
      setIsProcessing(false);
      console.error(err);
    }
  }, [session, step, viewTypes, article, includeArticle, separator]);

  const handleBack = useCallback(() => {
    if (step > 1) {
      setStep(prev => (prev - 1) as WizardStep);
    }
  }, [step]);

  const handleClassificationUpdate = useCallback(async (fileId: string, viewType: string) => {
    if (!session) return;
    
    try {
      await updateClassification(session.id, fileId, viewType);
      setClassifications(prev => 
        prev.map(c => 
          c.fileId === fileId 
            ? { ...c, viewType, confidence: 100, needsReview: false }
            : c
        )
      );
    } catch (err) {
      setError('Ошибка обновления метки');
      console.error(err);
    }
  }, [session]);

  const handleRestart = useCallback(() => {
    setFiles([]);
    setClassifications([]);
    setViewTypes(DEFAULT_VIEW_TYPES);
    setArticle('');
    setIncludeArticle(true);
    setSeparator('_');
    setDownloadUrl(null);
    setStep(1);
    initSession();
  }, []);

  const canProceed = () => {
    switch (step) {
      case 1:
        return files.length > 0;
      case 2:
        return viewTypes.length > 0;
      case 3:
        return true;
      case 4:
        return classifications.length > 0;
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
          <Step2Order
            viewTypes={viewTypes}
            onChange={handleViewTypesChange}
          />
        );
      case 3:
        return (
          <Step3Naming
            article={article}
            onArticleChange={setArticle}
            includeArticle={includeArticle}
            onIncludeArticleChange={setIncludeArticle}
            separator={separator}
            onSeparatorChange={setSeparator}
            viewTypes={viewTypes}
          />
        );
      case 4:
        return (
          <Step4Review
            files={files}
            classifications={classifications}
            viewTypes={viewTypes}
            onUpdateClassification={handleClassificationUpdate}
            isClassifying={isClassifying}
          />
        );
      case 5:
        return (
          <Step5Result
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
        <div className="app-content" style={{ textAlign: 'center', paddingTop: '100px' }}>
          <p>Загрузка...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>📷 Сортировщик фотографий мебели</h1>
        <p>Автоматическая классификация и именование фотографий</p>
      </header>
      
      <main className="app-content">
        <Wizard currentStep={step}>
          {renderStep()}
        </Wizard>
        
        {error && (
          <div className="alert alert-error" style={{ marginTop: '16px' }}>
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
              disabled={!canProceed() || isClassifying || isProcessing}
            >
              {isClassifying ? 'Анализ...' : isProcessing ? 'Обработка...' : 
               step === 4 ? 'Обработать и скачать' : 'Далее →'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;