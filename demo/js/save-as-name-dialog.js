/**
 * In-app project name dialog for Save As.
 *
 * Web and Local use the same overlay. Never uses a native browser dialog
 * or a Tauri dialog plugin. Production copy/switch stays in copyProject.
 *
 * Naming contract (unchanged from copyProject):
 * trim the entered string; empty after trim is rejected with
 * 「名前を入力してください。」 and does not create a project.
 */

export const SAVE_AS_NAME_ROOT_ID = "save-as-name";
export const SAVE_AS_NAME_TITLE = "名前を付けて保存";
export const SAVE_AS_NAME_EMPTY_MESSAGE = "名前を入力してください。";
export const SAVE_AS_NAME_INPUT_ROLE = "save-as-name-input";
export const SAVE_AS_NAME_CANCEL_ROLE = "save-as-name-cancel";
export const SAVE_AS_NAME_ACCEPT_ROLE = "save-as-name-accept";
export const SAVE_AS_NAME_ERROR_ROLE = "save-as-name-error";
export const SAVE_AS_NAME_INPUT_SELECTOR = `[data-role='${SAVE_AS_NAME_INPUT_ROLE}']`;
export const SAVE_AS_NAME_CANCEL_SELECTOR = `[data-role='${SAVE_AS_NAME_CANCEL_ROLE}']`;
export const SAVE_AS_NAME_ACCEPT_SELECTOR = `[data-role='${SAVE_AS_NAME_ACCEPT_ROLE}']`;
export const SAVE_AS_NAME_ERROR_SELECTOR = `[data-role='${SAVE_AS_NAME_ERROR_ROLE}']`;

export function inspectSaveAsProjectName(raw) {
  const name = String(raw ?? "").trim();
  if (!name) {
    return { ok: false, message: SAVE_AS_NAME_EMPTY_MESSAGE };
  }
  return { ok: true, name };
}

function queryRole(root, selector) {
  return typeof root.querySelector === "function" ? root.querySelector(selector) : null;
}

export function bindSaveAsNameDialog(root, { onAccept, onCancel, keyTarget } = {}) {
  if (!root) {
    return {
      open() {},
      close() {},
      isOpen() {
        return false;
      },
      accept() {
        return false;
      },
      cancel() {
        return false;
      },
      ask() {
        return Promise.resolve(null);
      },
      dispose() {},
    };
  }

  const input = queryRole(root, SAVE_AS_NAME_INPUT_SELECTOR);
  const errorEl = queryRole(root, SAVE_AS_NAME_ERROR_SELECTOR);
  const cancelButton = queryRole(root, SAVE_AS_NAME_CANCEL_SELECTOR);
  const acceptButton = queryRole(root, SAVE_AS_NAME_ACCEPT_SELECTOR);
  const titleEl =
    typeof root.querySelector === "function"
      ? root.querySelector("#save-as-name-title")
      : null;
  const defaultTitle = titleEl?.textContent ?? SAVE_AS_NAME_TITLE;
  const defaultAcceptLabel = acceptButton?.textContent ?? "保存";

  let open = false;
  let submitting = false;
  let askResolve = null;

  function setError(message) {
    if (!errorEl) {
      return;
    }
    errorEl.textContent = message || "";
    errorEl.hidden = !message;
  }

  function resetButtons() {
    if (acceptButton) {
      acceptButton.disabled = false;
    }
    if (cancelButton) {
      cancelButton.disabled = false;
    }
  }

  function restoreCopy() {
    if (titleEl) {
      titleEl.textContent = defaultTitle;
    }
    if (acceptButton) {
      acceptButton.textContent = defaultAcceptLabel;
    }
  }

  function closeSilent() {
    open = false;
    submitting = false;
    root.hidden = true;
    setError("");
    resetButtons();
    restoreCopy();
  }

  function settleAsk(value) {
    const resolve = askResolve;
    askResolve = null;
    resolve?.(value);
  }

  function cancel() {
    if (!open || submitting) {
      return false;
    }
    const asking = typeof askResolve === "function";
    closeSilent();
    if (asking) {
      settleAsk(null);
    } else {
      onCancel?.();
    }
    return true;
  }

  function accept() {
    if (!open || submitting) {
      return false;
    }
    const inspected = inspectSaveAsProjectName(input?.value);
    if (!inspected.ok) {
      setError(inspected.message);
      input?.focus?.();
      return false;
    }
    submitting = true;
    if (acceptButton) {
      acceptButton.disabled = true;
    }
    if (cancelButton) {
      cancelButton.disabled = true;
    }
    const asking = typeof askResolve === "function";
    try {
      if (asking) {
        settleAsk(inspected.name);
      } else {
        onAccept?.(inspected.name);
      }
    } finally {
      closeSilent();
    }
    return true;
  }

  function handleKeydown(event) {
    if (!open || submitting) {
      return;
    }
    if (event?.key === "Escape") {
      event.preventDefault?.();
      event.stopPropagation?.();
      cancel();
      return;
    }
    if (event?.key === "Enter") {
      const target = event.target;
      const inField =
        target === input ||
        (typeof input?.contains === "function" && input.contains(target));
      if (!inField) {
        return;
      }
      event.preventDefault?.();
      event.stopPropagation?.();
      accept();
    }
  }

  cancelButton?.addEventListener("click", (event) => {
    event?.preventDefault?.();
    cancel();
  });
  acceptButton?.addEventListener("click", (event) => {
    event?.preventDefault?.();
    accept();
  });
  input?.addEventListener("keydown", handleKeydown);

  const keys = keyTarget ?? root;
  keys.addEventListener?.("keydown", handleKeydown, true);

  return {
    open({ initialName = "", title, acceptLabel } = {}) {
      if (open) {
        return;
      }
      submitting = false;
      resetButtons();
      setError("");
      if (titleEl) {
        titleEl.textContent = title == null ? defaultTitle : String(title);
      }
      if (acceptButton) {
        acceptButton.textContent =
          acceptLabel == null ? defaultAcceptLabel : String(acceptLabel);
      }
      if (input) {
        input.value = String(initialName ?? "");
      }
      open = true;
      root.hidden = false;
      input?.focus?.();
      input?.select?.();
    },
    ask(options = {}) {
      if (open) {
        return Promise.resolve(null);
      }
      return new Promise((resolve) => {
        askResolve = resolve;
        this.open(options);
      });
    },
    close: cancel,
    isOpen() {
      return open && !root.hidden;
    },
    accept,
    cancel,
    dispose() {
      keys.removeEventListener?.("keydown", handleKeydown, true);
    },
  };
}
