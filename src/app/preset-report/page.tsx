"use client";

import { useState } from "react";
import ProtectedRoute from "../components/ProtectedRoutes";
import TopNavbar from "../components/TopNavbar";
import { usePresetReportStore } from "../store/presetReportStore";
import { Database, Code2, FileCode2, Zap, Upload, RotateCcw, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { parsePredefinedColumns } from "../lib/api";
import { ParsedPresetSqlResult } from "../lib/presetSqlParser";
import PresetMetadataForm from "./components/PresetMetadataForm";
import PresetColumnsMapper from "./components/PresetColumnsMapper";
import PresetOutputsDrawer from "./components/PresetOutputsDrawer";
import ImportSqlModal from "./components/ImportSqlModal";

export default function PresetReportBuilder() {
  const store = usePresetReportStore();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [importSqlModalOpen, setImportSqlModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleAnalyzeSql = async () => {
    const current = usePresetReportStore.getState();
    if (!current.mainSql) {
      toast.error("El query está vacío");
      return;
    }
    setIsAnalyzing(true);
    try {
      const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000";
      const data = await parsePredefinedColumns(API_URL, current.mainSql, current.jsonType); 
      
      if (data && data.columns) {
        // Map backend output to PresetColumn interface
        const parsed = data.columns.map((c: any) => ({
          originalName: c.originalName,
          name: `predefined.dataset.column.${current.reportName || 'report'}.${current.configType}.${current.projectName || 'project'}.${c.originalName}`,
          dataType: 'varchar',
          customMessage: c.originalName,
          select: c.select,
          alias: c.alias,
          agg: c.agg ? "SUM" : undefined
        }));
        usePresetReportStore.getState().setColumns(parsed);
        toast.success("Columnas extraídas exitosamente");
      }
    } catch (e: any) {
      toast.error(e.message || "Error al analizar el SQL");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmImportSql = async (
    result: ParsedPresetSqlResult,
    options: { applyDetectedVariables: boolean; autoAnalyzeColumns: boolean }
  ) => {
    store.setField("mainSql", result.mainSql);
    store.setField("preQueries", result.preQueries);
    store.setField("postQueries", result.postQueries);

    if (result.metadata.reportName) {
      store.setField("reportName", result.metadata.reportName);
    }
    if (result.metadata.projectName) {
      store.setField("projectName", result.metadata.projectName);
    }
    if (result.metadata.configType) {
      store.setField("configType", result.metadata.configType);
    }
    if (result.metadata.jsonType) {
      store.setField("jsonType", result.metadata.jsonType);
    }

    if (options.applyDetectedVariables && result.detectedVariables.length > 0) {
      const currentVars = { ...usePresetReportStore.getState().selectedVariables };
      for (const v of result.detectedVariables) {
        if (currentVars[v.var] === undefined) {
          currentVars[v.var] = v.defaultAlias;
        }
      }
      store.setField("selectedVariables", currentVars);
    }

    const parts: string[] = [];
    if (result.preQueriesList.length > 0) parts.push(`${result.preQueriesList.length} pre-query(s)`);
    if (result.mainSql) parts.push("consulta principal");
    if (result.postQueriesList.length > 0) parts.push(`${result.postQueriesList.length} post-query(s)`);
    toast.success(`SQL importado: ${parts.join(", ")}`);

    if (options.autoAnalyzeColumns && result.mainSql) {
      await handleAnalyzeSql();
    }
  };

    const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const data = JSON.parse(event.target?.result as string);
            store.loadFromJSON(data);
            toast.success("Preset Report importado correctamente");
        } catch (err) {
            toast.error("El archivo no es un JSON válido");
        }
        e.target.value = '';
    };
    reader.readAsText(file);
  };

  const hasColumns = store.columns.length > 0;

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50 font-sans text-slate-900 overflow-hidden flex flex-col">
        <TopNavbar />
        
        {/* Toolbar */}
        <div className="bg-white border-b border-slate-200 px-6 py-3 flex justify-between items-center shadow-sm z-10">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-1.5 rounded-md text-white shadow-sm">
              <Database size={18} />
            </div>
            <h2 className="font-semibold text-lg text-slate-900">Preset Report Builder</h2>
            <span className="bg-slate-100 text-slate-500 px-2 py-0.5 rounded text-xs font-semibold border border-slate-200 ml-2">Data Engine</span>
          </div>
          
          <div className="flex gap-3">
            <button 
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="flex items-center gap-2 border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 px-3.5 py-1.5 rounded-md font-medium text-sm shadow-sm transition-colors"
              title="Iniciar una nueva configuración de Preset y limpiar el espacio de trabajo"
            >
              <RotateCcw size={15} className="text-slate-400 group-hover:text-rose-600" /> Nuevo Preset
            </button>
            <button
              type="button"
              onClick={() => setImportSqlModalOpen(true)}
              className="flex items-center gap-2 border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 px-4 py-1.5 rounded-md font-medium text-sm shadow-sm transition-colors"
              title="Subir un archivo .sql con Pre-Queries, Consulta Principal y Post-Queries"
            >
              <FileCode2 size={16} className="text-emerald-600" /> Importar SQL
            </button>
            <label className="flex items-center gap-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-4 py-1.5 rounded-md font-medium text-sm shadow-sm transition-colors cursor-pointer">
              <Upload size={16} className="text-slate-500" /> Importar JSON
              <input type="file" accept=".json" className="hidden" onChange={handleImportJSON} />
            </label>
            <button 
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex items-center gap-2 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-4 py-1.5 rounded-md font-medium text-sm shadow-sm transition-colors"
              title="Ver JSON compilado, script i18n y script SQL INSERT para predefined_dataset"
            >
              <Database size={16} /> Exportar (JSON / SQL / i18n)
            </button>
          </div>
        </div>

        {/* Workspace */}
        <div className="flex flex-1 overflow-hidden">
          
          {/* Left Sidebar - Metadata & Variables */}
          <div className="w-80 bg-white border-r border-slate-200 flex flex-col z-0 shadow-sm relative overflow-y-auto">
            <PresetMetadataForm />
          </div>

          {/* Main Configuration Canvas */}
          <div className="flex-1 overflow-y-auto bg-slate-50 p-6 relative">
            <div className="max-w-4xl mx-auto space-y-6">
              
              {/* SQL Input Area */}
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                  <div>
                    <h3 className="font-semibold text-slate-900 text-lg flex items-center gap-2"><Code2 size={18} className="text-indigo-600"/> Consulta Principal (SQL)</h3>
                    <p className="text-sm text-slate-500">Usa comodines como &amp;user_id&amp; que definiste a la izquierda.</p>
                  </div>
                  <button 
                    onClick={handleAnalyzeSql} disabled={isAnalyzing}
                    className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-md font-semibold text-sm hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50"
                  >
                    <Zap size={16}/> {isAnalyzing ? "Analizando..." : "Extraer Columnas"}
                  </button>
                </div>
                <div className="p-0">
                  <textarea 
                    value={store.mainSql} onChange={e => store.setField('mainSql', e.target.value)}
                    className="w-full bg-slate-900 text-emerald-400 p-6 text-sm font-mono h-48 focus:outline-none resize-y" 
                    spellCheck="false" placeholder="SELECT v.place_id, v.total..."
                  />
                </div>
              </div>

              {/* Pre/Post Queries */}
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
                  <h3 className="font-semibold text-slate-900 text-base">Consultas Adicionales</h3>
                </div>
                <div className="p-6 grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-2">Pre-Queries (separadas por ';')</label>
                    <textarea value={store.preQueries} onChange={e => store.setField('preQueries', e.target.value)} className="w-full border border-slate-200 rounded-md p-3 text-sm font-mono h-20 focus:outline-none focus:border-indigo-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-2">Post-Queries (separadas por ';')</label>
                    <textarea value={store.postQueries} onChange={e => store.setField('postQueries', e.target.value)} className="w-full border border-slate-200 rounded-md p-3 text-sm font-mono h-20 focus:outline-none focus:border-indigo-500" />
                  </div>
                </div>
              </div>

              {/* Columns Mapper */}
              {hasColumns && (
                <PresetColumnsMapper />
              )}

              {!hasColumns && (
                <div className="mt-6 p-6 bg-indigo-50/50 border border-dashed border-indigo-200 text-indigo-800 rounded-xl text-center">
                    <p className="font-semibold mb-1">Esperando extracción de columnas</p>
                    <p className="text-sm text-indigo-600/80">Introduce tu consulta SQL y haz clic en "Extraer Columnas" arriba para configurar los tipos de datos y los mensajes de i18n.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {drawerOpen && <PresetOutputsDrawer onClose={() => setDrawerOpen(false)} />}

      <ImportSqlModal
        isOpen={importSqlModalOpen}
        onClose={() => setImportSqlModalOpen(false)}
        onConfirmImport={handleConfirmImportSql}
      />

      {/* Modal de Confirmación para Nuevo Preset */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-rose-100 text-rose-600 rounded-full shrink-0">
                <AlertTriangle size={24} />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-semibold text-slate-900">¿Iniciar un nuevo Preset Report?</h3>
                <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
                  Esta acción limpiará la consulta SQL, las variables seleccionadas y todas las columnas mapeadas ({store.columns.length}) para comenzar desde cero.
                </p>
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      store.clearStore();
                      setConfirmResetOpen(false);
                      toast.success("Espacio de trabajo reiniciado. Nuevo preset listo.");
                    }}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-medium shadow-sm transition-colors flex items-center gap-2"
                  >
                    <RotateCcw size={15} /> Sí, Limpiar Todo
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </ProtectedRoute>
  );
}