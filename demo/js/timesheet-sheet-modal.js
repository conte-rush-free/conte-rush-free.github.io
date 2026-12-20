import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "./timesheet-layout.js?v=ts-0";
import { paintTimesheetOnto } from "./timesheet-renderer.js?v=ts-ink-1";
import { renderHandwriting } from "./timesheet-handwriting.js?v=p-integrity-1&cr669b=1&cr671=1&cr672=1&cr673=1&cr674=1&cr675=1&cr677=1&cr678=1&cr679=1&cr681=1&cr682=1&cr683=1";

export const TIMESHEET_SHEET_DISPLAY_PX_PER_MM = 4;

export function timesheetSheetDisplaySize(
  pxPerMm = TIMESHEET_SHEET_DISPLAY_PX_PER_MM,
) {
  const scale = Math.max(1, Number(pxPerMm) || TIMESHEET_SHEET_DISPLAY_PX_PER_MM);
  return {
    width: Math.round(PAGE_WIDTH_MM * scale),
    height: Math.round(PAGE_HEIGHT_MM * scale),
  };
}

export function paintTimesheetSheetPaper(
  canvas,
  sheetView,
  paint = paintTimesheetOnto,
  options = {},
) {
  if (!canvas || !sheetView) {
    return null;
  }
  paint(canvas, sheetView, TIMESHEET_SHEET_DISPLAY_PX_PER_MM, options);
  return timesheetSheetDisplaySize();
}

export function paintTimesheetPreviewWithInk(
  canvas,
  sheetView,
  strokes = [],
  {
    paintPaper = paintTimesheetOnto,
    paintInk = renderHandwriting,
    pxPerMm = TIMESHEET_SHEET_DISPLAY_PX_PER_MM,
    showCellNumbers,
  } = {},
) {
  if (!canvas || !sheetView) {
    return null;
  }
  paintPaper(canvas, sheetView, pxPerMm, { showCellNumbers });
  const ink = Array.isArray(strokes) ? strokes : [];
  if (ink.length === 0) {
    return timesheetSheetDisplaySize(pxPerMm);
  }
  const ctx = canvas.getContext?.("2d");
  if (ctx) {
    if (typeof ctx.setTransform === "function") {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    paintInk(ctx, ink, canvas.width, canvas.height);
  }
  return timesheetSheetDisplaySize(pxPerMm);
}

export function syncTimesheetSheetNav({
  infoEl,
  prevButton,
  nextButton,
  sheetIndex = 0,
  sheetTotal = 1,
} = {}) {
  const total = Math.max(1, Number(sheetTotal) || 1);
  const index = Math.min(Math.max(0, Number(sheetIndex) || 0), total - 1);
  if (infoEl) {
    infoEl.textContent = `sheet ${index + 1} / ${total}`;
  }
  if (prevButton) {
    prevButton.disabled = index <= 0;
  }
  if (nextButton) {
    nextButton.disabled = index >= total - 1;
  }
  return { index, total };
}

export function createTimesheetSheetModal(
  {
    overlay,
    closeButton,
    paperCanvas,
    focusEl,
    prevButton,
    nextButton,
    infoEl,
    paint = paintTimesheetOnto,
    onSheetStep,
  } = {},
) {
  let opener = null;
  let open = false;

  function isOpen() {
    return Boolean(open && overlay && !overlay.hidden);
  }

  function close() {
    if (overlay) {
      overlay.hidden = true;
    }
    open = false;
    const restore = opener;
    opener = null;
    restore?.focus?.();
  }

  function show(nextOpener) {
    opener = nextOpener ?? null;
    if (overlay) {
      overlay.hidden = false;
    }
    open = true;
    const editing = focusEl ?? paperCanvas;
    if (typeof editing?.focus === "function") {
      editing.focus({ preventScroll: true });
    }
  }

  function paintView(sheetView) {
    return paintTimesheetSheetPaper(paperCanvas, sheetView, paint);
  }

  function syncNav(sheetIndex, sheetTotal) {
    return syncTimesheetSheetNav({
      infoEl,
      prevButton,
      nextButton,
      sheetIndex,
      sheetTotal,
    });
  }

  function handleKeydown(event) {
    if (event?.key !== "Escape" || !isOpen()) {
      return false;
    }
    event.preventDefault?.();
    close();
    return true;
  }

  function handleBackdrop(event) {
    if (event?.target === overlay) {
      close();
    }
  }

  overlay?.addEventListener?.("click", handleBackdrop);
  closeButton?.addEventListener?.("click", () => {
    close();
  });
  prevButton?.addEventListener?.("click", () => {
    onSheetStep?.(-1);
  });
  nextButton?.addEventListener?.("click", () => {
    onSheetStep?.(1);
  });

  return {
    show,
    close,
    isOpen,
    paintView,
    syncNav,
    handleKeydown,
    getOpener() {
      return opener;
    },
  };
}
