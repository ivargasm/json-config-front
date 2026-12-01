import { AVAILABLE_VARIABLES } from "./presetConstants";

export interface DetectedVariable {
  var: string;
  defaultAlias: string;
  dsc: string;
}

export interface ParsedPresetMetadata {
  reportName?: string;
  projectName?: string;
  configType?: "adhoc" | "preset";
  jsonType?: "normal" | "groupBy";
}

export interface ParsedPresetSqlResult {
  mode: "markers" | "auto";
  mainSql: string;
  preQueriesList: string[];
  postQueriesList: string[];
  preQueries: string;
  postQueries: string;
  metadata: ParsedPresetMetadata;
  detectedVariables: DetectedVariable[];
  warnings: string[];
}

export const PRESET_SQL_TEMPLATE = `-- ============================================================================
-- PLANTILLA DE IMPORTACIÓN SQL - PRESET REPORT BUILDER
-- ============================================================================
-- Usa los marcadores de sección (-- @pre_query, -- @main_query, -- @post_query)
-- para separar tus consultas. Este archivo sigue siendo 100% ejecutable en
-- DBeaver, pgAdmin o DataGrip.
--
-- Metadatos opcionales (borra o edita las líneas que necesites):
-- @report_name: mi_reporte
-- @project_name: mi_proyecto
-- @config_type: adhoc
-- @json_type: normal
-- ============================================================================

-- @pre_query
DROP TABLE IF EXISTS tmp_base_visitas;
CREATE TEMP TABLE tmp_base_visitas AS
SELECT
    v.id AS visit_id,
    v.d_place_id,
    v.working_date_id
FROM project&project_id&.f_visit v
WHERE v.is_deleted = false
  AND v.is_reported = true
  AND v.visit_status_id = 4;

-- @main_query
SELECT
    tbv.working_date_id,
    tbv.visit_id,
    dp.place_id,
    dp.place_dsc
FROM tmp_base_visitas tbv
JOIN subdistributor&subdistributor_id&.d_place dp
  ON dp.id = tbv.d_place_id
WHERE 1=1
&placeIds&
&chainIds&;

-- @post_query
DROP TABLE IF EXISTS tmp_base_visitas;
`;

/**
 * Elimina comentarios de línea (-- ...) respetando literales entre comillas simples ('...'),
 * identificadores entre comillas dobles ("...") y bloques de comentarios (/* ... *\/).
 */
