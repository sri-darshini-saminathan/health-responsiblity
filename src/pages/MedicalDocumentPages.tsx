import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, DocumentCategory, MedicalDocument } from '../types/rehab';

const CATEGORIES: DocumentCategory[] = [
  'Physiotherapy Report',
  'Discharge Summary',
  'Prescription',
  'Previous Exercise Instructions',
  'X-Ray Report',
  'MRI Report',
  'CT Scan Report',
  'Operation Record',
  'Laboratory Report',
  'Medical Test Report',
];

export const AuthorizedDocPreview: React.FC<{ document: MedicalDocument }> = ({ document }) => {
  const { fetchAuthorizedBlobUrl } = useAuth();
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textBody, setTextBody] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setBlobUrl(null);
    setTextBody(null);
    setErr(null);

    const load = async () => {
      try {
        const url = await fetchAuthorizedBlobUrl(document.fileUrl);
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        if (document.mimeType === 'text/plain') {
          const txt = await fetch(url).then((r) => r.text());
          if (active) setTextBody(txt);
        } else {
          setBlobUrl(url);
        }
      } catch (e) {
        if (active) setErr(e instanceof Error ? e.message : 'Preview unavailable.');
      }
    };

    load();
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [document.id, document.fileUrl, document.mimeType, fetchAuthorizedBlobUrl]);

  if (err) {
    return (
      <div className="p-6 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">{err}</div>
    );
  }

  if (textBody !== null) {
    return (
      <pre className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 whitespace-pre-wrap font-mono max-h-[520px] overflow-y-auto">
        {textBody}
      </pre>
    );
  }

  if (!blobUrl) {
    return <div className="p-8 text-center text-xs text-slate-500">Loading protected document preview...</div>;
  }

  if (document.mimeType === 'application/pdf') {
    return (
      <iframe
        src={blobUrl}
        title={document.title}
        className="w-full h-[520px] rounded-xl border border-slate-200 bg-slate-50"
      />
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden max-h-[540px] overflow-y-auto flex justify-center p-2">
      <img
        src={blobUrl}
        alt={document.title}
        referrerPolicy="no-referrer"
        className="max-w-full h-auto object-contain rounded-lg"
      />
    </div>
  );
};

interface MedicalDocPagesProps {
  onNavigate: (page: AppPage) => void;
  selectedDocId: string | null;
  onSelectDocId: (id: string) => void;
}

