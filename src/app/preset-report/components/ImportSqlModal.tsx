"use client";

import React, { useState, useRef, useMemo } from "react";
import {
  X,
  Upload,
  FileCode2,
  Download,
  Info,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Tag,
  Database,
  Layers,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  parsePresetSqlFile,
  PRESET_SQL_TEMPLATE,
  ParsedPresetSqlResult,
} from "../../lib/presetSqlParser";
import { toast } from "sonner";

interface ImportSqlModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmImport: (
    result: ParsedPresetSqlResult,
    options: {
      applyDetectedVariables: boolean;
      autoAnalyzeColumns: boolean;
    }
  ) => void;
}

export default function ImportSqlModal({
  isOpen,
  onClose,
  onConfirmImport,
}: ImportSqlModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawContent, setRawContent] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [stripComments, setStripComments] = useState<boolean>(true);
  const [applyDetectedVariables, setApplyDetectedVariables] = useState<boolean>(true);
  const [autoAnalyzeColumns, setAutoAnalyzeColumns] = useState<boolean>(true);
  const [showGuideExample, setShowGuideExample] = useState<boolean>(true);

  const parsedResult = useMemo<ParsedPresetSqlResult | null>(() => {
    if (!rawContent.trim()) return null;
    return parsePresetSqlFile(rawContent, { stripComments });
  }, [rawContent, stripComments]);

  if (!isOpen) return null;

  const MAX_SQL_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

  const handleFileRead = (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".sql") && !lower.endsWith(".txt")) {
      toast.error("Formato no soportado. Sube un archivo .sql o .txt");
      return;
    }
    if (file.size > MAX_SQL_FILE_SIZE_BYTES) {
      toast.error("El archivo supera el límite máximo permitido de 2 MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || "";
      if (!content.trim()) {
        toast.error("El archivo seleccionado está vacío");
        return;
      }
      setFileName(file.name);
      setRawContent(content);
      setShowGuideExample(false);
    };
    reader.onerror = () => {
      toast.error("No se pudo leer el archivo");
    };
    reader.readAsText(file, "UTF-8");
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileRead(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileRead(file);
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([PRESET_SQL_TEMPLATE], { type: "text/sql;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "plantilla_preset_report.sql";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Plantilla .sql descargada");
  };

  const handleConfirm = () => {
    if (!parsedResult) return;
    if (!parsedResult.mainSql && parsedResult.preQueriesList.length === 0 && parsedResult.postQueriesList.length === 0) {
      toast.error("No se encontró ninguna consulta SQL válida para importar");
      return;
    }
    onConfirmImport(parsedResult, {
      applyDetectedVariables,
      autoAnalyzeColumns,
    });
    handleResetAndClose();
  };

  const handleResetAndClose = () => {
    setRawContent("");
    setFileName("");
    setShowGuideExample(true);
    onClose();
  };

  const hasMetadata =
    parsedResult &&
    (parsedResult.metadata.reportName ||
      parsedResult.metadata.projectName ||
      parsedResult.metadata.configType ||
      parsedResult.metadata.jsonType);

  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-100 text-indigo-700">
              <FileCode2 size={20} />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">
                Importar Script SQL (.sql)
              </h3>
              <p className="text-xs text-slate-500">
                Carga Pre-Queries, Consulta Principal y Post-Queries directamente desde tu archivo SQL.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/70 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Banner / Consejo de estructura del archivo .sql */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-sm text-indigo-950">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Info size={18} className="text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-indigo-950 text-xs sm:text-sm">
                    Consejo: Usa marcadores en comentarios SQL para separar cada bloque con precisión
                  </p>
                  <p className="text-xs text-indigo-800/90 mt-1 leading-relaxed">
                    Tu archivo <code className="font-mono font-semibold bg-white/80 px-1 py-0.5 rounded border border-indigo-200">.sql</code> sigue siendo 100% ejecutable en DBeaver/pgAdmin. Solo coloca estos comentarios encima de cada bloque:
                    {" "}
                    <code className="font-mono font-semibold text-indigo-700 bg-white/80 px-1.5 py-0.5 rounded border border-indigo-200">-- @pre_query</code>,{" "}
                    <code className="font-mono font-semibold text-indigo-700 bg-white/80 px-1.5 py-0.5 rounded border border-indigo-200">-- @main_query</code> y{" "}
                    <code className="font-mono font-semibold text-indigo-700 bg-white/80 px-1.5 py-0.5 rounded border border-indigo-200">-- @post_query</code>.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-xs transition-colors"
                >
                  <Download size={14} /> Plantilla .sql
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuideExample((prev) => !prev)}
                  className="text-indigo-700 hover:bg-indigo-100 p-1.5 rounded-lg transition-colors"
                  title={showGuideExample ? "Ocultar ejemplo" : "Ver ejemplo de estructura"}
                >
                  {showGuideExample ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              </div>
            </div>

            {showGuideExample && (
              <div className="mt-3 space-y-2.5 animate-in fade-in duration-150">
                <pre className="bg-slate-900 text-slate-200 rounded-lg p-3.5 text-[11px] font-mono leading-relaxed overflow-x-auto border border-slate-800">
{`-- @report_name: material_pop      (opcional)
-- @project_name: coamesa          (opcional)

-- @pre_query
CREATE TEMP TABLE tmp_visitas AS SELECT id, d_place_id FROM project&project_id&.f_visit;

-- @main_query
SELECT v.id, dp.place_dsc FROM tmp_visitas v
JOIN subdistributor&subdistributor_id&.d_place dp ON dp.id = v.d_place_id
WHERE 1=1 &placeIds&;

-- @post_query
DROP TABLE IF EXISTS tmp_visitas;`}
                </pre>
                <div className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>¿Tu archivo no tiene marcadores?</strong> Igual puedes subirlo: el sistema intentará separar automáticamente las tablas temporales iniciales (<code className="font-mono">CREATE TEMP</code>) como <em>Pre-Queries</em>, el <code className="font-mono">SELECT</code> final como <em>Consulta Principal</em> y los <code className="font-mono">DROP</code> posteriores como <em>Post-Queries</em>.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Zona de carga / Drag & Drop */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
              isDragging
                ? "border-indigo-500 bg-indigo-50/70"
                : fileName
                ? "border-emerald-300 bg-emerald-50/40 hover:border-emerald-400"
                : "border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".sql,.txt"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <div className="flex flex-col items-center gap-2">
              <div
                className={`p-3 rounded-full ${
                  fileName
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-white text-indigo-600 shadow-xs border border-slate-200"
                }`}
              >
                {fileName ? <CheckCircle2 size={22} /> : <Upload size={22} />}
              </div>
              {fileName ? (
                <>
                  <p className="text-sm font-semibold text-slate-900">
                    Archivo cargado: <span className="font-mono text-emerald-700">{fileName}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Haz clic o arrastra otro archivo <code className="font-mono">.sql</code> para reemplazarlo
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-slate-800">
                    Arrastra tu archivo <span className="text-indigo-600 font-mono">.sql</span> aquí o haz clic para seleccionarlo
                  </p>
                  <p className="text-xs text-slate-500">
                    Soporta archivos <code className="font-mono">.sql</code> y <code className="font-mono">.txt</code> en UTF-8
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Vista Previa del Resultado Parseado */}
          {parsedResult && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Barra de estado del parseo */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-indigo-600" />
                  <h4 className="text-sm font-semibold text-slate-900">
                    Resumen detectado antes de cargar
                  </h4>
                </div>
                {parsedResult.mode === "markers" ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 size={13} /> Clasificado por marcadores (-- @...)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                    <AlertTriangle size={13} /> Detección automática (sin marcadores)
                  </span>
                )}
              </div>

              {/* Advertencias */}
              {parsedResult.warnings.length > 0 && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-1">
                  {parsedResult.warnings.map((w, idx) => (
                    <p key={idx} className="text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              {/* Tarjetas de conteo */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-semibold uppercase text-slate-500">Pre-Queries</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">
                    {parsedResult.preQueriesList.length}
                  </div>
                </div>
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-3">
                  <div className="text-[11px] font-semibold uppercase text-indigo-600">Consulta Principal</div>
                  <div className="text-lg font-bold text-indigo-900 mt-0.5">
                    {parsedResult.mainSql ? "Detectada" : "Vacía"}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-semibold uppercase text-slate-500">Post-Queries</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">
                    {parsedResult.postQueriesList.length}
                  </div>
                </div>
              </div>

              {/* Metadatos opcionales detectados */}
              {hasMetadata && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1.5">
                    <Tag size={13} className="text-indigo-600" /> Metadatos detectados en comentarios
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {parsedResult.metadata.reportName && (
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-700">
                        reportName: <strong>{parsedResult.metadata.reportName}</strong>
                      </span>
                    )}
                    {parsedResult.metadata.projectName && (
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-700">
                        projectName: <strong>{parsedResult.metadata.projectName}</strong>
                      </span>
                    )}
                    {parsedResult.metadata.configType && (
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-700">
                        configType: <strong>{parsedResult.metadata.configType}</strong>
                      </span>
                    )}
                    {parsedResult.metadata.jsonType && (
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-700">
                        jsonType: <strong>{parsedResult.metadata.jsonType}</strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Variables detectadas */}
              {parsedResult.detectedVariables.length > 0 && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-900 mb-1.5">
                    <Layers size={13} className="text-emerald-600" /> Variables detectadas en el SQL ({parsedResult.detectedVariables.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {parsedResult.detectedVariables.map((v) => (
                      <span
                        key={v.var}
                        className="px-2 py-0.5 rounded bg-white border border-emerald-200 font-mono text-emerald-800"
                      >
                        ${v.var} <span className="text-slate-400">(alias: {v.defaultAlias})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Previews de bloques SQL */}
              <div className="space-y-2.5">
                {parsedResult.preQueriesList.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600 mb-1">
                      Vista previa — Pre-Queries ({parsedResult.preQueriesList.length})
                    </p>
                    <pre className="bg-slate-900 text-amber-300 rounded-lg p-3 text-[11px] font-mono max-h-28 overflow-auto">
                      {parsedResult.preQueries}
                    </pre>
                  </div>
                )}

                {parsedResult.mainSql && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600 mb-1">
                      Vista previa — Consulta Principal
                    </p>
                    <pre className="bg-slate-900 text-emerald-300 rounded-lg p-3 text-[11px] font-mono max-h-40 overflow-auto">
                      {parsedResult.mainSql}
                    </pre>
                  </div>
                )}

                {parsedResult.postQueriesList.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600 mb-1">
                      Vista previa — Post-Queries ({parsedResult.postQueriesList.length})
                    </p>
                    <pre className="bg-slate-900 text-sky-300 rounded-lg p-3 text-[11px] font-mono max-h-24 overflow-auto">
                      {parsedResult.postQueries}
                    </pre>
                  </div>
                )}
              </div>

              {/* Opciones de importación */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripComments}
                    onChange={(e) => setStripComments(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    <strong>Limpiar comentarios de línea (--)</strong> (recomendado para evitar que rompan el SQL al compactarlo en una línea)
                  </span>
                </label>

                {parsedResult.detectedVariables.length > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyDetectedVariables}
                      onChange={(e) => setApplyDetectedVariables(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>
                      Activar automáticamente las <strong>{parsedResult.detectedVariables.length} variables detectadas</strong> en el panel izquierdo
                    </span>
                  </label>
                )}

                {parsedResult.mainSql && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAnalyzeColumns}
                      onChange={(e) => setAutoAnalyzeColumns(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>
                      <strong>Extraer columnas automáticamente</strong> al cargar en el Preset Builder
                    </span>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="text-xs font-medium text-indigo-700 hover:text-indigo-900 flex items-center gap-1.5"
          >
            <Download size={14} /> Descargar plantilla de ejemplo (.sql)
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleResetAndClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-sm font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!parsedResult}
              onClick={handleConfirm}
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <Database size={15} /> Cargar en el Builder
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
