/**
 * In-app confirmation for 均等配置.
 *
 * Web and Local use the same overlay. Never uses a native browser dialog
 * or a Tauri dialog plugin. Production mutation stays in even-panel-placement.
 */

export const EVEN_PLACE_CONFIRM_ROOT_ID = "even-place-confirm";
export const EVEN_PLACE_CONFIRM_CANCEL_ROLE = "even-place-cancel";
export const EVEN_PLACE_CONFIRM_ACCEPT_ROLE = "even-place-accept";
export const EVEN_PLACE_CONFIRM_CANCEL_SELECTOR = `[data-role='${EVEN_PLACE_CONFIRM_CANCEL_ROLE}']`;
export const EVEN_PLACE_CONFIRM_ACCEPT_SELECTOR = `[data-role='${EVEN_PLACE_CONFIRM_ACCEPT_ROLE}']`;

export function bindEvenPlaceConfirm(root, { onAccept, onCancel, keyTarget } = {}) {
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
        return Promise.resolve(false);
      },
      dispose() {},
    };
  }

  const cancelButton =
    typeof root.querySelector === "function"
      ? root.querySelector(EVEN_PLACE_CONFIRM_CANCEL_SELECTOR)
      : null;
  const acceptButton =
    typeof root.querySelector === "function"
      ? root.querySelector(EVEN_PLACE_CONFIRM_ACCEPT_SELECTOR)
      : null;
  const messageEl =
    typeof root.querySelector === "function"
      ? root.querySelector("#even-place-confirm-message")
      : null;
  const defaultMessage = messageEl?.textContent ?? "";
  const defaultAcceptLabel = acceptButton?.textContent ?? "";

  let open = false;
  let submitting = false;
  let askResolve = null;

  function setHidden(hidden) {
    root.hidden = hidden;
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
    if (messageEl) {
      messageEl.textContent = defaultMessage;
    }
    if (acceptButton && defaultAcceptLabel) {
      acceptButton.textContent = defaultAcceptLabel;
    }
  }

  function closeSilent() {
    open = false;
    submitting = false;
    setHidden(true);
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
      settleAsk(false);
    } else {
      onCancel?.();
    }
    return true;
  }

  function accept() {
    if (!open || submitting) {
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
        settleAsk(true);
      } else {
        onAccept?.();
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
      cancel();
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

  const keys = keyTarget ?? root;
  keys.addEventListener?.("keydown", handleKeydown);

  return {
    open(options = {}) {
      if (open) {
        return;
      }
      submitting = false;
      resetButtons();
      if (messageEl) {
        messageEl.textContent =
          options.message == null ? defaultMessage : String(options.message);
      }
      if (acceptButton) {
        acceptButton.textContent =
          options.acceptLabel == null
            ? defaultAcceptLabel
            : String(options.acceptLabel);
      }
      open = true;
      setHidden(false);
    },
    ask(options = {}) {
      if (open) {
        return Promise.resolve(false);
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
      keys.removeEventListener?.("keydown", handleKeydown);
    },
  };
}