export const MedicalDocumentLibraryPage: React.FC<MedicalDocPagesProps> = ({
  onNavigate,
  onSelectDocId,
}) => {
  const { user, workspace, apiFetch, fetchAuthorizedBlobUrl, refreshWorkspace } = useAuth();
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const docs = (workspace?.medicalDocuments || [])
    .filter((d) => categoryFilter === 'ALL' || d.category === categoryFilter)
    .sort((a, b) => b.documentDate.localeCompare(a.documentDate));

  const handleDownload = async (doc: MedicalDocument) => {
    try {
      const url = await fetchAuthorizedBlobUrl(doc.fileUrl);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = doc.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Unable to download document.');
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/documents/${id}`, { method: 'DELETE' });
      await refreshWorkspace();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Unable to delete document.');
    }
  };

  const handleRunExtraction = async (docId: string) => {
    setExtractingId(docId);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/documents/${docId}/extract`, { method: 'POST' });
      await refreshWorkspace();
      onSelectDocId(docId);
      onNavigate('ai-extraction');
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'AI extraction failed.');
    } finally {
      setExtractingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Medical Document Library</h1>
          <p className="text-sm text-slate-600 mt-1">
            Hospital discharge summaries, prescriptions, and imaging reports organized by date and category.
          </p>
        </div>
        {user?.role === 'patient' && (
          <button
            type="button"
            onClick={() => onNavigate('upload-document')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <UploadCloud className="w-4 h-4" />
            Upload Medical Document
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter('ALL')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
            categoryFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          All Categories
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              categoryFilter === cat
                ? 'bg-teal-600 text-white border-teal-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {docs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <FileText className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-900">No medical documents found</div>
          <p className="text-xs text-slate-500">
            Upload a PDF, JPG, or PNG medical record to extract instructions for clinician verification.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {docs.map((doc) => {
            const hasExtraction = workspace?.extractedInstructions.some((e) => e.documentId === doc.id);
            return (
              <div
                key={doc.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-base font-bold text-slate-900">{doc.title}</h2>
                    <span
                      className={`text-[11px] font-semibold uppercase whitespace-nowrap ${
                        doc.status === 'verified'
                          ? 'text-emerald-700'
                          : doc.status === 'rejected'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {doc.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    <span>{doc.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{doc.documentDate}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{Math.max(1, Math.round(doc.fileSize / 1024))} KB</span>
                  </div>
                  {doc.demoLabel && (
                    <div className="text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-2.5 py-1.5">
                      {doc.demoLabel}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDocId(doc.id);
                      onNavigate('ai-extraction');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {hasExtraction ? 'View Extraction' : 'Preview File'}
                  </button>

                  {!hasExtraction && (
                    <button
                      type="button"
                      onClick={() => handleRunExtraction(doc.id)}
                      disabled={extractingId === doc.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {extractingId === doc.id ? 'Extracting...' : 'Extract with AI'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDownload(doc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>

                  {user?.role === 'patient' && (
                    <button
                      type="button"
                      onClick={() => handleDelete(doc.id)}
                      className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                      aria-label="Delete document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const UploadMedicalDocumentPage: React.FC<MedicalDocPagesProps> = ({
  onNavigate,
  onSelectDocId,
}) => {
  const { apiFetch, refreshWorkspace } = useAuth();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Physiotherapy Report');
  const [documentDate, setDocumentDate] = useState(new Date().toISOString().slice(0, 10));
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rawTextContent, setRawTextContent] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [autoExtract, setAutoExtract] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleFileChosen = (chosen: File | null) => {
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (!chosen) {
      setFile(null);
      return;
    }
    const validTypes = ['application/pdf', 'image/jpeg', 'image/png', 'text/plain'];
    if (!validTypes.includes(chosen.type)) {
      setError('Unsupported file format. Upload PDF, JPG, PNG, or TXT.');
      return;
    }
    setFile(chosen);
    if (!title) setTitle(chosen.name.replace(/\.[^.]+$/, ''));
    if (chosen.type.startsWith('image/') || chosen.type === 'application/pdf') {
      setPreviewUrl(URL.createObjectURL(chosen));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file && !rawTextContent.trim()) {
      setError('Attach a PDF, JPG, or PNG file or paste clinical text to upload.');
      return;
    }

    setUploading(true);
    setProgress(35);
    try {
      const formData = new FormData();
      formData.append('title', title || file?.name || 'Medical Document');
      formData.append('category', category);
      formData.append('documentDate', documentDate);
      if (file) formData.append('file', file);
      if (rawTextContent.trim()) formData.append('rawTextContent', rawTextContent.trim());

      const uploaded = await apiFetch<{ document: MedicalDocument }>('/api/documents/upload', {
        method: 'POST',
        body: formData,
      });

      setProgress(70);
      if (autoExtract) {
        await apiFetch(`/api/documents/${uploaded.document.id}/extract`, { method: 'POST' });
      }
      setProgress(100);
      await refreshWorkspace();
      onSelectDocId(uploaded.document.id);
      onNavigate(autoExtract ? 'ai-extraction' : 'medical-records');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload or AI extraction failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Upload Medical Document</h1>
        <p className="text-sm text-slate-600 mt-1">
          Upload hospital discharge summaries, prescriptions, or imaging reports (PDF, JPG, PNG). Extracted instructions always wait for clinician approval before activation.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFileChosen(e.dataTransfer.files?.[0] || null);
          }}
          className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors ${
            dragActive ? 'border-teal-500 bg-teal-50/50' : 'border-slate-300 bg-slate-50/50'
          }`}
        >
          <UploadCloud className="w-8 h-8 text-teal-600 mx-auto mb-3" />
          <div className="text-sm font-semibold text-slate-900">
            Drag and drop PDF, JPG, or PNG medical record here
          </div>
          <p className="text-xs text-slate-500 mt-1">Maximum file size 12 MB</p>
          <label className="mt-4 inline-block px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer">
            Choose File
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.txt"
              className="hidden"
              onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
            />
          </label>
          {file && (
            <div className="mt-4 text-xs font-medium text-teal-800">
              Selected: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
            </div>
          )}
        </div>

        {previewUrl && (
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
            <div className="text-xs font-semibold text-slate-700 mb-2">File Preview</div>
            {file?.type === 'application/pdf' ? (
              <iframe src={previewUrl} title="Upload preview" className="w-full h-64 rounded-lg bg-white" />
            ) : (
              <img
                src={previewUrl}
                alt="Selected medical document preview"
                className="max-h-64 mx-auto rounded-lg object-contain"
              />
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Document Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Hand Physiotherapy Discharge Note"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Document Date</label>
            <input
              type="date"
              value={documentDate}
              onChange={(e) => setDocumentDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Optional Pasted Document Text / Notes (if uploading text without scan)
          </label>
          <textarea
            rows={3}
            value={rawTextContent}
            onChange={(e) => setRawTextContent(e.target.value)}
            placeholder="Paste discharge instructions or notes if needed..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={autoExtract}
            onChange={(e) => setAutoExtract(e.target.checked)}
            className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
          />
          Run Gemini AI OCR & Structured Extraction immediately and queue for doctor verification
        </label>

        {uploading && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-600">
              <span>{progress < 70 ? 'Uploading secure document...' : 'Running Gemini OCR & extraction...'}</span>
              <span className="font-mono-tabular">{progress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-teal-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('medical-records')}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploading}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors disabled:opacity-60"
          >
            {uploading ? 'Processing...' : 'Upload & Continue'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const AiExtractionPreviewPage: React.FC<MedicalDocPagesProps> = ({
  onNavigate,
  selectedDocId,
  onSelectDocId,
}) => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const docs = workspace?.medicalDocuments || [];
  const activeDoc = docs.find((d) => d.id === selectedDocId) || docs[0] || null;
  const extraction = activeDoc
    ? workspace?.extractedInstructions.find((e) => e.documentId === activeDoc.id) || null
    : null;
  const approval = activeDoc
    ? workspace?.doctorApprovals.find((a) => a.documentId === activeDoc.id) || null
    : null;

  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExtract = async () => {
    if (!activeDoc) return;
    setExtracting(true);
    setError(null);
    try {
      await apiFetch(`/api/documents/${activeDoc.id}/extract`, { method: 'POST' });
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  if (!activeDoc) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <div className="text-sm font-semibold text-slate-900">No document selected</div>
        <button
          type="button"
          onClick={() => onNavigate('upload-document')}
          className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg"
        >
          Upload First Medical Document
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI Medical Document Extraction Preview</h1>
          <p className="text-sm text-slate-600 mt-1">
            Original document displayed beside structured Gemini extraction. Uncertain values require doctor confirmation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeDoc.id}
            onChange={(e) => onSelectDocId(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg"
          >
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} ({d.documentDate})
              </option>
            ))}
          </select>
          {user?.role === 'doctor' && (
            <button
              type="button"
              onClick={() => onNavigate('doctor-verification')}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
            >
              Open Doctor Verification
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}

      {/* Side-by-side Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Original Uploaded Document</h2>
            <span className="text-xs text-slate-500">{activeDoc.category}</span>
          </div>
          <AuthorizedDocPreview document={activeDoc} />
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">Structured AI Extraction</h2>
            <button
              type="button"
              onClick={handleExtract}
              disabled={extracting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {extracting ? 'Running Gemini OCR...' : extraction ? 'Re-Extract' : 'Run AI Extraction'}
            </button>
          </div>

          {!extraction ? (
            <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <p className="text-sm text-slate-700">AI extraction has not been run on this file yet.</p>
              <button
                type="button"
                onClick={handleExtract}
                disabled={extracting}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg"
              >
                {extracting ? 'Extracting...' : 'Extract Instructions Now'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {extraction.uncertainFields.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Doctor Verification Required</div>
                    <div>
                      Uncertain or missing fields flagged: {extraction.uncertainFields.join(', ')}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-slate-500">Patient Name in Document</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{extraction.patientNameInDoc}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-slate-500">Document Date</div>
                  <div className="font-semibold font-mono-tabular text-slate-900 mt-0.5">
                    {extraction.documentDateInDoc}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-700">Extracted Doctor Instructions</div>
                <p className="text-sm text-slate-800 bg-slate-50 border border-slate-100 rounded-lg p-3">
                  {extraction.doctorInstructions}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Extracted Exercises ({extraction.exercises.length})
                </div>
                {extraction.exercises.length === 0 ? (
                  <p className="text-xs text-slate-500">No exercise instructions explicitly listed in document.</p>
                ) : (
                  <div className="space-y-2">
                    {extraction.exercises.map((ex, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-lg border text-xs ${
                          ex.uncertain ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>{ex.name}</span>
                          {ex.uncertain && (
                            <span className="text-amber-800">Doctor Verification Required</span>
                          )}
                        </div>
                        <div className="text-slate-600 mt-1">
                          Reps: {ex.repetitions} · Duration: {ex.duration} · Frequency: {ex.frequency}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Extracted Medicines ({extraction.medicines.length})
                </div>
                {extraction.medicines.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No medicine prescriptions explicitly found in this document.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {extraction.medicines.map((med, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-lg border text-xs ${
                          med.uncertain ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="font-bold text-slate-900">{med.name}</div>
                        <div className="text-slate-600 mt-1">
                          Dosage: {med.dosage} · Timing: {med.timing} · Frequency: {med.frequency}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="font-semibold text-slate-700">Precautions</div>
                  <p className="text-slate-600 mt-1">{extraction.precautions}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="font-semibold text-slate-700">Restrictions</div>
                  <p className="text-slate-600 mt-1">{extraction.restrictions}</p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                <div className="font-semibold text-slate-700">Follow-Up Instructions</div>
                <p className="text-slate-600 mt-1">{extraction.followUpInstructions}</p>
              </div>

              {approval ? (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      Clinician {approval.decision.toUpperCase()} by {approval.doctorName}
                    </div>
                    <div className="mt-0.5">{approval.approvedInstructions}</div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700">
                  Status: Pending Doctor Verification. Extracted instructions remain inactive until approved by an assigned clinician.
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-relaxed">{extraction.safetyNote}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
