"use client";

import { useState, useMemo } from "react";
import { usePresetReportStore } from "../../store/presetReportStore";
import {
  X,
  Copy,
  Check,
  Download,
  FileCode,
  Database,
  Languages,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Info,
} from "lucide-react";
import {
  DATASET_TYPES,
  AVAILABLE_VARIABLES,
  PREDEFINED_DATASET_LEVELS,
  PREDEFINED_DATA_WAREHOUSES,
  PREDEFINED_DATASET_GROUPS,
} from "../../lib/presetConstants";
import {
  compactSqlToSingleLine,
  ensureTrailingSemicolon,
  splitSqlStatements,
} from "../../lib/presetSqlParser";
import { toast } from "sonner";

type OutputTab = "json" | "i18n" | "insert";

const toSqlIntOrNull = (val: string): string => {
  const trimmed = val.trim();
  if (!trimmed) return "null";
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? String(Math.trunc(parsed)) : "null";
};

const escapeSqlString = (val: string): string => val.replace(/'/g, "''");

export default function PresetOutputsDrawer({ onClose }: { onClose: () => void }) {
  const store = usePresetReportStore();
  const [tab, setTab] = useState<OutputTab>("json");
  const [copiedFormatted, setCopiedFormatted] = useState(false);
  const [copiedMinified, setCopiedMinified] = useState(false);
  const [copiedI18n, setCopiedI18n] = useState(false);
  const [copiedInsert, setCopiedInsert] = useState(false);
  const [includeSemicolonsPrePost, setIncludeSemicolonsPrePost] = useState(true);
  const [includeSemicolonMain, setIncludeSemicolonMain] = useState(true);

  // Construir clave base sugerida a partir de los metadatos del preset
  const defaultBaseKey = useMemo(() => {
    const prefix = store.configType || "adhoc";
    const parts = [prefix, "dataset"];
    if (store.projectName?.trim()) {
      parts.push(store.projectName.trim().toLowerCase().replace(/\s+/g, "."));
    }
    if (store.reportName?.trim()) {
      parts.push(store.reportName.trim().toLowerCase().replace(/\s+/g, "."));
    }
    if (parts.length === 2) {
      parts.push("nuevo.reporte");
    }
    return parts.join(".");
  }, [store.configType, store.projectName, store.reportName]);

  // Parámetros del INSERT a stoiii_config.predefined_dataset
  const [showInsertConfig, setShowInsertConfig] = useState(true);
  const [titleCode, setTitleCode] = useState(`${defaultBaseKey}.title`);
  const [dscCode, setDscCode] = useState(`${defaultBaseKey}.dsc`);
  const [levelId, setLevelId] = useState<number>(2); // 2 = Proyecto
  const [ownerId, setOwnerId] = useState<string>(""); // project_id
  const [ownerParentId, setOwnerParentId] = useState<string>(""); // subdistributor_id
  const [dataWarehouseSelect, setDataWarehouseSelect] = useState<string>("3"); // 3 = Aurora
  const [customDataWarehouseId, setCustomDataWarehouseId] = useState<string>("");
  const [datasetGroupSelect, setDatasetGroupSelect] = useState<string>("1"); // 1 = Default
  const [customDatasetGroupId, setCustomDatasetGroupId] = useState<string>("");
  const [isActive, setIsActive] = useState<boolean>(true);
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [isDatasetRetailbeat, setIsDatasetRetailbeat] = useState<boolean>(false);
  const [includeDatasetI18n, setIncludeDatasetI18n] = useState<boolean>(false);
  const [datasetTitleText, setDatasetTitleText] = useState<string>(
    store.reportName?.trim() || "Nuevo Dataset"
  );
  const [datasetDscText, setDatasetDscText] = useState<string>(
    store.reportName?.trim() ? `Descripción de ${store.reportName.trim()}` : "Descripción del dataset"
  );

  const { finalJson, finalI18nSql } = useMemo(() => {
    // 1. Generate JSON
    const finalVariables = Object.entries(store.selectedVariables)
      .map(([varName, alias]) => {
        const template = AVAILABLE_VARIABLES.find((v) => v.var === varName);
        if (!template) return null;
        return {
          var: template.var,
          dsc: template.dsc,
          filterType: template.filterType,
          sql_include: template.sql_include.replace("{alias}", alias),
          sql_exclude: template.sql_exclude.replace("{alias}", alias),
        };
      })
      .filter(Boolean);

    const json = {
      columns: store.columns.map((c) => {
        if (store.jsonType === "groupBy") {
          return {
            name: c.name,
            dataType: c.dataType,
            select: c.select,
            alias: c.alias,
            agg: c.agg,
          };
        }
        return { name: c.name, dataType: c.dataType };
      }),
      variables: finalVariables,
      sql: ensureTrailingSemicolon(compactSqlToSingleLine(store.mainSql), includeSemicolonMain),
      type: DATASET_TYPES.find((t) => t.id === store.selectedDatasetType) || {},
      preQuery: store.preQueries
        ? splitSqlStatements(store.preQueries)
            .map((q) => ensureTrailingSemicolon(compactSqlToSingleLine(q), includeSemicolonsPrePost))
            .filter(Boolean)
        : [],
      postQuery: store.postQueries
        ? splitSqlStatements(store.postQueries)
            .map((q) => ensureTrailingSemicolon(compactSqlToSingleLine(q), includeSemicolonsPrePost))
            .filter(Boolean)
        : [],
    };

    // 2. Generate Columns i18n SQL
    const locales = ["es", "en", "pt"];
    let sqlInserts = `--- Script de Internacionalización de Columnas (stoiii_config.i18n) ---\n\n`;
    let sqlValues = "";

    sqlInserts += `INSERT INTO stoiii_config.i18n (id, version, date_created, last_updated, code, locale, message) VALUES\n`;
    store.columns.forEach((column) => {
      locales.forEach((locale) => {
        const code = column.name;
        const message = column.customMessage || column.originalName;
        const escapedMessage = escapeSqlString(message);
        sqlValues += `(nextval('stoiii_config.seq_i18n'), 0, now(), now(), '${escapeSqlString(code)}', '${locale}', '${escapedMessage}'),\n`;
      });
    });

    const sqlStr =
      store.columns.length > 0
        ? `${sqlInserts}${sqlValues.slice(0, -2)};`
        : "-- Extrae columnas primero para generar este script.";

    return { finalJson: json, finalI18nSql: sqlStr };
  }, [store, includeSemicolonsPrePost, includeSemicolonMain]);

  const formattedJsonStr = useMemo(() => JSON.stringify(finalJson, null, 2), [finalJson]);
  const minifiedJsonStr = useMemo(() => JSON.stringify(finalJson), [finalJson]);

  // 3. Generate INSERT INTO stoiii_config.predefined_dataset
  const finalInsertSql = useMemo(() => {
    const escapedDetailJson = escapeSqlString(minifiedJsonStr);
    const cleanTitle = escapeSqlString(titleCode.trim() || `${defaultBaseKey}.title`);
    const cleanDsc = escapeSqlString(dscCode.trim() || `${defaultBaseKey}.dsc`);
    const ownerVal = toSqlIntOrNull(ownerId);
    const ownerParentVal = toSqlIntOrNull(ownerParentId);
    const dwVal =
      dataWarehouseSelect === "other"
        ? toSqlIntOrNull(customDataWarehouseId)
        : toSqlIntOrNull(dataWarehouseSelect);
    const groupVal =
      datasetGroupSelect === "other"
        ? toSqlIntOrNull(customDatasetGroupId)
        : toSqlIntOrNull(datasetGroupSelect);

    let sql = `-- ====================================================================\n`;
    sql += `-- SCRIPT DE REGISTRO DE DATASET PREDEFINIDO (stoiii_config.predefined_dataset)\n`;
    sql += `-- Generado automáticamente por Preset Report Builder\n`;
    sql += `-- ====================================================================\n\n`;

    sql += `INSERT INTO stoiii_config.predefined_dataset (\n`;
    sql += `    id,\n`;
    sql += `    "version",\n`;
    sql += `    date_created,\n`;
    sql += `    last_updated,\n`;
    sql += `    title,\n`;
    sql += `    dsc,\n`;
    sql += `    detail,\n`;
    sql += `    active,\n`;
    sql += `    deleted,\n`;
    sql += `    level_id,\n`;
    sql += `    owner_id,\n`;
    sql += `    owner_parent_id,\n`;
    sql += `    is_public,\n`;
    sql += `    data_warehouse_id,\n`;
    sql += `    is_dataset_retailbeat,\n`;
    sql += `    dataset_group_id\n`;
    sql += `) VALUES (\n`;
    sql += `    nextval('stoiii_config.seq_predefined_dataset'),\n`;
    sql += `    0,\n`;
    sql += `    now(),\n`;
    sql += `    now(),\n`;
    sql += `    '${cleanTitle}',\n`;
    sql += `    '${cleanDsc}',\n`;
    sql += `    '${escapedDetailJson}'::json,\n`;
    sql += `    ${isActive ? "true" : "false"},\n`;
    sql += `    false,\n`;
    sql += `    ${levelId},\n`;
    sql += `    ${ownerVal},\n`;
    sql += `    ${ownerParentVal},\n`;
    sql += `    ${isPublic ? "true" : "false"},\n`;
    sql += `    ${dwVal},\n`;
    sql += `    ${isDatasetRetailbeat ? "true" : "false"},\n`;
    sql += `    ${groupVal}\n`;
    sql += `);\n`;

    if (includeDatasetI18n) {
      const escapedTitleText = escapeSqlString(datasetTitleText.trim() || "Nuevo Dataset");
      const escapedDscText = escapeSqlString(datasetDscText.trim() || escapedTitleText);
      sql += `\n-- ====================================================================\n`;
      sql += `-- TEXTOS I18N DEL DATASET (title & dsc en stoiii_config.i18n)\n`;
      sql += `-- ====================================================================\n\n`;
      sql += `INSERT INTO stoiii_config.i18n (id, version, date_created, last_updated, code, locale, message) VALUES\n`;
      sql += `    (nextval('stoiii_config.seq_i18n'), 0, now(), now(), '${cleanTitle}', 'es', '${escapedTitleText}'),\n`;
      sql += `    (nextval('stoiii_config.seq_i18n'), 0, now(), now(), '${cleanTitle}', 'en', '${escapedTitleText}'),\n`;
      sql += `    (nextval('stoiii_config.seq_i18n'), 0, now(), now(), '${cleanTitle}', 'pt', '${escapedTitleText}'),\n`;
      sql += `    (nextval('stoiii_config.seq_i18n'), 0, now(), now(), '${cleanDsc}', 'es', '${escapedDscText}'),\n`;
      sql += `    (nextval('stoiii_config.seq_i18n'), 0, now(), now(), '${cleanDsc}', 'en', '${escapedDscText}'),\n`;
      sql += `    (nextval('stoiii_config.seq_i18n'), 0, now(), now(), '${cleanDsc}', 'pt', '${escapedDscText}');\n`;
    }

    return sql;
  }, [
    minifiedJsonStr,
    titleCode,
    dscCode,
    defaultBaseKey,
    ownerId,
    ownerParentId,
    dataWarehouseSelect,
    customDataWarehouseId,
    datasetGroupSelect,
    customDatasetGroupId,
    isActive,
    isPublic,
    isDatasetRetailbeat,
    levelId,
    includeDatasetI18n,
    datasetTitleText,
    datasetDscText,
  ]);

  const handleCopyFormatted = () => {
    navigator.clipboard.writeText(formattedJsonStr);
    setCopiedFormatted(true);
    toast.success("JSON formateado copiado");
    setTimeout(() => setCopiedFormatted(false), 2000);
  };

  const handleCopyMinified = () => {
    navigator.clipboard.writeText(minifiedJsonStr);
    setCopiedMinified(true);
    toast.success("JSON minificado copiado");
    setTimeout(() => setCopiedMinified(false), 2000);
  };

  const handleCopyI18n = () => {
    navigator.clipboard.writeText(finalI18nSql);
    setCopiedI18n(true);
    toast.success("Script SQL i18n copiado");
    setTimeout(() => setCopiedI18n(false), 2000);
  };

  const handleCopyInsert = () => {
    navigator.clipboard.writeText(finalInsertSql);
    setCopiedInsert(true);
    toast.success("Script INSERT predefined_dataset copiado con JSON escapado");
    setTimeout(() => setCopiedInsert(false), 2000);
  };

  const handleDownload = () => {
    const safeName = (store.reportName || "preset_config").trim().replace(/\s+/g, "_");
    let text = formattedJsonStr;
    let type = "application/json";
    let filename = `${safeName}.json`;

    if (tab === "i18n") {
      text = finalI18nSql;
      type = "text/sql";
      filename = `i18n_columns_${safeName}.sql`;
    } else if (tab === "insert") {
      text = finalInsertSql;
      type = "text/sql";
      filename = `insert_predefined_dataset_${safeName}.sql`;
    }

    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Descarga de ${filename} iniciada`);
  };

  const activeContent =
    tab === "json" ? formattedJsonStr : tab === "i18n" ? finalI18nSql : finalInsertSql;

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs z-[200] transition-opacity"
        onClick={onClose}
      />
      <div className="fixed top-0 right-0 h-full w-full max-w-[920px] bg-[#0f111a] shadow-2xl z-[210] flex flex-col border-l border-slate-800 animate-in slide-in-from-right duration-300">
        {/* Header con 3 Pestañas */}
        <div className="flex justify-between items-center px-6 py-3.5 bg-[#1a1d27] border-b border-slate-800 gap-3">
          <div className="flex bg-[#0f111a] rounded-lg p-1 border border-slate-800 flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setTab("json")}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === "json"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              }`}
            >
              <FileCode size={15} /> JSON (Config)
            </button>
            <button
              type="button"
              onClick={() => setTab("i18n")}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === "i18n"
                  ? "bg-sky-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              }`}
            >
              <Languages size={15} /> SQL (i18n Columnas)
            </button>
            <button
              type="button"
              onClick={() => setTab("insert")}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === "insert"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              }`}
            >
              <Database size={15} /> INSERT SQL (predefined_dataset)
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-full hover:bg-slate-800 transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Opciones de terminación con ';' para los queries del JSON (aplica a JSON y detail de INSERT SQL) */}
        {(tab === "json" || tab === "insert") && (
          <div className="px-6 py-2.5 bg-[#121520] border-b border-slate-800/90 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs text-slate-300 shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Cierre SQL (<code className="font-mono text-indigo-400">;</code>):
            </span>
            <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
              <input
                type="checkbox"
                checked={includeSemicolonsPrePost}
                onChange={(e) => setIncludeSemicolonsPrePost(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0"
              />
              <span>
                Terminar <code className="font-mono text-indigo-300">preQuery</code> y{" "}
                <code className="font-mono text-indigo-300">postQuery</code> con{" "}
                <code className="font-mono text-emerald-400">;</code>
              </span>
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors"
              title="Desactívalo si el reporteador envuelve el SQL principal en una subconsulta"
            >
              <input
                type="checkbox"
                checked={includeSemicolonMain}
                onChange={(e) => setIncludeSemicolonMain(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0"
              />
              <span>
                Terminar <code className="font-mono text-indigo-300">sql</code> principal con{" "}
                <code className="font-mono text-emerald-400">;</code>
              </span>
            </label>
          </div>
        )}

        {/* Panel de Configuración de Parámetros para predefined_dataset */}
        {tab === "insert" && (
          <div className="bg-[#141724] border-b border-slate-800 text-slate-200 px-6 py-3 shrink-0 max-h-[52vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                <Sparkles size={14} />
                <span>Parámetros de stoiii_config.predefined_dataset</span>
              </div>
              <button
                type="button"
                onClick={() => setShowInsertConfig(!showInsertConfig)}
                className="text-slate-400 hover:text-slate-200 text-xs flex items-center gap-1 transition-colors"
              >
                <span>{showInsertConfig ? "Ocultar opciones" : "Editar parámetros"}</span>
                {showInsertConfig ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>

            {showInsertConfig && (
              <div className="mt-3 space-y-3 text-xs animate-in fade-in duration-150">
                {/* Claves i18n title y dsc */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Clave Título (<code className="text-emerald-400 font-mono">title</code>)
                    </label>
                    <input
                      type="text"
                      value={titleCode}
                      onChange={(e) => setTitleCode(e.target.value)}
                      placeholder="adhoc.dataset.field.pop.title"
                      className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-emerald-300 px-2.5 py-1.5 text-xs font-mono outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Clave Descripción (<code className="text-emerald-400 font-mono">dsc</code>)
                    </label>
                    <input
                      type="text"
                      value={dscCode}
                      onChange={(e) => setDscCode(e.target.value)}
                      placeholder="adhoc.dataset.field.pop.dsc"
                      className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-emerald-300 px-2.5 py-1.5 text-xs font-mono outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Nivel, Proyecto (owner_id) y Subdistribuidor (owner_parent_id) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Nivel (<code className="text-emerald-400 font-mono">level_id</code>)
                    </label>
                    <select
                      value={levelId}
                      onChange={(e) => setLevelId(Number(e.target.value))}
                      className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                    >
                      {PREDEFINED_DATASET_LEVELS.map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          {lvl.label} ({lvl.id})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Project ID (<code className="text-emerald-400 font-mono">owner_id</code>)
                    </label>
                    <input
                      type="number"
                      value={ownerId}
                      onChange={(e) => setOwnerId(e.target.value)}
                      placeholder="Ej: 3216 (vacío = null)"
                      className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs font-mono outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Subdistributor ID (<code className="text-emerald-400 font-mono">owner_parent_id</code>)
                    </label>
                    <input
                      type="number"
                      value={ownerParentId}
                      onChange={(e) => setOwnerParentId(e.target.value)}
                      placeholder="Ej: 1760 (vacío = null)"
                      className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs font-mono outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Data Warehouse y Dataset Group */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Data Warehouse (<code className="text-emerald-400 font-mono">data_warehouse_id</code>)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={dataWarehouseSelect}
                        onChange={(e) => setDataWarehouseSelect(e.target.value)}
                        className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                      >
                        {PREDEFINED_DATA_WAREHOUSES.map((dw) => (
                          <option key={dw.id} value={String(dw.id)}>
                            {dw.label} ({dw.id})
                          </option>
                        ))}
                        <option value="other">Otro (personalizado)...</option>
                      </select>
                      {dataWarehouseSelect === "other" && (
                        <input
                          type="number"
                          value={customDataWarehouseId}
                          onChange={(e) => setCustomDataWarehouseId(e.target.value)}
                          placeholder="ID"
                          className="w-24 bg-[#0a0a0f] border border-emerald-600/70 rounded-md text-emerald-300 px-2.5 py-1.5 text-xs font-mono outline-none focus:border-emerald-400 shrink-0"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Grupo de Dataset (<code className="text-emerald-400 font-mono">dataset_group_id</code>)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={datasetGroupSelect}
                        onChange={(e) => setDatasetGroupSelect(e.target.value)}
                        className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                      >
                        {PREDEFINED_DATASET_GROUPS.map((grp) => (
                          <option key={grp.id} value={String(grp.id)}>
                            {grp.label} ({grp.id}) — {grp.i18n}
                          </option>
                        ))}
                        <option value="other">Otro (personalizado)...</option>
                      </select>
                      {datasetGroupSelect === "other" && (
                        <input
                          type="number"
                          value={customDatasetGroupId}
                          onChange={(e) => setCustomDatasetGroupId(e.target.value)}
                          placeholder="ID"
                          className="w-24 bg-[#0a0a0f] border border-emerald-600/70 rounded-md text-emerald-300 px-2.5 py-1.5 text-xs font-mono outline-none focus:border-emerald-400 shrink-0"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Flags Booleanos */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Activo (<code className="text-emerald-400 font-mono">active</code>)
                    </label>
                    <select
                      value={isActive ? "true" : "false"}
                      onChange={(e) => setIsActive(e.target.value === "true")}
                      className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                    >
                      <option value="true">true (Activo)</option>
                      <option value="false">false (Inactivo)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Público (<code className="text-emerald-400 font-mono">is_public</code>)
                    </label>
                    <select
                      value={isPublic ? "true" : "false"}
                      onChange={(e) => setIsPublic(e.target.value === "true")}
                      className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                    >
                      <option value="true">true (Público)</option>
                      <option value="false">false (Privado)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">
                      Retailbeat (<code className="text-emerald-400 font-mono">is_dataset_retailbeat</code>)
                    </label>
                    <select
                      value={isDatasetRetailbeat ? "true" : "false"}
                      onChange={(e) => setIsDatasetRetailbeat(e.target.value === "true")}
                      className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                    >
                      <option value="false">false</option>
                      <option value="true">true</option>
                    </select>
                  </div>
                </div>

                {/* Switch opcional i18n para title & dsc */}
                <div className="pt-2 border-t border-slate-800/80 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                    <input
                      type="checkbox"
                      checked={includeDatasetI18n}
                      onChange={(e) => setIncludeDatasetI18n(e.target.checked)}
                      className="rounded border-slate-700 text-emerald-600 focus:ring-0"
                    />
                    <span>
                      Incluir también los <code className="text-emerald-400 font-mono">INSERT INTO stoiii_config.i18n</code> para <code className="font-mono text-slate-300">title</code> y <code className="font-mono text-slate-300">dsc</code> (es / en / pt)
                    </span>
                  </label>

                  {includeDatasetI18n && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-slate-400 mb-1 text-[11px]">Texto visible para Título</label>
                        <input
                          type="text"
                          value={datasetTitleText}
                          onChange={(e) => setDatasetTitleText(e.target.value)}
                          placeholder="Ej: Reporte Material POP"
                          className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1 text-[11px]">Texto visible para Descripción</label>
                        <input
                          type="text"
                          value={datasetDscText}
                          onChange={(e) => setDatasetDscText(e.target.value)}
                          placeholder="Ej: Detalle de capturas de material POP"
                          className="w-full bg-[#0a0a0f] border border-slate-700 rounded-md text-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Nota informativa de escape PostgreSQL */}
                <div className="flex items-start gap-2 bg-emerald-950/30 border border-emerald-900/50 rounded-md px-3 py-2 text-[11px] text-emerald-300/90">
                  <Info size={14} className="shrink-0 mt-0.5 text-emerald-400" />
                  <span>
                    La columna <code className="font-mono font-semibold">detail</code> inyecta el JSON minificado escapando automáticamente las comillas simples (<code className="font-mono">&apos;</code> ➔ <code className="font-mono">&apos;&apos;</code>) para ejecutarse directo en PostgreSQL con <code className="font-mono">::json</code>.
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Área de Visualización del Código */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#0a0a0f]">
          <pre
            className={`font-mono text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-all ${
              tab === "json"
                ? "text-indigo-300"
                : tab === "i18n"
                ? "text-sky-300"
                : "text-emerald-300"
            }`}
          >
            <code>{activeContent}</code>
          </pre>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#1a1d27] border-t border-slate-800 flex justify-between items-center">
          <button
            type="button"
            onClick={handleDownload}
            className="text-slate-400 hover:text-white px-4 py-2 text-sm transition-colors flex items-center gap-2 border border-slate-700 rounded hover:bg-slate-800"
          >
            <Download size={16} /> Descargar {tab === "json" ? ".json" : ".sql"}
          </button>

          {tab === "json" && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCopyMinified}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded text-sm font-medium transition-colors flex items-center gap-2 shadow-sm border border-slate-700"
              >
                {copiedMinified ? (
                  <>
                    <Check size={16} className="text-emerald-400" /> Copiado
                  </>
                ) : (
                  <>
                    <FileCode size={16} /> Minificado
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleCopyFormatted}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded text-sm font-medium transition-colors flex items-center gap-2 shadow-sm"
              >
                {copiedFormatted ? (
                  <>
                    <Check size={16} /> Copiado
                  </>
                ) : (
                  <>
                    <Copy size={16} /> Formateado
                  </>
                )}
              </button>
            </div>
          )}

          {tab === "i18n" && (
            <button
              type="button"
              onClick={handleCopyI18n}
              className="bg-sky-600 hover:bg-sky-700 text-white px-6 py-2 rounded text-sm font-medium transition-colors flex items-center gap-2 shadow-sm"
            >
              {copiedI18n ? (
                <>
                  <Check size={16} /> Copiado
                </>
              ) : (
                <>
                  <Copy size={16} /> Copiar SQL i18n
                </>
              )}
            </button>
          )}

          {tab === "insert" && (
            <button
              type="button"
              onClick={handleCopyInsert}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded text-sm font-medium transition-colors flex items-center gap-2 shadow-sm"
            >
              {copiedInsert ? (
                <>
                  <Check size={16} /> Copiado
                </>
              ) : (
                <>
                  <Copy size={16} /> Copiar INSERT SQL
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