export function stripSqlLineComments(sql: string): string {
  let out = "";
  let i = 0;
  const len = sql.length;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBlockComment = false;

  while (i < len) {
    const ch = sql[i];
    const next = i + 1 < len ? sql[i + 1] : "";

    if (inBlockComment) {
      out += ch;
      if (ch === "*" && next === "/") {
        out += "/";
        i += 2;
        inBlockComment = false;
        continue;
      }
      i++;
      continue;
    }

    if (inSingleQuote) {
      out += ch;
      if (ch === "'" && next === "'") {
        out += "'";
        i += 2;
        continue;
      }
      if (ch === "'") {
        inSingleQuote = false;
      }
      i++;
      continue;
    }

    if (inDoubleQuote) {
      out += ch;
      if (ch === '"' && next === '"') {
        out += '"';
        i += 2;
        continue;
      }
      if (ch === '"') {
        inDoubleQuote = false;
      }
      i++;
      continue;
    }

    // Inicio de bloque de comentario /* ... */
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      out += "/*";
      i += 2;
      continue;
    }

    // Inicio de comentario de línea -- ...
    if (ch === "-" && next === "-") {
      // Saltar hasta el salto de línea (conservando el \n para no pegar tokens)
      i += 2;
      while (i < len && sql[i] !== "\n") {
        i++;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
    } else if (ch === '"') {
      inDoubleQuote = true;
    }

    out += ch;
    i++;
  }

  return out
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Compacta una sentencia SQL a una sola línea de forma segura:
 * elimina comentarios de línea (--) fuera de strings antes de colapsar saltos de línea.
 */
export function compactSqlToSingleLine(sql: string): string {
  if (!sql) return "";
  return stripSqlLineComments(sql)
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Garantiza que una sentencia SQL termine (o no) con exactamente un ';', sin duplicarlo nunca.
 */
export function ensureTrailingSemicolon(sql: string, includeSemicolon: boolean = true): string {
  const cleaned = sql.trim().replace(/;+\s*$/, "").trim();
  if (!cleaned) return "";
  return includeSemicolon ? `${cleaned};` : cleaned;
}

/**
 * Divide un script SQL en sentencias individuales separadas por ';',
 * respetando comillas simples, dobles, bloques $$...$$ y comentarios.
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let i = 0;
  const len = sql.length;

  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;
  let dollarTag: string | null = null;

  while (i < len) {
    const ch = sql[i];
    const next = i + 1 < len ? sql[i + 1] : "";

    if (inLineComment) {
      current += ch;
      if (ch === "\n") {
        inLineComment = false;
      }
      i++;
      continue;
    }

    if (inBlockComment) {
      current += ch;
      if (ch === "*" && next === "/") {
        current += "/";
        i += 2;
        inBlockComment = false;
        continue;
      }
      i++;
      continue;
    }

    if (dollarTag !== null) {
      if (sql.startsWith(dollarTag, i)) {
        current += dollarTag;
        i += dollarTag.length;
        dollarTag = null;
        continue;
      }
      current += ch;
      i++;
      continue;
    }

    if (inSingleQuote) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += "'";
        i += 2;
        continue;
      }
      if (ch === "'") {
        inSingleQuote = false;
      }
      i++;
      continue;
    }

    if (inDoubleQuote) {
      current += ch;
      if (ch === '"' && next === '"') {
        current += '"';
        i += 2;
        continue;
      }
      if (ch === '"') {
        inDoubleQuote = false;
      }
      i++;
      continue;
    }

    // Detectar inicio de comentario de línea
    if (ch === "-" && next === "-") {
      inLineComment = true;
      current += "--";
      i += 2;
      continue;
    }

    // Detectar inicio de comentario de bloque
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      current += "/*";
      i += 2;
      continue;
    }

    // Detectar inicio de dollar-quote PostgreSQL ($tag$ o $$)
    if (ch === "$") {
      const rest = sql.slice(i);
      const tagMatch = rest.match(/^(\$[a-zA-Z_][a-zA-Z0-9_]*\$|\$\$)/);
      if (tagMatch) {
        dollarTag = tagMatch[1];
        current += dollarTag;
        i += dollarTag.length;
        continue;
      }
    }

    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      inDoubleQuote = true;
      current += ch;
      i++;
      continue;
    }

    if (ch === ";") {
      const trimmed = current.trim();
      if (trimmed) {
        statements.push(trimmed);
      }
      current = "";
      i++;
      continue;
    }

    current += ch;
    i++;
  }

  const tail = current.trim();
  if (tail) {
    statements.push(tail);
  }

  // Filtrar fragmentos que solo contengan comentarios o espacios
  return statements.filter((stmt) => stripSqlLineComments(stmt).replace(/\/\*[\s\S]*?\*\//g, "").trim().length > 0);
}

/**
 * Detecta variables conocidas de Storecheck ($placeIds, &placeIds&, etc.) dentro del SQL.
 */
export function detectVariablesInSql(sql: string): DetectedVariable[] {
  if (!sql) return [];
  const found: DetectedVariable[] = [];

  for (const v of AVAILABLE_VARIABLES) {
    const escaped = v.var.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?:\\$${escaped}\\b|&${escaped}&)`, "i");
    if (pattern.test(sql)) {
      found.push({
        var: v.var,
        defaultAlias: v.defaultAlias,
        dsc: v.dsc,
      });
    }
  }

  return found;
}

type SectionKey = "pre" | "main" | "post";

const SECTION_MARKER_PATTERNS: Array<{ section: SectionKey; regex: RegExp }> = [
  {
    section: "pre",
    regex: /^--\s*(?:@\s*)?pre[\s_-]*quer(?:y|ies)\b.*$/i,
  },
  {
    section: "main",
    regex: /^--\s*(?:@\s*(?:main(?:[\s_-]*query)?|query)|(?:main[\s_-]*query|query[\s_-]*principal|consulta[\s_-]*principal))\b.*$/i,
  },
  {
    section: "post",
    regex: /^--\s*(?:@\s*)?post[\s_-]*quer(?:y|ies)\b.*$/i,
  },
];

function matchSectionMarker(line: string): SectionKey | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("--")) return null;
  for (const item of SECTION_MARKER_PATTERNS) {
    if (item.regex.test(trimmed)) {
      return item.section;
    }
  }
  return null;
}

function parseMetadataLine(line: string, metadata: ParsedPresetMetadata): boolean {
  const trimmed = line.trim();
  const match = trimmed.match(/^--\s*@(report_name|project_name|config_type|json_type)\s*:\s*(.+)$/i);
  if (!match) return false;

  const key = match[1].toLowerCase();
  const rawValue = match[2].trim();
  if (!rawValue) return true;

  if (key === "report_name") {
    metadata.reportName = rawValue;
  } else if (key === "project_name") {
    metadata.projectName = rawValue;
  } else if (key === "config_type") {
    const lower = rawValue.toLowerCase();
    if (lower === "adhoc" || lower === "preset") {
      metadata.configType = lower;
    }
  } else if (key === "json_type") {
    const lower = rawValue.toLowerCase();
    if (lower === "normal") {
      metadata.jsonType = "normal";
    } else if (lower === "groupby") {
      metadata.jsonType = "groupBy";
    }
  }
  return true;
}

function cleanTrailingSemicolon(stmt: string): string {
  return stmt.trim().replace(/;+\s*$/, "").trim();
}

function startsWithSelectOrWith(stmt: string): boolean {
  const withoutComments = stripSqlLineComments(stmt)
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .trim();
  return /^(?:with|select)\b/i.test(withoutComments);
}

/**
 * Parsea un archivo .sql de Preset Report soportando:
 * 1) Secciones explícitas con marcadores (-- @pre_query, -- @main_query, -- @post_query)
 * 2) Detección automática inteligente si el archivo no contiene marcadores.
 */
export function parsePresetSqlFile(
  rawContent: string,
  options: { stripComments?: boolean } = {}
): ParsedPresetSqlResult {
  const stripComments = options.stripComments ?? true;
  const warnings: string[] = [];
  const metadata: ParsedPresetMetadata = {};

  const normalizedContent = rawContent.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = normalizedContent.split("\n");

  const sectionBuffers: Record<SectionKey, string[]> = {
    pre: [],
    main: [],
    post: [],
  };

  let activeSection: SectionKey | null = null;
  let hasAnyMarker = false;
  const nonMetadataLines: string[] = [];

  for (const line of lines) {
    if (parseMetadataLine(line, metadata)) {
      continue;
    }

    const marker = matchSectionMarker(line);
    if (marker) {
      hasAnyMarker = true;
      activeSection = marker;
      continue;
    }

    nonMetadataLines.push(line);
    if (activeSection) {
      sectionBuffers[activeSection].push(line);
    }
  }

  let preQueriesList: string[] = [];
  let postQueriesList: string[] = [];
  let mainSql = "";
  let mode: "markers" | "auto" = "markers";

  if (hasAnyMarker) {
    mode = "markers";
    const rawPre = sectionBuffers.pre.join("\n").trim();
    const rawMain = sectionBuffers.main.join("\n").trim();
    const rawPost = sectionBuffers.post.join("\n").trim();

    preQueriesList = rawPre ? splitSqlStatements(rawPre) : [];
    postQueriesList = rawPost ? splitSqlStatements(rawPost) : [];

    if (rawMain) {
      const mainStmts = splitSqlStatements(rawMain);
      if (mainStmts.length > 1) {
        warnings.push(
          `La sección -- @main_query contiene ${mainStmts.length} sentencias separadas por ';'. Se tomó el bloque completo; revisa si alguna debería moverse a -- @pre_query o -- @post_query.`
        );
      }
      mainSql = cleanTrailingSemicolon(rawMain);
    } else {
      warnings.push(
        "Se encontraron marcadores en el archivo, pero la sección -- @main_query está vacía o no se incluyó."
      );
    }
  } else {
    mode = "auto";
    const bodyWithoutMeta = nonMetadataLines.join("\n").trim();
    const allStatements = splitSqlStatements(bodyWithoutMeta);

    if (allStatements.length === 0) {
      warnings.push("No se encontraron sentencias SQL ejecutables en el archivo.");
    } else if (allStatements.length === 1) {
      mainSql = cleanTrailingSemicolon(allStatements[0]);
    } else {
      // Buscar el último SELECT o WITH ... SELECT como consulta principal
      let mainIdx = -1;
      for (let i = allStatements.length - 1; i >= 0; i--) {
        if (startsWithSelectOrWith(allStatements[i])) {
          mainIdx = i;
          break;
        }
      }

      if (mainIdx !== -1) {
        preQueriesList = allStatements.slice(0, mainIdx);
        mainSql = cleanTrailingSemicolon(allStatements[mainIdx]);
        postQueriesList = allStatements.slice(mainIdx + 1);
      } else {
        mainSql = cleanTrailingSemicolon(allStatements.join(";\n"));
        warnings.push(
          "No se identificó un SELECT principal automáticamente. Se cargó el contenido en la Consulta Principal."
        );
      }
    }
  }

  const processSql = (q: string) => {
    const cleaned = stripComments ? stripSqlLineComments(q) : q.trim();
    return cleanTrailingSemicolon(cleaned);
  };

  const finalPreList = preQueriesList.map(processSql).filter(Boolean);
  const finalPostList = postQueriesList.map(processSql).filter(Boolean);
  const finalMainSql = mainSql ? processSql(mainSql) : "";

  const allCombinedSql = [finalMainSql, ...finalPreList, ...finalPostList].join("\n");
  const detectedVariables = detectVariablesInSql(allCombinedSql);

  return {
    mode,
    mainSql: finalMainSql,
    preQueriesList: finalPreList,
    postQueriesList: finalPostList,
    preQueries: finalPreList.map((q) => `${q};`).join("\n"),
    postQueries: finalPostList.map((q) => `${q};`).join("\n"),
    metadata,
    detectedVariables,
    warnings,
  };
}
