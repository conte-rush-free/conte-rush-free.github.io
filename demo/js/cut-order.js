const CUT_NUMBER_CHUNK = /(\d+|\D+)/g;

function cutNumberChunks(value) {
  return String(value ?? "").trim().match(CUT_NUMBER_CHUNK) ?? [];
}

export function compareCutNumbers(left, right) {
  const aParts = cutNumberChunks(left);
  const bParts = cutNumberChunks(right);
  const count = Math.max(aParts.length, bParts.length);
  for (let index = 0; index < count; index += 1) {
    const aPart = aParts[index] ?? "";
    const bPart = bParts[index] ?? "";
    if (aPart === bPart) {
      continue;
    }
    const aDigits = /^\d+$/.test(aPart);
    const bDigits = /^\d+$/.test(bPart);
    if (aDigits && bDigits) {
      const aValue = BigInt(aPart);
      const bValue = BigInt(bPart);
      if (aValue < bValue) return -1;
      if (aValue > bValue) return 1;
      continue;
    }
    if (aDigits !== bDigits) {
      return aDigits ? -1 : 1;
    }
    const folded = aPart.toLowerCase().localeCompare(bPart.toLowerCase(), "en");
    if (folded !== 0) {
      return folded;
    }
    const exact = aPart.localeCompare(bPart, "en");
    if (exact !== 0) {
      return exact;
    }
  }
  return 0;
}

export function orderCutsBySavedDocumentOrder(cuts) {
  const list = [...(cuts ?? [])];
  const hasDocumentOrder = list.length > 0 && list.every((cut) => Number.isInteger(cut?.documentOrder));
  if (!hasDocumentOrder) return orderCutsForPlayback(list);
  return list.sort((left, right) => {
    const delta = left.documentOrder - right.documentOrder;
    if (delta !== 0) return delta;
    return String(left?.id ?? "").localeCompare(String(right?.id ?? ""));
  });
}

export function orderCutsForPlayback(cuts) {
  return [...(cuts ?? [])].sort((left, right) => {
    const byNumber = compareCutNumbers(left?.cutNumber, right?.cutNumber);
    if (byNumber !== 0) {
      return byNumber;
    }
    return String(left?.id ?? "").localeCompare(String(right?.id ?? ""));
  });
}

export function hasPdfCutStart(cut) {
  return Number.isInteger(cut?.pageNumber)
    && cut.pageNumber >= 1
    && Number.isInteger(cut?.rowIndex)
    && cut.rowIndex >= 1;
}

function comparePdfCutStart(left, right) {
  if (left.pageNumber !== right.pageNumber) return left.pageNumber - right.pageNumber;
  if (left.rowIndex !== right.rowIndex) return left.rowIndex - right.rowIndex;
  const leftOrder = Number.isInteger(left.documentOrder) ? left.documentOrder : Number.MAX_SAFE_INTEGER;
  const rightOrder = Number.isInteger(right.documentOrder) ? right.documentOrder : Number.MAX_SAFE_INTEGER;
  if (leftOrder !== rightOrder) return leftOrder - rightOrder;
  return String(left.id ?? "").localeCompare(String(right.id ?? ""));
}

/**
 * PDF order follows the cut range start (pageNumber + rowIndex).
 * A cut without that start stays immediately before insertBeforeCutId.
 * Panel ids are not read.
 */
export function orderCutsByPdfStart(cuts) {
  const input = [...(cuts ?? [])];
  const result = input.filter(hasPdfCutStart).sort(comparePdfCutStart);
  const placed = new Set(result.map((cut) => cut.id));
  const pending = input.filter((cut) => !hasPdfCutStart(cut));
  let guard = pending.length + 1;
  while (pending.length > 0 && guard > 0) {
    guard -= 1;
    let progressed = false;
    for (let index = 0; index < pending.length;) {
      const cut = pending[index];
      const beforeId = cut.insertBeforeCutId;
      if (beforeId && placed.has(beforeId)) {
        const at = result.findIndex((item) => item.id === beforeId);
        result.splice(at, 0, cut);
        placed.add(cut.id);
        pending.splice(index, 1);
        progressed = true;
        continue;
      }
      index += 1;
    }
    if (!progressed) break;
  }
  for (const cut of pending) {
    const inputIndex = input.findIndex((item) => item.id === cut.id);
    let hostId = null;
    for (let index = inputIndex + 1; index < input.length; index += 1) {
      if (placed.has(input[index].id)) {
        hostId = input[index].id;
        break;
      }
    }
    if (hostId) {
      result.splice(result.findIndex((item) => item.id === hostId), 0, cut);
    } else {
      result.push(cut);
    }
    placed.add(cut.id);
  }
  return result;
}

export function orderCutsForDisplay(cuts, mode) {
  return mode === "pdf" ? orderCutsByPdfStart(cuts) : orderCutsForPlayback(cuts);
}
