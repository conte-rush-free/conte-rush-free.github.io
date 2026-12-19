let writeFault = null;
let readFault = null;

function materializeFault(fault) {
  if (!fault) {
    return null;
  }
  if (typeof fault === "function") {
    return fault();
  }
  if (fault instanceof Error) {
    return fault;
  }
  const error = new Error(String(fault.message || fault || "persist fault"));
  if (fault.name) {
    error.name = fault.name;
  }
  if (Number.isFinite(fault.code)) {
    error.code = fault.code;
  }
  return error;
}

export function setPersistWriteFault(fault) {
  writeFault = fault ?? null;
}

export function setPersistReadFault(fault) {
  readFault = fault ?? null;
}

export function clearPersistFaults() {
  writeFault = null;
  readFault = null;
}

export function throwIfPersistWriteFault() {
  const error = materializeFault(writeFault);
  if (error) {
    throw error;
  }
}

export function throwIfPersistReadFault() {
  const error = materializeFault(readFault);
  if (error) {
    throw error;
  }
}

export function createQuotaPersistError(message = "The quota has been exceeded.") {
  const error = new Error(message);
  error.name = "QuotaExceededError";
  error.code = 22;
  return error;
}
