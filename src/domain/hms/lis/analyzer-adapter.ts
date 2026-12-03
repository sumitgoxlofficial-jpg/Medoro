export type ParsedAnalyzerObservation = {
  parameterCode: string;
  parameterName: string;
  valueNumeric: number | null;
  valueText: string;
  unit: string;
};

export type ParsedAnalyzerPayload = {
  protocol: "hl7_oru" | "astm_e1394";
  accessionOrBarcode: string;
  analyzerName: string;
  observations: ParsedAnalyzerObservation[];
};

/**
 * Parses HL7 v2 ORU^R01 messages (MSH/OBR/OBX segments) or ASTM E1394 records (H/P/O/R lines)
 * into structured draft observations for technician/pathologist review.
 */
export function parseAnalyzerMessage(rawMessage: string): ParsedAnalyzerPayload {
  const lines = rawMessage
    .split(/\r?\n|\r/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) throw new Error("Empty analyzer message.");

  if (lines[0].startsWith("MSH|")) {
    let analyzerName = "HL7 Analyzer";
    let accessionOrBarcode = "";
    const observations: ParsedAnalyzerObservation[] = [];

    for (const line of lines) {
      const f = line.split("|");
      if (f[0] === "MSH") {
        analyzerName = f[2] || f[3] || analyzerName;
      } else if (f[0] === "OBR") {
        accessionOrBarcode = (f[3] || f[2] || "").split("^")[0].trim();
      } else if (f[0] === "OBX") {
        const idParts = (f[3] || "").split("^");
        const parameterCode = (idParts[0] || "").trim().toUpperCase();
        const parameterName = (idParts[1] || parameterCode).trim();
        const rawVal = (f[5] || "").trim();
        const num = rawVal !== "" && !Number.isNaN(Number(rawVal)) ? Number(rawVal) : null;
        const unit = (f[6] || "").split("^")[0].trim();
        if (parameterCode) {
          observations.push({ parameterCode, parameterName, valueNumeric: num, valueText: rawVal, unit });
        }
      }
    }

    if (!accessionOrBarcode || observations.length === 0) {
      throw new Error("HL7 ORU message must contain OBR accession/barcode and at least one OBX segment.");
    }
    return { protocol: "hl7_oru", accessionOrBarcode, analyzerName, observations };
  }

  if (lines[0].startsWith("H|")) {
    let analyzerName = "ASTM Analyzer";
    let accessionOrBarcode = "";
    const observations: ParsedAnalyzerObservation[] = [];

    for (const line of lines) {
      const f = line.split("|");
      if (f[0] === "H") {
        analyzerName = (f[4] || analyzerName).split("^")[0].trim();
      } else if (f[0] === "O") {
        accessionOrBarcode = (f[2] || "").split("^")[0].trim();
      } else if (f[0] === "R") {
        const idParts = (f[2] || "").split("^");
        const parameterCode = (idParts[3] || idParts[0] || "").trim().toUpperCase();
        const rawVal = (f[3] || "").trim();
        const num = rawVal !== "" && !Number.isNaN(Number(rawVal)) ? Number(rawVal) : null;
        const unit = (f[4] || "").trim();
        if (parameterCode) {
          observations.push({ parameterCode, parameterName: parameterCode, valueNumeric: num, valueText: rawVal, unit });
        }
      }
    }

    if (!accessionOrBarcode || observations.length === 0) {
      throw new Error("ASTM message must contain Order (O) specimen ID and at least one Result (R) line.");
    }
    return { protocol: "astm_e1394", accessionOrBarcode, analyzerName, observations };
  }

  throw new Error("Unsupported analyzer payload format. Expected HL7 v2 (MSH|) or ASTM E1394 (H|).");
}
