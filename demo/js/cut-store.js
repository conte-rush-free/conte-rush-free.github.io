function createCutId(serial) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cut-${serial}`;
}

const CUT_FACT_FIELDS = [
  "documentOrder",
  "pageNumber",
  "rowIndex",
  "reviewState",
  "numberOrigin",
  "recognizedNumber",
  "numberConflict",
  "startKey",
  "insertBeforeCutId",
];

function copyCutFacts(cut) {
  const facts = {};
  for (const key of CUT_FACT_FIELDS) {
    if (cut?.[key] !== undefined) facts[key] = cut[key];
  }
  return facts;
}

function cloneCut(cut) {
  return {
    id: cut.id,
    cutNumber: cut.cutNumber,
    durationFrames: cut.durationFrames,
    panelIds: [...cut.panelIds],
    ...copyCutFacts(cut),
  };
}

export function createCutStore() {
  const cuts = [];
  let nextSerial = 1;

  function add({ cutNumber, durationFrames, panelIds, ...facts }) {
    const cut = {
      id: createCutId(nextSerial),
      cutNumber,
      durationFrames,
      panelIds: [...panelIds],
      ...copyCutFacts(facts),
    };
    nextSerial += 1;
    cuts.push(cut);
    return cloneCut(cut);
  }

  function restore(cut) {
    if (!cut?.id) {
      return null;
    }
    if (cuts.some((item) => item.id === cut.id)) {
      return cloneCut(cuts.find((item) => item.id === cut.id));
    }
    const copy = cloneCut(cut);
    cuts.push(copy);
    return cloneCut(copy);
  }

  function update(id, patch) {
    const cut = cuts.find((item) => item.id === id);
    if (!cut) {
      return null;
    }
    if (patch.cutNumber !== undefined) {
      cut.cutNumber = patch.cutNumber;
    }
    if (patch.durationFrames !== undefined) {
      cut.durationFrames = patch.durationFrames;
    }
    if (patch.panelIds !== undefined) {
      cut.panelIds = [...patch.panelIds];
    }
    if (patch.numberOrigin !== undefined) {
      cut.numberOrigin = patch.numberOrigin;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "insertBeforeCutId")) {
      cut.insertBeforeCutId = patch.insertBeforeCutId || null;
    }
    return cloneCut(cut);
  }

  function remove(id) {
    const index = cuts.findIndex((item) => item.id === id);
    if (index === -1) {
      return false;
    }
    cuts.splice(index, 1);
    return true;
  }

  /**
   * Apply cut-number updates, and optionally remove one cut, as one change.
   * A duplicate or a missing id leaves every number and every cut in place.
   * panelIds, duration, and other facts are not rewritten.
   */
  function applyNumberPlan({ updates = [], removeId = null } = {}) {
    const removing = removeId ? new Set([removeId]) : new Set();
    if (removeId && !cuts.some((cut) => cut.id === removeId)) {
      return { ok: false, reason: "missing" };
    }
    const byId = new Map();
    for (const row of updates) {
      if (!row?.id || removing.has(row.id)) continue;
      byId.set(row.id, String(row.cutNumber));
    }
    const survivors = cuts.filter((cut) => !removing.has(cut.id));
    for (const id of byId.keys()) {
      if (!survivors.some((cut) => cut.id === id)) {
        return { ok: false, reason: "missing" };
      }
    }
    const numbers = survivors.map((cut) => (byId.has(cut.id) ? byId.get(cut.id) : cut.cutNumber));
    if (new Set(numbers).size !== numbers.length) {
      return { ok: false, reason: "duplicate" };
    }
    for (const cut of cuts) {
      if (byId.has(cut.id)) cut.cutNumber = byId.get(cut.id);
    }
    if (removeId) {
      const index = cuts.findIndex((cut) => cut.id === removeId);
      if (index >= 0) cuts.splice(index, 1);
    }
    return { ok: true };
  }

  function clear() {
    cuts.length = 0;
  }

  function listAll() {
    return cuts.map(cloneCut);
  }

  function getById(id) {
    const cut = cuts.find((item) => item.id === id);
    return cut ? cloneCut(cut) : null;
  }

  function hasCutNumber(cutNumber, exceptId = null) {
    return cuts.some(
      (cut) => cut.cutNumber === cutNumber && cut.id !== exceptId,
    );
  }

  function findCutIdByPanelId(panelId) {
    const cut = cuts.find((item) => item.panelIds.includes(panelId));
    return cut ? cut.id : null;
  }

  function removePanelFromAll(panelId) {
    for (const cut of cuts) {
      cut.panelIds = cut.panelIds.filter((id) => id !== panelId);
    }
  }

  function appendPanel(cutId, panelId) {
    const cut = cuts.find((item) => item.id === cutId);
    if (!cut) {
      return false;
    }
    if (cut.panelIds.includes(panelId)) {
      return true;
    }
    cut.panelIds.push(panelId);
    return true;
  }

  function removePanel(cutId, panelId) {
    const cut = cuts.find((item) => item.id === cutId);
    if (!cut) {
      return false;
    }
    cut.panelIds = cut.panelIds.filter((id) => id !== panelId);
    return true;
  }

  return {
    add,
    restore,
    update,
    remove,
    applyNumberPlan,
    clear,
    listAll,
    getById,
    hasCutNumber,
    findCutIdByPanelId,
    removePanelFromAll,
    appendPanel,
    removePanel,
  };
}
