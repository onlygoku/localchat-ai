import { useEffect, useState, useRef } from 'react'
import { X, Upload, Trash2, FileText, Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { docsApi } from '../../utils/api'
import type { Document } from '../../types'

interface Props { onClose: () => void }

export default function DocumentsPanel({ onClose }: Props) {
  const [docs, setDocs] = useState<Document[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [statusMsg, setStatusMsg] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadDocs()
  }, [])

  async function loadDocs() {
    try {
      const res = await docsApi.list()
      setDocs(res.data)
    } catch { /* no docs yet */ }
  }

  async function handleUpload(file: File) {
    setUploading(true)
    setUploadStatus('idle')
    try {
      const res = await docsApi.upload(file)
      setStatusMsg(`"${file.name}" ingested — ${res.data.chunks} chunks`)
      setUploadStatus('success')
      await loadDocs()
    } catch (e: any) {
      setStatusMsg(e.response?.data?.detail || 'Upload failed')
      setUploadStatus('error')
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete(docId: string) {
    await docsApi.delete(docId)
    setDocs((d) => d.filter((x) => x.doc_id !== docId))
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleUpload(file)
    e.target.value = ''
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleUpload(file)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-surface-800 border border-surface-700 rounded-2xl w-full max-w-md shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-surface-700">
          <h2 className="font-semibold text-white text-sm">Documents & RAG</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-300">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Drop zone */}
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`
              border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors
              ${dragOver ? 'border-accent-500 bg-accent-500/10' : 'border-surface-600 hover:border-surface-500'}
              ${uploading ? 'opacity-50 pointer-events-none' : ''}
            `}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={onFileChange}
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 size={24} className="text-accent-400 animate-spin" />
                <p className="text-sm text-gray-400">Processing…</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Upload size={24} className="text-gray-500" />
                <p className="text-sm text-gray-300">Drop a file or click to upload</p>
                <p className="text-xs text-gray-600">PDF, DOCX, TXT — up to 50 MB</p>
              </div>
            )}
          </div>

          {/* Status */}
          {uploadStatus !== 'idle' && (
            <div className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg
              ${uploadStatus === 'success'
                ? 'bg-green-500/10 text-green-400 border border-green-500/20'
                : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}
            >
              {uploadStatus === 'success'
                ? <CheckCircle size={14} />
                : <AlertCircle size={14} />}
              {statusMsg}
            </div>
          )}

          {/* Document list */}
          <div>
            <p className="text-xs font-medium text-gray-500 mb-2">
              {docs.length === 0 ? 'No documents uploaded' : `${docs.length} document${docs.length > 1 ? 's' : ''}`}
            </p>
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {docs.map((doc) => (
                <div
                  key={doc.doc_id}
                  className="flex items-center gap-2 px-3 py-2 bg-surface-900 rounded-lg group"
                >
                  <FileText size={14} className="text-accent-400 flex-shrink-0" />
                  <span className="text-sm text-gray-300 truncate flex-1">{doc.filename}</span>
                  <button
                    onClick={() => handleDelete(doc.doc_id)}
                    className="opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 transition-all"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
