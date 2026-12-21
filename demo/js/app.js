import { panelDeleteBlockReason, deleteUnreferencedPanel, renderAcquiredPanelCards, unassignedPanelPicks } from "./panel-pool.js?v=web-material-1";
import { assertPdfHash, assertCurrentPdfSource } from "./pdf-source-identity.js?v=p-integrity-1";
import {
  destroyPdfDocument,
  isAcquireIsolatedPdfDocumentEnabled,
  loadPdfFromFile,
  openPdfDocumentFromExisting,
} from "./pdf-loader.js?v=p-integrity-1&cr254=1";
import { applyDevHandsOnFlags, isSharedFormatPanelsEnabled, isSharedFormatRangeEnabled, isSimpleSharedFormatAcquireEnabled, isTauriDebugResearchHost } from "./dev-hands-on-255.js?v=cr407=1";
import { isFreeMacRegistrationAllowed } from "./free-mac-product.js?v=cr510=1&cr745=1";
import { isSamePdfReconnect } from "./pdf-session.js";
import { orderCutsForDisplay, orderCutsForPlayback } from "./cut-order.js?v=cr371=1";
import { cutListThumbnailPanelId } from "./cut-list-thumb.js?v=cr374=1";
import {
  isProvisionalSequence,
  orderForRegistration,
  proposeInsertedCutNumber,
  provisionalRenumberPlan,
  renumberApplies,
} from "./cut-sequence-renumber.js?v=cr372=1";
import {
  resolveManualCutNumber,
  stripDisallowedCutNumberChars,
} from "./cut-renumber.js?v=cr289=1";
import {
  bindNumericHalfWidthInputs,
  toHalfWidthAlphanumeric,
} from "./ascii-width.js?v=cr634=1";
import { createCutStore } from "./cut-store.js?v=cr371=1";
import { proposeNextCutNumber } from "./propose-next-cut.js?v=pad-2";
import {
  formatDuration,
  formatDurationLabel,
  formatFrameRange,
  formatFrameTime,
  formatFrameTimeLabel,
} from "./duration.js?v=fw-1";
import {
  applyDurationParts,
  readDurationFields,
  syncDurationParts,
} from "./duration-parts.js?v=fw-1";
import {
  PREVIEW_SCALE,
  THUMBNAIL_SCALE,
  cropPanelImageToIndependentPng,
  renderableToObjectUrl,
} from "./panel-image.js?v=rush-image-071&cr409=1&cr410=1&cr491=1";
import { CROP_PRIORITY, createPanelCropScheduler } from "./panel-crop-scheduler.js?v=rush-image-071";
import {
  createPanelSnapshotPilot,
  generatePanelSnapshots,
  snapshotWriteIsCurrent,
} from "./panel-snapshot-pilot.js?v=panel-snapshot-080";
import { createHistory } from "./history.js?v=m6-2";
import { createPdfViewer, isAcquireViewerFreezeEnabled } from "./pdf-viewer.js?v=page-scrubber-3&cr253=1";
import {
  applyPageScrubberState,
  createLivePageRequester,
  pageScrubberValue,
  parseScrubberPage,
  previewPageInfoText,
} from "./page-scrubber.js?v=page-scrubber-3";
import { createPanelOverlay, rectWithDisplayedAspect } from "./panel-overlay.js?v=phase3-time-pdf-jump-092&cr673=1&cr674=1";
import {
  VIEW_ZOOM_FIT,
  applyCenteredViewZoom,
  applyViewZoom,
  formatViewZoomLabel,
  stepViewZoom,
} from "./page-view-zoom.js?v=layout-b2-1";
import { createTimelineEditor } from "./timeline-editor.js?v=p-exp-3-ui-486";
import {
  clonePanel,
  createPanelStore,
  isPdfPanel,
  isMediaPanel,
  PANEL_SOURCE_DRAWING,
  PANEL_SOURCE_UPLOAD,
  panelShortLabel,
  panelSourceLabel,
  sourceDraftIdOf,
} from "./panel-store.js?v=panel-link-002";
import { createPanelMediaStore } from "./panel-media-store.js?v=m10-0";
import { createPanelImageProvider } from "./panel-image-provider.js?v=rush-image-071&cr409=1&cr410=1&cr491=1&cr493=1";
import {
  PANEL_CANONICAL_PNG_KIND,
  isCanonicalPngMedia,
  isEditableConfirmedPanelMedia,
} from "./pdf-panel-canonical-png.js?v=cr491-2";
import {
  PANEL_EXPORT_JPEG,
  PANEL_EXPORT_PNG,
  createPanelExportBusy,
  panelExportErrorMessage,
  preparePanelExport,
} from "./panel-export.js?v=p11-0";
import { createDrawingEditor } from "./drawing-editor.js?v=p-exp-2&cr498=1&cr500=1&cr675=1&cr677=1&cr678=1&cr679=1&cr723=1&cr724=1&cr745=1";
import { decodeUploadedFile } from "./upload-image.js?v=p11-0";
import {
  createTimelineStore,
  evenPlacements,
  onionNeighbors,
  parseDurationFramesInput,
  parseStartFrameInput,
} from "./timeline-store.js?v=web-cards-1";
import {
  expandRepeat,
  parseHoldFrames,
} from "./timeline-repeat.js?v=fw-1";
import { renderFrame, rushCanvasPixelSize } from "./frame-renderer.js";
import { createMotionEditor } from "./motion-editor.js?v=p-exp-2&cr721=1&cr745=1";
import {
  canSampleMotion,
  createMotionStore,
  deriveMotionWindow,
  fixFramesOf,
  motionLabel,
  motionsEqual,
  validateMotionWindowForRanges,
} from "./motion-store.js?v=fw-1&cr721=1&cr745=1";
import { poseForResolvedFrame } from "./frame-pose.js?v=p8-0&cr721=1&cr745=1";
import {
  ExportError,
  checkExportSupport,
  exportCutFileName,
  exportFileName,
  exportMp4,
  freezeExportMotions,
  mp4CutExportFolderName,
  uniqueOccupiedName,
} from "./mp4-exporter.js?v=p-mp4-cut-1&cr721=1&cr745=1";
import {
  createStoredZipBuilder,
  exportCutsZipFileName,
  mp4BlobToStoredBytes,
  uniqueMp4CutZipEntry,
} from "./mp4-cut-zip.js?v=cr636=1&cr681=1&cr682=1&cr683=1";
import {
  MP4_CUT_EXPORT_SAVE_STATUS,
  blobToMp4ExportBytes,
  isMp4CutNativeSaveAvailable,
  mp4CutExportSaveMessage,
  pickMp4CutExportDir,
  pickMp4TogetherExport,
  saveMp4CutExportFile,
  saveMp4TogetherExport,
} from "./mp4-cut-export-save.js?v=p-mp4-cut-1";
import {
  EXPORT_BLOCK_MESSAGES,
  EXPORT_PHASE,
  applyExportProgress,
  canTransitionExportJob,
  createExportJobState,
  formatExportStatus,
  isExportJobActive,
  transitionExportJob,
} from "./export-job.js?v=p10-0";
import {
  buildSheetView,
  panelNumberMap,
} from "./timesheet-model.js?v=p8-0&cr721=1&cr745=1";
import { paintTimesheetOnto } from "./timesheet-renderer.js?v=ts-ink-1";
import {
  createTimesheetSheetModal,
  paintTimesheetPreviewWithInk,
} from "./timesheet-sheet-modal.js?v=p-integrity-1";
import {
  parseTimesheetHandwritingKey,
  timesheetHandwritingKey,
} from "./timesheet-handwriting.js?v=p-integrity-1&cr669b=1&cr671=1&cr672=1&cr673=1&cr674=1&cr675=1&cr677=1&cr678=1&cr679=1&cr724=1&cr745=1";
import { createTimesheetEditor } from "./timesheet-editor.js?v=p-integrity-1&cr675=1&cr677=1&cr678=1&cr679=1&cr721=1&cr724=1&cr745=1";
import {
  getTimesheetPaperColor,
  subscribeTimesheetPaperColor,
} from "./timesheet-paper-settings.js?v=p-paper-1";
import {
  TIMESHEET_BRIDGE_COMMAND,
  TIMESHEET_BRIDGE_REASON,
  createTimesheetBridge,
} from "./timesheet-bridge.js?v=p-integrity-1";
import {
  TIMESHEET_DETACHED_BLOCKED_MESSAGE,
  isWebTimesheetDetachAvailable,
} from "./timesheet-detached-protocol.js?v=p-exp-2";
import { createTimesheetDetachedHost } from "./timesheet-detached-host.js?v=p-integrity-1";
import {
  TIMESHEET_LOCAL_WINDOW_FAILED_MESSAGE,
  isLocalTimesheetWindowAvailable,
} from "./timesheet-detached-local.js?v=p-as-m31";
import { createTimesheetDetachedTauriHost } from "./timesheet-detached-tauri-host.js?v=p-integrity-1";
import {
  TIMESHEET_STALE_MESSAGE,
  clearTimesheetAnnotations,
  getTimesheetAnnotation,
  loadTimesheetAnnotations,
  removeTimesheetAnnotation,
  removeTimesheetCutAnnotations,
  serializeLoadedTimesheetAnnotations,
  setTimesheetAnnotation,
  timesheetSourceFingerprint,
} from "./timesheet-annotations.js?v=p-integrity-1";
import {
  planTimesheetWorkspaceCutSync,
  resolveTimesheetCutId,
  stepTimesheetCutId,
  timesheetCutNavState,
  timesheetCutSelectOptions,
  timesheetCutStatusLabel,
  timesheetModelForCut,
} from "./timesheet-cut-workspace.js?v=ts-th-7";
import {
  TIMESHEET_EXPORT_FORMAT_JPEG,
  TIMESHEET_EXPORT_FORMAT_PDF,
  TIMESHEET_EXPORT_FORMAT_PNG,
  exportTimesheetAllCuts,
  exportTimesheetCut,
  normalizeTimesheetExportFormat,
} from "./timesheet-export.js?v=p-integrity-1";
import {
  deliverTimesheetExportFiles,
  timesheetExportSaveMessage,
} from "./timesheet-export-save.js?v=p-integrity-1";
import {
  CONTERUSH_EXPORT_SAVE_STATUS,
  conterushExportSaveMessage,
  deliverConterushArchive,
} from "./conterush-export-save.js?v=p-exp-2";
import {
  buildTimesheetAllPdf,
  buildTimesheetPdf,
} from "./timesheet-pdf.js?v=p-integrity-1";
import { parseXdts } from "./xdts-parser.js?v=ts-0";
import {
  buildXdtsSheetView,
  buildXdtsTimesheet,
  summarizeXdtsTimesheet,
} from "./xdts-timesheet.js?v=ts-02";
import {
  buildXdtsTimesheetPdf,
  xdtsTimesheetFileName,
} from "./xdts-timesheet-pdf.js?v=ts-black-1";
import {
  buildSnapshot,
  createRushPlayer,
  cutNumberForPanel,
  describeIncomplete,
  inspectCuts,
  panelIdsNearFrame,
  panelIdsNearPlacements,
  resolveFrame,
  uniquePanelIds,
} from "./rush-player.js?v=p9-0&cr241=1&cr242=1&cr243=1&cr244=1&cr245=1&cr246=1";
import {
  adjacentCutStartInRange,
  lastFrameOfRange,
  playbackRangeForScope,
  playbackSegmentsInRange,
  playbackStatus,
  PLAYBACK_SCOPE_ALL,
  PLAYBACK_SCOPE_CUT,
  PLAYBACK_SCOPE_RANGE,
  PLAYBACK_STATUS,
  rangeAfterScopeChange,
  shouldAcceptPaint,
} from "./rush-playback.js?v=p-mp4-cut-1";
import {
  applyDraftToStores,
  copyProject,
  createDraftController,
  createProjectId,
  createProjectOpGate,
  deleteProjectAndRepair,
  DRAFT_SCHEMA_VERSION,
  SNAPSHOT_SCHEMA_VERSION,
  deleteProjectSnapshotMedia,
  putProjectSnapshotMedia,
  exportConterushArchive,
  formatProjectByteSize,
  importConterushArchive,
  inspectProjectForOpen,
  isQuotaError,
  listUserProjects,
  markBackupExport,
  nextCopiedProjectName,
  openProjectSafely,
  readUserDraft,
  readVerifiedProjectPdf,
  renameProject,
  serializeProjectState,
  shouldWarnLargeProjectCopy,
/* @web-dev:start */
  setPersistReadFault,
/* @web-dev:end */
/* @web-dev:start */
  setPersistWriteFault,
/* @web-dev:end */
/* @web-dev:start */
  clearPersistFaults,
/* @web-dev:end */
/* @web-dev:start */
  createQuotaPersistError,
/* @web-dev:end */
  writeProjectPdf,
  writeUserMeta,
} from "./project-persistence.js?v=panel-link-002&cr371=1";
import {
  restoreProvisionalFrames,
  serializeProvisionalFrames,
} from "./provisional-frames.js?v=persist-1";
import { isAutoAcquireEnabled } from "./auto-acquire-feature.js?v=auto-acq-m4";
import {
  completeAutoAcquire,
  isAutoAcquireCompleted,
} from "./auto-acquire-state.js?v=auto-acq-m3";
import {
  createCutGroupSession,
  formatCutGroupLines,
  formatCutGroupSummary,
} from "./cut-groups.js?v=phase3-cut-003";
import {
  boundaryAssignmentsFromMeasures,
  measureCutPage,
} from "./cut-boundary.js?v=phase3-cut-006";
import {
  commitPlaybackRegistration,
  planPlaybackRegistration,
} from "./playback-registration.js?v=step1b-3";
import { prepareEligibleRegistration } from "./cut-registration-eligibility.js?v=phase3-cut-003";
import {
  commitProvisionalDevRegistration,
  confirmProvisionalCuts,
  cutReviewLabel,
  diagnoseProvisionalSession,
  emptyProvisionalSession,
  isProvisionalDevRegisterEnabled,
  noteProvisionalEdit,
  omitProvisionalSessionFromPersist,
  planProvisionalDevRegistration,
  playbackCutsFromProvisionalSession,
  inactiveProvisionalDiagnosis,
  provisionalRegisterGateMessage,
  previewCutsFromProvisionalSession,
  rushBlockedByProvisionalSession,
} from "./auto-acquire/cut-provisional-dev-registration.js?v=cr280=1&cr682=1&cr683=1";
import {
  assignmentFromUniqueOcr,
  attachNumberSidecarToSession,
  extraTightOcrPolicy,
  numberInputTitle,
} from "./auto-acquire/cut-number-dev-ui-shadow.js";
import {
  isBankStartSuppressEnabled,
} from "./auto-acquire/cut-bank-start-suppression-shadow.js?v=cr285=1";
import {
  runSequentialAutoAcquire,
} from "./auto-acquire-runtime.js?v=phase3-picture-bounds-draft-handoff-114&cr285=1";
import {
  noteRasterPerf249,
  resetRasterPerf249,
} from "./auto-acquire/pdf-raster-perf-249.js";
import {
  compactLocalsFromDetectRaster,
  isT5DetectLocalsReuseEnabled,
  packFromDetectAnnotation,
} from "./auto-acquire/t5-detect-locals-reuse.js?v=cr336=1&cr590=1";
import { createTimeDurationCandidateSession } from "./cut-time-candidate.js?v=phase3-time-009";
import { formatCutAnalysisLines, formatCutAnalysisSummary, joinCutAnalysis } from "./cut-analysis.js?v=phase3-web-preview-001";
import { createCutNumberOcrSession, loadBrowserCutNumberRecognizer } from "./cut-number-ocr.js?v=phase3-cut-bank-live-wiring-150-248&cr285=1";
import { createCutNumberOcrCache } from "./cut-number-ocr-cache.js?v=phase3-ocr-reuse-079";
import {
  buildResearchReview,
  formatRegisteredTraceLines,
  formatResearchPreviewLines,
  registerResearchIntoProject,
  sanitizeResearchTrace,
} from "./research-preview.js?v=phase3-web-registration-001";
import {
  canOpenTimeReview,
  collectProjectTimeReviewCandidates,
  ensureTimeReviewExtraCrops,
} from "./time-review-project.js?v=phase3-time-review-089";
import {
  mountSavedTimeResearchView,
  refreshSavedTimeResearchView,
} from "./time-research-saved-view.js?v=timeSaved-2";
import {
  TIME_JUMP_KIND,
  createTimePdfJumpCache,
  pagesNeededForCutJump,
} from "./time-pdf-jump.js?v=phase3-time-pdf-jump-092";
import {
  buildProvisionalRangeRegistration,
  collectAnnotatedSpans,
  formatRangeRegistrationLines,
  registerProvisionalRanges,
  sourceRowsFromAnnotated,
} from "./cut-range-registration.js?v=phase3-slack-closing-anchor-135&cr284=1";
import {
  REVIEW_CUT_SESSION_NOTE,
  REVIEW_CUT_STATES,
  adoptedDraftIdsFromPanels,
  createRangeReviewSession,
  formatReviewCutLine,
  clearReviewPreparing,
  markReviewCutResolved,
  matchReviewCutByDrafts,
  prepareReviewCut,
  reviewCutState,
  reviewSessionCounts,
  unusedReviewDraftIds,
  validateReviewCutCommit,
} from "./review-cut-resolution.js?v=phase3-next-panel-selection-129";
import {
  SIDECAR_START_HEADING,
  SIDECAR_START_NOTE,
  SIDECAR_START_STATES,
  clearSidecarStartPreparing,
  createSidecarStartSession,
  dismissSidecarStart,
  formatSidecarStartLine,
  markSidecarStartCreated,
  matchSidecarStartForCommit,
  prepareSidecarStart,
  restoreSidecarStart,
  sidecarStartPreview,
  sidecarStartState,
  snapshotSidecarStartCandidates,
} from "./sidecar-start-review.js?v=phase3-next-panel-selection-129";
import {
  CUT_FORM_KIND,
  NEW_CUT_DURATION_FRAMES,
  emptyCutFormIntent,
  formatCutFormTargetLine,
  formatPlace,
  formatSelectedPanelSummary,
  requiredDraftWarning,
  reviewCutFormIntent,
  selectedDraftDisplayItems,
  sidecarCutFormIntent,
  validateCutFormIntentCommit,
} from "./cut-form-intent.js?v=phase3-next-panel-selection-129";
import {
  findNextUnusedDraft,
  nextPanelMessage,
} from "./next-panel-selection.js?v=phase3-next-panel-selection-129";
import {
  captureRegistrationPageFacts,
  createRegistrationAnalysisCache,
  draftHeaderFromFacts,
  registrationAnalysisKey,
  topRegistrationDraft,
} from "./registration-analysis-cache.js?v=phase3-cut-column-handoff-112";
import {
  draftsWithHeaderClearance,
  measurePictureHeader,
} from "./picture-header-frame.js?v=phase3-cut160-reprise-046b";
import {
  acceptCutNumberPage,
  RANGE_REVIEW_START_PAGES,
  reviewAcquireWindow,
} from "./review-page-window.js?v=phase3-cut160-reprise-046b";
import { AUTO_ACQUIRE_GUARD_MESSAGES, AUTO_ACQUIRE_GUARD_RUNTIME } from "./auto-acquire-safety.js?v=auto-acq-m5";
import { analyzeTableGrid } from "./auto-acquire/detect-table-boundary.js?v=auto-acq-m2";
import { buildAdoptableSharedGrid } from "./auto-acquire/shared-grid-drafts.js?v=auto-acq-m2";
import { inspectStrongRunCandidateAnalyses } from "./auto-acquire/inspect-strong-run-candidate.js?v=auto-acq-m2";
import { createThumbnailCache } from "./thumbnail-cache.js?v=p5-1&cr409=1";
import {
  createThumbnailQueue,
  THUMBNAIL_CONCURRENCY,
  THUMBNAIL_PRIORITY,
} from "./thumbnail-queue.js?v=p8-3";
import {
  createRushImageCache,
  RUSH_SCALE,
} from "./rush-image-cache.js?v=p5-1";
import {
  largeArchiveExportMessage,
  largeArchiveImportMessage,
  longMp4ExportMessage,
  shouldWarnLargeArchive,
  shouldWarnLongMp4,
} from "./scale-warnings.js?v=p10-0";
import {
  formatOriginStorageLine,
  originStorageWarningText,
  readOriginStorageEstimate,
} from "./storage-estimate.js?v=web-stable-1";
import { yieldForPaint } from "./ui-yield.js?v=p5-1";
import {
  CUT_ROW_HEIGHT_PX,
  PANEL_ROW_HEIGHT_PX,
  scrollTopForIndex,
  visibleRange,
} from "./virtual-list.js?v=p5-2";
import {
  isAutoAcquireHost as locationIsAutoAcquireHost,
  isLocalDevBypassEnabled,
  isTemporaryDevGateEnabled,
} from "./gate-policy.js?v=p15-0";
import {
  RANGE_REGISTRATION_DENIED_MESSAGE,
  canUseProvisionalRangeRegistration,
} from "./range-registration-access.js?v=phase3-web-auto-registration-access-136";
import {
  DEV_REVISION_RELOAD_KEY,
  DEV_REVISION_RETURN_KEY,
  applyDevProjectReload,
  decideDevProjectReload,
  readDevRevision,
} from "./dev-revision.js?v=phase3-dev-cache-048";
import {
  AUTO_ACQUIRE_BUSY_MESSAGE,
  AUTO_ACQUIRE_COMPLETED_MESSAGE,
  AUTO_ACQUIRE_RENDER_SCALE,
  countDraftSources,
  createDraftFrames,
  addDraftFrame,
  deleteDraftFrame,
  mergeUserProvisionalFrames,
  selectUserProvisionalFrames,
  draftsForPage,
  formatAllPagesLabel,
  formatAutoAcquireProgressMessage,
  formatDraftReadyMessage,
  inspectMajorityRowGeometry,
  inspectPageDrafts,
  representativeFormatRect,
  resolveAddDraftRect,
  placeRectAvoidingOverlap,
  runAutoAcquireDetection,
  addConfirmedPanelFromCrop,
  cropFromDraft,
  findDraft,
  selectDraftId,
  updateDraftGeometry,
} from "./auto-acquire-panels.js?v=phase3-cut160-reprise-046b&cr291=1&cr423=1&cr527=1";
import {
  createAcquireElapsedDisplay,
  createAcquireProgressTracker,
  formatElapsed,
} from "./auto-acquire/acquire-progress-150-423.js?v=cr577=1&cr673=1";
import { createPanelLinkGesture } from "./panel-link-edit.js?v=panel-link-004";
import {
  LIST_KIND_CONFIRMED,
  composePanelListItems,
  countListItemsOnPage,
  draftGeometryKey,
  draftListId,
  draftToPanelLike,
  isDraftThumbnailStale,
  listItemIndexByDraftId,
  parseDraftListId,
  selectDraftIdAfterDelete,
} from "./panel-draft-list.js?v=layout-b2-1";
import {
  CUT_PICK_PROVISIONAL,
  adoptAndCommitCutMembership,
  filterPicksForAppend,
  filterPicksForCreate,
  selectedCutPicksInListOrder,
} from "./panel-cut-adoption.js?v=layout-b2-1";
import {
  cutPanelListForCut,
  isCutMemberUnplaced,
} from "./cut-panel-list.js?v=layout-c5-2";
import {
  appendCreateInsertPlan,
  isTimelinePlacementDeleteKey,
  plannedInsertFromTimelineClick,
  resolveInsertIndexFromAnchors,
} from "./cut-panel-onion.js?v=p-ins-1";
import {
  CONFIRMED_PANEL_MOVE_EARLIER,
  CONFIRMED_PANEL_MOVE_LATER,
  canMoveConfirmedPanel,
  commitConfirmedPanelReorder,
} from "./cut-panel-reorder.js?v=p-drag-1";
import {
  bindEvenPanelPlaceClick,
  inspectEvenPanelPlaceFromUi,
  runEvenPanelPlaceFromUi,
} from "./even-panel-placement.js?v=p-even-confirm-1";
import { bindEvenPlaceConfirm } from "./even-panel-place-confirm.js?v=p-even-confirm-1";
import { bindSaveAsNameDialog } from "./save-as-name-dialog.js?v=p-save-as-1";
import {
  CONFIRMED_PANEL_DROP_LIST,
  CONFIRMED_PANEL_DROP_TIMELINE,
  applyConfirmedPanelDragGhostPosition,
  createConfirmedPanelDragSession,
  hasConfirmedPanelDragMoved,
  hitElementFromPoint,
  insertIndexFromRowCenters,
  isConfirmedPanelDragSource,
  isConfirmedPanelTimelineFrameOccupied,
  resolveConfirmedPanelDrag,
  resolveConfirmedPanelDropDestination,
  resolveConfirmedPanelTimelineDrop,
} from "./cut-panel-drag.js?v=p-ghost-1";
import { commitMediaPanelToCut } from "./cut-media-commit.js?v=layout-b2-1";
import {
  canEdit as canEditProduction,
  canExport as canExportProduction,
  canPersist as canPersistProduction,
  canOpenExisting as canOpenExistingProduction,
  enterDemoSession,
  exitDemoSession,
  guardMutatingMethods,
  isDemoSession,
  persistBlockedMessage,
  withProductionWriteBypass,
} from "./production-permission-policy.js?v=p15-1";
import {
  DEMO_SESSION_USER_ID,
  createDemoProjectId,
} from "./demo-session.js?v=p15-0";
import {
  exportBlockedMessage,
  licenseBannerText,
  readOnlyEditMessage,
  shouldShowLicenseBanner,
  shouldShowLocalReactivationAction,
} from "./local-license-ui.js?v=p16-2";
import {
  BACKUP_REMINDER_TEXT,
  shouldShowBackupReminder,
} from "./backup-reminder.js?v=p6-1";
import {
  clearDiagEvents,
  formatDiagExport,
  listDiagEvents,
  recordDiagEvent,
} from "./diag-log.js?v=p6-1";
import {
  canReconnectPdf,
  MISSING_MEDIA_WARNING,
  PDF_RECONNECT_MISMATCH_MESSAGE,
  restoreFailureUserMessage,
  RESTORE_REASON,
  userFacingPersistError,
} from "./persist-errors.js?v=web-stable-1";
import {
  formatSaveStatusLabel,
  SAVE_KIND,
  SAVE_STATUS_HELP,
  shouldShowPersistRetry,
} from "./save-status.js?v=p-as-r1";
import { createVisibleProductionCommit } from "./visible-edit-commit.js?v=p-as-m31";
import { hasUncommittedVisibleProductionEdit } from "./visible-production-state.js?v=p-exp-2";
import { maybeRequestPersistentStorage } from "./storage-persist.js?v=p6-1";

const pdfInput = document.querySelector("#pdf-input");
const pdfEmptyOpenButton = document.querySelector("#pdf-empty-open");
const fileNameEl = document.querySelector("#file-name");
const statusEl = document.querySelector("#status");
const persistToastEl = document.querySelector("#persist-toast");
const saveStatusEl = document.querySelector("#save-status");
const persistRetryButton = document.querySelector("#persist-retry-button");
const saveBackupHintEl = document.querySelector("#save-backup-hint");
const restoreRecoveryEl = document.querySelector("#restore-recovery");
const restoreRecoveryMessageEl = document.querySelector("#restore-recovery-message");
const restoreRecoveryProjectsButton = document.querySelector(
  "#restore-recovery-projects",
);
const restoreRecoveryRetryButton = document.querySelector("#restore-recovery-retry");
const restoreRecoveryPdfButton = document.querySelector("#restore-recovery-pdf");
const restoreReconnectPdfInput = document.querySelector("#restore-reconnect-pdf");
const pageInfoEl = document.querySelector("#page-info");
const pageJumpEl = document.querySelector("#page-jump");
const pageCountEl = document.querySelector("#page-count");
const pageScrubberEl = document.querySelector("#page-scrubber");
const prevButton = document.querySelector("#prev-page");
const nextButton = document.querySelector("#next-page");
const canvas = document.querySelector("#pdf-canvas");
const viewerEl = document.querySelector(".viewer-main");
const pageZoomBoxEl = document.querySelector(".page-zoom-box");
const pageStageEl = document.querySelector(".page-stage");
const viewZoomOutButton = document.querySelector("#view-zoom-out");
const viewZoomInButton = document.querySelector("#view-zoom-in");
const viewZoomFitButton = document.querySelector("#view-zoom-fit");
const viewZoomLabelEl = document.querySelector("#view-zoom-label");
const overlayEl = document.querySelector("#panel-overlay");
const panelCountsEl = document.querySelector("#panel-counts");
const panelListEl = document.querySelector("#panel-list");
const cutForm = document.querySelector("#cut-form");
const cutAddButton = document.querySelector("#cut-add");
const cutInsertButton = document.querySelector("#cut-insert");
const cutNumberInput = document.querySelector("#cut-number-input");
const cutDurationInput = document.querySelector("#cut-duration-input");
const cutDurationSecondsInput = document.querySelector("#cut-duration-seconds");
const cutDurationFramesInput = document.querySelector("#cut-duration-frames");
const cutNumberClear = document.querySelector("#cut-number-clear");
const cutDurationClear = document.querySelector("#cut-duration-clear");
const cutMessageEl = document.querySelector("#cut-message");
const cutListEl = document.querySelector("#cut-list");
const cutOrderNumberButton = document.querySelector("#cut-order-number");
const cutOrderPdfButton = document.querySelector("#cut-order-pdf");
const cutDetailEmptyEl = document.querySelector("#cut-detail-empty");
const cutDetailBodyEl = document.querySelector("#cut-detail-body");
const cutDetailForm = document.querySelector("#cut-detail-form");
const detailCutNumberInput = document.querySelector("#detail-cut-number-input");
const detailCutDurationInput = document.querySelector("#detail-cut-duration-input");
const detailCutDurationSecondsInput = document.querySelector(
  "#detail-cut-duration-seconds",
);
const detailCutDurationFramesInput = document.querySelector(
  "#detail-cut-duration-frames",
);
const detailCutNumberClear = document.querySelector("#detail-cut-number-clear");
const detailCutDurationClear = document.querySelector("#detail-cut-duration-clear");
const cutAddSelectedButton = document.querySelector("#cut-add-selected");
const cutDeleteButton = document.querySelector("#cut-delete");
const timePdfJumpButton = document.querySelector("#time-pdf-jump");
const timePdfJumpNextButton = document.querySelector("#time-pdf-jump-next");
const timePdfJumpStatusEl = document.querySelector("#time-pdf-jump-status");
const cutMembersEl = document.querySelector("#cut-members");
const cutPanelListLabelEl = document.querySelector("#cut-panel-list-label");
const cutPanelsEmptyEl = document.querySelector("#cut-panels-empty");
const cutDetailTitleEl = document.querySelector("#cut-detail-title");
const selectedPanelTitleEl = document.querySelector("#selected-panel-title");
const panelPlacementEditorEl = document.querySelector("#panel-placement-editor");
const panelPlacementStatusEl = document.querySelector("#panel-placement-status");
const panelPlacementBodyEl = document.querySelector("#panel-placement-body");
const panelPlacementMetaEl = document.querySelector("#panel-placement-meta");
const panelPlacementStartInput = document.querySelector("#panel-placement-start");
const panelPlacementDurationInput = document.querySelector(
  "#panel-placement-duration",
);
const panelPlacementApplyButton = document.querySelector(
  "#panel-placement-apply",
);
const panelPlacementUnplacedEl = document.querySelector(
  "#panel-placement-unplaced",
);
const panelPlacementAddStartInput = document.querySelector(
  "#panel-placement-add-start",
);
const panelPlacementAddButton = document.querySelector("#panel-placement-add");
const cutTimelineStripEl = document.querySelector("#cut-timeline-strip");
const cutTimelineDeleteButton = cutTimelineStripEl?.querySelector(
  "[data-role='delete-placement']",
);
const cutTimelineRepeatHoldInput = cutTimelineStripEl?.querySelector(
  "[data-role='repeat-hold']",
);
const cutTimelineRepeatHintEl = cutTimelineStripEl?.querySelector(
  "[data-role='repeat-hold-hint']",
);
const cutTimelineRepeatApplyButton = cutTimelineStripEl?.querySelector(
  "[data-role='repeat-apply']",
);
const cutTimelineMessageEl = cutTimelineStripEl?.querySelector(
  "[data-role='message']",
);
const motionEditorEl = document.querySelector("#motion-editor");
const workspaceStageAEl = document.querySelector(".workspace-stage-a");
const motionRegionEl = document.querySelector('[data-workspace-region="motion"]');
const cutPanelsRegionEl = document.querySelector(
  '[data-workspace-region="cut-panels"]',
);
const rushStatusEl = document.querySelector("#rush-status");
const rushCutEl = document.querySelector("#rush-cut");
const rushPanelLabelEl = document.querySelector("#rush-panel-label");
const rushLocalEl = document.querySelector("#rush-local");
const rushGlobalEl = document.querySelector("#rush-global");
const rushMessageEl = document.querySelector("#rush-message");
const rushPlaceholderEl = document.querySelector("#rush-placeholder");
const rushCanvasEl = document.querySelector("#rush-canvas");
const rushPlayButton = document.querySelector("#rush-play");
const rushPauseButton = document.querySelector("#rush-pause");
const rushResetButton = document.querySelector("#rush-reset");
const rushStepPrevButton = document.querySelector("#rush-step-prev");
const rushStepNextButton = document.querySelector("#rush-step-next");
const rushLoopButton = document.querySelector("#rush-loop");
const rushSeekInput = document.querySelector("#rush-seek");
const rushScopeAllButton = document.querySelector("#rush-scope-all");
const rushScopeCutButton = document.querySelector("#rush-scope-cut");
const rushScopeRangeButton = document.querySelector("#rush-scope-range");
const rushRangeStartInput = document.querySelector("#rush-range-start");
const rushRangeEndInput = document.querySelector("#rush-range-end");
const exportButton = document.querySelector("#export-mp4");
const exportCutsButton = document.querySelector("#export-mp4-cuts");
const exportCancelButton = document.querySelector("#export-cancel");
const exportStatusEl = document.querySelector("#export-status");
const timesheetEpisodeInput = document.querySelector("#timesheet-episode");
const timesheetTitleInput = document.querySelector("#timesheet-title");
const timesheetPreviewButton = document.querySelector("#timesheet-preview");
const timesheetExportFormatEl = document.querySelector("#timesheet-export-format");
const timesheetCutExportButton = document.querySelector("#timesheet-cut-export");
const timesheetAllExportButton = document.querySelector("#timesheet-all-export");
const timesheetMessageEl = document.querySelector("#timesheet-message");
const timesheetPreviewWrapEl = document.querySelector("#timesheet-preview-wrap");
const timesheetPreviewCanvasEl = document.querySelector(
  "#timesheet-preview-canvas",
);
const timesheetPrevSheetButton = document.querySelector("#timesheet-prev-sheet");
const timesheetNextSheetButton = document.querySelector("#timesheet-next-sheet");
const timesheetSheetInfoEl = document.querySelector("#timesheet-sheet-info");
const timesheetSheetOverlay = document.querySelector("#timesheet-sheet-overlay");
const timesheetSheetCloseButton = document.querySelector("#timesheet-sheet-close");
const timesheetSheetPaperEl = document.querySelector("#timesheet-sheet-paper");
const timesheetSheetPrevButton = document.querySelector("#timesheet-sheet-prev");
const timesheetSheetNextButton = document.querySelector("#timesheet-sheet-next");
const timesheetSheetPageEl = document.querySelector("#timesheet-sheet-page");
const timesheetSheetSurfaceEl = document.querySelector(
  "[data-timesheet-sheet-surface]",
);
const timesheetHandwritingCanvasEl = document.querySelector(
  "#timesheet-handwriting-canvas",
);
const timesheetInkPenButton = document.querySelector("#timesheet-ink-pen");
const timesheetInkEraserButton = document.querySelector("#timesheet-ink-eraser");
const timesheetInkWidthThinButton = document.querySelector("#timesheet-ink-width-thin");
const timesheetInkWidthMediumButton = document.querySelector("#timesheet-ink-width-medium");
const timesheetInkWidthThickButton = document.querySelector("#timesheet-ink-width-thick");
const timesheetInkWidthGroup = document.querySelector("[data-timesheet-ink-width]");
const timesheetInkEraserSizeGroup = document.querySelector("[data-timesheet-ink-eraser-size]");
const timesheetInkEraserSmallButton = document.querySelector("#timesheet-ink-eraser-small");
const timesheetInkEraserLargeButton = document.querySelector("#timesheet-ink-eraser-large");
const timesheetPaperColorInput = document.querySelector("#timesheet-paper-color");
const timesheetPaperRedInput = document.querySelector("#timesheet-paper-r");
const timesheetPaperGreenInput = document.querySelector("#timesheet-paper-g");
const timesheetPaperBlueInput = document.querySelector("#timesheet-paper-b");
const timesheetPaperAddButton = document.querySelector("#timesheet-paper-add");
const timesheetPaperRemoveButton = document.querySelector("#timesheet-paper-remove");
const timesheetPaperResetButton = document.querySelector("#timesheet-paper-reset");
const timesheetPaperPaletteEl = document.querySelector("#timesheet-paper-palette");
const timesheetInkUndoButton = document.querySelector("#timesheet-ink-undo");
const timesheetInkRedoButton = document.querySelector("#timesheet-ink-redo");
const timesheetInkClearButton = document.querySelector("#timesheet-ink-clear");
const timesheetInkFitButton = document.querySelector("#timesheet-ink-fit");
const timesheetInkZoomLabel = document.querySelector("#timesheet-ink-zoom");
const timesheetInkZoomOutButton = document.querySelector("#timesheet-ink-zoom-out");
const timesheetInkZoomInButton = document.querySelector("#timesheet-ink-zoom-in");
const timesheetCellNumbersButton = document.querySelector("#timesheet-cell-numbers");
const timesheetCutPrevButton = document.querySelector("#timesheet-cut-prev");
const timesheetCutNextButton = document.querySelector("#timesheet-cut-next");
const timesheetCutSelectEl = document.querySelector("#timesheet-cut-select");
const timesheetCutStatusEl = document.querySelector("#timesheet-cut-status");
const timesheetSheetMessageEl = document.querySelector("#timesheet-sheet-message");
const timesheetStaleEl = document.querySelector("#timesheet-sheet-stale");
const timesheetInkConfirmButton = document.querySelector("#timesheet-ink-confirm");
const timesheetDetachButton = document.querySelector("#timesheet-detach");
const xdtsFileInput = document.querySelector("#xdts-file");
const xdtsOpenButton = document.querySelector("#xdts-open");
const xdtsExportButton = document.querySelector("#xdts-export");
const xdtsSummaryEl = document.querySelector("#xdts-summary");
const xdtsWarningsEl = document.querySelector("#xdts-warnings");
const xdtsMessageEl = document.querySelector("#xdts-message");
const xdtsPreviewWrapEl = document.querySelector("#xdts-preview-wrap");
const xdtsPreviewCanvasEl = document.querySelector("#xdts-preview-canvas");
const xdtsPrevSheetButton = document.querySelector("#xdts-prev-sheet");
const xdtsNextSheetButton = document.querySelector("#xdts-next-sheet");
const xdtsSheetInfoEl = document.querySelector("#xdts-sheet-info");
const placeModeFrameButton = document.querySelector("#place-mode-frame");
const placeModeDragButton = document.querySelector("#place-mode-drag");
const aspectLockInput = document.querySelector("#aspect-lock");
const capturePanelButton = document.querySelector("#capture-panel");
const addSelectionFrameButton = document.querySelector("#add-selection-frame");
const deleteSelectionFrameButton = document.querySelector("#delete-selection-frame");
const autoAcquireRoot = document.querySelector("#auto-acquire");
const autoAcquireButton = document.querySelector("#auto-acquire-panels");
const autoAcquireAllLabel = document.querySelector("#auto-acquire-all-label");
const autoAcquireAllRadio = document.querySelector(
  'input[name="auto-acquire-scope"][value="all"]',
);
const autoAcquireRangeRadio = document.querySelector(
  'input[name="auto-acquire-scope"][value="range"]',
);
const autoAcquireFromInput = document.querySelector("#auto-acquire-from");
const autoAcquireToInput = document.querySelector("#auto-acquire-to");
const autoAcquireAddFrameButton = document.querySelector("#auto-acquire-add-frame");
const autoAcquireDeleteFrameButton = document.querySelector(
  "#auto-acquire-delete-frame",
);
const autoAcquireDiscardButton = document.querySelector("#auto-acquire-discard");
const manualPlaceToggle = document.querySelector("#manual-place-toggle");
const manualPlaceEl = document.querySelector("#manual-place");
const cutOpenDrawingButton = document.querySelector("#cut-open-drawing");
const cutEditDrawingButton = document.querySelector("#cut-edit-drawing");
const cutUploadPanelButton = document.querySelector("#cut-upload-panel");
const panelPlaceMessageEl = document.querySelector("#panel-place-message");
const acquireProgressEl = document.querySelector("#acquire-progress");
const acquireProgressPercentEl = document.querySelector("#acquire-progress-percent");
const acquireProgressFillEl = document.querySelector("#acquire-progress-fill");
const acquireProgressPhaseEl = document.querySelector("#acquire-progress-phase");
const acquireProgressCountEl = document.querySelector("#acquire-progress-count");
const acquireProgressElapsedEl = document.querySelector("#acquire-progress-elapsed");
const acquireProgressRemainingEl = document.querySelector("#acquire-progress-remaining");
const undoButton = document.querySelector("#undo");
const redoButton = document.querySelector("#redo");
const projectsButton = document.querySelector("#projects-button");
const projectsOverlay = document.querySelector("#projects-overlay");
const projectsListEl = document.querySelector("#projects-list");
const projectsStatusEl = document.querySelector("#projects-status");
const projectsImportButton = document.querySelector("#projects-import");
const projectsCloseButton = document.querySelector("#projects-close");
const projectsNewPdfInput = document.querySelector("#projects-new-pdf");
const projectsImportFileInput = document.querySelector("#projects-import-file");
const projectsStorageEl = document.querySelector("#projects-storage");
const projectsStorageWarningEl = document.querySelector("#projects-storage-warning");

let session = null;
let loadToken = 0;
let resizeTimer = 0;
const panelCropScheduler = createPanelCropScheduler();
let rushImageWindow = 0;
let selectedCutId = null;
let timelineCutId = null;
let panelPlaceMode = "frame";
let manualPlaceModeChosen = false;
let manualAcquireUnlocked = false;
let manualPlaceExpanded = false;
let autoAcquireBusy = false;
let stopAcquireElapsedDisplay = () => {};
let autoAcquireDetectorPromise = null;
let autoAcquireDrafts = [];
let provisionalDevReport = { enabled: false, productRegister: 0 };
let provisionalDevSession = emptyProvisionalSession();
try {
  applyDevHandsOnFlags(window.location);
  globalThis.__CONTE_RUSH_CUT_PROVISIONAL_DEV_ADOPT = (report) => {
    if (!isAutoAcquireHost()) return false;
    if (!report?.enabled) return false;
    provisionalDevReport = report;
    return true;
  };
  globalThis.__CONTE_RUSH_CUT_NUMBER_DEV_SET_READS = (reads) => {
    if (!isAutoAcquireHost()) return false;
    localCutNumberReads = Array.isArray(reads) ? reads : [];
    return localCutNumberReads.length;
  };
} catch {
  /* adopt is localhost diagnosis only */
}
const registrationAnalysis = createRegistrationAnalysisCache();
const cutNumberOcrCache = createCutNumberOcrCache();
const timePdfJumpCache = createTimePdfJumpCache();
let timeJumpHighlightState = null;
let timeJumpCandidateIndex = 0;
let timeJumpBusy = false;
let localTimeDurationCandidates = [];
let localCutNumberReads = [];
let localCutAnalysis = { rows: [], registrableCount: 0 };
let researchManualFrames = null;
let researchPlayback = null;
let localResearchTrace = [];
let localRangeLines = [];
let rangeReviewSession = createRangeReviewSession();
let sidecarStartSession = createSidecarStartSession();
let sidecarCapturePages = [];
let cutFormIntent = emptyCutFormIntent();
const RANGE_REVIEW_PAGES = RANGE_REVIEW_START_PAGES;
const rangeReviewLimitInput = document.querySelector("#range-review-limit");
const rangeReviewFromInput = document.querySelector("#range-review-from");
const rangeReviewToInput = document.querySelector("#range-review-to");
const autoAcquireStopButton = document.querySelector("#auto-acquire-stop");
let autoAcquireRun = 0;
let autoAcquireStopRequested = false;
const cutGroupSession = createCutGroupSession();
let autoAcquireCompleted = false;
let autoAcquireProgress = null;
let lastCreatedNumericCutNumber = null;
let lastFilledCutNumberProposal = "";
let cutDurationEdited = false;
let cutListMode = "number";
let selectedDraftId = null;
let pageViewZoom = VIEW_ZOOM_FIT;
let scrubberPointerActive = false;
const livePageRequester = createLivePageRequester({
  goToPage(page) {
    void goToPage(page, { persist: false });
  },
});
let selectedTimelinePanelId = null;
let selectedPlacementId = null;
let insertMenuState = null;
let repeatHoldRaw = "4";
let rushPrepToken = 0;
let rushPreparing = false;
let rushError = "";
let rushView = null;
let rushMotionFreeze = null;
let rushPlaybackScope = PLAYBACK_SCOPE_ALL;
let exportJob = createExportJobState();
let exportAbort = null;
let exportJobPromise = null;
/* @web-dev:start */
let exportSourceFault = null;
/* @web-dev:end */
let lastExportCacheStats = null;
let appActive = false;
let appListenersBound = false;
let evenPlaceConfirm = null;
let projectNameDialog = null;
let applyRepeatPending = false;
let mp4ExportConfirmPending = false;
let timesheetEpisode = "";
let timesheetTitle = "";
let timesheetShowCellNumbers = true;
let timesheetSheetIndex = 0;
let timesheetCutId = null;
let synchronizingCutSelection = false;
let timesheetPreviewOpen = false;
let timesheetExporting = false;
let timesheetExportFormat = TIMESHEET_EXPORT_FORMAT_PDF;
let xdtsModel = null;
let xdtsPreviewIndex = 0;
let xdtsExporting = false;
let motionFixMessage = "";
let motionFixPanelId = null;
let persistenceUserId = null;
let currentProjectId = null;
let restoringDraft = false;
let persistStorageRequested = false;
let restoreRecovery = null;
let persistToastTimer = 0;
let historyAutosaveBound = false;
let persistListenersBound = false;
let cutListListenersBound = false;
let cutListArrowScope = false;
let cutListScrollRaf = 0;
let cutListScrollQuiet = false;
let cutListWindowKey = "";
let cutMembersListenersBound = false;
let confirmedPanelDragState = null;
let confirmedPanelDragGhostEl = null;
let suppressTimelineInsertClick = false;
let suppressConfirmedPanelDragClick = false;
let panelPlacementListenersBound = false;
let panelListListenersBound = false;
let highlightedCutPanelId = null;
let cutPanelListCutId = null;
let rushWindowBusy = false;
let rushWindowPending = null;
const projectOpGate = createProjectOpGate();
let projectsBusy = false;
let persistRetryBusy = false;

const failedThumbnailIds = new Set();
const missingMediaIds = new Set();
const selectedDraftIdsForCut = new Set();
const selectedPoolPanelIds = new Set();
let refreshingPoolThumbnailId = null;
const timelineDrafts = new Map();
const timelineDurationDrafts = new Map();
const timelineAddDrafts = new Map();

const viewer = createPdfViewer(canvas, viewerEl);
const panelStore = guardMutatingMethods(createPanelStore(), [
  "add",
  "addMedia",
  "updateGeometry",
  "restore",
  "remove",
  "clear",
]);
const panelMediaStore = guardMutatingMethods(createPanelMediaStore(), [
  "set",
  "delete",
  "clear",
]);
const panelSnapshotPilot = createPanelSnapshotPilot();
let snapshotSchemaRequired = false;
let snapshotFixRunning = null;
const snapshotFixQueue = new Set();
const snapshotFixEpoch = new Map();
const panelImageProvider = createPanelImageProvider({
  getPdfDocument: () => session?.document ?? null,
  getPdfIdentity: () => session?.sourcePdfSha256 ?? "",
  mediaStore: panelMediaStore,
  snapshotPilot: panelSnapshotPilot,
});
const panelExportBusy = createPanelExportBusy();
const cutStore = guardMutatingMethods(createCutStore(), [
  "add",
  "restore",
  "update",
  "remove",
  "clear",
  "removePanelFromAll",
  "appendPanel",
  "removePanel",
]);
const timelineStore = guardMutatingMethods(createTimelineStore(), [
  "create",
  "clear",
  "removeByCutId",
  "addPlacement",
  "updatePlacement",
  "removePlacement",
  "removePlacementsByPanelId",
  "replacePlacements",
  "restorePlacements",
  "removePanelFromAll",
  "clampToDuration",
]);
const motionStore = guardMutatingMethods(createMotionStore(), [
  "upsert",
  "remove",
  "removeByCutId",
  "removePanelFromAll",
  "clear",
]);
const thumbnailCache = createThumbnailCache();
const thumbnailQueue = createThumbnailQueue({
  concurrency: THUMBNAIL_CONCURRENCY,
  generate: (job) => generateThumbnailJob(job),
});
const rushImageCache = createRushImageCache();
const history = createHistory();
const drawingEditor = createDrawingEditor();
let drawingApplyDone = Promise.resolve();
let resolveDrawingApplyDone = null;

function armDrawingApplyWait() {
  drawingApplyDone = new Promise((resolve) => {
    resolveDrawingApplyDone = resolve;
  });
}

function finishDrawingApplyWait() {
  resolveDrawingApplyDone?.();
  resolveDrawingApplyDone = null;
  drawingApplyDone = Promise.resolve();
}
function refreshPanelLinkEdit(session) {
  const panelId = session?.status === "linked" ? session.panelId : null;
  if (panelId) {
    invalidatePanelImages(panelId);
    const panel = panelStore.getById(panelId);
    if (panel) requestThumbnail(panel);
    if (isPdfPanel(panel)) invalidateSnapshotForEdit(panelId);
  }
  syncCutGroups({ keepAssignments: true });
  selectedDraftId = selectDraftId(autoAcquireDrafts, selectedDraftId);
  refreshAcquireDraftOverlay();
  syncPanels();
  renderMotionEditor();
  markRushDirty();
  scheduleDraftSave();
  updateHistoryButtons();
}

const panelLinkGesture = createPanelLinkGesture({
  getDrafts: () => autoAcquireDrafts,
  getPanels: () => panelStore.listAll(),
  cutStore,
  motionStore,
  panelStore,
  history,
  setDrafts(next) {
    autoAcquireDrafts = next;
  },
  afterApply: refreshPanelLinkEdit,
});
const overlay = createPanelOverlay(overlayEl, {
  isEnabled: () =>
    document.body.dataset.state === "viewing" &&
    Boolean(session) &&
    canEditProduction() &&
    manualAcquireUnlocked,
  isDraftEditing: () =>
    document.body.dataset.state === "viewing" &&
    Boolean(session) &&
    canEditProduction() &&
    autoAcquireDrafts.length > 0,
  getPageNumber: () => session?.currentPage ?? null,
  onCreate(rect) {
    registerProvisionalFrameFromRect(rect, { returnToFrame: true });
  },
  onSelectDraft(draftId) {
    selectedDraftId = selectDraftId(autoAcquireDrafts, draftId);
    syncAutoAcquireUi();
    renderPanelList();
    scrollSelectedDraftListItemIntoView();
  },
  onDraftGeometryChange(draftId, rect) {
    applyDraftGeometry(draftId, rect);
    scheduleDraftThumbnailRefresh(draftId);
  },
  onDraftGestureStart(draftId) {
    panelLinkGesture.start(draftId);
  },
  onDraftGesturePreview(draftId, rect) {
    return panelLinkGesture.preview(draftId, rect);
  },
  onDraftGestureCommit(draftId, rect) {
    const result = panelLinkGesture.commit(draftId, rect);
    if (!result?.ok) {
      refreshAcquireDraftOverlay();
      if (result?.reason) setPanelPlaceMessage(result.reason);
      return;
    }
    if (result.status === "ambiguous" && result.reason) {
      setPanelPlaceMessage(result.reason);
    }
    if (result.committed) scheduleDraftThumbnailRefresh(draftId);
  },
  onDraftGestureCancel() {
    panelLinkGesture.cancel();
    refreshAcquireDraftOverlay();
  },
});
const insertMenuEl = document.createElement("div");
insertMenuEl.className = "cut-timeline-insert-menu";
insertMenuEl.hidden = true;
cutTimelineStripEl.append(insertMenuEl);

const cutTimelineEditor = createTimelineEditor(cutTimelineStripEl, {
  onPreview({ placementId, startFrame, durationFrames, candidateFrame }) {
    previewStartFrameInput(placementId, startFrame ?? candidateFrame);
    if (Number.isInteger(durationFrames)) {
      previewDurationInput(placementId, durationFrames);
    }
  },
  onCommit(payload) {
    commitCutTimelineDrag(payload);
  },
  onCancel({ placementId, savedFrame, savedStartFrame, savedDurationFrames }) {
    restoreStartFrameInput(placementId, savedStartFrame ?? savedFrame);
    if (Number.isInteger(savedDurationFrames)) {
      restoreDurationInput(placementId, savedDurationFrames);
    }
  },
  onSelect({ placementId, panelId }) {
    closeInsertMenu();
    selectTimelinePlacement({ placementId, panelId });
  },
  onNumericCommit(payload) {
    commitTimelineNumeric(payload);
  },
  onTrackPreview({ frame }) {
    previewMemberPlace(frame);
  },
  onTrackPlace({ frame }) {
    if (suppressTimelineInsertClick || confirmedPanelDragState) {
      return;
    }
    placeSelectedMemberAtFrame(frame);
  },
  onInsertPlus({ frame }) {
    if (suppressTimelineInsertClick || confirmedPanelDragState) {
      return;
    }
    openInsertMenu(frame);
  },
  onInsertCancel() {
    closeInsertMenu({ unlock: false });
  },
  onVisibleEditChange() {
    noteVisibleProductionEdit();
  },
});
const motionEditor = createMotionEditor(motionEditorEl, {
  onSelect({ panelId }) {
    selectTimelinePanel(panelId);
  },
  onCommit(payload) {
    commitMotionChange(payload);
  },
  onDelete(payload) {
    deleteMotion(payload);
  },
  onVisibleEditChange() {
    noteVisibleProductionEdit();
  },
});

function setState(state, message) {
  document.body.dataset.state = state;
  const text = message == null ? "" : String(message);
  statusEl.textContent = text;
  statusEl.hidden = text.trim() === "";
  updatePlaceUi();
  syncProductionPermissionUi();
}

function rejectReadOnlyEdit() {
  if (canEditProduction()) {
    return false;
  }
  showPersistToast(readOnlyEditMessage());
  return true;
}

function rejectReadOnlyExport() {
  if (canExportProduction()) {
    return false;
  }
  const message = exportBlockedMessage();
  showPersistToast(message);
  setProjectsStatus(message);
  return true;
}

function rejectReadOnlyPersist() {
  if (canPersistProduction()) {
    return false;
  }
  const message = persistBlockedMessage();
  showPersistToast(message);
  setProjectsStatus(message);
  return true;
}

export function syncProductionPermissionUi() {
  const editable = canEditProduction();
  const exportable = canExportProduction();
  const persistable = canPersistProduction();
  const demo = isDemoSession();
  document.body.dataset.sessionMode = demo ? "demo" : "production";
  document.body.dataset.productionEdit = editable ? "true" : "false";
  document.body.dataset.productionExport = exportable ? "true" : "false";
  document.body.dataset.productionPersist = persistable ? "true" : "false";
  const demoNote = document.querySelector("#demo-session-note");
  if (demoNote) {
    demoNote.hidden = !demo;
  }
  const demoEnd = document.querySelector("#demo-end-button");
  if (demoEnd) {
    demoEnd.hidden = !demo;
  }
  const demoEdition = document.querySelector("#demo-edition-label");
  if (demoEdition) {
    demoEdition.hidden = !demo;
  }
  if (projectsButton) {
    projectsButton.hidden = demo;
  }
  if (demo) {
    if (saveStatusEl) {
      saveStatusEl.hidden = true;
    }
    if (saveBackupHintEl) {
      saveBackupHintEl.hidden = true;
    }
    if (persistRetryButton) {
      persistRetryButton.hidden = true;
    }
  }
  const banner = document.querySelector("#license-banner");
  if (banner) {
    const text = licenseBannerText();
    const show = shouldShowLicenseBanner();
    banner.hidden = !show;
    banner.textContent = show ? text : "";
  }
  const reactivateRow = document.querySelector("#license-reactivate-row");
  if (reactivateRow) {
    reactivateRow.hidden = !shouldShowLocalReactivationAction();
  }
  if (pdfInput) {
    pdfInput.disabled = !editable && !session;
  }
  if (cutNumberInput) {
    cutNumberInput.disabled = !editable;
  }
  if (cutDurationInput) {
    cutDurationInput.disabled = !editable;
  }
  if (cutDurationSecondsInput) {
    cutDurationSecondsInput.disabled = !editable;
  }
  if (cutDurationFramesInput) {
    cutDurationFramesInput.disabled = !editable;
  }
  if (detailCutNumberInput) {
    detailCutNumberInput.disabled = !editable;
  }
  if (detailCutDurationInput) {
    detailCutDurationInput.disabled = !editable;
  }
  if (detailCutDurationSecondsInput) {
    detailCutDurationSecondsInput.disabled = !editable;
  }
  if (detailCutDurationFramesInput) {
    detailCutDurationFramesInput.disabled = !editable;
  }
  if (cutAddSelectedButton) {
    cutAddSelectedButton.disabled = !editable;
  }
  if (cutDeleteButton) {
    cutDeleteButton.disabled = !editable;
  }
  syncCutTimelineOps(editable);
  if (projectsNewPdfInput) {
    projectsNewPdfInput.disabled = !editable;
  }
  const projectsImport = document.querySelector("#projects-import");
  if (projectsImport) {
    projectsImport.disabled = !editable;
  }
  if (timesheetEpisodeInput) {
    timesheetEpisodeInput.disabled = !editable;
  }
  if (timesheetTitleInput) {
    timesheetTitleInput.disabled = !editable;
  }
  updatePlaceUi();
  updateSaveActionState();
  updateExportUi();
  updateTimesheetUi();
  renderPanelList();
}

function showPageInfo(currentPage, pageCount, { force = false } = {}) {
  if (!pageJumpEl || !pageCountEl) {
    return;
  }
  if (!Number.isInteger(pageCount) || pageCount < 1 || !Number.isInteger(currentPage)) {
    pageJumpEl.value = "";
    pageJumpEl.disabled = true;
    pageCountEl.textContent = "";
    return;
  }
  pageJumpEl.disabled = false;
  pageJumpEl.min = "1";
  pageJumpEl.max = String(pageCount);
  if (!force && document.activeElement === pageJumpEl) {
    pageCountEl.textContent = String(pageCount);
    return;
  }
  pageJumpEl.value = String(pageScrubberValue(currentPage, pageCount));
  pageCountEl.textContent = String(pageCount);
}

function commitPageJump() {
  if (!session) {
    showPageInfo(null, null, { force: true });
    return;
  }
  const parsed = Number.parseInt(String(pageJumpEl?.value ?? ""), 10);
  if (!Number.isInteger(parsed)) {
    showPageInfo(session.currentPage, session.pageCount, { force: true });
    return;
  }
  const page = pageScrubberValue(parsed, session.pageCount);
  void goToPage(page).then(() => {
    showPageInfo(session?.currentPage, session?.pageCount, { force: true });
    updatePager();
  });
}

function updatePager() {
  if (!session) {
    showPageInfo(null, null, { force: true });
    prevButton.disabled = true;
    nextButton.disabled = true;
    applyPageScrubberState(pageScrubberEl, { loaded: false });
    syncAutoAcquireUi();
    return;
  }

  prevButton.disabled = session.currentPage <= 1;
  nextButton.disabled = session.currentPage >= session.pageCount;
  if (scrubberPointerActive) {
    previewPageFromScrubber();
    syncAutoAcquireUi();
    return;
  }
  showPageInfo(session.currentPage, session.pageCount);
  applyPageScrubberState(pageScrubberEl, {
    loaded: true,
    pageCount: session.pageCount,
    currentPage: session.currentPage,
  });
  syncAutoAcquireUi();
  updateViewZoomUi();
  refreshSavedTimeResearchView({
    pageNumber: session.currentPage,
    pdfSha: session.sourcePdfSha256 ?? "",
  });
}

function applyCurrentViewZoom() {
  pageViewZoom = applyViewZoom({
    stageEl: pageStageEl,
    boxEl: pageZoomBoxEl,
    viewerEl,
    canvasEl: canvas,
    zoom: pageViewZoom,
  });
  updateViewZoomUi();
}

function updateViewZoomUi() {
  const viewing = document.body.dataset.state === "viewing" && Boolean(session);
  if (viewZoomLabelEl) {
    viewZoomLabelEl.textContent = formatViewZoomLabel(pageViewZoom);
  }
  if (viewZoomOutButton) {
    viewZoomOutButton.disabled = !viewing || pageViewZoom <= 0.5;
  }
  if (viewZoomInButton) {
    viewZoomInButton.disabled = !viewing || pageViewZoom >= 3;
  }
  if (viewZoomFitButton) {
    viewZoomFitButton.disabled = !viewing;
  }
}

function changeViewZoom(nextZoom) {
  const preserveCenter = nextZoom !== VIEW_ZOOM_FIT;
  pageViewZoom = applyCenteredViewZoom({
    stageEl: pageStageEl,
    boxEl: pageZoomBoxEl,
    viewerEl,
    canvasEl: canvas,
    zoom: nextZoom,
    preserveCenter,
  }).zoom;
  updateViewZoomUi();
}

function previewPageFromScrubber() {
  if (!session) {
    showPageInfo(null, null, { force: true });
    return;
  }
  const preview = parseScrubberPage(pageScrubberEl?.value, session.pageCount)
    ?? session.currentPage;
  showPageInfo(preview, session.pageCount, { force: true });
}

function requestLiveScrubberPage() {
  if (!session) {
    return;
  }
  const page = parseScrubberPage(pageScrubberEl?.value, session.pageCount);
  if (page == null) {
    return;
  }
  livePageRequester.request(page);
}

function navigateFromPageScrubber() {
  livePageRequester.flush();
  if (!session) {
    applyPageScrubberState(pageScrubberEl, { loaded: false });
    showPageInfo(null, null, { force: true });
    return;
  }
  const page = parseScrubberPage(pageScrubberEl?.value, session.pageCount);
  if (page == null) {
    updatePager();
    return;
  }
  void goToPage(page).then(() => {
    updatePager();
  });
}

function updateHistoryButtons() {
  const editable = canEditProduction();
  undoButton.disabled = !editable || !history.canUndo();
  redoButton.disabled = !editable || !history.canRedo();
  undoButton.title = history.peekUndo()?.label
    ? `Undo: ${history.peekUndo().label}`
    : "Undo";
  redoButton.title = history.peekRedo()?.label
    ? `Redo: ${history.peekRedo().label}`
    : "Redo";
}

function syncAcquireModeEmphasis() {
  const viewing = document.body.dataset.state === "viewing" && Boolean(session);
  autoAcquireButton?.classList.toggle("is-mode-emphasis", false);
  const emphasizeManual = viewing && manualPlaceModeChosen;
  placeModeFrameButton?.classList.toggle(
    "is-mode-emphasis",
    emphasizeManual && panelPlaceMode === "frame",
  );
  placeModeDragButton?.classList.toggle(
    "is-mode-emphasis",
    emphasizeManual && panelPlaceMode === "drag",
  );
  document
    .querySelector(".place-modes")
    ?.classList.toggle("is-manual-mode-chosen", emphasizeManual);
}

function updatePlaceUi() {
  placeModeFrameButton?.setAttribute(
    "aria-pressed",
    manualAcquireUnlocked && panelPlaceMode === "frame" ? "true" : "false",
  );
  placeModeDragButton?.setAttribute(
    "aria-pressed",
    manualAcquireUnlocked && panelPlaceMode === "drag" ? "true" : "false",
  );
  const frame = overlay.getFrame();
  if (aspectLockInput && frame && aspectLockInput.checked !== Boolean(frame.aspectLocked)) {
    overlay.setAspectLocked(aspectLockInput.checked);
  }
  const canUseSession =
    document.body.dataset.state === "viewing" && Boolean(session);
  const editable = canUseSession && canEditProduction();
  updateCutMediaActions();
  syncAutoAcquireUi(editable);
  syncAcquireModeEmphasis();
  updateHistoryButtons();
}

function hideAcquireProgressUi() {
  if (acquireProgressEl) acquireProgressEl.hidden = true;
}

function showAcquireProgressUi(view) {
  if (!acquireProgressEl) return;
  const percent = Number.isFinite(view?.percent) ? view.percent : 0;
  acquireProgressEl.hidden = false;
  acquireProgressEl.setAttribute("aria-valuemin", "0");
  acquireProgressEl.setAttribute("aria-valuemax", "100");
  acquireProgressEl.setAttribute("aria-valuenow", String(percent));
  if (acquireProgressPercentEl) acquireProgressPercentEl.textContent = `${percent}%`;
  if (acquireProgressFillEl) acquireProgressFillEl.style.width = `${percent}%`;
  if (acquireProgressPhaseEl) acquireProgressPhaseEl.textContent = view?.headline ?? "";
  if (acquireProgressCountEl) acquireProgressCountEl.textContent = view?.countLine ?? "";
  if (acquireProgressElapsedEl) acquireProgressElapsedEl.textContent = view?.elapsedLine ?? "";
  if (acquireProgressRemainingEl) acquireProgressRemainingEl.textContent = view?.remainingLine ?? "残り 計算中";
}

function setPanelPlaceMessage(message, { info = false, hideProgress } = {}) {
  const shouldHide =
    hideProgress === true || (hideProgress !== false && !autoAcquireBusy);
  if (shouldHide) hideAcquireProgressUi();
  const poolMessage = document.querySelector("#panel-pool-message");
  if (poolMessage) poolMessage.textContent = info ? "" : (message ?? "");
  if (panelPlaceMessageEl) {
    panelPlaceMessageEl.textContent = message ?? "";
    panelPlaceMessageEl.classList.toggle("is-info", Boolean(info && message));
  }
}

function isAutoAcquireHost() {
  if (globalThis.__CONTE_RUSH_WEB_DEMO === true) {
    return false;
  }
  return locationIsAutoAcquireHost(window.location);
}

function isResearchAcquireHost() {
  if (globalThis.__CONTE_RUSH_WEB_DEMO === true) {
    return false;
  }
  return isAutoAcquireHost() || isTauriDebugResearchHost(window.location);
}

function rangeRegistrationAccessContext() {
  return {
    authState: document.body?.dataset?.authState ?? "",
    access: document.body?.dataset?.access ?? "",
    locationLike: window.location,
    sessionMode: isDemoSession()
      ? "demo"
      : document.body?.dataset?.sessionMode ?? "production",
  };
}

function canUseRangeRegistration() {
  return canUseProvisionalRangeRegistration(rangeRegistrationAccessContext());
}

function syncAutoAcquireUi(editable = canEditProduction()) {
  const viewing = document.body.dataset.state === "viewing" && Boolean(session);
  const featureOn = isAutoAcquireEnabled();
  const extraHost = isAutoAcquireHost();
  const rangeAccess = canUseRangeRegistration();
  const show = featureOn && viewing;
  const completed = autoAcquireCompleted;
  const busy = autoAcquireBusy;
  const hasDrafts = autoAcquireDrafts.length > 0;
  const addShow = show && completed;
  const deleteShow = addShow && hasDrafts;
  const discardShow = extraHost && viewing && hasDrafts;
  const manualPlaceAvailable = viewing && editable && !busy;
  const manualCropAllowed = manualPlaceAvailable && manualAcquireUnlocked;
  const acquireLocked = completed && !needsProvisionalDiagnosisRerun();
  if (autoAcquireRoot) {
    autoAcquireRoot.hidden = !show;
  }
  if (autoAcquireButton) {
    autoAcquireButton.hidden = !show;
    autoAcquireButton.disabled = !show || !editable || busy || acquireLocked;
  }
  if (autoAcquireAddFrameButton) {
    autoAcquireAddFrameButton.hidden = !addShow;
    autoAcquireAddFrameButton.disabled =
      !addShow || !editable || busy || displayedAcquirePage() == null;
  }
  if (autoAcquireDeleteFrameButton) {
    const canDelete = Boolean(selectedDraftOnDisplayedPage());
    autoAcquireDeleteFrameButton.hidden = !deleteShow;
    autoAcquireDeleteFrameButton.disabled =
      !deleteShow || !editable || busy || !canDelete;
  }
  if (autoAcquireDiscardButton) {
    autoAcquireDiscardButton.hidden = !discardShow;
    autoAcquireDiscardButton.disabled = !discardShow || busy || !hasDrafts;
  }
  if (rangeReviewLimitInput) {
    rangeReviewLimitInput.disabled = busy || !rangeAccess;
    rangeReviewLimitInput.closest(".range-review-limit")?.toggleAttribute("hidden", !rangeAccess || !show);
  }
  const rangePlay = document.querySelector("#range-registration-play");
  if (rangePlay) {
    rangePlay.disabled = !rangeAccess || !editable || busy || !viewing;
  }
  const researchPlay = document.querySelector("#research-preview-play");
  if (researchPlay) {
    researchPlay.disabled = !rangeAccess || !editable || busy || !viewing;
  }
  if (autoAcquireStopButton) {
    autoAcquireStopButton.hidden = !show || !busy;
    autoAcquireStopButton.disabled = !busy;
  }
  for (const input of [rangeReviewFromInput, rangeReviewToInput]) {
    if (!input) continue;
    input.disabled = busy;
  }
  if (autoAcquireAllRadio) {
    autoAcquireAllRadio.disabled = true;
  }
  if (autoAcquireRangeRadio) {
    autoAcquireRangeRadio.disabled = true;
  }
  const pageCount = session?.pageCount;
  if (autoAcquireAllLabel) {
    autoAcquireAllLabel.textContent = formatAllPagesLabel(pageCount);
  }
  for (const input of [autoAcquireFromInput, autoAcquireToInput]) {
    if (!input) {
      continue;
    }
    input.disabled = true;
  }
  if (manualPlaceToggle) {
    manualPlaceToggle.hidden = true;
    manualPlaceToggle.setAttribute("aria-expanded", "false");
  }
  if (manualPlaceEl) {
    manualPlaceEl.hidden = false;
  }
  if (placeModeFrameButton) {
    placeModeFrameButton.disabled = !manualPlaceAvailable;
  }
  if (placeModeDragButton) {
    placeModeDragButton.disabled = !manualPlaceAvailable;
  }
  if (aspectLockInput) {
    aspectLockInput.disabled = !manualPlaceAvailable;
  }
  if (capturePanelButton) {
    capturePanelButton.disabled = !manualPlaceAvailable || !overlay.getFrame();
  }
  if (addSelectionFrameButton) {
    addSelectionFrameButton.disabled = !manualPlaceAvailable;
  }
  if (deleteSelectionFrameButton) {
    deleteSelectionFrameButton.disabled =
      !manualPlaceAvailable || !provisionalDeleteTarget();
  }
  overlayEl.classList.toggle("is-manual-collapsed", false);
  overlayEl.classList.toggle("is-manual-idle", viewing && !manualAcquireUnlocked);
  overlay.setEnabled(manualCropAllowed);
}

function readAutoAcquireSelection(pageCount) {
  if (autoAcquireRangeRadio?.checked) {
    return {
      mode: "range",
      start: Number(autoAcquireFromInput?.value),
      end: Number(autoAcquireToInput?.value),
      pageCount,
    };
  }
  return { mode: "all", pageCount };
}

function loadAutoAcquireDetector() {
  if (!autoAcquireDetectorPromise) {
    autoAcquireDetectorPromise = Promise.all([
      import("./auto-acquire/page-range.js"),
      import("./auto-acquire/detect-picture-frames.js"),
      import("./auto-acquire/shared-format.js"),
      import("./auto-acquire/shared-picture-rows.js"),
    ]).then(([rangeMod, detectMod, formatMod, rowMod]) => ({
      parsePageSelection: rangeMod.parsePageSelection,
      detectPageFrames: detectMod.detectPageFrames,
      detectPageFramesDetailed: detectMod.detectPageFramesDetailed,
      detectRowsInPictureColumn: detectMod.detectRowsInPictureColumn,
      applySharedStoryboardFormat: formatMod.applySharedStoryboardFormat,
      applySharedPicturePerPageRows: rowMod.applySharedPicturePerPageRows,
      sharedFormatSummary: formatMod.sharedFormatSummary,
    }));
  }
  return autoAcquireDetectorPromise;
}

function yieldAutoAcquireUi() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function detectionRasterFingerprint(imageData) {
  const data = imageData?.data;
  if (!data) return null;
  let sample = data.length >>> 0;
  for (let i = 0; i < data.length; i += 4096) {
    sample = (Math.imul(sample, 33) + data[i]) >>> 0;
  }
  return { bytes: data.length, sample };
}

async function inspectPageRasterForDetection(pdfDocument, pageNumber) {
  const page = await pdfDocument.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: AUTO_ACQUIRE_RENDER_SCALE });
    return {
      width: Math.max(1, Math.floor(viewport.width)),
      height: Math.max(1, Math.floor(viewport.height)),
    };
  } finally {
    if (typeof page.cleanup === "function") {
      try {
        page.cleanup();
      } catch {
        /* inspect-only page; document stays open */
      }
    }
  }
}

async function renderPageImageDataForDetection(pdfDocument, pageNumber, purpose = "detection") {
  const started = performance.now();
  const page = await pdfDocument.getPage(pageNumber);
  const afterGetPage = performance.now();
  const viewport = page.getViewport({ scale: AUTO_ACQUIRE_RENDER_SCALE });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const afterCanvas = performance.now();
  await page.render({ canvasContext: context, viewport }).promise;
  const afterRender = performance.now();
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const afterCopy = performance.now();
  noteRasterPerf249({
    kind: "page-render",
    pageNumber,
    purpose,
    scale: AUTO_ACQUIRE_RENDER_SCALE,
    ms: afterCopy - started,
    cache: "miss",
    width: canvas.width,
    height: canvas.height,
    extra: {
      getPageMs: Math.round(afterGetPage - started),
      canvasMs: Math.round(afterCanvas - afterGetPage),
      renderMs: Math.round(afterRender - afterCanvas),
      getImageDataMs: Math.round(afterCopy - afterRender),
      fingerprint: detectionRasterFingerprint(imageData),
    },
  });
  return { imageData, canvas, context, page };
}

function setPanelPlaceMode(nextMode) {
  if (autoAcquireBusy) {
    return;
  }
  panelPlaceMode = nextMode === "drag" ? "drag" : "frame";
  overlay.setMode(panelPlaceMode);
  updatePlaceUi();
}

function resetPanelPlaceState() {
  panelPlaceMode = "frame";
  manualPlaceModeChosen = false;
  manualAcquireUnlocked = false;
  manualPlaceExpanded = false;
  overlay.setMode("frame");
  aspectLockInput.checked = true;
  updatePlaceUi();
}

function initSelectionFrame() {
  overlay.resetFrame();
  aspectLockInput.checked = true;
  manualAcquireUnlocked = true;
  setPanelPlaceMode("frame");
}

function prepareFreshPdfPlaceUi() {
  manualPlaceModeChosen = false;
  manualAcquireUnlocked = false;
  updatePlaceUi();
}

function clonePanelData(panel) {
  return clonePanel(panel);
}

function clonePlacementData(placement) {
  const cloned = {
    id: placement.id,
    panelId: placement.panelId,
    startFrame: placement.startFrame,
  };
  if (Number.isInteger(placement?.durationFrames) && placement.durationFrames >= 1) {
    cloned.durationFrames = placement.durationFrames;
  }
  return cloned;
}

function clonePlacementList(placements) {
  return (placements ?? []).map(clonePlacementData);
}

function capturePanelSnapshot(panelId) {
  const panel = panelStore.getById(panelId);
  if (!panel) {
    return null;
  }
  const cutId = cutStore.findCutIdByPanelId(panelId);
  const cut = cutId ? cutStore.getById(cutId) : null;
  const timeline = cutId ? timelineStore.getByCutId(cutId) : null;
  const placements = (timeline?.placements ?? []).filter(
    (item) => item.panelId === panelId,
  );
  return {
    panel: clonePanelData(panel),
    media: panelMediaStore.get(panelId),
    index: panelStore.indexOf(panelId),
    cutId: cut?.id ?? null,
    panelIdsIndex: cut ? cut.panelIds.indexOf(panelId) : -1,
    placements: clonePlacementList(placements),
    motion: cutId ? motionStore.get(cutId, panelId) : null,
  };
}

function insertPanelIdAt(cutId, panelId, index) {
  const cut = cutStore.getById(cutId);
  if (!cut) {
    return false;
  }
  const ids = cut.panelIds.filter((id) => id !== panelId);
  const at = Math.min(Math.max(0, index), ids.length);
  ids.splice(at, 0, panelId);
  cutStore.update(cutId, { panelIds: ids });
  return true;
}

function restorePanelSnapshot(snapshot) {
  if (!snapshot?.panel) {
    return;
  }
  panelStore.restore(snapshot.panel, snapshot.index);
  if (snapshot.media) {
    panelMediaStore.set(snapshot.panel.id, snapshot.media);
  } else {
    panelMediaStore.delete(snapshot.panel.id);
  }
  if (snapshot.cutId) {
    insertPanelIdAt(snapshot.cutId, snapshot.panel.id, snapshot.panelIdsIndex);
    const cut = cutStore.getById(snapshot.cutId);
    if (cut && Array.isArray(snapshot.placements)) {
      for (const placement of snapshot.placements) {
        timelineAddDrafts.set(snapshot.panel.id, String(placement.startFrame));
        rememberPlacementDrafts(placement);
        const result = timelineStore.addPlacement(
          cut.id,
          {
            id: placement.id,
            panelId: placement.panelId,
            startFrame: placement.startFrame,
            durationFrames: placement.durationFrames,
          },
          cut,
        );
        if (!result.ok) {
          setTimelineMessage(result.message);
        }
      }
    }
    if (snapshot.motion) {
      motionStore.upsert(snapshot.cutId, snapshot.motion);
    }
  }
  failedThumbnailIds.delete(snapshot.panel.id);
  requestThumbnail(snapshot.panel);
  markRushDirty();
  syncPanels();
}

function removePanelInternal(panelId) {
  cutStore.removePanelFromAll(panelId);
  timelineStore.removePanelFromAll(panelId);
  motionStore.removePanelFromAll(panelId);
  if (selectedTimelinePanelId === panelId) {
    selectedTimelinePanelId = null;
  }
  if (highlightedCutPanelId === panelId) {
    highlightedCutPanelId = null;
  }
  if (selectedPlacementId) {
    const remainingCuts = cutStore.listAll();
    const stillThere = remainingCuts.some((cut) =>
      timelineStore.getPlacementById(cut.id, selectedPlacementId),
    );
    if (!stillThere) {
      selectedPlacementId = null;
    }
  }
  panelStore.remove(panelId);
  panelMediaStore.delete(panelId);
  forgetPersistedSnapshot(panelId);
  cancelQueuedThumbnail(panelId);
  thumbnailCache.delete(panelId);
  rushImageCache.delete(panelId);
  failedThumbnailIds.delete(panelId);
  timelineAddDrafts.delete(panelId);
  markRushDirty();
  syncPanels();
}

async function registerPanel(rect, { returnToFrame = false } = {}) {
  if (rejectReadOnlyEdit()) {
    return null;
  }
  if (!session?.document || !rect) {
    return null;
  }
  const panel = panelStore.add({
    pageNumber: rect.pageNumber,
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  });
  if (!panel?.id) {
    return null;
  }
  try {
    const media = await cropPanelImageToIndependentPng(session.document, {
      pageNumber: rect.pageNumber,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    });
    const stored = panelMediaStore.set(panel.id, {
      kind: PANEL_CANONICAL_PNG_KIND,
      blob: media.blob,
      mimeType: media.mimeType,
      width: media.width,
      height: media.height,
    });
    if (!stored) {
      throw new Error("確定Panelの画像を保存できませんでした。");
    }
    forgetPersistedSnapshot(panel.id);
  } catch (error) {
    console.error(error);
    panelStore.remove(panel.id);
    panelMediaStore.delete(panel.id);
    setPanelPlaceMessage(error.message || "確定Panelの画像を切り出せませんでした。");
    return null;
  }
  const snapshot = capturePanelSnapshot(panel.id);
  history.push({
    label: "Panelを追加",
    undo() {
      removePanelInternal(panel.id);
    },
    redo() {
      restorePanelSnapshot(snapshot);
    },
  });
  markRushDirty();
  requestThumbnail(panel);
  syncPanels();
  if (returnToFrame) {
    setPanelPlaceMode("frame");
  }
  updateHistoryButtons();
  updateCutMediaActions();
  return panel;
}

function syncCutGroups({ keepAssignments = false } = {}) {
  cutGroupSession.replaceDrafts(autoAcquireDrafts, { keepAssignments });
  renderCutGroupsDev();
}

function renderCutGroupsDev() {
  const root = document.querySelector("#cut-groups-dev");
  if (!root) return;
  if (!isResearchAcquireHost()) {
    root.hidden = true;
    return;
  }
  const current = cutGroupSession.current();
  const summary = document.querySelector("#cut-groups-dev-summary");
  const list = document.querySelector("#cut-groups-dev-list");
  const analysisSummary = document.querySelector("#cut-analysis-dev-summary");
  const groupLinesSummary = document.querySelector("#cut-group-lines-dev-summary");
  if (summary) summary.textContent = formatCutGroupSummary(current);
  if (analysisSummary) analysisSummary.textContent = formatCutAnalysisSummary(localCutAnalysis);
  if (groupLinesSummary) groupLinesSummary.textContent = `Cutグループ一覧 ${current.groups.length}件`;
  const analysisLines = formatCutAnalysisLines(localCutAnalysis);
  if (list) {
    list.replaceChildren();
    for (const line of formatCutGroupLines(current)) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
  }
  const analysisList = document.querySelector("#cut-analysis-dev-list");
  if (analysisList) {
    analysisList.replaceChildren();
    for (const line of analysisLines) {
      const item = document.createElement("li");
      item.textContent = line;
      analysisList.append(item);
    }
  }
  root.hidden = current.groups.length === 0
    && analysisLines.length === 0
    && localResearchTrace.length === 0
    && !provisionalDevReport?.enabled;
  renderProvisionalDevDiagnosis();
  renderResearchPreviewDev();
}

function isProvisionalDevFlagOn() {
  try {
    return globalThis.__CONTE_RUSH_CUT_PROVISIONAL_DEV_INTEGRATION === true
      && isResearchAcquireHost();
  } catch {
    return false;
  }
}

function isProvisionalRegistrationHostAllowed() {
  return isResearchAcquireHost() || isFreeMacRegistrationAllowed();
}

function needsProvisionalDiagnosisRerun() {
  return isProvisionalDevFlagOn()
    && isProvisionalDevRegisterEnabled({ hostAllowed: isResearchAcquireHost() })
    && !provisionalDevReport?.enabled
    && autoAcquireDrafts.length > 0;
}

function isT5DetectLocalsReuseLive() {
  if (!isProvisionalDevFlagOn()) return false;
  try {
    if (globalThis.__CONTE_RUSH_T5_DETECT_LOCALS_REUSE === false) return false;
  } catch {
    return false;
  }
  return isT5DetectLocalsReuseEnabled({ reuseDetectLocals: true });
}

const TRACE_150_590_LS = "conte-rush-150-590-trace";

function countDetectPackStartLocals(packs) {
  let n = 0;
  for (const pack of packs ?? []) {
    for (const row of pack?.locals ?? []) {
      if (row?.researchCandidate === true || row?.startCandidate === true) n += 1;
    }
  }
  return n;
}

function detectPackRowN(packs) {
  return (packs ?? []).reduce((sum, pack) => sum + (pack?.locals?.length ?? 0), 0);
}

function persistTrace150590(patch) {
  let prev = {};
  try {
    const cur = globalThis.__CONTE_RUSH_150_590_TRACE;
    if (cur && typeof cur === "object") prev = cur;
  } catch {
    prev = {};
  }
  const next = { ...prev, ...patch, t: new Date().toISOString() };
  try {
    globalThis.__CONTE_RUSH_150_590_TRACE = next;
  } catch {
    /* diagnosis only */
  }
  try {
    if (globalThis.__CONTE_RUSH_WEB_DEMO === true) {
      return;
    }
    localStorage.setItem(TRACE_150_590_LS, JSON.stringify(next));
  } catch {
    /* diagnosis only */
  }
}

function markE2e246(stage, extra = {}) {
  try {
    if (!isAutoAcquireHost()) return;
    const mem = performance.memory;
    const log = globalThis.__CONTE_RUSH_E2E_246 ?? { startedAt: Date.now(), marks: [] };
    log.marks.push({
      stage,
      t: Date.now(),
      elapsedMs: Date.now() - log.startedAt,
      heapUsed: mem?.usedJSHeapSize ?? null,
      ...extra,
    });
    globalThis.__CONTE_RUSH_E2E_246 = log;
  } catch {
    /* localhost diagnosis only */
  }
}

function renderProvisionalDevDiagnosis() {
  const summary = document.querySelector("#cut-provisional-dev-summary");
  const list = document.querySelector("#cut-provisional-dev-list");
  const lines = Array.isArray(provisionalDevReport?.lines)
    ? provisionalDevReport.lines
    : ["開発用暫定経路: OFF（現行の仮Frame・Cutグループのまま）"];
  if (summary) {
    if (provisionalDevReport?.enabled) {
      summary.textContent = `開発用 暫定Cut/Panel 確定${provisionalDevReport.confirmedN} / 暫定${provisionalDevReport.provisionalN}`;
    } else if (provisionalDevReport?.reason === "restored-frames-pipeline-not-kept") {
      summary.textContent = `開発用 暫定Cut/Panel 未保持（仮Frame ${provisionalDevReport.restoredFrameN ?? 0}）`;
    } else if (provisionalDevReport?.reason === "pipeline-error") {
      summary.textContent = "開発用 暫定Cut/Panel 診断失敗";
    } else {
      summary.textContent = "開発用 暫定Cut/Panel OFF";
    }
  }
  if (list) {
    list.replaceChildren();
    for (const line of lines) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
  }
}

function researchReviewNow() {
  return buildResearchReview({
    rows: localCutAnalysis.rows,
    numberReads: localCutNumberReads,
    manualFrames: researchManualFrames,
  });
}

function currentAdoptedDraftIds() {
  return adoptedDraftIdsFromPanels(
    panelStore.listAll().map((panel) => ({
      ...panel,
      sourceDraftId: sourceDraftIdOf(panel.sourceDraftId) ?? panel.sourceDraftId,
    })),
  );
}

function sidecarPreviewContext() {
  const reviewWindow = currentReviewWindow();
  return {
    pdfIdentity: session?.sourcePdfSha256 ?? "",
    projectId: currentProjectId,
    windowKey: reviewWindow.ok ? registrationKeyForWindow(reviewWindow) : null,
  };
}

function selectedDraftRecords() {
  return [...selectedDraftIdsForCut]
    .map((id) => findDraft(autoAcquireDrafts, id))
    .filter(Boolean);
}

function applyNewCutDurationDefault({ force = false } = {}) {
  if (!cutDurationSecondsInput || !cutDurationFramesInput) {
    return;
  }
  const current = readDurationFields(
    cutDurationSecondsInput,
    cutDurationFramesInput,
    cutDurationInput,
  );
  if (force || !current.ok) {
    applyDurationParts(
      cutDurationSecondsInput,
      cutDurationFramesInput,
      cutDurationInput,
      NEW_CUT_DURATION_FRAMES,
    );
  }
}

function cutFormIntentCommitArgs() {
  return {
    intent: cutFormIntent,
    reviewPreparingId: rangeReviewSession.preparingCandidateId,
    sidecarPreparingId: sidecarStartSession.preparingCandidateId,
    sidecarPreparedDraftId: sidecarStartSession.preparingDraftId,
    usedDraftIds: [...selectedDraftIdsForCut],
  };
}

function updateCutFormTarget() {
  const el = document.querySelector("#cut-form-target");
  if (el) {
    const selected = formatSelectedPanelSummary(selectedDraftRecords(), selectedPoolPanelIds.size);
    el.textContent = formatCutFormTargetLine(cutFormIntent, selected);
  }
  renderSelectedDraftsForCut();
  updateRequiredDraftWarning();
}

function setNextPanelStatus(message) {
  const el = document.querySelector("#cut-next-panel-status");
  if (el) el.textContent = message ?? "";
}

function updateRequiredDraftWarning() {
  const el = document.querySelector("#cut-required-warning");
  const restore = document.querySelector("#cut-restore-required");
  const warning = requiredDraftWarning(cutFormIntentCommitArgs());
  if (el) {
    el.hidden = !warning;
    el.textContent = warning ?? "";
  }
  if (restore) {
    const missing = (cutFormIntent.preparedDraftIds ?? []).some(
      (id) => id && !selectedDraftIdsForCut.has(id) && findDraft(autoAcquireDrafts, id),
    );
    restore.hidden = !warning || !missing;
  }
}

function unselectDraftForCut(draftId) {
  if (!draftId) return;
  selectedDraftIdsForCut.delete(draftId);
  renderPanelList();
}

function addNextPanelForCut() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const found = findNextUnusedDraft({
    drafts: autoAcquireDrafts,
    selectedIds: [...selectedDraftIdsForCut],
    adoptedIds: [],
  });
  if (!found.ok) {
    setNextPanelStatus(nextPanelMessage(found.reason));
    return;
  }
  selectedDraftIdsForCut.add(found.draft.id);
  setNextPanelStatus(
    Number.isInteger(found.draft.pageNumber)
      ? `次のPanelを追加しました（${found.draft.pageNumber}ページ）。`
      : "次のPanelを追加しました。",
  );
  renderPanelList();
}

function restoreRequiredDraftsForCut() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const adopted = currentAdoptedDraftIds();
  for (const id of cutFormIntent.preparedDraftIds ?? []) {
    if (!id || adopted.has(id)) continue;
    if (findDraft(autoAcquireDrafts, id)) selectedDraftIdsForCut.add(id);
  }
  setNextPanelStatus("");
  renderPanelList();
}

function beginManualCutForm({ keepSelection = false } = {}) {
  rangeReviewSession = clearReviewPreparing(rangeReviewSession);
  sidecarStartSession = clearSidecarStartPreparing(sidecarStartSession);
  cutFormIntent = emptyCutFormIntent();
  if (!keepSelection) {
    selectedDraftIdsForCut.clear();
    selectedPoolPanelIds.clear();
  }
  applyNewCutDurationDefault({ force: true });
  updateCutFormTarget();
}

function renderSelectedDraftsForCut() {
  const list = document.querySelector("#cut-selected-drafts");
  if (!list) return;
  const items = selectedDraftDisplayItems(selectedDraftRecords());
  list.replaceChildren();
  list.hidden = items.length === 0;
  const canEdit = canEditProduction();
  for (const item of items) {
    const row = document.createElement("li");
    row.className = "cut-selected-draft-row";
    row.dataset.draftId = item.draftId;
    if (item.pageNumber != null) row.dataset.pageNumber = String(item.pageNumber);
    if (item.rowNumber != null) row.dataset.rowNumber = String(item.rowNumber);
    const label = document.createElement("span");
    label.className = "cut-selected-draft-label";
    label.textContent = item.label;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "解除";
    remove.disabled = !canEdit;
    remove.setAttribute("aria-label", `${item.label}の選択を解除`);
    remove.addEventListener("click", () => {
      unselectDraftForCut(item.draftId);
    });
    row.append(remove, label);
    list.append(row);
  }
}

function focusPreparedDrafts(draftIds, startPage) {
  const first = (draftIds ?? []).find((id) => findDraft(autoAcquireDrafts, id)) ?? null;
  if (first) selectedDraftId = first;
  renderPanelList();
  updateCutFormTarget();
  const go = Number.isInteger(startPage)
    ? goToPage(startPage, { persist: false })
    : Promise.resolve();
  void Promise.resolve(go).finally(() => {
    renderPanelList();
    if (first) {
      ensurePanelListDraftVisible(first);
      scrollSelectedDraftListItemIntoView();
    }
    updateCutFormTarget();
  });
}

function appendSidecarStartPreview(list) {
  const preview = sidecarStartPreview(sidecarStartSession, sidecarPreviewContext());
  if (preview.noteOnly && preview.note) {
    const note = document.createElement("li");
    note.className = "sidecar-start-note";
    note.textContent = preview.note;
    list.append(note);
    return;
  }
  if (!preview.show) return;
  const heading = document.createElement("li");
  heading.className = "sidecar-start-heading";
  heading.textContent = SIDECAR_START_HEADING;
  list.append(heading);
  const explain = document.createElement("li");
  explain.className = "sidecar-start-note";
  explain.textContent = SIDECAR_START_NOTE;
  list.append(explain);
  const sessionNote = document.createElement("li");
  sessionNote.className = "sidecar-start-note";
  sessionNote.textContent = preview.note;
  list.append(sessionNote);
  const canEdit = canEditProduction();
  for (const entry of preview.candidates) {
    const state = sidecarStartState(entry, sidecarStartSession);
    const row = document.createElement("li");
    row.className = "sidecar-start-row";
    row.dataset.sidecarId = String(entry.candidateId);
    row.dataset.pageNumber = String(entry.pageNumber);
    row.dataset.rowNumber = String(entry.rowNumber);
    const label = document.createElement("div");
    label.className = "sidecar-start-label";
    label.textContent = formatSidecarStartLine(entry, state);
    row.append(label);
    const actions = document.createElement("div");
    actions.className = "sidecar-start-actions";
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className = `sidecar-start-item is-${state}`;
    confirm.dataset.sidecarId = String(entry.candidateId);
    confirm.dataset.pageNumber = String(entry.pageNumber);
    confirm.dataset.rowNumber = String(entry.rowNumber);
    confirm.textContent = `確認 ${entry.pageNumber}ページ${entry.rowNumber}行`;
    confirm.setAttribute("aria-label", `未確定の開始候補 ${entry.pageNumber}ページ${entry.rowNumber}行を確認`);
    confirm.disabled = !canEdit || state === SIDECAR_START_STATES.created;
    confirm.addEventListener("click", () => {
      prepareSidecarStartCut(entry.candidateId);
    });
    actions.append(confirm);
    if (state === SIDECAR_START_STATES.dismissed) {
      const restore = document.createElement("button");
      restore.type = "button";
      restore.dataset.sidecarId = String(entry.candidateId);
      restore.textContent = "復元";
      restore.disabled = !canEdit;
      restore.addEventListener("click", () => {
        restoreSidecarStartCut(entry.candidateId);
      });
      actions.append(restore);
    } else if (state !== SIDECAR_START_STATES.created) {
      const ignore = document.createElement("button");
      ignore.type = "button";
      ignore.dataset.sidecarId = String(entry.candidateId);
      ignore.textContent = "無視";
      ignore.disabled = !canEdit;
      ignore.addEventListener("click", () => {
        dismissSidecarStartCut(entry.candidateId);
      });
      actions.append(ignore);
    }
    row.append(actions);
    list.append(row);
  }
}

function renderResearchPreviewDev() {
  const review = researchReviewNow();
  const adoptedDraftIds = currentAdoptedDraftIds();
  const rangeCounts = reviewSessionCounts(rangeReviewSession, { adoptedDraftIds });
  const summary = document.querySelector("#research-preview-dev-summary");
  if (summary) {
    summary.textContent = `研究用プレビュー 再生対象 ${review.playable.length} / 保留 ${review.held.length} / 要確認 ${rangeCounts.review}（未処理${rangeCounts.pending}）`;
  }
  const list = document.querySelector("#research-preview-list");
  if (list) {
    list.replaceChildren();
    for (const line of formatRegisteredTraceLines(localResearchTrace)) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    for (const line of formatResearchPreviewLines(review)) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    for (const line of localRangeLines) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    if ((rangeReviewSession.review ?? []).length > 0) {
      const note = document.createElement("li");
      note.className = "range-review-note";
      note.textContent = REVIEW_CUT_SESSION_NOTE;
      list.append(note);
      for (const entry of rangeReviewSession.review) {
        const state = reviewCutState(entry, rangeReviewSession, { adoptedDraftIds });
        const row = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = `range-review-item is-${state}`;
        if (entry?.candidateId != null) button.dataset.reviewId = String(entry.candidateId);
        if (Number.isInteger(entry?.start?.pageNumber)) {
          button.dataset.startPage = String(entry.start.pageNumber);
        }
        if (Number.isInteger(entry?.start?.rowNumber)) {
          button.dataset.startRow = String(entry.start.rowNumber);
        }
        button.textContent = formatReviewCutLine(entry, state);
        button.disabled = !canEditProduction() || state === REVIEW_CUT_STATES.registered;
        button.addEventListener("click", () => {
          prepareRangeReviewCut(entry.candidateId);
        });
        row.append(button);
        list.append(row);
      }
    }
    appendSidecarStartPreview(list);
  }
}

function readResearchManualFrames() {
  const raw = document.querySelector("#research-duration-frames")?.value ?? "";
  if (!String(raw).trim()) return null;
  const frames = Number(raw);
  return Number.isInteger(frames) && frames >= 1 ? frames : null;
}

function handleResearchPreview() {
  const status = document.querySelector("#research-preview-status");
  const report = (message) => {
    if (status) status.textContent = message;
  };
  if (!canUseRangeRegistration()) {
    report(RANGE_REGISTRATION_DENIED_MESSAGE);
    return;
  }
  if (!session?.document) {
    report("PDFを読み込んでください。");
    return;
  }
  if (rejectReadOnlyEdit()) {
    return;
  }
  const projectId = currentProjectId;
  if (!projectId) {
    report("登録先プロジェクトが確定していません。");
    return;
  }
  researchManualFrames = readResearchManualFrames();
  const review = researchReviewNow();
  renderResearchPreviewDev();
  if (review.playable.length === 0) {
    report("登録できるCutがありません。番号と尺の行を確認してください。");
    return;
  }
  const outcome = registerResearchIntoProject({
    playable: review.playable,
    drafts: autoAcquireDrafts,
    pageCount: session.pageCount,
    pdfReady: true,
    stores: { panelStore, cutStore, timelineStore },
    projectId,
    readProjectId: () => currentProjectId,
  });
  if (!outcome.ok) {
    report(outcome.message);
    return;
  }
  if (currentProjectId !== projectId) {
    report("登録先プロジェクトが変わったため、保存しません。");
    return;
  }
  localResearchTrace = outcome.trace;
  researchPlayback = null;
  markRushDirty();
  renderPanelList();
  syncPanels();
  if (outcome.cutIds[0]) {
    selectCut(outcome.cutIds[0]);
  }
  scheduleDraftSave();
  report(`検証用プロジェクトへ登録しました。Cut ${outcome.cutIds.length}件。尺の補完はOCRではありません。`);
  discardRush();
  void handleRushPlay();
}

let timeReviewCollectAbort = null;

function revokeTimeReviewBridge() {
  const bridge = window.__CR_TIME_REVIEW_088__;
  if (!bridge) return;
  for (const row of [...(bridge.candidates ?? []), ...(bridge.stubs ?? [])]) {
    for (const key of ["cropE", "cropG", "cropFocus", "cropSurround", "cropDiag", "cropContext"]) {
      const url = row?.[key];
      if (typeof url === "string" && url.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          /* ignore */
        }
      }
    }
  }
  window.__CR_TIME_REVIEW_088__ = null;
}

function updateTimeReviewOpenButton() {
  const button = document.querySelector("#time-review-open");
  if (!button) return;
  const gate = canOpenTimeReview({
    hasPdf: Boolean(session?.document),
    projectId: currentProjectId,
    cutCount: cutStore.listAll().length,
  });
  button.disabled = !gate.ok || Boolean(timeReviewCollectAbort);
}

function setTimePdfJumpStatus(message) {
  if (!timePdfJumpStatusEl) return;
  const text = String(message ?? "").trim();
  timePdfJumpStatusEl.textContent = text;
  timePdfJumpStatusEl.hidden = !text;
}

function applyPendingTimeJumpHighlight() {
  const page = session?.currentPage ?? null;
  if (
    timeJumpHighlightState
    && page != null
    && timeJumpHighlightState.pageNumber === page
    && timeJumpHighlightState.rect
  ) {
    overlay.setTimeJumpHighlight?.(timeJumpHighlightState.rect, {
      uncertain: timeJumpHighlightState.uncertain === true,
      reference: timeJumpHighlightState.reference === true,
    });
    return;
  }
  overlay.clearTimeJumpHighlight?.();
}

function scrollViewerToNormalizedRect(rect) {
  if (!viewerEl || !rect || !Number.isFinite(rect.y)) return;
  const stageHeight = pageStageEl?.offsetHeight || canvas?.offsetHeight || 0;
  if (!(stageHeight > 0)) return;
  const zoomFactor = pageViewZoom === VIEW_ZOOM_FIT || !Number.isFinite(pageViewZoom)
    ? 1
    : pageViewZoom;
  const centerY = (rect.y + rect.height / 2) * stageHeight * zoomFactor;
  const targetTop = Math.max(0, centerY - viewerEl.clientHeight / 2);
  const centerX = (rect.x + rect.width / 2) * (pageStageEl?.offsetWidth || canvas?.offsetWidth || 0) * zoomFactor;
  const targetLeft = Math.max(0, centerX - viewerEl.clientWidth / 2);
  viewerEl.scrollTo({ top: targetTop, left: targetLeft, behavior: "smooth" });
}

async function handleTimePdfJump({ cycleNext = false } = {}) {
  if (timeJumpBusy) {
    setTimePdfJumpStatus("移動処理中です…");
    return;
  }
  if (!session?.document || !currentProjectId) {
    setTimePdfJumpStatus("PDFとProjectを開いてから実行してください");
    return;
  }
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut) {
    setTimePdfJumpStatus("Cutを選択してください");
    return;
  }

  const jumpStarted = performance.now();
  timeJumpBusy = true;
  if (timePdfJumpButton) timePdfJumpButton.disabled = true;
  if (timePdfJumpNextButton) timePdfJumpNextButton.disabled = true;

  try {
    const projectId = currentProjectId;
    const pdfHash = session.sourcePdfSha256 ?? "";
    timePdfJumpCache.bind({ projectId, pdfHash });

    const panels = panelStore.listAll();
    const pageNumbers = pagesNeededForCutJump({ cut, panels });
    setTimePdfJumpStatus(`TIME位置を取得中…（対象 ${pageNumbers.length}ページ）`);

    const ensured = await timePdfJumpCache.ensurePages({
      pageNumbers,
      pageCount: session.pageCount,
      renderPage: (pageNumber) => renderPageImageDataForDetection(session.document, pageNumber),
      onProgress: ({ message }) => setTimePdfJumpStatus(message),
    });

    if (currentProjectId !== projectId || (session?.sourcePdfSha256 ?? "") !== pdfHash) {
      setTimePdfJumpStatus("Projectが切り替わったため中断しました");
      return;
    }
    if (!ensured.ok) {
      setTimePdfJumpStatus(ensured.reason || "TIME位置を取得できませんでした");
      return;
    }

    if (cycleNext) {
      timeJumpCandidateIndex += 1;
    }

    const resolved = timePdfJumpCache.resolve({
      cut,
      panels,
      candidateIndex: timeJumpCandidateIndex,
    });
    timeJumpCandidateIndex = resolved.candidateIndex;

    if (timePdfJumpNextButton) {
      timePdfJumpNextButton.hidden = resolved.canCycle !== true;
    }

    if (!resolved.active) {
      timeJumpHighlightState = null;
      overlay.clearTimeJumpHighlight?.();
      setTimePdfJumpStatus(resolved.message);
      return;
    }

    const targetPage = resolved.active.pageNumber;
    const samePage =
      targetPage === session.currentPage && viewer.getLastRenderedPage() === targetPage;
    await goToPage(targetPage, { persist: true });

    if (currentProjectId !== projectId || (session?.sourcePdfSha256 ?? "") !== pdfHash) {
      setTimePdfJumpStatus("Projectが切り替わったため中断しました");
      return;
    }

    const isReference =
      resolved.active.kind === TIME_JUMP_KIND.REFERENCE
      || resolved.active.certainty === "reference";
    const isUncertain =
      !isReference && resolved.active.certainty !== "mark";
    timeJumpHighlightState = resolved.active.normalized
      ? {
          pageNumber: targetPage,
          rect: resolved.active.normalized,
          uncertain: isUncertain,
          reference: isReference,
        }
      : null;
    applyPendingTimeJumpHighlight();
    if (timeJumpHighlightState?.rect) {
      scrollViewerToNormalizedRect(timeJumpHighlightState.rect);
    }

    const jumpMs = Math.round(performance.now() - jumpStarted);
    timePdfJumpCache.setJumpMs(jumpMs);
    const timing = timePdfJumpCache.getTiming();
    const pageNote = samePage ? "同一ページ" : "ページ切替";
    const refNote = resolved.referenceCandidates?.length
      ? ` / 参考${resolved.referenceCandidates.length}`
      : "";
    setTimePdfJumpStatus(
      `${resolved.message} · ${pageNote} ${jumpMs}ms（位置取得 ${timing.ensureMs}ms / 解決 ${timing.lastResolveMs}ms / 解析済 ${timing.pagesBuilt}p${refNote}）`,
    );
  } catch (error) {
    console.error(error);
    setTimePdfJumpStatus("PDFの尺への移動に失敗しました");
  } finally {
    timeJumpBusy = false;
    if (timePdfJumpButton) timePdfJumpButton.disabled = !selectedCutId;
    if (timePdfJumpNextButton) {
      timePdfJumpNextButton.disabled = timePdfJumpNextButton.hidden;
    }
  }
}

async function handleTimeReviewOpen() {
  const status = document.querySelector("#time-review-status");
  const report = (message) => {
    if (status) status.textContent = message;
  };
  const gate = canOpenTimeReview({
    hasPdf: Boolean(session?.document),
    projectId: currentProjectId,
    cutCount: cutStore.listAll().length,
  });
  if (!gate.ok) {
    report(gate.reason);
    return;
  }
  if (timeReviewCollectAbort) {
    report("収集中です。");
    return;
  }

  const projectId = currentProjectId;
  const pdfHash = session?.sourcePdfSha256 ?? "";
  const limit20 = document.querySelector("#time-review-limit-20")?.checked === true;
  const cuts = cutStore.listAll();
  const cutLimit = limit20 ? Math.min(20, cuts.length) : null;

  timeReviewCollectAbort = new AbortController();
  updateTimeReviewOpenButton();
  report("TIME候補を現在ProjectのPDFから収集しています…");

  let researchOcrCache = null;
/* @web-dev:start */
  try {
    if (pdfHash) {
      const cacheRes = await fetch("/experiments/time-review-087/ocr-by-page-row.json", { cache: "no-store" });
      if (cacheRes.ok) {
        const cacheJson = await cacheRes.json();
        if (cacheJson?.pdfSha256 === pdfHash && cacheJson.entries) {
          researchOcrCache = cacheJson.entries;
        }
      }
    }
  } catch {
    researchOcrCache = null;
  }
/* @web-dev:end */

  try {
    const collected = await collectProjectTimeReviewCandidates({
      pdfDocument: session.document,
      cuts,
      panels: panelStore.listAll(),
      projectId,
      pdfHash,
      cutLimit,
      researchOcrCache,
      signal: timeReviewCollectAbort.signal,
      renderPage: async (pageNumber) => renderPageImageDataForDetection(session.document, pageNumber),
      onProgress: ({ message }) => report(message || "収集中…"),
    });

    if (currentProjectId !== projectId || (session?.sourcePdfSha256 ?? "") !== pdfHash) {
      report("ProjectまたはPDFが変わったため、結果を開きません。");
      return;
    }
    if (!collected.ok) {
      report(collected.reason || "TIME候補を生成できませんでした。研究JSONは使いません。");
      return;
    }

    revokeTimeReviewBridge();
    window.__CR_TIME_REVIEW_088__ = {
      projectId,
      pdfHash,
      candidates: collected.candidates,
      stubs: collected.stubs,
      includeStubs: false,
      timing: collected.timing,
      meta: collected.meta,
      createdAt: Date.now(),
      async ensureExtraCrops(candidateId) {
        const bridge = window.__CR_TIME_REVIEW_088__;
        if (!bridge || bridge.projectId !== projectId || bridge.pdfHash !== pdfHash) {
          return { ok: false, reason: "Projectが切り替わりました" };
        }
        if (currentProjectId !== projectId || (session?.sourcePdfSha256 ?? "") !== pdfHash) {
          return { ok: false, reason: "現在Projectと不一致" };
        }
        const row = (bridge.candidates ?? []).find((c) => c.id === candidateId);
        if (!row) return { ok: false, reason: "候補なし" };
        const extra = await ensureTimeReviewExtraCrops({
          candidate: row,
          renderPage: async (pageNumber) => renderPageImageDataForDetection(session.document, pageNumber),
        });
        if (!extra.ok) return extra;
        if (row.cropSurround && row.cropSurround !== extra.cropSurround) {
          try { URL.revokeObjectURL(row.cropSurround); } catch { /* ignore */ }
        }
        if (row.cropDiag && row.cropDiag !== extra.cropDiag) {
          try { URL.revokeObjectURL(row.cropDiag); } catch { /* ignore */ }
        }
        row.cropSurround = extra.cropSurround;
        row.cropDiag = extra.cropDiag;
        row.cropContext = extra.cropSurround;
        if (extra.alignmentNotes?.length) {
          row.alignmentNotes = extra.alignmentNotes;
        }
        return {
          ok: true,
          cropSurround: row.cropSurround,
          cropDiag: row.cropDiag,
          alignmentNotes: row.alignmentNotes ?? [],
          cached: extra.cached === true,
        };
      },
    };

    const summary =
      `OCR候補 ${collected.candidates.length} / スタブ ${collected.stubs.length}`
      + ` · 収集 ${collected.timing?.collectMs ?? "?"}ms`
      + " · Timeline/Cut尺/Projectへは未保存";
    report(summary);
/* @web-dev:start */
    const url = `/experiments/time-review-087/index.html?source=project&t=${Date.now()}`;
    const opened = window.open(url, "conte-rush-time-review-088");
    report(
      `試験画面を開きました。${summary}`
      + (collected.meta?.researchCacheEnabled
        ? ` · pixelキャッシュ命中 ${collected.timing?.ocrCacheHits ?? 0}`
        : " · Web尺OCRなし（画像確認・手入力）"),
    );
    if (!opened) {
      report(`${status?.textContent ?? ""}（ポップアップがブロックされた場合は許可してください）`);
    }
/* @web-dev:end */
  } catch (error) {
    console.error(error);
    report(`収集に失敗しました: ${error?.message || error}`);
  } finally {
    timeReviewCollectAbort = null;
    updateTimeReviewOpenButton();
  }
}

function currentReviewWindow(limited = false) {
  return reviewAcquireWindow({
    pageCount: session?.pageCount,
    limited,
    startPage: Number(rangeReviewFromInput?.value) || 1,
    endPage: Number(rangeReviewToInput?.value) || RANGE_REVIEW_PAGES,
  });
}

function registrationKeyForWindow(reviewWindow) {
  return registrationAnalysisKey({
    pdfIdentity: session?.sourcePdfSha256 ?? "",
    researchPageMin: reviewWindow.researchPageMin,
    researchPageMax: reviewWindow.researchPageMax,
    startPageMin: reviewWindow.startPageMin,
    startPageMax: reviewWindow.startPageMax,
    renderScale: AUTO_ACQUIRE_RENDER_SCALE,
  });
}

function releaseDetectionCanvas(rendered) {
  rendered?.page?.cleanup?.();
  if (rendered?.canvas) {
    rendered.canvas.width = 0;
    rendered.canvas.height = 0;
  }
}

function consumeRegistrationFacts(facts, lists) {
  lists.annotations.push(facts.annotation);
  lists.shortPictureRows.push(...(facts.shortRows ?? []));
  if (facts.boundaryOk && facts.pictureHeader) {
    lists.headerClearance.push({ pageNumber: facts.pageNumber, header: facts.pictureHeader });
  }
  return draftHeaderFromFacts(facts, topRegistrationDraft(autoAcquireDrafts, facts.pageNumber));
}

async function collectRangeRegistrationInputs(reviewWindow) {
  const key = registrationKeyForWindow(reviewWindow);
  const checkStart = performance.now();
  const cached = registrationAnalysis.match(key);
  const timing = {
    cacheHit: Boolean(cached),
    cacheCheckMs: performance.now() - checkStart,
    pdfRenders: 0,
    detectMs: 0,
    rowMs: 0,
    headerRenders: 0,
  };
  const { detectPageFramesDetailed, detectRowsInPictureColumn } = await loadAutoAcquireDetector();
  const lists = { annotations: [], shortPictureRows: [], headerClearance: [] };

  const renderDetectedFacts = async (pageNumber) => {
    const rendered = await renderPageImageDataForDetection(session.document, pageNumber);
    timing.pdfRenders += 1;
    try {
      const detectStart = performance.now();
      const detailed = detectPageFramesDetailed(rendered.imageData, pageNumber);
      const grid = analyzeTableGrid(rendered.imageData, { pageNumber });
      timing.detectMs += performance.now() - detectStart;
      const rowStart = performance.now();
      const facts = captureRegistrationPageFacts({
        imageData: rendered.imageData,
        pageNumber,
        detailed,
        grid,
        detectRows: detectRowsInPictureColumn,
      });
      const top = topRegistrationDraft(autoAcquireDrafts, pageNumber);
      if (top && facts.boundaryOk && facts.measurable) {
        const header = measurePictureHeader({
          imageData: rendered.imageData,
          left: top.x,
          right: top.x + top.width,
          tableTop: facts.boundaryTop,
        });
        facts.probes.push({
          left: top.x,
          right: top.x + top.width,
          tableTop: facts.boundaryTop,
          header,
        });
      }
      timing.rowMs += performance.now() - rowStart;
      return facts;
    } finally {
      releaseDetectionCanvas(rendered);
    }
  };

  if (cached) {
    const have = new Map(cached.pages.map((facts) => [facts.pageNumber, facts]));
    const missingHeaders = [];
    for (let pageNumber = reviewWindow.researchPageMin; pageNumber <= reviewWindow.researchPageMax; pageNumber += 1) {
      const facts = have.get(pageNumber);
      if (!facts) {
        const fresh = await renderDetectedFacts(pageNumber);
        consumeRegistrationFacts(fresh, lists);
        registrationAnalysis.putPage(pageNumber, fresh);
      } else if (consumeRegistrationFacts(facts, lists).status === "missing") {
        missingHeaders.push(pageNumber);
      }
      await yieldAutoAcquireUi();
    }
    for (const pageNumber of missingHeaders) {
      const rendered = await renderPageImageDataForDetection(session.document, pageNumber);
      timing.pdfRenders += 1;
      timing.headerRenders += 1;
      try {
        const facts = have.get(pageNumber);
        const top = topRegistrationDraft(autoAcquireDrafts, pageNumber);
        if (top && facts?.boundaryOk) {
          const header = measurePictureHeader({
            imageData: rendered.imageData,
            left: top.x,
            right: top.x + top.width,
            tableTop: facts.boundaryTop,
          });
          registrationAnalysis.putDraftProbe(pageNumber, {
            left: top.x,
            right: top.x + top.width,
            tableTop: facts.boundaryTop,
            header,
          });
          if (header?.found && !header.blocked) {
            lists.headerClearance.push({ pageNumber, header });
          }
        }
      } finally {
        releaseDetectionCanvas(rendered);
      }
      await yieldAutoAcquireUi();
    }
  } else {
    registrationAnalysis.begin(key);
    let stored = true;
    for (let pageNumber = reviewWindow.researchPageMin; pageNumber <= reviewWindow.researchPageMax; pageNumber += 1) {
      const facts = await renderDetectedFacts(pageNumber);
      consumeRegistrationFacts(facts, lists);
      if (!registrationAnalysis.putPage(pageNumber, facts)) stored = false;
      await yieldAutoAcquireUi();
    }
    if (!stored || !registrationAnalysis.finish()) registrationAnalysis.invalidate();
  }

  registrationAnalysis.noteUse(timing);
  return {
    collected: collectAnnotatedSpans(lists.annotations),
    shortPictureRows: lists.shortPictureRows,
    registrationDrafts: draftsWithHeaderClearance(autoAcquireDrafts, lists.headerClearance),
    timing,
  };
}

async function handleRangeRegistration() {
  const status = document.querySelector("#range-registration-status");
  const report = (message) => {
    if (status) status.textContent = message;
  };
  if (!canUseRangeRegistration()) {
    report(RANGE_REGISTRATION_DENIED_MESSAGE);
    return;
  }
  if (!session?.document) {
    report("PDFを読み込んでください。");
    return;
  }
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (!currentProjectId) {
    report("登録先プロジェクトが確定していません。");
    return;
  }
  if (autoAcquireDrafts.length === 0) {
    report("仮Frameがありません。先に仮Panelを取得してください。");
    return;
  }
  const projectId = currentProjectId;
  const reviewWindow = currentReviewWindow();
  if (!reviewWindow.ok) {
    report(reviewWindow.message);
    return;
  }
  report(
    reviewWindow.limited
      ? `登録対象 ${reviewWindow.startPageMin}〜${reviewWindow.startPageMax}。解析 ${reviewWindow.researchPageMin}〜${reviewWindow.researchPageMax}。`
      : `登録対象 全${reviewWindow.selection.pageCount}ページ。解析 ${reviewWindow.researchPageMin}〜${reviewWindow.researchPageMax}。`,
  );
  try {
    const {
      collected,
      shortPictureRows,
      registrationDrafts,
    } = await collectRangeRegistrationInputs(reviewWindow);
    if (currentProjectId !== projectId) {
      report("登録先プロジェクトが変わったため、登録しません。");
      return;
    }
    const plan = buildProvisionalRangeRegistration({
      spans: collected.spans,
      marks: collected.marks,
      numberReads: localCutNumberReads,
      drafts: registrationDrafts,
      sourceRows: sourceRowsFromAnnotated(collected.measured),
      startPageMin: reviewWindow.startPageMin,
      startPageMax: reviewWindow.startPageMax,
      shortPictureRows,
    });
    rangeReviewSession = createRangeReviewSession(plan);
    localRangeLines = formatRangeRegistrationLines({ ...plan, review: [] });
    renderResearchPreviewDev();
    const outcome = registerProvisionalRanges({
      plan,
      drafts: plan.drafts ?? registrationDrafts,
      pageCount: session.pageCount,
      pdfReady: true,
      stores: { panelStore, cutStore, timelineStore },
      projectId,
      readProjectId: () => currentProjectId,
    });
    if (!outcome.ok) {
      const extra = (plan.review ?? []).length > 0
        ? " 要確認は下の行から番号を確認し、Cutを作成できます。"
        : "";
      report(`${outcome.message}${extra}`);
      return;
    }
    if (currentProjectId !== projectId) {
      report("登録先プロジェクトが変わったため、保存しません。");
      return;
    }
    markRushDirty();
    renderPanelList();
    syncPanels();
    if (outcome.cutIds[0]) selectCut(outcome.cutIds[0]);
    scheduleDraftSave();
    queuePanelSnapshotFix(outcome.panelIds);
    const held = outcome.held?.length ?? 0;
    const review = outcome.review?.length ?? 0;
    report(`検証用プロジェクトへ登録しました。Cut ${outcome.cutIds.length}件 / Panel ${outcome.panelIds.length}件。尺は暫定24フレームです。要確認 ${review}件（自動登録していません。下の行から確認してCutを作成できます）。保留 ${held}件。`);
    discardRush();
    void handleRushPlay();
  } catch (error) {
    console.error(error);
    report("範囲の登録に失敗しました。");
  }
}

function canPersistPanelSnapshots() {
  return !window.__TAURI_INTERNALS__ && canPersistProduction();
}

function reportSnapshotStatus(message) {
  const status = document.querySelector("#panel-snapshot-pilot-status");
  if (status) status.textContent = message;
}

function forgetPersistedSnapshot(panelId) {
  panelSnapshotPilot.remove(panelId);
  const userId = persistenceUserId;
  const projectId = currentProjectId;
  if (!userId || !projectId || !panelId || !canPersistProduction()) return;
  void deleteProjectSnapshotMedia(userId, projectId, panelId).catch((error) => {
    console.error(error);
  });
}

function snapshotFixLabel() {
  const all = panelStore.listAll().filter((panel) => isPdfPanel(panel)).length;
  const stored = panelSnapshotPilot.stats().stored;
  const pending = Math.max(0, all - stored);
  return {
    all,
    stored,
    pending,
    text:
      pending > 0
        ? `固定JPEG ${stored} / ${all}。未完了のPanelはPDF描画です。`
        : `固定JPEG ${stored} / ${all}。全件保存しました。`,
  };
}

function invalidateSnapshotForEdit(panelId) {
  if (!panelId) return;
  snapshotFixEpoch.set(panelId, (snapshotFixEpoch.get(panelId) ?? 0) + 1);
  rushImageCache.delete(panelId);
  if (isCanonicalPngMedia(panelMediaStore.get(panelId))) {
    invalidatePanelImages(panelId);
    const panel = panelStore.getById(panelId);
    if (panel) requestThumbnail(panel);
    return;
  }
  forgetPersistedSnapshot(panelId);
  queuePanelSnapshotFix([panelId]);
}

function queuePanelSnapshotFix(panelIds) {
  if (!canPersistPanelSnapshots() || !session?.document || !session.sourcePdfSha256) return;
  for (const panelId of panelIds ?? []) {
    if (panelId) snapshotFixQueue.add(panelId);
  }
  if (snapshotFixQueue.size === 0 || snapshotFixRunning) return;
  snapshotFixRunning = runSnapshotFix();
}

async function runSnapshotFix() {
  const projectId = currentProjectId;
  const pdfIdentity = session?.sourcePdfSha256 ?? "";
  const started = performance.now();
  let failed = 0;
  let saveMs = 0;
  const use = document.querySelector("#panel-snapshot-pilot-use");
  if (use) use.checked = true;
  panelSnapshotPilot.setEnabled(true);
  try {
    while (snapshotFixQueue.size > 0) {
      if (currentProjectId !== projectId || (session?.sourcePdfSha256 ?? "") !== pdfIdentity) {
        snapshotFixQueue.clear();
        reportSnapshotStatus("PDFかProjectが変わったため、固定JPEGを止めました。保存済みは残しています。");
        return;
      }
      const ids = [...snapshotFixQueue];
      snapshotFixQueue.clear();
      const expectedEpoch = new Map(ids.map((id) => [id, snapshotFixEpoch.get(id) ?? 0]));
      const panels = ids
        .map((id) => panelStore.getById(id))
        .filter((panel) => isPdfPanel(panel) && !isCanonicalPngMedia(panelMediaStore.get(panel.id)) && !panelSnapshotPilot.match(panel));
      if (panels.length === 0) continue;
      const result = await generatePanelSnapshots({
        pilot: panelSnapshotPilot,
        panels,
        pdfDocument: session.document,
        pdfIdentity,
        pageSurface: panelImageProvider.snapshotPageSurface(),
        shouldContinue: () =>
          currentProjectId === projectId && (session?.sourcePdfSha256 ?? "") === pdfIdentity,
        onProgress({ done, total, failed, pageNumber, pagesDone, pageCount }) {
          const label = snapshotFixLabel();
          const pagePart = Number.isInteger(pageNumber)
            ? `ページ ${pageNumber}${Number.isInteger(pageCount) ? `（${pagesDone}/${pageCount}）` : ""}。`
            : "";
          const failPart = failed > 0 ? `失敗 ${failed}。` : "";
          reportSnapshotStatus(
            `固定JPEG ${done} / ${total}。${pagePart}${failPart}保存済み ${label.stored}。未完了のPanelはPDF描画です。`,
          );
        },
        async onPage({ records }) {
          const accepted = (record) => {
            const panel = panelStore.getById(record.panelId);
            return (
              currentProjectId === projectId &&
              snapshotWriteIsCurrent({
                record,
                panel,
                pdfIdentity,
                epoch: snapshotFixEpoch.get(record.panelId) ?? 0,
                expectedEpoch: expectedEpoch.get(record.panelId) ?? 0,
              })
            );
          };
          for (const record of records) {
            if (!accepted(record)) panelSnapshotPilot.dropIfGeometry(record.panelId, record.geometry);
          }
          const fresh = records.filter(accepted);
          if (fresh.length === 0 || !persistenceUserId) return;
          const saveStarted = performance.now();
          try {
            await putProjectSnapshotMedia(persistenceUserId, projectId, fresh);
            saveMs += performance.now() - saveStarted;
          } catch (error) {
            for (const record of fresh) panelSnapshotPilot.dropIfGeometry(record.panelId, record.geometry);
            throw error;
          }
          for (const record of fresh) {
            if (!accepted(record)) {
              panelSnapshotPilot.dropIfGeometry(record.panelId, record.geometry);
              await deleteProjectSnapshotMedia(persistenceUserId, projectId, record.panelId);
              continue;
            }
            rushImageCache.delete(record.panelId);
          }
          if (!snapshotSchemaRequired) {
            snapshotSchemaRequired = true;
            await draftController.flush();
          }
        },
      });
      failed += result.failed;
      if (result.stopped) break;
    }
    const elapsed = Math.round(performance.now() - started);
    const label = snapshotFixLabel();
    const kb = Math.round(panelSnapshotPilot.byteSize() / 1024);
    const timing = `全体 ${elapsed}ミリ秒、うち保存 ${Math.round(saveMs)}ミリ秒。`;
    reportSnapshotStatus(
      failed > 0
        ? `${label.text} 失敗 ${failed}。同じ操作で失敗分だけ再試行できます。${kb} KB。${timing}`
        : `${label.text} ${kb} KB。${timing}`,
    );
  } catch (error) {
    console.error(error);
    reportSnapshotStatus(
      isQuotaError(error)
        ? "ローカル保存容量が不足している可能性があります。できた固定JPEGは残しています。CutとPanelはそのままです。"
        : "固定JPEGの保存に失敗しました。できた分は残しています。同じ操作で続きを再試行できます。",
    );
  } finally {
    snapshotFixRunning = null;
    if (
      snapshotFixQueue.size > 0 &&
      currentProjectId === projectId &&
      (session?.sourcePdfSha256 ?? "") === pdfIdentity
    ) {
      snapshotFixRunning = runSnapshotFix();
    }
  }
}

async function handlePanelSnapshotPilot() {
  if (!isAutoAcquireHost()) {
    reportSnapshotStatus("この固定JPEGはWeb開発版だけで作ります。");
    return;
  }
  if (!session?.document) {
    reportSnapshotStatus("PDFを読み込んでください。");
    return;
  }
  const ids = panelStore.listAll().filter((panel) => isPdfPanel(panel)).map((panel) => panel.id);
  if (ids.length === 0) {
    reportSnapshotStatus("固定するPDF Panelがありません。");
    return;
  }
  queuePanelSnapshotFix(ids);
}

function clearResearchPreview() {
  researchPlayback = null;
  const status = document.querySelector("#research-preview-status");
  if (status) status.textContent = "再生表示をリセットしました。登録済みのCutは残っています。";
  discardRush();
}

async function attachConfirmedPngsForCommittedPanels(outcome, { onProgress } = {}) {
  if (!session?.document) {
    return false;
  }
  const memberIds = [];
  for (const cutId of outcome?.cutIds ?? []) {
    const cut = cutStore.getById(cutId);
    for (const panelId of cut?.panelIds ?? []) {
      if (panelId && !memberIds.includes(panelId)) {
        memberIds.push(panelId);
      }
    }
  }
  try {
    onProgress?.({ done: 0, total: memberIds.length });
    for (const [index, panelId] of memberIds.entries()) {
      const panel = panelStore.getById(panelId);
      if (!panel || !isPdfPanel(panel)) {
        continue;
      }
      const media = await cropPanelImageToIndependentPng(session.document, panel);
      const stored = panelMediaStore.set(panelId, {
        kind: PANEL_CANONICAL_PNG_KIND,
        blob: media.blob,
        mimeType: media.mimeType,
        width: media.width,
        height: media.height,
      });
      if (!stored) {
        return false;
      }
      forgetPersistedSnapshot(panelId);
      onProgress?.({ done: index + 1, total: memberIds.length });
    }
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

function rollbackProvisionalCommit(outcome) {
  for (const cutId of outcome?.cutIds ?? []) {
    timelineStore.removeByCutId?.(cutId);
  }
  for (const cutId of outcome?.cutIds ?? []) {
    cutStore.remove?.(cutId);
  }
  for (const panelId of outcome?.panelIds ?? []) {
    panelStore.remove?.(panelId);
    panelMediaStore.delete(panelId);
  }
  provisionalDevSession = null;
}

async function handleProvisionalDevCommit({
  productFlow = false,
  durationFramesByStartKey = null,
  onRegisterProgress = null,
} = {}) {
  // 150.592: this function is module-scope. Do not close over
  // handleAutoAcquirePanels' let sharedFormatDurationByStart.
  // Callers pass the map; unread duration uses provisionalDurationFrames (72).
  persistTrace150590({
    durationUnread: durationFramesByStartKey == null,
    durationMapN: typeof durationFramesByStartKey?.size === "number"
      ? durationFramesByStartKey.size
      : 0,
  });
  const status = document.querySelector("#cut-groups-dev-register-status");
  const report = (message) => {
    if (status) status.textContent = message;
  };
  noteRasterPerf249({ kind: "register-click", purpose: "register" });
  const planStarted = performance.now();
  const numberAssign = assignmentFromUniqueOcr(
    provisionalDevReport?.merged ?? [],
    localCutNumberReads,
  );
  const plan = planProvisionalDevRegistration(provisionalDevReport, {
    enabled: true,
    hostAllowed: isProvisionalRegistrationHostAllowed(),
    suppressIdentifiedBank: isBankStartSuppressEnabled({ hostAllowed: isResearchAcquireHost() }),
    bankRecords: numberAssign.records ?? [],
    strikeExclude: isResearchAcquireHost() && globalThis.__CONTE_RUSH_CUT_STRIKE_EXCLUDE === true,
    excludedDraftIds: provisionalDevReport?.strike?.excludedDraftIds ?? [],
    durationFramesByStartKey,
  });
  persistTrace150590({
    planOk: plan.ok === true,
    planCutN: plan.cuts?.length ?? 0,
    planMessage: plan.message ?? null,
  });
  if (!plan.ok) {
    report(plan.message);
    return false;
  }
  noteRasterPerf249({
    kind: "register-plan",
    purpose: "register",
    ms: performance.now() - planStarted,
    n: plan.cuts?.length ?? 0,
  });
  const commitStarted = performance.now();
  const outcome = commitProvisionalDevRegistration(plan, {
    panelStore,
    cutStore,
    timelineStore,
  });
  if (!outcome.ok) {
    report(outcome.message);
    return false;
  }
  const pngOk = await attachConfirmedPngsForCommittedPanels(outcome, {
    onProgress: onRegisterProgress,
  });
  if (!pngOk) {
    rollbackProvisionalCommit(outcome);
    report("確定Panelの画像を保存できませんでした。登録は取り消しました。");
    return false;
  }
  provisionalDevSession = outcome.session;
  const sidecarAttach = attachNumberSidecarToSession({
    session: provisionalDevSession,
    cuts: cutStore.listAll(),
    assignmentRows: numberAssign.assignment?.rows ?? [],
    mergedStarts: provisionalDevReport?.merged ?? [],
  });
  const ocrPolicy = extraTightOcrPolicy({ uniqueOcrAvailable: localCutNumberReads.length > 0 });
  try {
    globalThis.__CONTE_RUSH_CUT_NUMBER_DEV_UI_240 = {
      ...sidecarAttach,
      ocrPolicy,
      assignmentCounts: numberAssign.assignment?.counts ?? null,
      persist: false,
      extraTightOcr: false,
    };
    globalThis.__CONTE_RUSH_BANK_SUPPRESSION_243 = {
      persist: false,
      productRegister: 0,
      suppressFlag: isBankStartSuppressEnabled({ hostAllowed: isAutoAcquireHost() }),
      registerFlag: true,
      mergedUnchanged: plan.mergedUnchanged === true,
      unionDraftN: provisionalDevReport?.union?.union?.length ?? 0,
      assignedPanelN: outcome.panelIds.length,
      unassignedDraftN: plan.unassignedDraftIds?.length ?? 0,
      cutN: outcome.cutIds.length,
      durationFrames: 72,
      totalFrames: outcome.cutIds.length * 72,
      bankSuppression: plan.bankSuppression ?? null,
    };
    globalThis.__CONTE_RUSH_BANK_PANEL_INTEGRITY_245 = {
      persist: false,
      productRegister: 0,
      method: "A-register-suppress",
      unionN: plan.panelIntegrity?.unionN ?? 0,
      storePanelN: outcome.panelIds.length,
      storeCutN: outcome.cutIds.length,
      counts: plan.panelIntegrity?.counts ?? null,
      diagnosisMatchesStore: plan.panelIntegrity?.diagnosisMatchesStore === true
        && (plan.panelIntegrity?.counts?.registered ?? 0) === outcome.panelIds.length,
      complete: plan.panelIntegrity?.complete === true,
      lost: plan.panelIntegrity?.lost ?? 0,
    };
  } catch {
    /* localhost diagnosis only */
  }
  const groupsByDraftId = new Map();
  for (const group of cutGroupSession.current()?.groups ?? []) {
    for (const draftId of group.draftIds ?? []) {
      if (draftId) groupsByDraftId.set(draftId, group);
    }
  }
  for (const panel of panelStore.listAll()) {
    if (panel.sourceDraftId && groupsByDraftId.has(panel.sourceDraftId)) {
      groupsByDraftId.set(panel.id, groupsByDraftId.get(panel.sourceDraftId));
    }
  }
  const diagnosis = diagnoseProvisionalSession({
    session: provisionalDevSession,
    cuts: cutStore.listAll(),
    timelines: cutStore.listAll().map((cut) => timelineStore.getByCutId(cut.id)).filter(Boolean),
    groupsByDraftId,
  });
  const confirmed = confirmProvisionalCuts(provisionalDevSession, {
    cutIds: diagnosis.confirmableIds,
    cuts: cutStore.listAll(),
    timelines: cutStore.listAll().map((cut) => timelineStore.getByCutId(cut.id)).filter(Boolean),
    groupsByDraftId,
  });
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  renderPanelList();
  renderCutList();
  if (outcome.cutIds[0]) {
    selectCut(outcome.cutIds[0]);
  }
  if (productFlow) {
    provisionalDevSession = emptyProvisionalSession();
  }
  scheduleDraftSave();
  const integrity = plan.panelIntegrity?.counts ?? {};
  try {
    globalThis.__CONTE_RUSH_CUT_STRIKE_280 = {
      enabled: plan.strike?.enabled === true,
      spans: provisionalDevReport?.strike?.spans ?? [],
      excludedDraftIds: plan.strike?.excludedDraftIds ?? [],
      withheldStarts: plan.strike?.withheldStarts ?? [],
      provisionalPanelN: plan.strike?.provisionalPanelN ?? outcome.panelIds.length,
      registeredPanelN: plan.strike?.registeredPanelN ?? outcome.panelIds.length,
      cutN: outcome.cutIds.length,
      unmeasuredPages: provisionalDevReport?.strike?.unmeasuredPages ?? [],
    };
  } catch {
    /* localhost diagnosis only */
  }
  const strikeNote = plan.strike?.enabled
    ? ` 取り消し線でCut登録から外したPanel ${plan.strike.excludedDraftIds.length}件。仮Panelは ${plan.strike.provisionalPanelN}件のまま。登録しなかったCut ${plan.strike.withheldStarts.length}件。`
    : "";
  const registeredMessage = `Cut ${outcome.cutIds.length}件 / Panel ${outcome.panelIds.length}件を登録しました。${strikeNote}`;
  if (productFlow) {
    setPanelPlaceMessage(registeredMessage, {
      info: true,
      hideProgress: !autoAcquireBusy,
    });
  }
  report(productFlow
    ? registeredMessage
    : `開発用暫定登録 Cut ${outcome.cutIds.length}件 / Panel ${outcome.panelIds.length}件。UNION ${plan.panelIntegrity?.unionN ?? 0} = 登録${integrity.registered ?? 0} + BANK未所属${integrity.unassignedBankSuppressed ?? 0} + 元未所属${integrity.unassignedOriginal ?? 0}。BANK抑制 ${plan.bankSuppression?.suppressN ?? 0} / 保持draft ${plan.bankSuppression?.heldDraftN ?? 0}。番号sidecar ${sidecarAttach.attached} / 未登録開始 ${sidecarAttach.unregistered} / 重複認識 ${sidecarAttach.duplicateRecognized}。extraOCR ${ocrPolicy.skipExtraTightOcr ? "skip" : "run"}。自動確定 ${confirmed.promoted.length} / 要確認 ${diagnosis.needsReviewN}（編集だけでは昇格しない）`);
  markE2e246("provisional-register", {
    cutN: outcome.cutIds.length,
    panelN: outcome.panelIds.length,
    unionN: plan.panelIntegrity?.unionN ?? 0,
    suppressN: plan.bankSuppression?.suppressN ?? 0,
  });
  noteRasterPerf249({
    kind: "register-commit",
    purpose: "register",
    ms: performance.now() - commitStarted,
    n: outcome.cutIds.length,
    extra: { panelN: outcome.panelIds.length },
  });
  return true;
}

function handleDevPlaybackRegistration() {
  const status = document.querySelector("#cut-groups-dev-register-status");
  const report = (message) => {
    if (status) status.textContent = message;
  };
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (!currentProjectId) {
    report("登録先プロジェクトが確定していません。");
    return;
  }
  const provisionalGate = provisionalRegisterGateMessage(provisionalDevReport, {
    hostAllowed: isProvisionalRegistrationHostAllowed(),
  });
  if (provisionalGate === "") {
    void handleProvisionalDevCommit();
    return;
  }
  if (provisionalGate) {
    report(provisionalGate);
    return;
  }
  const current = cutGroupSession.current();
  const eligible = prepareEligibleRegistration(current.groups);
  if (eligible.empty) {
    report(eligible.message);
    return;
  }
  const wanted = new Set(eligible.registrable.flatMap((cut) => cut.draftIds));
  const plan = planPlaybackRegistration({
    playbackCuts: eligible.registrable,
    drafts: autoAcquireDrafts.filter((draft) => wanted.has(draft.id)),
    pageCount: session?.pageCount ?? null,
    pdfReady: Boolean(session?.document),
  });
  if (!plan.ok) {
    report(plan.message);
    return;
  }
  const outcome = commitPlaybackRegistration(plan, {
    panelStore,
    cutStore,
    timelineStore,
  });
  if (!outcome.ok) {
    report(outcome.message);
    return;
  }
  markRushDirty();
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  renderPanelList();
  if (outcome.cutIds[0]) {
    selectCut(outcome.cutIds[0]);
  }
  scheduleDraftSave();
  queuePanelSnapshotFix(outcome.panelIds);
  report(`登録しました。Cut ${outcome.cutIds.length}件 / Panel ${outcome.panelIds.length}件`);
}

async function handleAutoAcquirePanels() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (!isAutoAcquireEnabled()) {
    return;
  }
  if (autoAcquireBusy) {
    return;
  }
  if (autoAcquireCompleted && !needsProvisionalDiagnosisRerun()) {
    setPanelPlaceMessage(AUTO_ACQUIRE_COMPLETED_MESSAGE, { info: true });
    return;
  }
  if (autoAcquireCompleted && needsProvisionalDiagnosisRerun()) {
    autoAcquireCompleted = false;
  }
  if (!session?.document) {
    setPanelPlaceMessage("PDFを読み込んでください。");
    return;
  }

  const reviewWindow = currentReviewWindow();
  if (!reviewWindow.ok) {
    setPanelPlaceMessage(reviewWindow.message);
    return;
  }
  const runId = autoAcquireRun + 1;
  autoAcquireRun = runId;
  autoAcquireStopRequested = false;
  const projectId = currentProjectId;
  const acquireIsCurrent = () => runId === autoAcquireRun && currentProjectId === projectId && !autoAcquireStopRequested;
  const keptUserDrafts = selectUserProvisionalFrames(autoAcquireDrafts);
  autoAcquireBusy = true;
  let viewerFrozen = false;
  if (autoAcquireButton) {
    autoAcquireButton.disabled = true;
  }
  markE2e246("acquire-start", {
    pages: session?.pageCount ?? null,
    sha: session?.sourcePdfSha256 ?? null,
  });
  resetRasterPerf249({
    sha: session?.sourcePdfSha256 ?? null,
    pageCount: session?.pageCount ?? null,
  });
  if (isAcquireViewerFreezeEnabled() && isAutoAcquireHost()) {
    viewer.setAcquireFreeze(true);
    viewerFrozen = true;
  }
  noteRasterPerf249({ kind: "acquire-start", purpose: "acquire" });
  setPanelPlaceMessage(AUTO_ACQUIRE_BUSY_MESSAGE, { info: true, hideProgress: false });
  showAcquireProgressUi({
    percent: 0,
    headline: "絵コンテを解析中",
    countLine: "",
    elapsedLine: "経過 0秒",
    remainingLine: "残り 計算中",
  });
  updatePlaceUi();
  let timeCandidateSession = null;
  let sharedFormatRangeApplied = false;
  let sharedFormatDurationByStart = null;
  let numberOcrSession = null;
  localTimeDurationCandidates = [];
  localCutNumberReads = [];
  researchPlayback = null;
  let registrationAnalysisReady = false;
  let registrationAnalysisStarted = false;
  const detectLocalAnnotations = [];
  const reuseDetectLocals = isT5DetectLocalsReuseLive();
  let acquirePdf = session.document;
  let isolatedPdf = null;
  const acquireStartedAt = performance.now();
  try {
    stopAcquireElapsedDisplay();
    const acquireElapsed = createAcquireElapsedDisplay({
      getElapsedLine: () => formatElapsed(performance.now() - acquireStartedAt),
      onElapsed(elapsedLine) {
        if (!autoAcquireBusy || acquireProgressEl?.hidden || !acquireProgressElapsedEl) {
          return;
        }
        acquireProgressElapsedEl.textContent = elapsedLine ?? "";
      },
    });
    stopAcquireElapsedDisplay = () => acquireElapsed.stop();
    acquireElapsed.start();
    if (isAcquireIsolatedPdfDocumentEnabled() && isAutoAcquireHost()) {
      const isolateStarted = performance.now();
      isolatedPdf = await openPdfDocumentFromExisting(session.document);
      acquirePdf = isolatedPdf;
      noteRasterPerf249({
        kind: "isolated-pdf-open",
        purpose: "acquire",
        ms: performance.now() - isolateStarted,
        extra: {
          isolatedPages: isolatedPdf?.numPages ?? null,
          viewerPages: session.document?.numPages ?? null,
        },
      });
    }
    const { parsePageSelection, detectPageFramesDetailed } =
      await loadAutoAcquireDetector();
    const selection = parsePageSelection(reviewWindow.selection);
    if (!selection.ok) {
      setPanelPlaceMessage(selection.message, { hideProgress: true });
      return;
    }

    const acquireSpan = {
      limited: reviewWindow.limited,
      reviewFrom: reviewWindow.startPageMin,
      reviewTo: reviewWindow.startPageMax,
      acquireFrom: selection.pageNumbers[0] ?? null,
      acquireTo: selection.pageNumbers.at(-1) ?? null,
      ocrFrom: reviewWindow.ocrPageMin,
      ocrTo: reviewWindow.ocrPageMax,
    };
    const acquireClock = createAcquireProgressTracker({
      pageCount: selection.pageNumbers.length,
      startedAt: acquireStartedAt,
    });
    let progressPaintAt = 0;
    let progressPaintPhase = "";
    const paintAcquireProgress = (view, { force = false } = {}) => {
      autoAcquireProgress = {
        currentPage: Number(view?.done?.detect || view?.done?.preanalyze || 0),
        totalPages: selection.pageNumbers.length,
        phase: view?.phase ?? "inspect",
        acquireView: view,
        ...acquireSpan,
      };
      const phaseChanged = view?.phase !== progressPaintPhase;
      const t = performance.now();
      if (!force && !phaseChanged && t - progressPaintAt < 200) return;
      progressPaintAt = t;
      progressPaintPhase = view?.phase ?? "";
      if (runId !== autoAcquireRun || currentProjectId !== projectId) return;
      const summary = formatAutoAcquireProgressMessage(autoAcquireProgress);
      if (panelPlaceMessageEl) {
        panelPlaceMessageEl.textContent = "";
        panelPlaceMessageEl.classList.remove("is-info");
      }
      acquireProgressEl?.setAttribute("aria-label", summary);
      showAcquireProgressUi(view);
    };
    autoAcquireProgress = {
      currentPage: 0,
      totalPages: selection.pageNumbers.length,
      phase: "inspect",
      ...acquireSpan,
    };
    paintAcquireProgress(acquireClock.markLoaded(), { force: true });

    const tauriInvoke = globalThis.__TAURI_INTERNALS__?.invoke;
    timeCandidateSession = createTimeDurationCandidateSession(
      typeof tauriInvoke === "function" ? tauriInvoke : null,
    );
    const simpleSharedOcr = isSimpleSharedFormatAcquireEnabled();
    numberOcrSession = createCutNumberOcrSession({
      recognize: () => loadBrowserCutNumberRecognizer(),
      cache: cutNumberOcrCache,
      cacheContext: {
        pdfIdentity: session?.sourcePdfSha256 ?? "",
        renderScale: AUTO_ACQUIRE_RENDER_SCALE,
      },
    });
    let sharedGridForProbe = null;
    sidecarCapturePages = [];
    sidecarStartSession = createSidecarStartSession();
    registrationAnalysis.invalidate();
    registrationAnalysisStarted = true;
    if (session.sourcePdfSha256) {
      registrationAnalysis.begin(registrationKeyForWindow(reviewWindow));
    }
    const outcome = await runSequentialAutoAcquire({
      pageNumbers: selection.pageNumbers,
      inspectPage: (pageNumber) =>
        inspectPageRasterForDetection(acquirePdf, pageNumber),
      renderPage: (pageNumber, purpose) =>
        renderPageImageDataForDetection(acquirePdf, pageNumber, purpose ?? "detect"),
      detectPage: detectPageFramesDetailed,
      analyzeTableGrid,
      measureCutPage,
      onCutTimeRegion: simpleSharedOcr ? null : timeCandidateSession.onCutTimeRegion,
      onCutNumberRegion(reading) {
        if (simpleSharedOcr) return;
        if (!acceptCutNumberPage(reading?.pageNumber, reviewWindow.ocrPageMax, reviewWindow.ocrPageMin)) return;
        numberOcrSession.onCutNumberRegion(reading);
      },
      yieldUi: yieldAutoAcquireUi,
      shouldStop: () => !acquireIsCurrent(),
      onProgress(next) {
        if (runId !== autoAcquireRun || currentProjectId !== projectId) return;
        let view = acquireClock.view();
        if (next.phase === "inspect") view = acquireClock.noteInspect(next.currentPage);
        else if (next.phase === "detect") view = acquireClock.noteDetect(next.currentPage);
        autoAcquireProgress = { ...next, ...acquireSpan };
        autoAcquireProgress.acquireView = view;
        paintAcquireProgress(view);
        if (autoAcquireButton) {
          autoAcquireButton.disabled = true;
        }
      },
      onDetectRaster(payload) {
        const facts = captureRegistrationPageFacts({
          imageData: payload.imageData,
          pageNumber: payload.pageNumber,
          detailed: payload.detailed,
          grid: payload.grid,
          cutColumn: payload.cutColumn,
        });
        sidecarCapturePages.push({
          pageNumber: payload.pageNumber,
          cutColumnSidecar: facts.cutColumnSidecar ?? null,
        });
        if (!registrationAnalysis.putPage(payload.pageNumber, facts)) {
          throw new Error("registration analysis was not stored");
        }
        if (reuseDetectLocals) {
          try {
            const pack = compactLocalsFromDetectRaster({
              imageData: payload.imageData,
              pageNumber: payload.pageNumber,
              detailed: payload.detailed,
              grid: payload.grid,
            });
            if (pack) detectLocalAnnotations.push(pack);
          } catch {
            /* T5 will fall back to withPage */
          }
        } else if (simpleSharedOcr) {
          // 150.590: keep the detect-pass annotation (already computed above).
          // No second annotateResearchPage. Used only if simple.applied is false.
          try {
            const pack = packFromDetectAnnotation({
              pageNumber: payload.pageNumber,
              annotation: facts.annotation,
              imageData: payload.imageData,
            });
            if (pack) detectLocalAnnotations.push(pack);
          } catch {
            /* T5 inapplicable path seeds from empty packs */
          }
        }
      },
      onSharedRaster(payload) {
        if (!payload.boundaryOk || !payload.imageData?.height) return;
        if (!sharedGridForProbe) {
          sharedGridForProbe = {
            ...buildAdoptableSharedGrid(payload.tableAnalyses ?? []),
            strongRun: inspectStrongRunCandidateAnalyses(payload.tableAnalyses ?? []),
          };
        }
        const predicted = createDraftFrames(
          [payload.resolved],
          payload.sharedFormat,
          sharedGridForProbe,
        );
        const top = topRegistrationDraft(predicted, payload.pageNumber);
        if (!top) return;
        const header = measurePictureHeader({
          imageData: payload.imageData,
          left: top.x,
          right: top.x + top.width,
          tableTop: payload.boundaryTop,
        });
        registrationAnalysis.putDraftProbe(payload.pageNumber, {
          left: top.x,
          right: top.x + top.width,
          tableTop: payload.boundaryTop,
          header,
        });
      },
    });
    if (!acquireIsCurrent() || outcome.stopped) {
      localTimeDurationCandidates = [];
      localCutNumberReads = [];
      if (runId === autoAcquireRun && currentProjectId === projectId) {
        setPanelPlaceMessage("ユーザーによる停止", { info: true, hideProgress: true });
      }
      return;
    }
    const timeDurationCandidates = await timeCandidateSession.finish();
    timeCandidateSession = null;
    if (!acquireIsCurrent()) {
      localTimeDurationCandidates = [];
      localCutNumberReads = [];
      if (runId === autoAcquireRun && currentProjectId === projectId) {
        setPanelPlaceMessage("ユーザーによる停止", { info: true, hideProgress: true });
      }
      return;
    }
    if (!simpleSharedOcr) {
      setPanelPlaceMessage(`Cut番号を読んでいます…\n番号 ${reviewWindow.ocrPageMin}〜${reviewWindow.ocrPageMax}`, { info: true });
    }
    const ocrStarted = performance.now();
    localCutNumberReads = await numberOcrSession.finish({
      shouldStop: () => !acquireIsCurrent(),
      onProgress({ done, total }) {
        if (!acquireIsCurrent() || simpleSharedOcr) return;
        setPanelPlaceMessage(
          `Cut番号を読んでいます…\n番号 ${reviewWindow.ocrPageMin}〜${reviewWindow.ocrPageMax}\n${done} / ${total}`,
          { info: true },
        );
      },
    });
    noteRasterPerf249({
      kind: "ocr",
      purpose: "unique-ocr",
      n: localCutNumberReads.length,
      ms: performance.now() - ocrStarted,
      extra: {
        inkMs: localCutNumberReads.reduce((sum, read) => sum + (Number(read.inkMs) || 0), 0),
      },
    });
    numberOcrSession = null;
    if (!acquireIsCurrent()) {
      localTimeDurationCandidates = [];
      localCutNumberReads = [];
      if (runId === autoAcquireRun && currentProjectId === projectId) {
        setPanelPlaceMessage("ユーザーによる停止", { info: true, hideProgress: true });
      }
      return;
    }
    if (!outcome.ok) {
      localTimeDurationCandidates = [];
      localCutNumberReads = [];
      localCutAnalysis = { rows: [], registrableCount: 0 };
      setPanelPlaceMessage(outcome.message, { hideProgress: true });
      return;
    }
    localTimeDurationCandidates = timeDurationCandidates;
    markE2e246("ocr-and-duration-done", {
      numberReads: localCutNumberReads.length,
      durationCandidates: timeDurationCandidates?.length ?? 0,
    });
    const {
      pages: resolvedPages,
      sharedFormat,
      tableAnalyses,
      cutMeasures,
    } = outcome;
    let sharedGrid = { ok: false, reason: "shared grid unavailable" };
    try {
      sharedGrid = {
        ...buildAdoptableSharedGrid(tableAnalyses ?? []),
        strongRun: inspectStrongRunCandidateAnalyses(tableAnalyses ?? []),
      };
    } catch {
      sharedGrid = { ok: false, reason: "shared grid unavailable" };
    }
    let drafts = createDraftFrames(resolvedPages, sharedFormat, sharedGrid);
    markE2e246("drafts-ready", { draftN: drafts.length });
    provisionalDevReport = { enabled: false, productRegister: 0 };
    provisionalDevSession = emptyProvisionalSession();
    if (isProvisionalDevFlagOn() || isSimpleSharedFormatAcquireEnabled()) {
      setPanelPlaceMessage("開発用 暫定Cut経路を診断しています…", { info: true });
      try {
        const { detectPageFramesDetailed } = await loadAutoAcquireDetector();
        const {
          formatProvisionalDevLines,
          runProvisionalDevPipeline,
        } = await import("./auto-acquire/cut-provisional-dev-integration.js?v=cr346=1&cr360=1&cr365=1&cr367=1");
        const readAcquirePage = async (pageNumber, fn) => {
          const raster = await renderPageImageDataForDetection(acquirePdf, pageNumber, "t5-annotate");
          try {
            const detailed = detectPageFramesDetailed(raster.imageData, pageNumber);
            return fn({ imageData: raster.imageData, detailed });
          } finally {
            try {
              if (raster.canvas) {
                raster.canvas.width = 0;
                raster.canvas.height = 0;
              }
            } catch {
              /* diagnosis raster only */
            }
            raster.page?.cleanup?.();
          }
        };
        const runExistingProvisionalPipeline = (reuseLocals = reuseDetectLocals, extra = {}) => runProvisionalDevPipeline({
          enabled: true,
          hostAllowed: true,
          rowLock: extra.rowLock ?? (globalThis.__CONTE_RUSH_CUT_ROW_LOCK_SHADOW === true),
          strikeExclude: isAutoAcquireHost()
            && globalThis.__CONTE_RUSH_CUT_STRIKE_EXCLUDE === true
            && !isSharedFormatRangeEnabled(),
          picIntrusionHold: globalThis.__CONTE_RUSH_CUT_PIC_INTRUSION_HOLD === true,
          halfSpanFormat: globalThis.__CONTE_RUSH_CUT_HALF_SPAN_FORMAT === true,
          pages: resolvedPages,
          tableAnalyses,
          sharedFormat,
          strongRun: sharedGrid.strongRun,
          baselineDrafts: drafts,
          detectLocalAnnotations,
          reuseDetectLocals: reuseLocals,
          yieldUi: yieldAutoAcquireUi,
          withPage: readAcquirePage,
        });
        if (isSimpleSharedFormatAcquireEnabled()) {
            const { runRecomposedSharedFormatAcquire } = await import("./auto-acquire/shared-format-recompose-150-408.js?v=cr408=1&cr411=1&cr412=1&cr413=1&cr414=1&cr416=1&cr419=1&cr422=1&cr423=1&cr714=1&cr719=1&cr725=1&cr745=1");
          const simple = await runRecomposedSharedFormatAcquire({
            pages: resolvedPages,
            tableAnalyses,
            sharedFormat,
            withPage: readAcquirePage,
            recognizeCutNumber: () => loadBrowserCutNumberRecognizer(),
            cutNumberCache: cutNumberOcrCache,
            cutNumberCacheContext: {
              pdfIdentity: session?.sourcePdfSha256 ?? "",
              renderScale: AUTO_ACQUIRE_RENDER_SCALE,
            },
            invokeTimeOcr: typeof tauriInvoke === "function" ? tauriInvoke : null,
            onPageProgress({ done }) {
              if (!acquireIsCurrent()) return;
              paintAcquireProgress(acquireClock.notePreanalyze(done));
            },
            onOcrProgress({ done, total, stoppedAt }) {
              if (!acquireIsCurrent()) return;
              paintAcquireProgress(acquireClock.noteOcr({ done, total, stoppedAt }), { force: true });
            },
            onAcquireProgress({ phase }) {
              if (!acquireIsCurrent()) return;
              if (phase === "assemble") {
                paintAcquireProgress(acquireClock.markAssemble(), { force: true });
              }
            },
          });
          if (simple.applied) {
            persistTrace150590({
              simpleApplied: true,
              simpleReason: simple.reason ?? null,
              detectAnnotationPackN: detectLocalAnnotations.length,
              detectLocalPackN: detectLocalAnnotations.length,
              detectLocalRowN: detectPackRowN(detectLocalAnnotations),
              packStartN: countDetectPackStartLocals(detectLocalAnnotations),
              t5PacksPassed: 0,
              skippedT5: true,
              pipelineError: null,
            });
            provisionalDevReport = simple.report;
            drafts = simple.drafts;
            sharedFormatRangeApplied = false;
            localCutNumberReads = simple.report.numberReads ?? [];
            const { durationFramesByStartFromTargets } = await import("./auto-acquire/shared-format-ocr-150-413.js?v=cr413=1&cr419=1&cr422=1&cr714=1&cr719=1&cr745=1");
            sharedFormatDurationByStart = durationFramesByStartFromTargets(simple.report.durationTargets);
            if (acquireIsCurrent()) {
              paintAcquireProgress(acquireClock.markRegister(), { force: true });
              await handleProvisionalDevCommit({
                productFlow: true,
                durationFramesByStartKey: sharedFormatDurationByStart,
                onRegisterProgress({ done, total }) {
                  if (!acquireIsCurrent()) return;
                  paintAcquireProgress(acquireClock.noteRegister({ done, total }), {
                    force: true,
                  });
                },
              });
              persistTrace150590({
                storeCutN: (cutStore.listAll?.() ?? []).length,
                storePanelN: (panelStore.listAll?.() ?? []).length,
              });
            }
          } else {
            // 150.594: inapplicable only. 295 complement + 301 C156C4. Do not mix into simple.applied.
            const {
              rebuildInapplicablePacks,
              applyC156C4ToReport,
            } = await import("./auto-acquire/inapplicable-research-reuse-150-594.js?v=cr594=1");
            const rebuilt = await rebuildInapplicablePacks({
              withPage: readAcquirePage,
              tableAnalyses,
              pages: resolvedPages,
              yieldUi: yieldAutoAcquireUi,
            });
            detectLocalAnnotations.length = 0;
            detectLocalAnnotations.push(...(rebuilt.cPacks ?? []));
            const reuseInapplicablePacks = detectLocalAnnotations.length > 0;
            provisionalDevReport = await runExistingProvisionalPipeline(reuseInapplicablePacks, {
              rowLock: true,
            });
            const rebound = applyC156C4ToReport(provisionalDevReport, rebuilt);
            provisionalDevReport = rebound.report;
            persistTrace150590({
              simpleApplied: false,
              simpleReason: simple.reason ?? null,
              detectAnnotationPackN: detectLocalAnnotations.length,
              detectLocalPackN: detectLocalAnnotations.length,
              detectLocalRowN: detectPackRowN(detectLocalAnnotations),
              packStartN: countDetectPackStartLocals(detectLocalAnnotations),
              capturedStartN: countDetectPackStartLocals(detectLocalAnnotations),
              t5PacksPassed: reuseInapplicablePacks ? detectLocalAnnotations.length : 0,
              reuseDetectLocals: reuseInapplicablePacks,
              researchHost: isResearchAcquireHost(),
              enabled: provisionalDevReport?.enabled === true,
              independentN: provisionalDevReport?.independentN ?? 0,
              mergedN: provisionalDevReport?.merged?.length ?? 0,
              confirmedN: provisionalDevReport?.confirmedN ?? 0,
              assigned: provisionalDevReport?.assigned ?? 0,
              unassigned: provisionalDevReport?.unassigned ?? 0,
              rangeN: provisionalDevReport?.ranges?.length ?? 0,
              t5LocalsReuse: provisionalDevReport?.t5LocalsReuse === true,
              t5LocalsSource: provisionalDevReport?.t5LocalsSource ?? null,
              pipelineError: provisionalDevReport?.pipelineError ?? null,
              draftN: drafts.length,
              stageB: {
                packN: rebuilt.bPacks?.length ?? 0,
                startN: rebuilt.bStartN ?? 0,
                complementedPages: rebuilt.complementedPages?.length ?? 0,
              },
              stageC: {
                packN: rebuilt.cPacks?.length ?? 0,
                startN: rebuilt.cStartN ?? 0,
                variantPromoted: rebuilt.variantPromoted ?? 0,
              },
              stageC156C4: {
                candidateN: rebound.candidateN,
                adoptedN: rebound.adoptedN,
                heldN: rebound.heldN,
                assigned: provisionalDevReport?.assigned ?? 0,
                unassigned: provisionalDevReport?.unassigned ?? 0,
              },
            });
            if (
              acquireIsCurrent()
              && provisionalDevReport?.enabled
            ) {
              paintAcquireProgress(acquireClock.markRegister(), { force: true });
              const commitOk = await handleProvisionalDevCommit({
                productFlow: true,
                durationFramesByStartKey: sharedFormatDurationByStart,
                onRegisterProgress({ done, total }) {
                  if (!acquireIsCurrent()) return;
                  paintAcquireProgress(acquireClock.noteRegister({ done, total }), {
                    force: true,
                  });
                },
              });
              persistTrace150590({
                commitOk: commitOk === true,
                storeCutN: (cutStore.listAll?.() ?? []).length,
                storePanelN: (panelStore.listAll?.() ?? []).length,
              });
            }
          }
        } else {
        provisionalDevReport = await runExistingProvisionalPipeline();
        }
        if (!acquireIsCurrent()) {
          provisionalDevReport = inactiveProvisionalDiagnosis();
          provisionalDevSession = emptyProvisionalSession();
        } else {
          if (isSharedFormatRangeEnabled()) {
            const { applySharedFormatRangeHandoff } = await import("./auto-acquire/shared-format-range-handoff.js?v=cr367=1");
            const rangeHandoff = await applySharedFormatRangeHandoff(provisionalDevReport, {
              enabled: true,
              strikeExclude: globalThis.__CONTE_RUSH_CUT_STRIKE_EXCLUDE === true,
              pages: resolvedPages,
              tableAnalyses,
              withPage: readAcquirePage,
            });
            if (rangeHandoff.applied) {
              provisionalDevReport = rangeHandoff.report;
              drafts = rangeHandoff.drafts;
              sharedFormatRangeApplied = true;
            }
          } else if (isSharedFormatPanelsEnabled()) {
            const { applySharedFormatPanelHandoff } = await import("./auto-acquire/shared-format-panel-handoff.js?v=cr346=1");
            const handoff = applySharedFormatPanelHandoff(provisionalDevReport, {
              enabled: true,
              pages: resolvedPages,
              tableAnalyses,
            });
            if (handoff.applied) {
              provisionalDevReport = handoff.report;
              drafts = handoff.drafts;
            }
          }
          provisionalDevReport = {
            ...provisionalDevReport,
            lines: formatProvisionalDevLines(provisionalDevReport),
          };
          try {
            globalThis.__CONTE_RUSH_CUT_PROVISIONAL_DEV_LAST = {
              productRegister: provisionalDevReport.productRegister,
              persist: provisionalDevReport.persist,
              confirmedN: provisionalDevReport.confirmedN,
              provisionalN: provisionalDevReport.provisionalN,
              assigned: provisionalDevReport.assigned,
              unassigned: provisionalDevReport.unassigned,
              ownerChangedN: provisionalDevReport.ownerChangedN,
              reach: provisionalDevReport.reach,
              stopAt: provisionalDevReport.stopAt,
            };
            globalThis.__CONTE_RUSH_CUT_PROVISIONAL_DEV_REPORT = provisionalDevReport;
            persistTrace150590({
              lastConfirmedN: provisionalDevReport.confirmedN ?? 0,
              lastProvisionalN: provisionalDevReport.provisionalN ?? 0,
              lastAssigned: provisionalDevReport.assigned ?? 0,
              lastUnassigned: provisionalDevReport.unassigned ?? 0,
              lastEnabled: provisionalDevReport.enabled === true,
              pipelineError: provisionalDevReport.pipelineError ?? null,
            });
          } catch {
            /* diagnosis log is optional */
          }
          markE2e246("provisional-pipeline", {
            confirmedN: provisionalDevReport.confirmedN,
            provisionalN: provisionalDevReport.provisionalN,
            assigned: provisionalDevReport.assigned,
            unassigned: provisionalDevReport.unassigned,
            unionN: provisionalDevReport.unionN,
          });
        }
      } catch (error) {
        provisionalDevReport = inactiveProvisionalDiagnosis({
          reason: "pipeline-error",
          frameN: drafts.length,
          pipelineError: error?.message || String(error),
        });
        try {
          globalThis.__CONTE_RUSH_CUT_PROVISIONAL_DEV_LAST = {
            reason: provisionalDevReport.reason,
            pipelineError: provisionalDevReport.pipelineError,
            draftN: drafts.length,
          };
          persistTrace150590({
            pipelineError: provisionalDevReport.pipelineError ?? null,
            catchReason: provisionalDevReport.reason ?? "pipeline-error",
            draftN: drafts.length,
            storeCutN: (cutStore.listAll?.() ?? []).length,
          });
        } catch {
          /* diagnosis log is optional */
        }
        markE2e246("provisional-pipeline-error", {
          message: provisionalDevReport.pipelineError,
          draftN: drafts.length,
        });
      }
    }
    selectedDraftId = null;
    if (acquireClock.view().phase !== "register") {
      paintAcquireProgress(acquireClock.markRegister(), { force: true });
    }
    const committed = completeAutoAcquire(collectDraftState(), drafts);
    const acquiredFrames = committed.provisionalFrames;
    autoAcquireDrafts = acquiredFrames;
    syncCutGroups();
    const cutAssignments = boundaryAssignmentsFromMeasures(acquiredFrames, cutMeasures);
    if (cutAssignments.length > 0) {
      cutGroupSession.setBoundaryAssignments(acquiredFrames, cutAssignments);
    }
    localCutAnalysis = joinCutAnalysis({
      measures: cutMeasures,
      drafts: acquiredFrames,
      durationCandidates: localTimeDurationCandidates,
    });
    autoAcquireDrafts = mergeUserProvisionalFrames(acquiredFrames, keptUserDrafts);
    syncCutGroups({ keepAssignments: true });
    if (!outcome.registrationCaptureFailed && registrationAnalysis.finish()) {
      registrationAnalysisReady = true;
    }
    sidecarStartSession = snapshotSidecarStartCandidates({
      pages: sidecarCapturePages,
      numberReads: localCutNumberReads,
      pdfIdentity: session?.sourcePdfSha256 ?? "",
      projectId,
      windowKey: registrationKeyForWindow(reviewWindow),
    });
    sidecarCapturePages = [];
    renderCutGroupsDev();
    autoAcquireCompleted = isAutoAcquireCompleted(committed);
    const counts = countDraftSources(drafts);
    markE2e246("acquire-complete", {
      draftN: drafts.length,
      completed: autoAcquireCompleted,
    });
    paintAcquireProgress(acquireClock.markSave(), { force: true });
    if (
      canPersistProduction()
      && canEditProduction()
      && appActive
      && !restoringDraft
      && persistenceUserId
      && currentProjectId
      && session
    ) {
      try {
        await draftController.flush();
      } catch {
        /* persist errors are reported by the draft controller */
      }
    }
    paintAcquireProgress(acquireClock.markDone(), { force: true });
    setPanelPlaceMessage(formatDraftReadyMessage(counts), {
      info: true,
      hideProgress: true,
    });
    syncPanels();
    if (
      isResearchAcquireHost()
      && sharedFormatRangeApplied
      && provisionalDevReport?.merged
    ) {
      let sharedFormatTimeRead = null;
      try {
        const timeCandidates = await import("./auto-acquire/shared-format-time-candidates.js?v=cr390=1");
        const numberAssign = assignmentFromUniqueOcr(
          provisionalDevReport.merged ?? [],
          localCutNumberReads,
        );
        const tauriInvoke = globalThis.__TAURI_INTERNALS__?.invoke;
        sharedFormatTimeRead = await timeCandidates.readSharedFormatTimeCandidates({
          report: provisionalDevReport,
          tableAnalyses,
          withPage: readAcquirePage,
          invoke: typeof tauriInvoke === "function" ? tauriInvoke : null,
          planOptions: {
            enabled: true,
            hostAllowed: isResearchAcquireHost(),
            suppressIdentifiedBank: isBankStartSuppressEnabled({ hostAllowed: isResearchAcquireHost() }),
            bankRecords: numberAssign.records ?? [],
            strikeExclude: isResearchAcquireHost() && globalThis.__CONTE_RUSH_CUT_STRIKE_EXCLUDE === true,
            excludedDraftIds: provisionalDevReport?.strike?.excludedDraftIds ?? [],
          },
        });
        sharedFormatDurationByStart = timeCandidates.durationFramesByStartKey(sharedFormatTimeRead);
      } catch (error) {
        sharedFormatTimeRead = {
          availability: "error",
          message: error?.message || String(error),
          durationFramesUntouched: true,
        };
      }
      try {
        globalThis.__CONTE_RUSH_SHARED_FORMAT_TIME_READ = sharedFormatTimeRead;
      } catch {
        /* dev inspection only */
      }
    }
    if (
      isResearchAcquireHost()
      && provisionalDevReport?.rowLockShadow
    ) {
      handleProvisionalDevCommit({
        productFlow: true,
        durationFramesByStartKey: sharedFormatDurationByStart,
      });
    }
    scheduleDraftSave();
  } catch {
    await timeCandidateSession?.finish();
    await numberOcrSession?.finish();
    localTimeDurationCandidates = [];
    localCutNumberReads = [];
    localCutAnalysis = { rows: [], registrableCount: 0 };
    setPanelPlaceMessage(AUTO_ACQUIRE_GUARD_MESSAGES[AUTO_ACQUIRE_GUARD_RUNTIME], {
      hideProgress: true,
    });
  } finally {
    stopAcquireElapsedDisplay();
    if (registrationAnalysisStarted && !registrationAnalysisReady) {
      registrationAnalysis.invalidate();
    }
    if (isolatedPdf && isolatedPdf !== session?.document) {
      const destroyStarted = performance.now();
      await destroyPdfDocument(isolatedPdf);
      noteRasterPerf249({
        kind: "isolated-pdf-destroy",
        purpose: "acquire",
        ms: performance.now() - destroyStarted,
      });
      isolatedPdf = null;
      acquirePdf = session?.document ?? acquirePdf;
    }
    autoAcquireBusy = false;
    autoAcquireProgress = null;
    hideAcquireProgressUi();
    updatePlaceUi();
    if (viewerFrozen) {
      viewer.setAcquireFreeze(false);
      try {
        globalThis.__CONTE_RUSH_VIEWER_253 = viewer.getAcquireFreezeStats();
      } catch {
        /* localhost diagnosis only */
      }
      try {
        await showPage();
      } catch (error) {
        if (error?.name !== "RenderingCancelledException") {
          console.error(error);
        }
      }
    } else {
      try {
        globalThis.__CONTE_RUSH_VIEWER_253 = viewer.getAcquireFreezeStats();
      } catch {
        /* localhost diagnosis only */
      }
    }
  }
}

function restorePersistedProvisionalFrames(state, pageCount) {
  const restored = restoreProvisionalFrames(state?.provisionalFrames, {
    pageCount,
  });
  autoAcquireDrafts = restored.frames;
  provisionalDevReport = inactiveProvisionalDiagnosis({
    reason: isProvisionalDevFlagOn() && restored.frames.length > 0
      ? "restored-frames-pipeline-not-kept"
      : "flag-off",
    frameN: restored.frames.length,
  });
  provisionalDevSession = emptyProvisionalSession();
  syncCutGroups();
  autoAcquireCompleted = isAutoAcquireCompleted(state);
  selectedDraftId = null;
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  overlay.setSelectedDraftId(null);
  if (restored.droppedOutOfRange > 0) {
    setPanelPlaceMessage(
      `ページ範囲外の仮Frame ${restored.droppedOutOfRange} 件は復元しませんでした。`,
    );
  } else if (autoAcquireCompleted) {
    setPanelPlaceMessage(
      formatDraftReadyMessage(countDraftSources(autoAcquireDrafts)),
      { info: true },
    );
  }
}

function discardAutoAcquireDrafts() {
  if (!isAutoAcquireHost()) {
    return;
  }
  clearDraftThumbnails();
  autoAcquireDrafts = [];
  provisionalDevReport = { enabled: false, productRegister: 0 };
  provisionalDevSession = emptyProvisionalSession();
  syncCutGroups();
  selectedDraftId = null;
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  overlay.setSelectedDraftId(null);
  overlay.renderAcquireDrafts([]);
  overlay.setDraftEditing(false);
  setPanelPlaceMessage("");
  updatePlaceUi();
  renderPanelList();
  scheduleDraftSave();
}

function applyDraftGeometry(draftId, rect) {
  const next = updateDraftGeometry(autoAcquireDrafts, draftId, rect);
  autoAcquireDrafts = next;
  syncCutGroups({ keepAssignments: true });
  selectedDraftId = selectDraftId(next, draftId);
  scheduleDraftSave();
}

function displayedAcquirePage() {
  if (!session) return null;
  const current = session.currentPage;
  if (!Number.isInteger(current)) return null;
  if (viewer.getLastRenderedPage() !== current) return null;
  return current;
}

function selectedDraftOnDisplayedPage() {
  const page = displayedAcquirePage();
  if (page == null) return null;
  const draft = findDraft(autoAcquireDrafts, selectedDraftId);
  if (!draft || draft.pageNumber !== page) return null;
  return draft;
}

function provisionalPageDrafts() {
  const page = displayedAcquirePage() ?? (
    Number.isInteger(session?.currentPage) ? session.currentPage : null
  );
  if (page == null) return [];
  return draftsForPage(autoAcquireDrafts, page);
}

function provisionalDeleteTarget() {
  const selected = selectedDraftOnDisplayedPage();
  if (selected) return selected;
  const onPage = provisionalPageDrafts();
  return onPage.length === 1 ? onPage[0] : null;
}

function clearOffPageFrameSelection() {
  const page = session?.currentPage;
  const draft = findDraft(autoAcquireDrafts, selectedDraftId);
  if (draft && Number.isInteger(page) && draft.pageNumber === page) {
    return;
  }
  if (selectedDraftId == null) {
    overlay.setSelectedDraftId(null);
    return;
  }
  selectedDraftId = null;
  overlay.setSelectedDraftId(null);
}

function refreshAcquireDraftOverlay() {
  const page = displayedAcquirePage();
  clearOffPageFrameSelection();
  overlay.setSelectedDraftId(page == null ? null : selectedDraftId);
  overlay.setDraftAspectLocked(Boolean(aspectLockInput?.checked));
  overlay.setDraftEditing(
    document.body.dataset.state === "viewing" &&
      Boolean(session) &&
      canEditProduction() &&
      autoAcquireDrafts.length > 0 &&
      page != null,
  );
  overlay.renderAcquireDrafts(
    page == null ? [] : draftsForPage(autoAcquireDrafts, page),
  );
}

function addProvisionalFrame() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (!isAutoAcquireEnabled() || autoAcquireBusy) {
    return;
  }
  if (!session) {
    return;
  }
  const pageNumber = displayedAcquirePage() ?? (
    Number.isInteger(session.currentPage) ? session.currentPage : null
  );
  if (!Number.isInteger(pageNumber)) {
    return;
  }
  const baseRect = resolveAddDraftRect({
    formatRect: representativeFormatRect(autoAcquireDrafts),
  });
  const bounds = overlayEl.getBoundingClientRect();
  const sized = aspectLockInput?.checked
    ? rectWithDisplayedAspect(baseRect, bounds.width, bounds.height)
    : baseRect;
  const rect = placeRectAvoidingOverlap(
    sized,
    draftsForPage(autoAcquireDrafts, pageNumber),
  );
  const { drafts, added } = addDraftFrame(autoAcquireDrafts, pageNumber, rect);
  if (!added) {
    return;
  }
  autoAcquireDrafts = drafts;
  syncCutGroups({ keepAssignments: true });
  selectedDraftId = added.id;
  setPanelPlaceMessage(
    `ページ ${pageNumber} に仮Frameを追加しました。`,
    { info: true },
  );
  requestDraftThumbnail(added, THUMBNAIL_PRIORITY.SELECTED);
  refreshAcquireDraftOverlay();
  renderPanelList();
  scrollSelectedDraftListItemIntoView();
  updatePlaceUi();
  scheduleDraftSave();
}

function deleteSelectedProvisionalFrame() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  // Restored candidates are editable project state, also in staged Web.
  const selected = provisionalDeleteTarget();
  const pageNumber = selected?.pageNumber ?? displayedAcquirePage();
  const draftId = selected?.id ?? null;
  if (!draftId || pageNumber == null) {
    setPanelPlaceMessage("削除する仮Frameを選択してください。");
    return;
  }
  const nextSelected = selectDraftIdAfterDelete(autoAcquireDrafts, draftId);
  const { drafts, removed } = deleteDraftFrame(autoAcquireDrafts, draftId);
  selectedDraftIdsForCut.delete(draftId);
  invalidateDraftThumbnail(draftId);
  autoAcquireDrafts = drafts;
  syncCutGroups({ keepAssignments: true });
  const nextDraft = findDraft(drafts, nextSelected);
  selectedDraftId = nextDraft?.pageNumber === pageNumber ? nextDraft.id : null;
  setPanelPlaceMessage(
    removed
      ? `ページ ${removed.pageNumber} の仮Frameを削除しました。`
      : "削除する仮Frameがありません。",
    { info: Boolean(removed) },
  );
  refreshAcquireDraftOverlay();
  renderPanelList();
  scrollSelectedDraftListItemIntoView();
  updatePlaceUi();
  scheduleDraftSave();
}

function invalidatePanelImages(panelId) {
  cancelQueuedThumbnail(panelId);
  thumbnailCache.delete(panelId);
  rushImageCache.delete(panelId);
  failedThumbnailIds.delete(panelId);
}

function drawingLayerMedia(kind, payload) {
  return {
    kind,
    blob: payload.blob,
    mimeType: payload.mimeType,
    width: payload.width,
    height: payload.height,
    ...(payload.paperBlob ? { paperBlob: payload.paperBlob } : {}),
    ...(payload.inkBlob ? { inkBlob: payload.inkBlob } : {}),
  };
}

function applyPanelMedia(panelId, media) {
  if (media) {
    panelMediaStore.set(panelId, media);
  } else {
    panelMediaStore.delete(panelId);
  }
  invalidatePanelImages(panelId);
  const panel = panelStore.getById(panelId);
  if (panel) {
    requestThumbnail(panel);
  }
  markRushDirty();
  syncPanels();
}

function registerMediaPanel(source, media, label) {
  if (rejectReadOnlyEdit()) {
    return null;
  }
  const panel = panelStore.addMedia(source);
  panelMediaStore.set(panel.id, media);
  const snapshot = capturePanelSnapshot(panel.id);
  history.push({
    label,
    undo() {
      removePanelInternal(panel.id);
    },
    redo() {
      restorePanelSnapshot(snapshot);
    },
  });
  markRushDirty();
  requestThumbnail(panel);
  syncPanels();
  updateHistoryButtons();
  return panel;
}

function selectedConfirmedEditPanelId() {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut) {
    return null;
  }
  if (selectedTimelinePanelId && cut.panelIds.includes(selectedTimelinePanelId)) {
    return selectedTimelinePanelId;
  }
  return cut.panelIds[0] ?? null;
}

function canReeditSelectedConfirmedPanel() {
  const panelId = selectedConfirmedEditPanelId();
  if (!panelId) {
    return false;
  }
  const panel = panelStore.getById(panelId);
  const media = panelMediaStore.get(panelId);
  if (isEditableConfirmedPanelMedia(panel, media)) {
    return true;
  }
  return Boolean(panel && isPdfPanel(panel) && session?.document);
}

function selectedConfirmedDrawingContext() {
  const panelId = selectedTimelinePanelId;
  if (!selectedCutId || !panelId || !selectedPlacementId) {
    return {};
  }
  const placement = timelineStore.getPlacementById(
    selectedCutId,
    selectedPlacementId,
  );
  if (!placement || placement.panelId !== panelId) {
    return {};
  }
  return { cutId: selectedCutId, placementId: selectedPlacementId };
}

async function ensureConfirmedPanelEditMedia(panelId) {
  const panel = panelStore.getById(panelId);
  const media = panelMediaStore.get(panelId);
  if (isEditableConfirmedPanelMedia(panel, media)) {
    return true;
  }
  if (!panel || !isPdfPanel(panel) || !session?.document) {
    return false;
  }
  const cropped = await cropPanelImageToIndependentPng(session.document, panel);
  return Boolean(panelMediaStore.set(panelId, {
    kind: PANEL_CANONICAL_PNG_KIND,
    blob: cropped.blob,
    mimeType: cropped.mimeType,
    width: cropped.width,
    height: cropped.height,
  }));
}

async function handleEditSelectedConfirmedDrawing() {
  const panelId = selectedConfirmedEditPanelId();
  if (!panelId || !canReeditSelectedConfirmedPanel()) {
    return;
  }
  if (selectedTimelinePanelId !== panelId) {
    selectTimelinePanel(panelId);
  }
  const ready = await ensureConfirmedPanelEditMedia(panelId);
  if (!ready) {
    setPanelPlaceMessage("確定Panelの画像を編集用に用意できませんでした。");
    return;
  }
  await handleEditDrawing(panelId, selectedConfirmedDrawingContext());
}

function updateCutMediaActions() {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  const enabled = Boolean(cut) && canEditProduction();
  if (cutUploadPanelButton) {
    cutUploadPanelButton.disabled = !enabled;
  }
  if (cutOpenDrawingButton) {
    cutOpenDrawingButton.disabled = !enabled;
  }
  if (cutEditDrawingButton) {
    cutEditDrawingButton.disabled = !enabled || !canReeditSelectedConfirmedPanel();
  }
}

function discardUncommittedMediaPanel(panelId) {
  if (!panelId || cutStore.findCutIdByPanelId(panelId)) {
    return;
  }
  panelStore.remove(panelId);
  panelMediaStore.delete(panelId);
  forgetPersistedSnapshot(panelId);
  cancelQueuedThumbnail(panelId);
  thumbnailCache.delete(panelId);
  rushImageCache.delete(panelId);
  failedThumbnailIds.delete(panelId);
}

function commitCutMediaPanel({ targetCutId, source, media, label }) {
  const outcome = commitMediaPanelToCut({
    targetCutId,
    getCut: (id) => cutStore.getById(id),
    addPanel: () => panelStore.addMedia(source),
    attachMedia: (panelId) => {
      panelMediaStore.set(panelId, media);
    },
    appendPanel: (cutId, panelId) => cutStore.appendPanel(cutId, panelId),
    findOwnerCutId: (panelId) => cutStore.findCutIdByPanelId(panelId),
    removeFromCut: (cutId, panelId) => {
      cutStore.removePanel(cutId, panelId);
    },
    removePanel: discardUncommittedMediaPanel,
  });
  if (!outcome.ok) {
    return outcome;
  }
  const snapshot = capturePanelSnapshot(outcome.panel.id);
  history.push({
    label,
    undo() {
      removePanelInternal(outcome.panel.id);
    },
    redo() {
      restorePanelSnapshot(snapshot);
    },
  });
  selectTimelinePanel(outcome.panel.id);
  markRushDirty();
  requestThumbnail(outcome.panel);
  syncPanels();
  updateHistoryButtons();
  return outcome;
}

function replacePanelMedia(panelId, nextMedia, label) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const previous = panelMediaStore.get(panelId);
  if (!previous) {
    return false;
  }
  applyPanelMedia(panelId, nextMedia);
  history.push({
    label,
    undo() {
      applyPanelMedia(panelId, previous);
    },
    redo() {
      applyPanelMedia(panelId, nextMedia);
    },
  });
  updateHistoryButtons();
  scheduleDraftSave();
  return true;
}

function pickLocalImageFile() {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.addEventListener(
      "change",
      () => {
        resolve(input.files?.[0] ?? null);
      },
      { once: true },
    );
    input.click();
  });
}

async function handleCreateDrawing() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const targetCutId = selectedCutId;
  if (!targetCutId || !cutStore.getById(targetCutId)) {
    setCutMessage("Cutを選択してください。");
    return;
  }
  if (drawingEditor.isOpen()) {
    return;
  }
  setPanelPlaceMessage("");
  setCutMessage("");
  armDrawingApplyWait();
  let createdPanelId = null;
  const editingProjectId = currentProjectId;
  try {
    await drawingEditor.open({
      mode: "create",
      onion: resolveAppendCreateOnionOption(targetCutId),
      async onPersist(payload) {
        const media = drawingLayerMedia("drawing", payload);
        if (!createdPanelId) {
          const outcome = commitCutMediaPanel({
            targetCutId,
            source: PANEL_SOURCE_DRAWING,
            media,
            label: "手描きPanelを追加",
          });
          if (!outcome.ok) {
            setCutMessage(outcome.message || "手描きPanelを追加できませんでした。");
            return false;
          }
          createdPanelId = outcome.panel.id;
          return true;
        }
        if (currentProjectId !== editingProjectId) {
          return false;
        }
        applyPanelMedia(createdPanelId, media);
        scheduleDraftSave();
        return true;
      },
    });
  } catch (error) {
    console.error(error);
    setCutMessage(error.message || "手描き画像を開けませんでした。");
  } finally {
    finishDrawingApplyWait();
  }
}

function onionSideView(cut, neighbor) {
  if (!neighbor?.panelId) {
    return null;
  }
  const panel = panelStore.getById(neighbor.panelId);
  const number = cutPanelNumber(cut, neighbor.panelId);
  return {
    panelId: neighbor.panelId,
    number,
    numberLabel: formatPanelNumberMark(number),
    kindLabel: panelSourceLabel(panel),
    thumbUrl: thumbnailCache.get(neighbor.panelId)?.url ?? "",
  };
}

async function loadOnionNeighborImage(neighborPanelId) {
  const neighbor = panelStore.getById(neighborPanelId);
  if (!neighbor) {
    throw new Error("参照Panelがありません。");
  }
  const rendered = await panelImageProvider.getRenderable(neighbor, {
    purpose: "onion",
    pdfDocument: session?.document,
  });
  return rendered.image;
}

function onionOptionFromNeighbors(cut, neighbors) {
  return {
    prevPanelId: neighbors?.prev?.panelId ?? null,
    nextPanelId: neighbors?.next?.panelId ?? null,
    prevView: onionSideView(cut, neighbors?.prev),
    nextView: onionSideView(cut, neighbors?.next),
    loadImage: loadOnionNeighborImage,
  };
}

function resolvePlanOnionOption(cut, plan) {
  if (!cut || (!plan?.prevPanelId && !plan?.nextPanelId)) {
    return null;
  }
  return onionOptionFromNeighbors(cut, {
    prev: plan.prevPanelId ? { panelId: plan.prevPanelId } : null,
    next: plan.nextPanelId ? { panelId: plan.nextPanelId } : null,
  });
}

function resolveAppendCreateOnionOption(cutId) {
  const cut = cutStore.getById(cutId);
  if (!cut) {
    return null;
  }
  return resolvePlanOnionOption(cut, appendCreateInsertPlan(cut.panelIds));
}

function resolveOnionOption(panelId, { cutId = null, placementId = null } = {}) {
  if (!cutId || !placementId || !panelId) {
    return null;
  }
  const cut = cutStore.getById(cutId);
  const timeline = timelineStore.getByCutId(cutId);
  const placement = timelineStore.getPlacementById(cutId, placementId);
  if (!cut || !timeline || !placement || placement.panelId !== panelId) {
    return null;
  }
  return onionOptionFromNeighbors(cut, onionNeighbors(cut, timeline, placementId));
}

function resolveInsertOnionOption(cutId, startFrame) {
  const cut = cutStore.getById(cutId);
  if (!cut) {
    return null;
  }
  const plan = plannedInsertFromTimelineClick(
    cut.panelIds,
    timelineStore.getByCutId(cutId)?.placements ?? [],
    startFrame,
  );
  return resolvePlanOnionOption(cut, plan);
}

function insertStartFrameTaken(cutId, startFrame) {
  const timeline = timelineStore.getByCutId(cutId);
  return (timeline?.placements ?? []).some(
    (item) => item.startFrame === startFrame,
  );
}

async function handleEditDrawing(panelId, context = {}) {
  const editingProjectId = currentProjectId;
  if (rejectReadOnlyEdit()) {
    return;
  }
  const panel = panelStore.getById(panelId);
  const media = panelMediaStore.get(panelId);
  const canonical = isCanonicalPngMedia(media);
  if (!isEditableConfirmedPanelMedia(panel, media)) {
    return;
  }
  if (drawingEditor.isOpen()) {
    drawingEditor.close();
  }
  setPanelPlaceMessage("");
  armDrawingApplyWait();
  const originalMedia = panelMediaStore.get(panelId);
  const kind = canonical ? PANEL_CANONICAL_PNG_KIND : "drawing";
  const label = canonical ? "確定Panelを編集" : "手描きPanelを編集";
  try {
    await drawingEditor.open({
      mode: "reedit",
      backgroundBlob: media.blob,
      paperBlob: media.paperBlob ?? null,
      inkBlob: media.inkBlob ?? null,
      legacyInkFromFlattened: panel.source === PANEL_SOURCE_DRAWING,
      onion: resolveOnionOption(panelId, context),
      title: canonical ? "確定Panelを編集" : "手描きPanelを編集",
      async onPersist(payload) {
        if (currentProjectId !== editingProjectId || !panelStore.getById(panelId)) {
          setPanelPlaceMessage("Panelの状態が変わったため編集を適用できません。");
          return false;
        }
        applyPanelMedia(panelId, drawingLayerMedia(kind, payload));
        scheduleDraftSave();
        return true;
      },
    });
    const next = panelMediaStore.get(panelId);
    if (next && originalMedia && next.blob !== originalMedia.blob) {
      history.push({
        label,
        undo() {
          applyPanelMedia(panelId, originalMedia);
        },
        redo() {
          applyPanelMedia(panelId, next);
        },
      });
      updateHistoryButtons();
    }
  } catch (error) {
    console.error(error);
    setPanelPlaceMessage(error.message || "手描き画像を開けませんでした。");
  } finally {
    finishDrawingApplyWait();
  }
}

async function handleUploadPanel() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const targetCutId = selectedCutId;
  if (!targetCutId || !cutStore.getById(targetCutId)) {
    setCutMessage("Cutを選択してください。");
    return;
  }
  setPanelPlaceMessage("");
  setCutMessage("");
  const file = await pickLocalImageFile();
  if (!file) {
    return;
  }
  let decoded;
  try {
    decoded = await decodeUploadedFile(file);
  } catch (error) {
    console.error(error);
    setCutMessage(error.message || "画像を読み込めませんでした。");
    return;
  }
  const outcome = commitCutMediaPanel({
    targetCutId,
    source: PANEL_SOURCE_UPLOAD,
    media: {
      kind: "upload",
      blob: decoded.blob,
      mimeType: decoded.mimeType,
      width: decoded.width,
      height: decoded.height,
    },
    label: "画像Panelを追加",
  });
  if (!outcome.ok) {
    setCutMessage(outcome.message || "画像Panelを追加できませんでした。");
  }
}

async function handleReplaceUpload(panelId) {
  const editingProjectId = currentProjectId;
  const previousMedia = panelMediaStore.get(panelId);
  if (rejectReadOnlyEdit()) {
    return;
  }
  const panel = panelStore.getById(panelId);
  if (!panel || panel.source !== PANEL_SOURCE_UPLOAD) {
    return;
  }
  setPanelPlaceMessage("");
  const file = await pickLocalImageFile();
  if (!file) {
    return;
  }
  try {
    const decoded = await decodeUploadedFile(file);
    if (currentProjectId !== editingProjectId || panelMediaStore.get(panelId)?.blob !== previousMedia?.blob) {
      setPanelPlaceMessage("Panelの状態が変わったため差し替えできません。");
      return;
    }
    replacePanelMedia(
      panelId,
      {
        kind: "upload",
        blob: decoded.blob,
        mimeType: decoded.mimeType,
        width: decoded.width,
        height: decoded.height,
      },
      "画像Panelを差し替え",
    );
  } catch (error) {
    console.error(error);
    setPanelPlaceMessage(error.message || "画像を読み込めませんでした。");
  }
}

function registerProvisionalFrameFromRect(rect, { returnToFrame = false } = {}) {
  if (rejectReadOnlyEdit()) {
    return null;
  }
  if (!session || !rect || !Number.isInteger(rect.pageNumber) || rect.pageNumber < 1) {
    return null;
  }
  const previousSelected = selectedDraftId;
  const { drafts, added } = addDraftFrame(autoAcquireDrafts, rect.pageNumber, {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  });
  if (!added) {
    return null;
  }
  const applyList = (next, selectedId) => {
    autoAcquireDrafts = next;
    syncCutGroups({ keepAssignments: true });
    selectedDraftId = selectedId;
    overlay.setSelectedDraftId(selectedId);
    refreshAcquireDraftOverlay();
    renderPanelList();
    scrollSelectedDraftListItemIntoView();
    updatePlaceUi();
    scheduleDraftSave();
  };
  applyList(drafts, added.id);
  requestDraftThumbnail(added, THUMBNAIL_PRIORITY.SELECTED);
  setPanelPlaceMessage(`ページ ${added.pageNumber} に仮Panelを追加しました。`, {
    info: true,
  });
  history.push({
    label: "仮Panelを追加",
    undo() {
      const { drafts: next } = deleteDraftFrame(autoAcquireDrafts, added.id);
      selectedDraftIdsForCut.delete(added.id);
      invalidateDraftThumbnail(added.id);
      applyList(next, selectDraftId(next, previousSelected));
    },
    redo() {
      if (findDraft(autoAcquireDrafts, added.id)) {
        return;
      }
      applyList([...autoAcquireDrafts, added], added.id);
      requestDraftThumbnail(added, THUMBNAIL_PRIORITY.SELECTED);
    },
  });
  updateHistoryButtons();
  if (returnToFrame) {
    setPanelPlaceMode("frame");
  }
  return added;
}

function captureCurrentFrame() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (autoAcquireBusy) {
    return;
  }
  if (!manualAcquireUnlocked) {
    manualAcquireUnlocked = true;
    setPanelPlaceMode("frame");
  }
  if (!session) {
    return;
  }
  const frame = overlay.getFrame();
  if (!frame) {
    return;
  }
  registerProvisionalFrameFromRect({
    pageNumber: session.currentPage,
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
  }, { returnToFrame: true });
}

function isTextEditingTarget(target) {
  if (!(target instanceof Element)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  return Boolean(target.closest("[contenteditable='true'], [contenteditable='']"));
}

function isTimelineKeyScope(target) {
  if (!(target instanceof Element)) {
    return false;
  }
  return Boolean(
    target.closest("#cut-timeline-strip, #motion-editor"),
  );
}

function handleUndo() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (drawingEditor.isOpen()) {
    return;
  }
  if (!history.canUndo()) {
    return;
  }
  history.undo();
  updatePlaceUi();
  renderTimelineViews();
  scheduleDraftSave();
}

function handleRedo() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (drawingEditor.isOpen()) {
    return;
  }
  if (!history.canRedo()) {
    return;
  }
  history.redo();
  updatePlaceUi();
  renderTimelineViews();
  scheduleDraftSave();
}

function panelExists(panelId) {
  return Boolean(panelStore.getById(panelId));
}

function normalizeCutNumber(raw) {
  return String(raw ?? "").trim();
}

function setCutMessage(message) {
  cutMessageEl.textContent = message ?? "";
}

function setTimelineMessage(message) {
  const text = message ?? "";
  if (!cutTimelineMessageEl) {
    return;
  }
  cutTimelineMessageEl.textContent = text;
  cutTimelineMessageEl.hidden = !text;
}

function setRushMessage(message) {
  rushMessageEl.textContent = message ?? "";
}

function enqueuePanelCrop(work, { key = null, priority = CROP_PRIORITY.INTERACTIVE } = {}) {
  return panelCropScheduler.enqueue({ key, priority, run: work });
}

function markRushDirty() {
  rushPlayer.markDirty();
  if (rushPreparing) {
    rushPrepToken += 1;
    rushPreparing = false;
    renderRush();
  }
}

function formatRushIssues(issues) {
  return issues
    .map((issue) =>
      issue.cutNumber
        ? `CUT ${issue.cutNumber}: ${issue.reason}`
        : issue.reason,
    )
    .join("\n");
}

function rushStatusLabel() {
  const status = playbackStatus({
    hasSnapshot: rushPlayer.hasSnapshot(),
    preparing: rushPreparing,
    error: Boolean(rushError),
    playing: rushPlayer.isPlaying(),
    ended: rushPlayer.hasEnded(),
  });
  if (status === PLAYBACK_STATUS.ERROR) {
    return "エラー";
  }
  if (status === PLAYBACK_STATUS.PREPARING) {
    return "再生準備中";
  }
  if (status === PLAYBACK_STATUS.PLAYING) {
    return "再生中";
  }
  if (status === PLAYBACK_STATUS.ENDED) {
    return "終了";
  }
  if (status === PLAYBACK_STATUS.PAUSED) {
    return "一時停止";
  }
  return "未準備";
}

function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("画像を読み込めませんでした。"));
    image.src = url;
  });
}

function sizeRushCanvas() {
  const { width, height } = rushCanvasPixelSize(window.devicePixelRatio || 1);
  if (rushCanvasEl.width !== width || rushCanvasEl.height !== height) {
    rushCanvasEl.width = width;
    rushCanvasEl.height = height;
  }
}

function freezeExportPanels(snapshot) {
  const panels = new Map();
  for (const panelId of uniquePanelIds(snapshot)) {
    const panel = panelStore.getById(panelId);
    if (panel) {
      panels.set(panelId, clonePanelData(panel));
    }
  }
  return panels;
}

function exportBusy() {
  return isExportJobActive(exportJob.phase);
}

function setExportJob(next) {
  exportJob = next;
  setExportMessage(
    formatExportStatus(exportJob),
    exportJob.phase === EXPORT_PHASE.error,
  );
  updateExportUi();
}

function applyExporterProgress(progress) {
  lastExportCacheStats = {
    size: progress.cacheSize ?? lastExportCacheStats?.size ?? 0,
    maxItems: progress.cacheMaxItems ?? lastExportCacheStats?.maxItems ?? 0,
  };
  const nextPhase = progress.phase ?? exportJob.phase;
  if (
    nextPhase &&
    nextPhase !== exportJob.phase &&
    canTransitionExportJob(exportJob.phase, nextPhase)
  ) {
    setExportJob(transitionExportJob(exportJob, nextPhase, progress));
    return;
  }
  setExportJob(applyExportProgress(exportJob, progress));
}

function setExportMessage(message, isError = false) {
  if (!exportStatusEl) {
    return;
  }
  exportStatusEl.textContent = message ?? "";
  exportStatusEl.classList.toggle("is-error", Boolean(isError));
}

function setPdfInputLocked(locked) {
  pdfInput.disabled = locked;
  pdfInput.title = locked ? EXPORT_BLOCK_MESSAGES.replacePdf : "";
}

function updateExportUi() {
  const canRunExport =
    Boolean(session) && !rushPreparing && canExportProduction();
  const busy = exportBusy();
  if (exportButton) {
    exportButton.disabled = !canRunExport || busy;
  }
  if (exportCutsButton) {
    exportCutsButton.disabled = !canRunExport || busy;
  }
  if (exportCancelButton) {
    exportCancelButton.hidden = !busy;
    exportCancelButton.disabled = !busy;
  }
}

function formatExportError(error) {
  if (error instanceof ExportError) {
    if (error.code === "cancelled") {
      return "書き出しをキャンセルしました";
    }
    if (error.code === "image") {
      return error.message;
    }
    if (error.code === "webcodecs" || error.code === "avc") {
      return error.message;
    }
    if (/out of memory|oom|allocation/i.test(error.message ?? "")) {
      return "メモリ不足のため書き出しに失敗しました。";
    }
    return error.message;
  }
  if (/out of memory|oom|allocation/i.test(error?.message ?? "")) {
    return "メモリ不足のため書き出しに失敗しました。";
  }
  return `書き出しに失敗しました。${error?.message ?? ""}`.trim();
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

async function handleExportPanelImage(panelId, format) {
  if (rejectReadOnlyExport()) {
    return;
  }
  const panel = panelStore.getById(panelId);
  if (!panel) {
    setPanelPlaceMessage("この Panel はありません。");
    return;
  }
  if (!panelExportBusy.tryBegin(panelId)) {
    return;
  }
  renderPanelList();
  document.querySelector("#panel-pool-message").textContent = "";
  try {
    const cutId = cutStore.findCutIdByPanelId(panelId);
    const cut = cutId ? cutStore.getById(cutId) : null;
    const panelNumber = cut ? panelNumberMap(cut.panelIds).get(panelId) ?? null : null;
    const result = await preparePanelExport({
      panel,
      format,
      cutNumber: cut?.cutNumber ?? null,
      panelNumber,
      pdfDocument: session?.document ?? null,
      getRenderable: (item, options) => panelImageProvider.getRenderable(item, options),
      enqueueCrop: (work) => enqueuePanelCrop(work, { priority: CROP_PRIORITY.INTERACTIVE }),
    });
    downloadBlob(result.blob, result.fileName);
    setPanelPlaceMessage("");
  } catch (error) {
    console.error(error);
    setPanelPlaceMessage(panelExportErrorMessage(error));
    document.querySelector("#panel-pool-message").textContent = panelExportErrorMessage(error);
  } finally {
    panelExportBusy.end(panelId);
    renderPanelList();
  }
}

async function handleExportMp4(mode = "together") {
  if (rejectReadOnlyExport()) {
    return;
  }
  if (!appActive || exportBusy() || rushPreparing || mp4ExportConfirmPending) {
    return;
  }
  mp4ExportConfirmPending = true;
  try {
  if (!session?.document) {
    setExportMessage("PDFが読み込まれていません。", true);
    return;
  }
  if (rushPlayer.isPlaying()) {
    setExportMessage(
      "再生中は書き出せません。Pauseしてから書き出してください。",
      true,
    );
    return;
  }

  const perCut = mode === "cuts";
  const nativeSave = isMp4CutNativeSaveAvailable();
  if (nativeSave) {
    const picked = perCut
      ? await pickMp4CutExportDir(
          mp4CutExportFolderName(currentMp4ExportProjectName()),
        )
      : await pickMp4TogetherExport(exportFileName(session.fileName));
    if (picked.status === MP4_CUT_EXPORT_SAVE_STATUS.CANCELLED) {
      setExportMessage(mp4CutExportSaveMessage(picked), false);
      return;
    }
    if (picked.status === MP4_CUT_EXPORT_SAVE_STATUS.FAILED) {
      setExportMessage(mp4CutExportSaveMessage(picked), true);
      return;
    }
  }

  const plan = freezeMp4ExportPlan();
  if (!plan.ok) {
    setExportMessage(plan.message, true);
    return;
  }

  try {
    await checkExportSupport();
  } catch (error) {
    setExportMessage(formatExportError(error), true);
    return;
  }

  const exportFrames = plan.range.endFrameExclusive - plan.range.startFrame;
  const projectId = currentProjectId;
  const sessionToken = session;
  if (!(await confirmLongMp4Export(exportFrames))) {
    return;
  }
  if (rejectReadOnlyExport()) {
    return;
  }
  if (!appActive || exportBusy() || rushPreparing) {
    return;
  }
  if (session !== sessionToken || currentProjectId !== projectId || !session?.document) {
    return;
  }
  if (rushPlayer.isPlaying()) {
    setExportMessage(
      "再生中は書き出せません。Pauseしてから書き出してください。",
      true,
    );
    return;
  }

  const startedAt = Date.now();
  exportAbort = new AbortController();
  lastExportCacheStats = null;
  setExportJob(
    transitionExportJob(exportJob, EXPORT_PHASE.preparing, {
      totalFrames: exportFrames,
      fileName: plan.fileName,
      currentFrame: 0,
      message: "",
    }),
  );
  setPdfInputLocked(true);
  renderRush();
  await yieldForPaint();

  const job = (async () => {
    try {
      if (!perCut) {
        const blob = await exportMp4({
          snapshot: plan.snapshot,
          motions: plan.motions,
          panels: plan.panels,
          pdfDocument: plan.pdfDocument,
          startFrame: plan.range.startFrame,
          endFrameExclusive: plan.range.endFrameExclusive,
          signal: exportAbort.signal,
          shouldCancel: () => exportAbort?.signal.aborted,
          getRenderable: mp4ExportGetRenderable,
          onProgress(progress) {
            applyExporterProgress(progress);
          },
        });
        if (exportAbort?.signal.aborted) {
          setExportJob(
            transitionExportJob(exportJob, EXPORT_PHASE.cancelled, {
              message: "書き出しをキャンセルしました",
            }),
          );
          return;
        }
        let completedName = plan.fileName;
        if (nativeSave) {
          const bytes = await blobToMp4ExportBytes(blob);
          const saved = await saveMp4TogetherExport(bytes);
          if (saved.status !== MP4_CUT_EXPORT_SAVE_STATUS.SAVED) {
            throw new ExportError(
              "other",
              mp4CutExportSaveMessage(saved) || "MP4を保存できませんでした。",
            );
          }
          completedName = saved.fileName || plan.fileName;
        } else {
          downloadBlob(blob, plan.fileName);
        }
        setExportJob(
          transitionExportJob(exportJob, EXPORT_PHASE.completed, {
            fileName: completedName,
            totalFrames: exportFrames,
            currentFrame: exportFrames,
            byteSize: blob.size,
            elapsedMs: Date.now() - startedAt,
          }),
        );
        return;
      }

      const usedNames = new Set();
      let savedBytes = 0;
      let progressOffset = 0;
      let lastFileName = "";
      const native = isMp4CutNativeSaveAvailable();
      const zipBuilder = native ? null : createStoredZipBuilder();
      const zipFolder = mp4CutExportFolderName(currentMp4ExportProjectName());
      const zipName = exportCutsZipFileName(session.fileName);
      try {
      for (const segment of plan.segments) {
        if (exportAbort?.signal.aborted) {
          throw new ExportError("cancelled", "書き出しをキャンセルしました");
        }
        const blob = await exportMp4({
          snapshot: plan.snapshot,
          motions: plan.motions,
          panels: plan.panels,
          pdfDocument: plan.pdfDocument,
          startFrame: segment.startFrame,
          endFrameExclusive: segment.endFrameExclusive,
          progressOffset,
          progressTotal: exportFrames,
          signal: exportAbort.signal,
          shouldCancel: () => exportAbort?.signal.aborted,
          getRenderable: mp4ExportGetRenderable,
          onProgress(progress) {
            applyExporterProgress(progress);
          },
        });
        if (exportAbort?.signal.aborted) {
          throw new ExportError("cancelled", "書き出しをキャンセルしました");
        }
        const desired = exportCutFileName(segment.cutNumber);
        if (native) {
          const fileName = uniqueOccupiedName(desired, usedNames);
          usedNames.add(fileName);
          const bytes = await blobToMp4ExportBytes(blob);
          const saved = await saveMp4CutExportFile(fileName, bytes);
          if (saved.status !== MP4_CUT_EXPORT_SAVE_STATUS.SAVED) {
            throw new ExportError(
              "other",
              mp4CutExportSaveMessage(saved) || "MP4を保存できませんでした。",
            );
          }
          lastFileName = saved.fileName || fileName;
        } else {
          const entryName = uniqueMp4CutZipEntry(zipFolder, desired, usedNames);
          const bytes = await mp4BlobToStoredBytes(blob);
          zipBuilder.addStored(entryName, bytes);
          lastFileName = zipName;
        }
        savedBytes += blob.size;
        progressOffset += segment.durationFrames;
      }
      if (exportAbort?.signal.aborted) {
        throw new ExportError("cancelled", "書き出しをキャンセルしました");
      }
      if (!native) {
        const packed = zipBuilder.finish();
        downloadBlob(packed, zipName);
        savedBytes = packed.size;
        lastFileName = zipName;
      }
      } catch (error) {
        zipBuilder?.discard();
        throw error;
      }
      setExportJob(
        transitionExportJob(exportJob, EXPORT_PHASE.completed, {
          fileName: lastFileName,
          totalFrames: exportFrames,
          currentFrame: exportFrames,
          byteSize: savedBytes,
          elapsedMs: Date.now() - startedAt,
        }),
      );
    } catch (error) {
      if (error instanceof ExportError && error.code === "cancelled") {
        setExportJob(
          transitionExportJob(exportJob, EXPORT_PHASE.cancelled, {
            message: "書き出しをキャンセルしました",
          }),
        );
        return;
      }
      console.error(error);
      const message = formatExportError(error);
      if (canTransitionExportJob(exportJob.phase, EXPORT_PHASE.error)) {
        setExportJob(
          transitionExportJob(exportJob, EXPORT_PHASE.error, {
            message,
            error,
          }),
        );
      } else {
        setExportMessage(message, true);
      }
    } finally {
      exportAbort = null;
      setPdfInputLocked(false);
      updateExportUi();
      renderRush();
    }
  })();
  exportJobPromise = job;
  try {
    await job;
  } finally {
    if (exportJobPromise === job) {
      exportJobPromise = null;
    }
  }
  } finally {
    mp4ExportConfirmPending = false;
  }
}

function currentMp4ExportProjectName() {
  const summaryName = String(draftController.getSummary?.()?.projectName ?? "").trim();
  if (summaryName) {
    return summaryName;
  }
  const fileName = String(session?.fileName ?? "").replace(/\.pdf$/i, "").trim();
  return fileName || "Untitled";
}

function freezeMp4ExportPlan() {
  const exportGate = playbackCutsFromProvisionalSession(provisionalDevSession, cutStore.listAll());
  if (exportGate.blocked) {
    return { ok: false, message: exportGate.message };
  }
  const cuts = exportGate.cuts;
  const inspected = inspectCuts(cuts, (cutId) => timelineStore.getByCutId(cutId));
  if (!inspected.ok) {
    return { ok: false, message: formatRushIssues(inspected.issues) };
  }
  const snapshot = buildSnapshot(cuts, (cutId) => timelineStore.getByCutId(cutId));
  if (!snapshot || snapshot.totalFrames < 1) {
    return { ok: false, message: "書き出せるCutがありません。" };
  }
  const range = playbackRangeForScope(snapshot, {
    scope: rushPlaybackScope,
    cutId: selectedCutId,
    startCutNumber: rushRangeStartInput?.value,
    endCutNumber: rushRangeEndInput?.value,
  });
  if (!range) {
    return {
      ok: false,
      message: "開始Cutと終了Cutを、既存のCut番号で指定してください。",
    };
  }
  const segments = playbackSegmentsInRange(snapshot, range);
  if (segments.length < 1) {
    return { ok: false, message: "書き出せるCutがありません。" };
  }
  return {
    ok: true,
    snapshot,
    range,
    segments,
    motions: freezeExportMotions(motionStore.listAll()),
    panels: freezeExportPanels(snapshot),
    pdfDocument: session.document,
    fileName: exportFileName(session.fileName),
  };
}

function mp4ExportGetRenderable(panel, options) {
/* @web-dev:start */
  if (exportSourceFault === true || exportSourceFault === panel.id) {
    throw new Error("injected export source failure");
  }
/* @web-dev:end */
  return panelImageProvider.getRenderable(panel, options);
}

function handleExportCancel() {
  if (!exportBusy()) {
    return;
  }
  exportAbort?.abort();
}

function poseForRushView(view) {
  return poseForResolvedFrame(
    rushPlayer.getSnapshot(),
    rushMotionFreeze,
    view,
  );
}

function paintRushFromPlayer() {
  const snapshot = rushPlayer.getSnapshot();
  const view = snapshot
    ? resolveFrame(snapshot, rushPlayer.getCurrentFrame())
    : null;
  showRushView(view);
  return view;
}

function showRushView(view) {
  rushView = view;
  sizeRushCanvas();
  const cached = view?.panelId ? rushImageCache.get(view.panelId) : null;
  const image = cached?.image ?? null;
  if (image) {
    rushPlaceholderEl.hidden = true;
    renderFrame({
      canvas: rushCanvasEl,
      image,
      pose: poseForRushView(view),
    });
  } else {
    renderFrame({ canvas: rushCanvasEl, image: null, pose: null });
    const isGap = Boolean(view) && !view.panelId;
    if (isGap) {
      rushPlaceholderEl.hidden = true;
    } else {
      rushPlaceholderEl.hidden = false;
      rushPlaceholderEl.textContent = rushError
        ? "画像を表示できません"
        : rushPreparing || rushPlayer.isPlaying()
          ? "画像を準備しています"
          : "未準備";
    }
  }

  rushCutEl.textContent = view ? `CUT ${view.cutNumber}` : "";
  if (rushPanelLabelEl) {
    rushPanelLabelEl.textContent = view
      ? view.panelId
        ? `Panel ${panelLabel(view.panelId)}`
        : "Panel — BLACK"
      : "";
  }
  fillRushMeter(rushLocalEl, "Cut", view?.localFrame, view?.durationFrames);
  fillRushMeter(rushGlobalEl, "Rush", view?.globalFrame, view?.totalFrames);
  try {
    const canvas = rushCanvasEl;
    const ctx = canvas?.getContext?.("2d");
    let sample = null;
    if (ctx && canvas.width > 0 && canvas.height > 0) {
      const pixels = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
      sample = { r: pixels[0], g: pixels[1], b: pixels[2], a: pixels[3] };
    }
    globalThis.__CONTE_RUSH_RUSH_VISUAL_242 = {
      hasImage: Boolean(image),
      placeholder: rushPlaceholderEl?.hidden ? null : rushPlaceholderEl?.textContent,
      panelId: view?.panelId ?? null,
      cutNumber: view?.cutNumber ?? null,
      localFrame: view?.localFrame ?? null,
      globalFrame: view?.globalFrame ?? null,
      durationFrames: view?.durationFrames ?? null,
      cacheSize: rushImageCache.size?.() ?? null,
      canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
      sample,
      blackish: sample ? sample.r < 8 && sample.g < 8 && sample.b < 8 : null,
    };
  } catch {
    /* localhost visual probe */
  }
}

function fillRushMeter(element, label, current, total) {
  element.replaceChildren();
  if (!Number.isInteger(current) || !Number.isInteger(total)) {
    return;
  }
  const name = document.createElement("span");
  name.className = "rush-meter-label";
  name.textContent = label;
  const time = document.createElement("span");
  time.className = "rush-meter-time";
  time.textContent = `${formatFrameTime(current)} / ${formatFrameTime(total)}`;
  const frames = document.createElement("span");
  frames.className = "rush-meter-frames";
  frames.textContent = `${current}f / ${total}f`;
  element.append(name, time, frames);
}

function renderRush() {
  rushStatusEl.textContent = rushStatusLabel();
  if (rushPreparing && !rushError) {
    setRushMessage("画像を準備しています");
  } else {
    setRushMessage(rushError);
  }

  if (rushPreparing && !rushView) {
    showRushView(null);
    rushPlaceholderEl.hidden = false;
    rushPlaceholderEl.textContent = "画像を準備しています";
  } else if (rushView) {
    showRushView(rushView);
  } else {
    showRushView(null);
  }

  const canControl = Boolean(session) && !exportBusy();
  const canNavigate = canControl && rushPlayer.hasSnapshot() && !rushPreparing;
  rushPlayButton.disabled = !canControl || rushPreparing;
  rushPauseButton.disabled = !canControl || !rushPlayer.isPlaying();
  rushResetButton.disabled = !canNavigate;
  if (rushStepPrevButton) {
    rushStepPrevButton.disabled = !canNavigate;
  }
  if (rushStepNextButton) {
    rushStepNextButton.disabled = !canNavigate;
  }
  if (rushLoopButton) {
    rushLoopButton.disabled = !canNavigate;
    rushLoopButton.setAttribute(
      "aria-pressed",
      rushPlayer.getLoop() ? "true" : "false",
    );
  }
  if (rushScopeAllButton) {
    rushScopeAllButton.disabled = !canControl;
    rushScopeAllButton.setAttribute(
      "aria-pressed",
      rushPlaybackScope === PLAYBACK_SCOPE_ALL ? "true" : "false",
    );
  }
  if (rushScopeCutButton) {
    rushScopeCutButton.disabled = !canControl;
    rushScopeCutButton.setAttribute(
      "aria-pressed",
      rushPlaybackScope === PLAYBACK_SCOPE_CUT ? "true" : "false",
    );
  }
  if (rushScopeRangeButton) {
    rushScopeRangeButton.disabled = !canControl;
    rushScopeRangeButton.setAttribute(
      "aria-pressed",
      rushPlaybackScope === PLAYBACK_SCOPE_RANGE ? "true" : "false",
    );
  }
  for (const input of [rushRangeStartInput, rushRangeEndInput]) {
    if (!input) {
      continue;
    }
    input.disabled = !canControl || rushPlaybackScope !== PLAYBACK_SCOPE_RANGE;
  }
  syncRushSeekInput();
  updateExportUi();
}

function syncRushSeekInput() {
  if (!rushSeekInput) {
    return;
  }
  const range = rushPlayer.getRange();
  const canControl =
    Boolean(session) && !exportBusy() && Boolean(range) && !rushPreparing;
  if (!range) {
    rushSeekInput.disabled = true;
    rushSeekInput.min = "0";
    rushSeekInput.max = "0";
    rushSeekInput.value = "0";
    return;
  }
  rushSeekInput.min = String(range.startFrame);
  rushSeekInput.max = String(lastFrameOfRange(range));
  rushSeekInput.value = String(rushPlayer.getCurrentFrame());
  rushSeekInput.disabled = !canControl;
}

const rushPlayer = createRushPlayer({
  onFrame(view, meta) {
    if (!shouldAcceptPaint(meta?.generation, rushPlayer.generation())) {
      return;
    }
    showRushView(view);
    renderRush();
    void ensureRushPlaybackWindow(view);
  },
});

async function prepareRushImages(snapshot, token, panelIds, { requiredIds } = {}) {
  const ids = panelIds ?? panelIdsNearFrame(snapshot, 0);
  const required = requiredIds ?? ids;
  const windowId = ++rushImageWindow;
  panelCropScheduler.retain("rush:", ids.map((panelId) => `rush:${panelId}`));
  for (const panelId of ids) {
    if (token !== rushPrepToken || windowId !== rushImageWindow) {
      return { ok: false, cancelled: true };
    }
    if (rushImageCache.get(panelId)?.image) {
      continue;
    }
    const existing = rushImageCache.get(panelId);
    if (existing?.url) {
      try {
        const image = await loadImageElement(existing.url);
        if (token !== rushPrepToken) {
          return { ok: false, cancelled: true };
        }
        rushImageCache.set(panelId, { url: existing.url, image });
        continue;
      } catch (error) {
        console.error(error);
        rushImageCache.delete(panelId);
      }
    }
    const panel = (researchPlayback?.panelStore ?? panelStore).getById(panelId);
    const cutNumber = cutNumberForPanel(snapshot, panelId);
    if (!panel || (isPdfPanel(panel) && !session?.document)) {
      if (required.includes(panelId)) {
        return { ok: false, panelId, cutNumber };
      }
      continue;
    }
    try {
      const work = () =>
        panelImageProvider.getRenderable(panel, {
          purpose: "rush",
          scale: RUSH_SCALE,
          pdfDocument: session?.document,
        });
      const rendered = isPdfPanel(panel)
        ? await enqueuePanelCrop(work, {
          key: `rush:${panelId}`,
          priority: required.includes(panelId) ? CROP_PRIORITY.RUSH_CURRENT : CROP_PRIORITY.RUSH_SOON,
        })
        : await work();
      if (rendered?.cancelled) {
        return { ok: false, cancelled: true };
      }
      if (token !== rushPrepToken) {
        return { ok: false, cancelled: true };
      }
      const url = await renderableToObjectUrl(rendered);
      if (token !== rushPrepToken) {
        URL.revokeObjectURL(url);
        return { ok: false, cancelled: true };
      }
      const image = await loadImageElement(url);
      if (token !== rushPrepToken) {
        URL.revokeObjectURL(url);
        return { ok: false, cancelled: true };
      }
      rushImageCache.set(panelId, { url, image });
    } catch (error) {
      console.error(error);
      if (required.includes(panelId)) {
        return { ok: false, panelId, cutNumber };
      }
    }
  }

  for (const panelId of required) {
    if (!rushImageCache.get(panelId)?.image) {
      return {
        ok: false,
        panelId,
        cutNumber: cutNumberForPanel(snapshot, panelId),
      };
    }
  }
  return { ok: true };
}

function rushWindowPanelIds(snapshot, view) {
  const nearby = provisionalDevSession?.active
    ? panelIdsNearPlacements(snapshot, view?.globalFrame ?? 0)
    : panelIdsNearFrame(snapshot, view?.globalFrame ?? 0);
  if (!view?.panelId) {
    return nearby;
  }
  return [view.panelId, ...nearby.filter((id) => id !== view.panelId)];
}

function formatRushImageError(prepared) {
  return prepared.cutNumber
    ? `CUT ${prepared.cutNumber}: Panel ${prepared.panelId} の画像を準備できませんでした。`
    : `Panel ${prepared.panelId} の画像を準備できませんでした。`;
}

async function ensureRushPlaybackWindow(view) {
  const snapshot = rushPlayer.getSnapshot();
  if (!snapshot || !view) {
    return;
  }
  if (view.panelId) {
    requestThumbnail((researchPlayback?.panelStore ?? panelStore).getById(view.panelId), THUMBNAIL_PRIORITY.SELECTED);
  }
  if (rushWindowBusy) {
    rushWindowPending = view;
    return;
  }
  rushWindowBusy = true;
  try {
    do {
      const current = rushWindowPending ?? view;
      rushWindowPending = null;
      const token = rushPrepToken;
      const needed = rushWindowPanelIds(snapshot, current);
      const missingCurrent =
        Boolean(current.panelId) && !rushImageCache.get(current.panelId)?.image;
      const missing = needed.filter((id) => !rushImageCache.get(id)?.image);
      if (missing.length === 0) {
        continue;
      }
      const wasPlaying = rushPlayer.isPlaying();
      if (missingCurrent && wasPlaying) {
        rushPlayer.pause();
        rushPreparing = true;
        paintRushFromPlayer();
        renderRush();
      }
      const prepared = await prepareRushImages(snapshot, token, needed, {
        requiredIds: current.panelId ? [current.panelId] : [],
      });
      if (token !== rushPrepToken || prepared.cancelled) {
        return;
      }
      rushPreparing = false;
      const latestView = paintRushFromPlayer();
      if (!prepared.ok && !prepared.cancelled) {
        if (latestView?.panelId === prepared.panelId) {
          rushError = formatRushImageError(prepared);
          rushPlayer.pause();
        }
        renderRush();
        continue;
      }
      if (
        wasPlaying &&
        missingCurrent &&
        !rushPlayer.isDirty() &&
        !rushPlayer.hasEnded()
      ) {
        rushPlayer.resume();
      }
      renderRush();
    } while (rushWindowPending);
  } finally {
    rushWindowBusy = false;
  }
}

function applyRushPlaybackScope(scope = rushPlaybackScope) {
  if (scope === PLAYBACK_SCOPE_CUT) {
    rushPlaybackScope = PLAYBACK_SCOPE_CUT;
  } else if (scope === PLAYBACK_SCOPE_RANGE) {
    rushPlaybackScope = PLAYBACK_SCOPE_RANGE;
  } else {
    rushPlaybackScope = PLAYBACK_SCOPE_ALL;
  }
  const snapshot = rushPlayer.getSnapshot();
  if (!snapshot) {
    return;
  }
  const next = playbackRangeForScope(snapshot, {
    scope: rushPlaybackScope,
    cutId: selectedCutId,
    startCutNumber: rushRangeStartInput?.value,
    endCutNumber: rushRangeEndInput?.value,
  });
  if (rushPlaybackScope === PLAYBACK_SCOPE_RANGE && !next) {
    rushError = "開始Cutと終了Cutを、既存のCut番号で指定してください。";
    return;
  }
  if (rushPlaybackScope === PLAYBACK_SCOPE_RANGE) {
    rushError = "";
  }
  rushPlayer.setRange(next, { keepFrame: true });
}

async function handleRushPlay() {
  if (!appActive || !session || rushPreparing || rushPlayer.isPlaying() || exportBusy()) {
    return;
  }
  const previewGate = previewCutsFromProvisionalSession(provisionalDevSession, cutStore.listAll());
  const rushGate = previewGate.preview
    ? { blocked: false, cuts: previewGate.cuts }
    : playbackCutsFromProvisionalSession(provisionalDevSession, cutStore.listAll());
  if (rushGate.blocked) {
    rushError = rushGate.message;
    renderRush();
    return;
  }
  if (rushPlayer.hasSnapshot() && !rushPlayer.isDirty()) {
    rushError = "";
    rushPlayer.resume();
    renderRush();
    return;
  }

  const token = ++rushPrepToken;
  rushPreparing = true;
  rushError = "";
  renderRush();
  await yieldForPaint();

  const playbackCuts = researchPlayback?.cutStore ?? cutStore;
  const playbackTimelines = researchPlayback?.timelineStore ?? timelineStore;
  const listed = playbackCuts.listAll();
  const cuts = researchPlayback
    ? listed
    : (previewGate.preview
      ? previewGate.cuts
      : playbackCutsFromProvisionalSession(provisionalDevSession, listed).cuts);
  if (cuts.length === 0) {
    if (token !== rushPrepToken) {
      return;
    }
    rushPreparing = false;
    rushError = "Cutがありません。";
    renderRush();
    return;
  }
  const incomplete = [];
  for (const cut of cuts) {
    if (playbackTimelines.isComplete(cut)) {
      continue;
    }
    const timeline = playbackTimelines.getByCutId(cut.id);
    incomplete.push({
      cutNumber: cut.cutNumber,
      reason: describeIncomplete(cut, timeline) ?? "Timelineが未完成です。",
    });
  }
  if (incomplete.length > 0) {
    if (token !== rushPrepToken) {
      return;
    }
    rushPreparing = false;
    rushError = formatRushIssues(incomplete);
    renderRush();
    return;
  }

  const orderedCuts = orderCutsForDisplay(cuts, cutListMode);
  const snapshot = buildSnapshot(
    orderedCuts,
    (cutId) => playbackTimelines.getByCutId(cutId),
    { preserveOrder: true },
  );
  const preview = rangeAfterScopeChange({
    snapshot,
    scope: rushPlaybackScope,
    cutId: selectedCutId,
    currentFrame: 0,
  });
  const viewLike = resolveFrame(snapshot, preview.frame);
  const prepared = await prepareRushImages(
    snapshot,
    token,
    previewGate.preview && viewLike?.panelId
      ? [viewLike.panelId]
      : panelIdsNearFrame(snapshot, preview.frame),
    previewGate.preview && viewLike?.panelId
      ? { requiredIds: [viewLike.panelId] }
      : {},
  );
  if (token !== rushPrepToken || prepared.cancelled) {
    return;
  }
  rushPreparing = false;
  if (!prepared.ok) {
    rushError = formatRushImageError(prepared);
    renderRush();
    return;
  }

  rushMotionFreeze = motionStore.listAll();
  rushPlayer.replaceSnapshot(snapshot);
  applyRushPlaybackScope(rushPlaybackScope);
  rushPlayer.resume();
  try {
    globalThis.__CONTE_RUSH_CUT_ORDER_UPSTREAM_241 = {
      preserveOrder: false,
      mp4: false,
      totalFrames: snapshot.totalFrames,
      firstCutIds: snapshot.segments.slice(0, 8).map((row) => row.cutId),
      firstStartKeys: snapshot.segments.slice(0, 8).map((row) =>
        provisionalDevSession?.metaByCutId?.get?.(row.cutId)?.startKey
          ?? orderedCuts.find((cut) => cut.id === row.cutId)?.startKey
          ?? null
      ),
      firstDocumentOrders: snapshot.segments.slice(0, 8).map((row) =>
        provisionalDevSession?.metaByCutId?.get?.(row.cutId)?.documentOrder
          ?? orderedCuts.find((cut) => cut.id === row.cutId)?.documentOrder
          ?? null
      ),
      firstDurations: snapshot.segments.slice(0, 8).map((row) => row.durationFrames),
      playing: true,
    };
  } catch {
    /* localhost diagnosis only */
  }
  renderRush();
}

function handleRushPause() {
  if (rushPreparing) {
    return;
  }
  rushPlayer.pause();
  renderRush();
}

function handleRushReset() {
  if (rushPreparing) {
    rushPrepToken += 1;
    rushPreparing = false;
  }
  rushError = "";
  rushPlayer.reset();
  if (!rushPlayer.hasSnapshot()) {
    rushView = null;
  }
  renderRush();
}

function handleRushStep(delta) {
  if (!rushPlayer.hasSnapshot() || rushPreparing || exportBusy()) {
    return false;
  }
  rushError = "";
  rushPlayer.step(delta);
  renderRush();
  return true;
}

function handleRushStepCut(direction) {
  if (!rushPlayer.hasSnapshot() || rushPreparing || exportBusy()) {
    return false;
  }
  const dest = adjacentCutStartInRange(
    rushPlayer.getSnapshot(),
    rushPlayer.getRange(),
    rushPlayer.getCurrentFrame(),
    direction,
  );
  if (dest == null) {
    return false;
  }
  rushError = "";
  rushPlayer.seek(dest, { continuePlaying: false });
  renderRush();
  return true;
}

function handleRushSeek(raw) {
  if (!rushPlayer.hasSnapshot() || exportBusy()) {
    return false;
  }
  const frame = Number.parseInt(String(raw), 10);
  if (!Number.isInteger(frame)) {
    return false;
  }
  rushError = "";
  rushPlayer.seek(frame);
  renderRush();
  return true;
}

function handleRushLoopToggle() {
  if (!rushPlayer.hasSnapshot() || exportBusy()) {
    return;
  }
  rushPlayer.setLoop(!rushPlayer.getLoop());
  renderRush();
}

function handleRushScope(scope) {
  applyRushPlaybackScope(scope);
  renderRush();
}

function discardRush() {
  rushPrepToken += 1;
  rushImageWindow += 1;
  panelCropScheduler.retain("rush:", []);
  panelImageProvider.clearPageSurfaces?.();
  rushPreparing = false;
  rushError = "";
  rushView = null;
  rushMotionFreeze = null;
  rushPlaybackScope = PLAYBACK_SCOPE_ALL;
  rushPlayer.discard();
  rushImageCache.clear();
  renderRush();
}

function stopRushKeepData() {
  rushPrepToken += 1;
  rushPreparing = false;
  rushPlayer.pause();
  renderRush();
}

function cachedPanelPreview(panelId) {
  return thumbnailCache.get(panelId) ?? rushImageCache.get(panelId);
}

function panelLabel(panelId) {
  return panelShortLabel(panelStore.getById(panelId), panelId);
}

function cutPanelNumber(cut, panelId) {
  return panelNumberMap(cut?.panelIds).get(panelId) ?? 0;
}

function formatPanelNumberMark(number) {
  const value = Number(number);
  if (!Number.isInteger(value) || value < 1) {
    return "";
  }
  if (value <= 20) {
    return String.fromCodePoint(0x2460 + value - 1);
  }
  return String(value);
}

function panelDisplayLabel(cut, panelId) {
  const mark = formatPanelNumberMark(cutPanelNumber(cut, panelId));
  const kind = panelSourceLabel(panelStore.getById(panelId));
  if (mark && kind) {
    return `${mark} ${kind}`;
  }
  return mark || kind;
}

function formatStartDisplay(frame) {
  return formatFrameTimeLabel(frame);
}

function formatRange(range) {
  return formatFrameRange(range.startFrame, range.lastFrame);
}

function syncStartFrameDisplay(placementId, raw) {
  if (placementId === selectedPlacementId && panelPlacementStartInput) {
    panelPlacementStartInput.value = raw;
  }
}

function previewStartFrameInput(placementId, frame) {
  syncStartFrameDisplay(placementId, String(frame));
}

function restoreStartFrameInput(placementId, frame) {
  timelineDrafts.set(placementId, String(frame));
  previewStartFrameInput(placementId, frame);
}

function syncDurationDisplay(placementId, raw) {
  if (placementId === selectedPlacementId && panelPlacementDurationInput) {
    panelPlacementDurationInput.value = raw;
  }
}

function previewDurationInput(placementId, durationFrames) {
  syncDurationDisplay(placementId, String(durationFrames));
}

function restoreDurationInput(placementId, durationFrames) {
  timelineDurationDrafts.set(placementId, String(durationFrames));
  previewDurationInput(placementId, durationFrames);
}

function rememberPlacementDrafts(placement) {
  if (!placement) {
    return;
  }
  timelineDrafts.set(placement.id, String(placement.startFrame));
  if (Number.isInteger(placement.durationFrames)) {
    timelineDurationDrafts.set(placement.id, String(placement.durationFrames));
  }
}

function forgetPlacementDrafts(placementId) {
  timelineDrafts.delete(placementId);
  timelineDurationDrafts.delete(placementId);
}

function clearTimelineDrafts() {
  timelineDrafts.clear();
  timelineDurationDrafts.clear();
}

function isMemberInSelectedCut(panelId) {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  return Boolean(cut && panelId && cut.panelIds.includes(panelId));
}

function refreshTimelineUi() {
  markRushDirty();
  renderTimelineViews();
  renderCutList();
  renderCutDetail();
}

function syncTimelineSelectionUi() {
  cutTimelineStripEl.querySelectorAll(".cut-timeline-marker").forEach((element) => {
    element.classList.toggle(
      "is-selected",
      Boolean(selectedPlacementId) &&
        element.dataset.placementId === selectedPlacementId,
    );
  });
  cutTimelineStripEl.querySelector("[data-role='track']")?.classList.toggle(
    "is-placing",
    isMemberInSelectedCut(selectedTimelinePanelId),
  );
  cutMembersEl?.querySelectorAll(".cut-member").forEach((row) => {
    row.classList.toggle(
      "is-selected",
      Boolean(selectedTimelinePanelId) &&
        row.dataset.panelId === selectedTimelinePanelId,
    );
  });
}

function placementsForPanel(cut, panelId) {
  if (!cut || !panelId) {
    return [];
  }
  return (timelineStore.getByCutId(cut.id)?.placements ?? []).filter(
    (placement) => placement.panelId === panelId,
  );
}

function resolvePlacementForPanel(
  cut,
  panelId,
  preferredPlacementId = selectedPlacementId,
) {
  const placements = placementsForPanel(cut, panelId);
  if (preferredPlacementId) {
    const preferred = placements.find((item) => item.id === preferredPlacementId);
    if (preferred) {
      return preferred;
    }
  }
  return placements[0] ?? null;
}

function syncHighlightedCutPanel() {
  highlightedCutPanelId = selectedTimelinePanelId;
}

function selectTimelinePanel(panelId) {
  selectedTimelinePanelId = panelId ?? null;
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (cut && selectedTimelinePanelId && !cut.panelIds.includes(selectedTimelinePanelId)) {
    selectedTimelinePanelId = null;
  }
  const placement = resolvePlacementForPanel(cut, selectedTimelinePanelId);
  selectedPlacementId = placement?.id ?? null;
  syncHighlightedCutPanel();
  syncTimelineSelectionUi();
  cutTimelineEditor.select(selectedPlacementId);
  updateCutMediaActions();
  syncCutTimelineOps();
  renderMotionEditor();
  renderPanelPlacementEditor();
  requestPriorityThumbnails();
}

function selectTimelinePlacement({ placementId = null, panelId = null } = {}) {
  selectedPlacementId = placementId ?? null;
  if (panelId) {
    selectedTimelinePanelId = panelId;
  } else if (placementId && selectedCutId) {
    const found = timelineStore.getPlacementById(selectedCutId, placementId);
    selectedTimelinePanelId = found?.panelId ?? selectedTimelinePanelId;
  }
  syncHighlightedCutPanel();
  syncTimelineSelectionUi();
  cutTimelineEditor.select(placementId);
  updateCutMediaActions();
  syncCutTimelineOps();
  renderMotionEditor();
  renderPanelPlacementEditor();
  requestPriorityThumbnails();
}

function previewMemberPlace(frame) {
  if (!isMemberInSelectedCut(selectedTimelinePanelId)) {
    return;
  }
  cutTimelineEditor.setPlacePreview(frame);
}

function addPlacementWithHistory(cut, { id, panelId, startFrame }, label = "placementを追加") {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const result = timelineStore.addPlacement(
    cut.id,
    { id, panelId, startFrame },
    cut,
  );
  if (!result.ok) {
    setTimelineMessage(result.message);
    return null;
  }
  const placement = result.placement;
  rememberPlacementDrafts(placement);
  timelineAddDrafts.set(panelId, String(placement.startFrame));
  selectTimelinePlacement({
    placementId: placement.id,
    panelId: placement.panelId,
  });
  setTimelineMessage("");
  refreshTimelineUi();
  history.push({
    label,
    undo() {
      timelineStore.removePlacement(cut.id, placement.id);
      forgetPlacementDrafts(placement.id);
      if (selectedPlacementId === placement.id) {
        selectedPlacementId = null;
      }
      refreshTimelineUi();
    },
    redo() {
      const restored = timelineStore.addPlacement(
        cut.id,
        {
          id: placement.id,
          panelId: placement.panelId,
          startFrame: placement.startFrame,
          durationFrames: placement.durationFrames,
        },
        cut,
      );
      if (!restored.ok) {
        setTimelineMessage(restored.message);
        return;
      }
      rememberPlacementDrafts(placement);
      selectTimelinePlacement({
        placementId: placement.id,
        panelId: placement.panelId,
      });
      setTimelineMessage("");
      refreshTimelineUi();
    },
  });
  updateHistoryButtons();
  return placement;
}

function placeMemberPanelAtFrame(panelId, frame) {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut || !cut.panelIds.includes(panelId)) {
    return;
  }
  addPlacementWithHistory(cut, { panelId, startFrame: frame });
}

function placeSelectedMemberAtFrame(frame) {
  if (!Number.isInteger(frame)) {
    return;
  }
  if (!isMemberInSelectedCut(selectedTimelinePanelId)) {
    if (!selectedTimelinePanelId) {
      setTimelineMessage("所属Panelを選んでから Timeline 上へ置いてください。");
    }
    return;
  }
  placeMemberPanelAtFrame(selectedTimelinePanelId, frame);
}

function closeInsertMenu({ unlock = true } = {}) {
  insertMenuState = null;
  insertMenuEl.hidden = true;
  insertMenuEl.replaceChildren();
  if (unlock) {
    cutTimelineEditor.unlockInsert();
  }
}

function openInsertMenu(frame) {
  if (!selectedCutId || !Number.isInteger(frame)) {
    return;
  }
  insertMenuState = {
    cutId: selectedCutId,
    startFrame: frame,
    step: "root",
  };
  renderInsertMenu();
}

function positionInsertMenu() {
  const anchor = cutTimelineEditor.getInsertPlusRect();
  const strip = cutTimelineStripEl.getBoundingClientRect();
  if (!anchor) {
    return;
  }
  const left = anchor.left + anchor.width / 2 - strip.left;
  const top = anchor.bottom - strip.top + 4;
  insertMenuEl.style.left = `${Math.max(8, left)}px`;
  insertMenuEl.style.top = `${Math.max(0, top)}px`;
}

function renderInsertMenu() {
  if (!insertMenuState) {
    insertMenuEl.hidden = true;
    insertMenuEl.replaceChildren();
    return;
  }
  const cut = cutStore.getById(insertMenuState.cutId);
  if (!cut) {
    closeInsertMenu();
    return;
  }
  insertMenuEl.hidden = false;
  insertMenuEl.replaceChildren();
  const frameLabel = document.createElement("p");
  frameLabel.className = "cut-timeline-insert-frame";
  frameLabel.textContent = `追加位置 ${formatFrameTimeLabel(insertMenuState.startFrame)}`;
  insertMenuEl.append(frameLabel);

  if (insertMenuState.step === "pick") {
    const list = document.createElement("ul");
    list.className = "cut-timeline-insert-panels";
    if (cut.panelIds.length === 0) {
      const empty = document.createElement("li");
      empty.className = "cut-timeline-insert-empty";
      empty.textContent = "所属Panelがありません";
      list.append(empty);
    } else {
      for (const panelId of cut.panelIds) {
        list.append(createInsertPanelPickEl(cut, panelId));
      }
    }
    insertMenuEl.append(list);
    positionInsertMenu();
    return;
  }

  const existingButton = document.createElement("button");
  existingButton.type = "button";
  existingButton.textContent = "既存Panelを追加";
  existingButton.addEventListener("click", () => {
    insertMenuState.step = "pick";
    renderInsertMenu();
  });
  const drawingButton = document.createElement("button");
  drawingButton.type = "button";
  drawingButton.textContent = "手描きPanelを追加";
  drawingButton.addEventListener("click", () => {
    handleInsertDrawing(insertMenuState.cutId, insertMenuState.startFrame);
  });
  insertMenuEl.append(existingButton, drawingButton);
  positionInsertMenu();
}

function createInsertPanelPickEl(cut, panelId) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cut-timeline-insert-panel";
  const numberEl = document.createElement("span");
  numberEl.className = "cut-timeline-insert-number";
  numberEl.textContent = formatPanelNumberMark(cutPanelNumber(cut, panelId));
  const label = document.createElement("span");
  label.className = "cut-timeline-insert-kind";
  label.textContent = panelSourceLabel(panelStore.getById(panelId));
  button.append(createTimelineThumbEl(panelId), numberEl, label);
  button.addEventListener("click", () => {
    addExistingPanelAtInsert(cut.id, panelId, insertMenuState.startFrame);
  });
  item.append(button);
  return item;
}

function addExistingPanelAtInsert(cutId, panelId, startFrame) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const cut = cutStore.getById(cutId);
  if (!cut) {
    closeInsertMenu();
    return;
  }
  const added = addPlacementWithHistory(cut, { panelId, startFrame });
  closeInsertMenu();
  if (!added) {
    return;
  }
}

async function handleInsertDrawing(cutId, startFrame) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (!session || document.body.dataset.state !== "viewing" || drawingEditor.isOpen()) {
    return;
  }
  const cut = cutStore.getById(cutId);
  if (!cut) {
    closeInsertMenu();
    return;
  }
  if (insertStartFrameTaken(cutId, startFrame)) {
    setTimelineMessage(`開始フレーム ${startFrame}f は他の配置と同じです。`);
    closeInsertMenu();
    return;
  }
  closeInsertMenu();
  setPanelPlaceMessage("");
  const insertPlan = plannedInsertFromTimelineClick(
    cut.panelIds,
    timelineStore.getByCutId(cutId)?.placements ?? [],
    startFrame,
  );
  armDrawingApplyWait();
  let createdPanelId = null;
  try {
    await drawingEditor.open({
      mode: "create",
      onion: resolvePlanOnionOption(cut, insertPlan),
      caption: `Timeline ${formatFrameTimeLabel(startFrame)}へ手描きPanelを追加`,
      async onPersist(payload) {
        if (!createdPanelId) {
          const panelId = commitInsertDrawing(cutId, startFrame, payload, insertPlan);
          if (!panelId) {
            return false;
          }
          createdPanelId = panelId;
          return true;
        }
        if (!panelStore.getById(createdPanelId)) {
          return false;
        }
        applyPanelMedia(createdPanelId, drawingLayerMedia("drawing", payload));
        scheduleDraftSave();
        return true;
      },
    });
  } catch (error) {
    console.error(error);
    setPanelPlaceMessage(error.message || "手描き画像を開けませんでした。");
  } finally {
    finishDrawingApplyWait();
  }
}

function commitInsertDrawing(cutId, startFrame, result, insertPlan = null) {
  if (rejectReadOnlyEdit()) {
    return null;
  }
  const cut = cutStore.getById(cutId);
  if (!cut) {
    setTimelineMessage("Cutが見つかりません。");
    return null;
  }
  const panel = panelStore.addMedia(PANEL_SOURCE_DRAWING);
  panelMediaStore.set(panel.id, drawingLayerMedia("drawing", result));
  const insertAt = resolveInsertIndexFromAnchors(cut.panelIds, insertPlan);
  insertPanelIdAt(cutId, panel.id, insertAt);
  const nextCut = cutStore.getById(cutId);
  const added = timelineStore.addPlacement(
    cutId,
    { panelId: panel.id, startFrame },
    nextCut,
  );
  if (!added.ok) {
    cutStore.removePanel(cutId, panel.id);
    removePanelInternal(panel.id);
    setTimelineMessage(added.message);
    refreshTimelineUi();
    updateHistoryButtons();
    return null;
  }
  const snapshot = capturePanelSnapshot(panel.id);
  rememberPlacementDrafts(added.placement);
  timelineAddDrafts.set(panel.id, String(added.placement.startFrame));
  requestThumbnail(panel);
  selectTimelinePlacement({
    placementId: added.placement.id,
    panelId: panel.id,
  });
  setTimelineMessage("");
  refreshTimelineUi();
  history.push({
    label: "手描きPanelをTimelineへ追加",
    undo() {
      removePanelInternal(panel.id);
      refreshTimelineUi();
    },
    redo() {
      restorePanelSnapshot(snapshot);
      selectTimelinePlacement({
        placementId: added.placement.id,
        panelId: panel.id,
      });
      refreshTimelineUi();
    },
  });
  updateHistoryButtons();
  return panel.id;
}

function placementDuration(cut, placement) {
  if (Number.isInteger(placement?.durationFrames) && placement.durationFrames >= 1) {
    return placement.durationFrames;
  }
  const range = cut
    ? timelineStore.rangesFor(cut).find((item) => item.id === placement.id)
    : null;
  return range?.durationFrames ?? 1;
}

function applyTimelineTiming(cutId, placementId, timing) {
  const cut = cutStore.getById(cutId);
  if (!cut) {
    return { ok: false, message: "Cutが見つかりません。" };
  }
  return timelineStore.updatePlacement(cutId, placementId, timing, cut);
}

function revertTimelineTiming(cutId, placementId, timing) {
  const result = applyTimelineTiming(cutId, placementId, timing);
  if (!result.ok) {
    setTimelineMessage(result.message);
    restoreStartFrameInput(placementId, timing.startFrame);
    if (Number.isInteger(timing.durationFrames)) {
      restoreDurationInput(placementId, timing.durationFrames);
    }
    renderTimelineViews();
    return;
  }
  rememberPlacementDrafts({
    id: placementId,
    startFrame: timing.startFrame,
    durationFrames: timing.durationFrames,
  });
  setTimelineMessage("");
  refreshTimelineUi();
}

function commitTimelineTiming({
  cutId,
  placementId,
  startFrame,
  durationFrames,
  previous,
  label = "Timelineを変更",
}) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const unchanged =
    previous.startFrame === startFrame &&
    previous.durationFrames === durationFrames;
  if (unchanged) {
    rememberPlacementDrafts({
      id: placementId,
      startFrame,
      durationFrames,
    });
    setTimelineMessage("");
    return true;
  }
  const result = applyTimelineTiming(cutId, placementId, {
    startFrame,
    durationFrames,
  });
  if (!result.ok) {
    setTimelineMessage(result.message);
    restoreStartFrameInput(placementId, previous.startFrame);
    restoreDurationInput(placementId, previous.durationFrames);
    renderTimelineViews();
    return false;
  }
  rememberPlacementDrafts({
    id: placementId,
    startFrame,
    durationFrames,
  });
  setTimelineMessage("");
  refreshTimelineUi();
  history.push({
    label,
    undo() {
      revertTimelineTiming(cutId, placementId, previous);
    },
    redo() {
      revertTimelineTiming(cutId, placementId, { startFrame, durationFrames });
    },
  });
  updateHistoryButtons();
  return true;
}

function nudgeSelectedTimelinePanel(delta) {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut || !selectedPlacementId) {
    return false;
  }
  const placementId = selectedPlacementId;
  const placement = timelineStore.getPlacementById(cut.id, placementId);
  if (!placement) {
    return false;
  }
  const durationFrames = placementDuration(cut, placement);
  const previous = {
    startFrame: placement.startFrame,
    durationFrames,
  };
  const nextFrame = previous.startFrame + delta;
  if (nextFrame === previous.startFrame) {
    return true;
  }
  commitTimelineTiming({
    cutId: cut.id,
    placementId,
    startFrame: nextFrame,
    durationFrames,
    previous,
  });
  return true;
}

function commitCutTimelineDrag({
  cutId,
  placementId,
  candidateFrame,
  startFrame,
  durationFrames,
  savedFrame,
  savedStartFrame,
  savedDurationFrames,
}) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const cut = cutStore.getById(cutId);
  const previous = {
    startFrame: savedStartFrame ?? savedFrame,
    durationFrames: savedDurationFrames ?? placementDuration(
      cut,
      timelineStore.getPlacementById(cutId, placementId),
    ),
  };
  commitTimelineTiming({
    cutId,
    placementId,
    startFrame: startFrame ?? candidateFrame,
    durationFrames: durationFrames ?? previous.durationFrames,
    previous,
  });
}

function commitTimelineNumeric({ cutId, placementId, startRaw, durationRaw }) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const cut = cutStore.getById(cutId);
  if (!cut) {
    setTimelineMessage("Cutが見つかりません。");
    return;
  }
  const previousPlacement = timelineStore.getPlacementById(cutId, placementId);
  if (!previousPlacement) {
    setTimelineMessage("この配置がありません。");
    return;
  }
  const parsedStart = parseStartFrameInput(startRaw);
  if (!parsedStart.ok) {
    setTimelineMessage(parsedStart.message);
    restoreStartFrameInput(placementId, previousPlacement.startFrame);
    restoreDurationInput(
      placementId,
      placementDuration(cut, previousPlacement),
    );
    cutTimelineEditor.select(placementId);
    return;
  }
  const parsedDuration = parseDurationFramesInput(durationRaw);
  if (!parsedDuration.ok) {
    setTimelineMessage(parsedDuration.message);
    restoreStartFrameInput(placementId, previousPlacement.startFrame);
    restoreDurationInput(
      placementId,
      placementDuration(cut, previousPlacement),
    );
    cutTimelineEditor.select(placementId);
    return;
  }
  commitTimelineTiming({
    cutId,
    placementId,
    startFrame: parsedStart.startFrame,
    durationFrames: parsedDuration.durationFrames,
    previous: {
      startFrame: previousPlacement.startFrame,
      durationFrames: placementDuration(cut, previousPlacement),
    },
  });
}

function revertTimelineStartFrame(cutId, placementId, startFrame) {
  const cut = cutStore.getById(cutId);
  const placement = timelineStore.getPlacementById(cutId, placementId);
  revertTimelineTiming(cutId, placementId, {
    startFrame,
    durationFrames: placementDuration(cut, placement),
  });
}

function renderCutTimelineStrip() {
  if (insertMenuState && insertMenuState.cutId !== selectedCutId) {
    closeInsertMenu();
  }
  if (cutTimelineEditor.isBusy()) {
    return;
  }
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut) {
    cutTimelineEditor.render(null);
    return;
  }
  const timeline = timelineStore.getByCutId(cut.id);
  const complete = timelineStore.isComplete(cut);
  const ranges = timelineStore.rangesFor(cut);
  const rangeById = new Map(ranges.map((range) => [range.id, range]));
  cutTimelineEditor.render({
    cutId: cut.id,
    durationFrames: cut.durationFrames,
    complete,
    metaText: `CUT ${cutReviewLabel(cut, provisionalDevSession)} / ${formatDurationLabel(cut.durationFrames)}`,
    statusText: complete ? "配置完了" : "未完成",
    endLabel: formatDurationLabel(cut.durationFrames),
    markers: (timeline?.placements ?? []).map((placement) => {
      const cached = thumbnailCache.get(placement.panelId);
      const range = rangeById.get(placement.id);
      return {
        placementId: placement.id,
        panelId: placement.panelId,
        startFrame: placement.startFrame,
        durationFrames: range?.durationFrames ?? placementDuration(cut, placement),
        label: formatPanelNumberMark(cutPanelNumber(cut, placement.panelId)),
        thumbUrl: cached?.url ?? "",
      };
    }),
    ranges: ranges.map((range) => ({
      text: `${panelDisplayLabel(cut, range.panelId)} ${formatRange(range)}`,
    })),
    selectedPlacementId,
    placing: isMemberInSelectedCut(selectedTimelinePanelId),
  });
  syncCutTimelineOps();
}

function motionRangesFor(cut, panelId) {
  if (!cut || !panelId) {
    return [];
  }
  return timelineStore.rangesFor(cut).filter((item) => item.panelId === panelId);
}

function motionRangeFor(cut, panelId) {
  const ranges = motionRangesFor(cut, panelId);
  if (selectedPlacementId) {
    const selected = ranges.find((item) => item.id === selectedPlacementId);
    if (selected) {
      return selected;
    }
  }
  return (
    ranges.find((item) => canSampleMotion(item.startFrame, item.lastFrame)) ??
    ranges[0] ??
    null
  );
}

function commitMotionChange({
  cutId,
  panelId,
  from,
  to,
  preFixFrames,
  postFixFrames,
}) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const cut = cutStore.getById(cutId);
  if (!cut) {
    return;
  }
  if (!motionStore.isLegacyCut(cutId)) {
    commitCutMotionChange({
      cutId,
      from,
      to,
      preFixFrames,
      postFixFrames,
    });
    return;
  }
  const ranges = motionRangesFor(cut, panelId);
  if (
    ranges.length > 0 &&
    ranges.every((item) => !canSampleMotion(item.startFrame, item.lastFrame))
  ) {
    return;
  }
  const previous = motionStore.get(cutId, panelId);
  const nextFixes = fixFramesOf({
    preFixFrames: preFixFrames ?? previous?.preFixFrames,
    postFixFrames: postFixFrames ?? previous?.postFixFrames,
  });
  const next = {
    panelId,
    from: from ?? previous?.from,
    to: to ?? previous?.to,
    preFixFrames: nextFixes.preFixFrames,
    postFixFrames: nextFixes.postFixFrames,
  };
  if (!next.from || !next.to) {
    return;
  }
  if (previous && motionsEqual(previous, next)) {
    motionFixMessage = "";
    return;
  }
  const windowCheck = validateMotionWindowForRanges(ranges, next);
  if (!windowCheck.ok) {
    motionFixMessage = windowCheck.message;
    motionFixPanelId = panelId;
    renderMotionEditor();
    return;
  }
  const result = motionStore.upsert(cutId, next);
  if (!result.ok) {
    motionFixMessage = result.message;
    motionFixPanelId = panelId;
    renderMotionEditor();
    return;
  }
  motionFixMessage = "";
  motionFixPanelId = null;
  const existed = Boolean(previous);
  history.push({
    label: existed ? "Motionを変更" : "Motionを作成",
    undo() {
      if (existed) {
        motionStore.upsert(cutId, previous);
      } else {
        motionStore.remove(cutId, panelId);
      }
      markRushDirty();
      renderMotionEditor();
    },
    redo() {
      motionStore.upsert(cutId, next);
      markRushDirty();
      renderMotionEditor();
    },
  });
  markRushDirty();
  updateHistoryButtons();
  renderMotionEditor();
}

function commitCutMotionChange({
  cutId,
  from,
  to,
  preFixFrames,
  postFixFrames,
}) {
  const cut = cutStore.getById(cutId);
  if (!cut) {
    return;
  }
  const lastFrame = cut.durationFrames - 1;
  if (!canSampleMotion(0, lastFrame)) {
    return;
  }
  const previous = motionStore.getCut(cutId);
  const nextFixes = fixFramesOf({
    preFixFrames: preFixFrames ?? previous?.preFixFrames,
    postFixFrames: postFixFrames ?? previous?.postFixFrames,
  });
  const next = {
    from: from ?? previous?.from,
    to: to ?? previous?.to,
    preFixFrames: nextFixes.preFixFrames,
    postFixFrames: nextFixes.postFixFrames,
  };
  if (!next.from || !next.to) {
    return;
  }
  if (previous && motionsEqual(previous, next)) {
    motionFixMessage = "";
    return;
  }
  const windowCheck = validateMotionWindowForRanges(
    [{ startFrame: 0, lastFrame }],
    next,
  );
  if (!windowCheck.ok) {
    motionFixMessage = windowCheck.message;
    motionFixPanelId = null;
    renderMotionEditor();
    return;
  }
  const result = motionStore.upsertCut(cutId, next);
  if (!result.ok) {
    motionFixMessage = result.message;
    motionFixPanelId = null;
    renderMotionEditor();
    return;
  }
  motionFixMessage = "";
  motionFixPanelId = null;
  const existed = Boolean(previous);
  history.push({
    label: existed ? "Motionを変更" : "Motionを作成",
    undo() {
      if (existed) {
        motionStore.upsertCut(cutId, previous);
      } else {
        motionStore.removeCut(cutId);
      }
      markRushDirty();
      renderMotionEditor();
    },
    redo() {
      motionStore.upsertCut(cutId, next);
      markRushDirty();
      renderMotionEditor();
    },
  });
  markRushDirty();
  updateHistoryButtons();
  renderMotionEditor();
}

function deleteMotion({ cutId, panelId }) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (!motionStore.isLegacyCut(cutId)) {
    const previous = motionStore.getCut(cutId);
    if (!previous) {
      return;
    }
    motionStore.removeCut(cutId);
    history.push({
      label: "Motionを削除",
      undo() {
        motionStore.upsertCut(cutId, previous);
        markRushDirty();
        renderMotionEditor();
      },
      redo() {
        motionStore.removeCut(cutId);
        markRushDirty();
        renderMotionEditor();
      },
    });
    markRushDirty();
    updateHistoryButtons();
    renderMotionEditor();
    return;
  }
  const previous = motionStore.get(cutId, panelId);
  if (!previous) {
    return;
  }
  motionStore.remove(cutId, panelId);
  history.push({
    label: "Motionを削除",
    undo() {
      motionStore.upsert(cutId, previous);
      markRushDirty();
      renderMotionEditor();
    },
    redo() {
      motionStore.remove(cutId, panelId);
      markRushDirty();
      renderMotionEditor();
    },
  });
  markRushDirty();
  updateHistoryButtons();
  renderMotionEditor();
}

function syncStageBWorkspaceSizing() {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  const hasUsablePanel = Boolean(cut?.panelIds?.length);
  workspaceStageAEl?.classList.toggle("is-stage-b-open", hasUsablePanel);
  motionRegionEl?.classList.toggle("is-compact", !hasUsablePanel);
  motionRegionEl?.classList.toggle("is-active", hasUsablePanel);
  cutPanelsRegionEl?.classList.toggle("is-compact", !cut);
  cutPanelsRegionEl?.classList.toggle("is-populated", hasUsablePanel);
}

function renderMotionEditor() {
  syncStageBWorkspaceSizing();
  renderPanelPlacementEditor();
  if (motionEditor.isBusy()) {
    return;
  }
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut) {
    motionEditor.render(null);
    return;
  }
  const panelId =
    selectedTimelinePanelId && cut.panelIds.includes(selectedTimelinePanelId)
      ? selectedTimelinePanelId
      : (cut.panelIds[0] ?? null);
  if (motionFixPanelId && motionFixPanelId !== panelId) {
    motionFixMessage = "";
    motionFixPanelId = null;
  }
  const legacy = motionStore.isLegacyCut(cut.id);
  const ranges = motionRangesFor(cut, panelId);
  const range = legacy
    ? motionRangeFor(cut, panelId)
    : { startFrame: 0, lastFrame: cut.durationFrames - 1, id: null };
  const motion = legacy
    ? panelId
      ? motionStore.get(cut.id, panelId)
      : null
    : motionStore.getCut(cut.id);
  const allOneFrame = legacy
    ? ranges.length > 0 &&
      ranges.every((item) => !canSampleMotion(item.startFrame, item.lastFrame))
    : !canSampleMotion(0, cut.durationFrames - 1);
  const cutKind = motion
    ? allOneFrame
      ? "適用不能"
      : motionLabel(motion.from, motion.to)
    : "Motionなし";
  const rows = cut.panelIds.map((id) => {
    if (!legacy) {
      return {
        panelId: id,
        label: panelLabel(id),
        kind: cutKind,
      };
    }
    const item = motionStore.get(cut.id, id);
    const itemRanges = motionRangesFor(cut, id);
    const itemAllOneFrame =
      itemRanges.length > 0 &&
      itemRanges.every((entry) => !canSampleMotion(entry.startFrame, entry.lastFrame));
    let kind = "Motionなし";
    if (item && itemAllOneFrame) {
      kind = "適用不能";
    } else if (item) {
      kind = motionLabel(item.from, item.to);
    }
    return {
      panelId: id,
      label: panelLabel(id),
      kind,
    };
  });

  let statusText = "";
  let hintText = "";
  let blocked = false;
  let editable = Boolean(panelId);
  if (!panelId) {
    statusText = "所属Panelがありません";
    editable = false;
  } else if (allOneFrame) {
    blocked = true;
    editable = false;
    statusText = motion
      ? legacy
        ? "表示区間が1フレームのためMotionを適用できません"
        : "Cutの尺が1フレームのためMotionを適用できません"
      : legacy
        ? "表示区間が1フレームのためMotionを設定できません"
        : "Cutの尺が1フレームのためMotionを設定できません";
  } else if (legacy && !range) {
    hintText = "未使用です。配置後の各表示区間にMotionがかかります";
  } else if (motion) {
    const window = deriveMotionWindow(range.startFrame, range.lastFrame, motion);
    if (window.preFixFrames > 0 || window.postFixFrames > 0) {
      const parts = [];
      if (window.preFixFrames > 0) {
        parts.push(
          `FIX ${formatFrameRange(range.startFrame, window.motionStart - 1)}`,
        );
      }
      parts.push(
        `${motionLabel(motion.from, motion.to)} ${formatFrameRange(window.motionStart, window.motionLast)}`,
      );
      if (window.postFixFrames > 0) {
        parts.push(
          `FIX ${formatFrameRange(window.motionLast + 1, range.lastFrame)}`,
        );
      }
      hintText = parts.join(" → ");
    } else {
      hintText = `${motionLabel(motion.from, motion.to)} / ${formatRange(range)}`;
    }
  } else {
    hintText = "プリセットから作成し、START / END 枠で調整できます";
  }
  if (legacy) {
    statusText = statusText || "旧形式のPanel Motionを再生しています";
  }

  const cached = panelId ? cachedPanelPreview(panelId) : null;

  motionEditor.render({
    cutId: cut.id,
    panelId,
    rows,
    statusText,
    hintText,
    blocked,
    editable,
    hasMotion: Boolean(motion),
    from: motion?.from ?? null,
    to: motion?.to ?? null,
    preFixFrames: fixFramesOf(motion).preFixFrames,
    postFixFrames: fixFramesOf(motion).postFixFrames,
    fixMessage: motionFixMessage,
    imageUrl: cached?.url ?? "",
    imageWidth: cached?.image?.naturalWidth ?? 0,
    imageHeight: cached?.image?.naturalHeight ?? 0,
    rangeStart: range?.startFrame ?? null,
    rangeLast: range?.lastFrame ?? null,
    placementId: range?.id ?? null,
    cutMotion: !legacy,
  });
}

function commitSelectedPlacement() {
  if (!selectedCutId || !selectedPlacementId) {
    return;
  }
  commitTimelineNumeric({
    cutId: selectedCutId,
    placementId: selectedPlacementId,
    startRaw: panelPlacementStartInput?.value ?? "",
    durationRaw: panelPlacementDurationInput?.value ?? "",
  });
}

function bindPanelPlacementEditorOnce() {
  if (panelPlacementListenersBound) {
    return;
  }
  panelPlacementListenersBound = true;

  panelPlacementApplyButton?.addEventListener("click", () => {
    commitSelectedPlacement();
  });
  for (const input of [panelPlacementStartInput, panelPlacementDurationInput]) {
    input?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        commitSelectedPlacement();
      }
    });
    input?.addEventListener("blur", () => {
      commitSelectedPlacement();
    });
    input?.addEventListener("input", () => {
      if (!selectedPlacementId) {
        return;
      }
      if (input === panelPlacementStartInput) {
        timelineDrafts.set(selectedPlacementId, input.value);
      } else {
        timelineDurationDrafts.set(selectedPlacementId, input.value);
      }
    });
  }
  panelPlacementAddButton?.addEventListener("click", () => {
    if (!selectedCutId || !isMemberInSelectedCut(selectedTimelinePanelId)) {
      return;
    }
    addTimelinePlacement(
      selectedCutId,
      selectedTimelinePanelId,
      panelPlacementAddStartInput?.value ?? "",
    );
  });
  panelPlacementAddStartInput?.addEventListener("input", () => {
    if (!selectedTimelinePanelId) {
      return;
    }
    timelineAddDrafts.set(selectedTimelinePanelId, panelPlacementAddStartInput.value);
  });
}

function renderPanelPlacementEditor() {
  bindPanelPlacementEditorOnce();
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut) {
    if (selectedPanelTitleEl) {
      selectedPanelTitleEl.textContent = "";
      selectedPanelTitleEl.hidden = true;
    }
    if (panelPlacementEditorEl) {
      panelPlacementEditorEl.hidden = true;
    }
    if (panelPlacementStatusEl) {
      panelPlacementStatusEl.textContent = "";
    }
    if (panelPlacementBodyEl) {
      panelPlacementBodyEl.hidden = true;
    }
    if (panelPlacementUnplacedEl) {
      panelPlacementUnplacedEl.hidden = true;
    }
    return;
  }

  if (selectedPanelTitleEl) {
    selectedPanelTitleEl.hidden = false;
  }
  if (panelPlacementEditorEl) {
    panelPlacementEditorEl.hidden = false;
  }

  const panelId =
    selectedTimelinePanelId && cut.panelIds.includes(selectedTimelinePanelId)
      ? selectedTimelinePanelId
      : (cut.panelIds[0] ?? null);
  const mark = formatPanelNumberMark(cutPanelNumber(cut, panelId));
  if (selectedPanelTitleEl) {
    selectedPanelTitleEl.textContent = panelId
      ? `選択中 Panel ${mark}`.trim()
      : "このCutにPanelはありません";
  }

  if (!panelId) {
    if (panelPlacementStatusEl) {
      panelPlacementStatusEl.textContent = "";
    }
    if (panelPlacementBodyEl) {
      panelPlacementBodyEl.hidden = true;
    }
    if (panelPlacementUnplacedEl) {
      panelPlacementUnplacedEl.hidden = true;
    }
    return;
  }

  const placements = placementsForPanel(cut, panelId);
  const placement = resolvePlacementForPanel(cut, panelId);
  if (!placement) {
    if (panelPlacementStatusEl) {
      panelPlacementStatusEl.textContent = "Timeline未配置";
    }
    if (panelPlacementBodyEl) {
      panelPlacementBodyEl.hidden = true;
    }
    if (panelPlacementUnplacedEl) {
      panelPlacementUnplacedEl.hidden = false;
    }
    if (
      panelPlacementAddStartInput &&
      document.activeElement !== panelPlacementAddStartInput
    ) {
      panelPlacementAddStartInput.value = timelineAddDrafts.get(panelId) ?? "";
    }
    if (panelPlacementAddButton) {
      panelPlacementAddButton.disabled = !canEditProduction();
    }
    return;
  }

  const range = timelineStore.rangesFor(cut).find((item) => item.id === placement.id);
  const duration = range?.durationFrames ?? placementDuration(cut, placement);
  const placementIndex = placements.findIndex((item) => item.id === placement.id);
  if (panelPlacementStatusEl) {
    panelPlacementStatusEl.textContent =
      placements.length > 1
        ? `配置 ${placementIndex + 1} / ${placements.length}`
        : "";
  }
  if (panelPlacementMetaEl) {
    panelPlacementMetaEl.textContent =
      placements.length > 1
        ? `${formatStartDisplay(placement.startFrame)} / ${duration}f`
        : "";
  }
  if (panelPlacementBodyEl) {
    panelPlacementBodyEl.hidden = false;
  }
  if (panelPlacementUnplacedEl) {
    panelPlacementUnplacedEl.hidden = true;
  }
  if (
    panelPlacementStartInput &&
    document.activeElement !== panelPlacementStartInput
  ) {
    panelPlacementStartInput.value = timelineDrafts.has(placement.id)
      ? timelineDrafts.get(placement.id)
      : String(placement.startFrame);
  }
  if (
    panelPlacementDurationInput &&
    document.activeElement !== panelPlacementDurationInput
  ) {
    panelPlacementDurationInput.value = timelineDurationDrafts.has(placement.id)
      ? timelineDurationDrafts.get(placement.id)
      : String(duration);
  }
  if (panelPlacementApplyButton) {
    panelPlacementApplyButton.disabled = !canEditProduction();
  }
}

const timesheetSheetModal = createTimesheetSheetModal({
  overlay: timesheetSheetOverlay,
  closeButton: timesheetSheetCloseButton,
  paperCanvas: timesheetSheetPaperEl,
  prevButton: timesheetSheetPrevButton,
  nextButton: timesheetSheetNextButton,
  infoEl: timesheetSheetPageEl,
});

let lastTimesheetFactSig = "";

const timesheetBridge = createTimesheetBridge({
  listCuts: () => timesheetCutSelectOptions(cutStore.listAll()),
  hasCut: (id) => Boolean(cutStore.getById(id)),
  getTimesheetCutId: () => timesheetCutId,
  setTimesheetCutId(id) {
    timesheetCutId = id;
  },
  getSheetIndex: () => timesheetSheetIndex,
  setSheetIndex(index) {
    timesheetSheetIndex = Math.max(0, Number(index) || 0);
  },
  getAnnotation: getTimesheetAnnotation,
  setAnnotation: setTimesheetAnnotation,
  removeAnnotation: removeTimesheetAnnotation,
  currentFingerprint: (cutId, sheetIndex) =>
    currentTimesheetSourceFingerprint(cutId, sheetIndex),
  modelForCut: (cutId) => timesheetModelForCut(cutId, timesheetLookup()),
  buildSheetView,
  cutStatus: timesheetCutStatusLabel,
  inkKey(cutId, sheetIndex) {
    return timesheetHandwritingKey({
      projectId: currentProjectId || "session",
      cutId,
      sheetIndex,
    });
  },
  scheduleDraftSave,
  canEdit: canEditProduction,
  canPersist: canPersistProduction,
  canExport: canExportProduction,
  isExporting: () => timesheetExporting,
  getExportMessage: () => timesheetSheetMessageEl?.textContent ?? "",
  setExportFormat(format) {
    timesheetExportFormat = normalizeTimesheetExportFormat(format);
  },
  getShowCellNumbers() {
    return timesheetShowCellNumbers !== false;
  },
  setShowCellNumbers(show) {
    timesheetShowCellNumbers = show !== false;
    scheduleDraftSave();
  },
  exportSelected() {
    void handleTimesheetExport();
  },
  exportAll() {
    void handleTimesheetAllExport();
  },
});

function rememberGeneratedFactSignature() {
  lastTimesheetFactSig = `${timesheetCutId ?? ""}:${timesheetSheetIndex}:${currentTimesheetSourceFingerprint()}`;
}

function maybeNoteTimesheetGeneratedFacts() {
  if (timesheetExporting) {
    return false;
  }
  const next = `${timesheetCutId ?? ""}:${timesheetSheetIndex}:${currentTimesheetSourceFingerprint()}`;
  if (!lastTimesheetFactSig) {
    lastTimesheetFactSig = next;
    return false;
  }
  if (next === lastTimesheetFactSig) {
    return false;
  }
  lastTimesheetFactSig = next;
  timesheetBridge.noteGeneratedFactsChanged();
  return true;
}

function applyTimesheetWorkspaceCutPlan(plan) {
  if (!plan?.ok || synchronizingCutSelection) {
    return false;
  }
  synchronizingCutSelection = true;
  try {
    if (plan.setTimesheet) {
      timesheetCutId = plan.nextCutId;
      timesheetSheetIndex = 0;
      if (plan.incrementRevision) {
        timesheetBridge.noteGeneratedFactsChanged();
        rememberGeneratedFactSignature();
      }
    }
    if (plan.setWorkspace) {
      selectCut(plan.nextCutId);
    }
    return true;
  } finally {
    synchronizingCutSelection = false;
  }
}

function applyTimesheetBridgeResult(result) {
  const resetTransient =
    !result?.ok &&
    (result?.reason === TIMESHEET_BRIDGE_REASON.STALE_REVISION ||
      result?.reason === TIMESHEET_BRIDGE_REASON.STALE_SESSION);
  timesheetEditor.applySnapshot(result.snapshot, { resetTransient });
  rememberGeneratedFactSignature();
  const nextCutId = result.snapshot?.cutId ?? null;
  if (nextCutId) {
    applyTimesheetWorkspaceCutPlan(
      planTimesheetWorkspaceCutSync({
        selectedCutId,
        timesheetCutId: nextCutId,
        nextCutId,
        hasCut: (id) => Boolean(cutStore.getById(id)),
        revisionAlreadyUpdated: true,
      }),
    );
  }
  if (timesheetPreviewOpen) {
    const previewModel = currentTimesheetModel();
    if (previewModel.ok) {
      paintCurrentTimesheetPreview(previewModel);
    }
  }
  if (timesheetDetached?.isConnected?.()) {
    pushTimesheetDetachedSnapshot();
  }
  return result;
}

function dispatchTimesheetCommand(type, extra = {}) {
  const snap = timesheetEditor.getSnapshot();
  return applyTimesheetBridgeResult(
    timesheetBridge.dispatch({
      projectSessionId:
        extra.projectSessionId ||
        snap.projectSessionId ||
        timesheetBridge.getProjectSessionId(),
      expectedRevision:
        extra.expectedRevision ?? snap.revision ?? timesheetBridge.getRevision(),
      ...extra,
      type,
    }),
  );
}

const timesheetEditor = createTimesheetEditor({
  elements: {
    paperCanvas: timesheetSheetPaperEl,
    inkCanvas: timesheetHandwritingCanvasEl,
    surface: timesheetSheetSurfaceEl,
    cutPrevButton: timesheetCutPrevButton,
    cutNextButton: timesheetCutNextButton,
    cutSelectEl: timesheetCutSelectEl,
    cutStatusEl: timesheetCutStatusEl,
    sheetPrevButton: timesheetSheetPrevButton,
    sheetNextButton: timesheetSheetNextButton,
    sheetInfoEl: timesheetSheetPageEl,
    messageEl: timesheetSheetMessageEl,
    staleEl: timesheetStaleEl,
    confirmButton: timesheetInkConfirmButton,
    exportFormatEl: timesheetExportFormatEl,
    cutExportButton: timesheetCutExportButton,
    allExportButton: timesheetAllExportButton,
    penButton: timesheetInkPenButton,
    eraserButton: timesheetInkEraserButton,
    undoButton: timesheetInkUndoButton,
    redoButton: timesheetInkRedoButton,
    clearButton: timesheetInkClearButton,
    fitButton: timesheetInkFitButton,
    zoomLabel: timesheetInkZoomLabel,
    zoomOutButton: timesheetInkZoomOutButton,
    zoomInButton: timesheetInkZoomInButton,
    cellNumbersButton: timesheetCellNumbersButton,
    widthThinButton: timesheetInkWidthThinButton,
    widthMediumButton: timesheetInkWidthMediumButton,
    widthThickButton: timesheetInkWidthThickButton,
    widthGroup: timesheetInkWidthGroup,
    eraserSizeGroup: timesheetInkEraserSizeGroup,
    eraserSmallButton: timesheetInkEraserSmallButton,
    eraserLargeButton: timesheetInkEraserLargeButton,
    paperColorInput: timesheetPaperColorInput,
    paperRedInput: timesheetPaperRedInput,
    paperGreenInput: timesheetPaperGreenInput,
    paperBlueInput: timesheetPaperBlueInput,
    paperAddButton: timesheetPaperAddButton,
    paperRemoveButton: timesheetPaperRemoveButton,
    paperResetButton: timesheetPaperResetButton,
    paperPaletteEl: timesheetPaperPaletteEl,
  },
  actions: {
    onSelectCut(cutId, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SELECT_CUT, {
        ...envelope,
        cutId,
      });
    },
    onSelectSheet(index, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SELECT_SHEET, {
        ...envelope,
        sheetIndex: index,
      });
    },
    onStrokeComplete(stroke, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.STROKE_COMPLETE, {
        ...envelope,
        stroke,
      });
    },
    onErase(envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.ERASE, envelope);
    },
    onUndo(envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.UNDO, envelope);
    },
    onRedo(envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.REDO, envelope);
    },
    onClear(envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.CLEAR, envelope);
    },
    onConfirmStale(envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.CONFIRM_STALE, envelope);
    },
    onSetTool(tool, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SET_TOOL, {
        ...envelope,
        tool,
      });
    },
    onSetPenWidth(width, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SET_PEN_WIDTH, {
        ...envelope,
        penWidth: width,
      });
    },
    onSetEraserSize(size, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SET_ERASER_SIZE, {
        ...envelope,
        eraserSize: size,
      });
    },
    onSetExportFormat(format, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SET_EXPORT_FORMAT, {
        ...envelope,
        format,
      });
    },
    onSetShowCellNumbers(show, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SET_SHOW_CELL_NUMBERS, {
        ...envelope,
        showCellNumbers: show,
      });
    },
    onExportSelected(format, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.EXPORT_SELECTED, {
        ...envelope,
        format,
      });
    },
    onExportAll(format, envelope = {}) {
      dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.EXPORT_ALL, {
        ...envelope,
        format,
      });
    },
    onTransientInk() {
      noteVisibleProductionEdit();
    },
  },
});
const timesheetInkSession = timesheetEditor.session;
const timesheetInkOverlay = timesheetEditor.overlay;

function pushTimesheetDetachedSnapshot() {
  if (timesheetDetached?.isConnected?.()) {
    timesheetDetached.pushSnapshot(timesheetBridge.getSnapshot());
  }
}

const timesheetDetachedHostOptions = {
  dispatch(command) {
    return applyTimesheetBridgeResult(timesheetBridge.dispatch(command));
  },
  getSnapshot() {
    return timesheetBridge.getSnapshot();
  },
  onConnected() {
    hideTimesheetPreview({ keepSidebar: true });
    setTimesheetMessage("別ウィンドウで編集中");
  },
  onDisconnected() {
    if (timesheetMessageEl?.textContent === "別ウィンドウで編集中") {
      setTimesheetMessage("");
    }
    if (
      !timesheetExporting &&
      /作成しています|確認しています/.test(timesheetSheetMessageEl?.textContent ?? "")
    ) {
      setTimesheetSheetMessage("");
    }
    noteVisibleProductionEdit();
  },
  onTransientInkChange() {
    noteVisibleProductionEdit();
  },
};
const timesheetDetached = isLocalTimesheetWindowAvailable()
  ? createTimesheetDetachedTauriHost(timesheetDetachedHostOptions)
  : createTimesheetDetachedHost(timesheetDetachedHostOptions);
if (
  !isWebTimesheetDetachAvailable() &&
  !isLocalTimesheetWindowAvailable() &&
  timesheetDetachButton
) {
  timesheetDetachButton.hidden = true;
}

function handleTimesheetDetach() {
  if (isWebTimesheetDetachAvailable()) {
    const result = timesheetDetached.openFromUserClick();
    if (result === "blocked") {
      setTimesheetSheetMessage(TIMESHEET_DETACHED_BLOCKED_MESSAGE);
      return;
    }
    if (result === "focused") {
      hideTimesheetPreview({ keepSidebar: true });
    }
    return;
  }
  if (isLocalTimesheetWindowAvailable()) {
    void Promise.resolve(timesheetDetached.openFromUserClick())
      .then((result) => {
        if (result === "failed" || result === "blocked") {
          setTimesheetSheetMessage(TIMESHEET_LOCAL_WINDOW_FAILED_MESSAGE);
        }
      })
      .catch(() => {
        setTimesheetSheetMessage(TIMESHEET_LOCAL_WINDOW_FAILED_MESSAGE);
      });
    return;
  }
  setTimesheetSheetMessage("この環境では本体ウィンドウで編集してください。");
}
timesheetInkSession.setFingerprintProvider((key) => {
  const parsed = parseTimesheetHandwritingKey(key);
  if (!parsed) {
    return "";
  }
  return currentTimesheetSourceFingerprint(parsed.cutId, parsed.sheetIndex);
});

function currentTimesheetInkKey() {
  if (!timesheetCutId) {
    return null;
  }
  return timesheetHandwritingKey({
    projectId: currentProjectId || "session",
    cutId: timesheetCutId,
    sheetIndex: timesheetSheetIndex,
  });
}

function currentTimesheetSourceFingerprint(
  cutId = timesheetCutId,
  sheetIndex = timesheetSheetIndex,
) {
  if (!cutId) {
    return "";
  }
  return timesheetSourceFingerprint({
    cut: cutStore.getById(cutId),
    timeline: timelineStore.getByCutId(cutId),
    motions: motionStore.listByCutId(cutId),
    episodeNumber: timesheetEpisode,
    title: timesheetTitle,
    sheetIndex,
  });
}

function persistTimesheetHandwritingCommit(detail) {
  const parsed = parseTimesheetHandwritingKey(detail?.key);
  if (!parsed) {
    return;
  }
  const strokes = detail.strokes ?? [];
  if (strokes.length === 0) {
    removeTimesheetAnnotation(parsed.cutId, parsed.sheetIndex);
  } else {
    setTimesheetAnnotation(parsed.cutId, parsed.sheetIndex, {
      strokes,
      sourceFingerprint: detail.sourceFingerprint || currentTimesheetSourceFingerprint(
        parsed.cutId,
        parsed.sheetIndex,
      ),
    });
  }
  scheduleDraftSave();
  refreshTimesheetStaleUi();
}

function isTimesheetHandwritingStale() {
  if (!timesheetCutId) {
    return false;
  }
  const stored = getTimesheetAnnotation(timesheetCutId, timesheetSheetIndex);
  if (!stored?.strokes?.length) {
    return false;
  }
  return stored.sourceFingerprint !== currentTimesheetSourceFingerprint();
}

function refreshTimesheetStaleUi() {
  const stale = isTimesheetHandwritingStale();
  if (timesheetStaleEl) {
    timesheetStaleEl.hidden = !stale;
  }
  if (timesheetInkConfirmButton) {
    timesheetInkConfirmButton.hidden = !stale;
    timesheetInkConfirmButton.disabled = !stale || !canEditProduction();
  }
}

function syncTimesheetHandwriting() {
  const key = currentTimesheetInkKey();
  if (key && !timesheetInkSession.has(key)) {
    const parsed = parseTimesheetHandwritingKey(key);
    const stored = parsed
      ? getTimesheetAnnotation(parsed.cutId, parsed.sheetIndex)
      : null;
    timesheetInkSession.replaceSheet(
      key,
      stored?.strokes ?? [],
      stored?.sourceFingerprint ?? "",
    );
  }
  timesheetInkSession.setTarget(key);
  refreshTimesheetStaleUi();
}

function handleTimesheetInkConfirm() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const key = currentTimesheetInkKey();
  const parsed = parseTimesheetHandwritingKey(key);
  const strokes = timesheetInkSession.committedStrokes();
  if (!parsed || strokes.length === 0) {
    return;
  }
  const sourceFingerprint = currentTimesheetSourceFingerprint(
    parsed.cutId,
    parsed.sheetIndex,
  );
  timesheetInkSession.setSourceFingerprint(sourceFingerprint);
  setTimesheetAnnotation(parsed.cutId, parsed.sheetIndex, {
    strokes,
    sourceFingerprint,
  });
  scheduleDraftSave();
  refreshTimesheetStaleUi();
}

function setTimesheetMessage(message) {
  if (timesheetMessageEl) {
    timesheetMessageEl.textContent = message ?? "";
  }
}

function setTimesheetSheetMessage(message) {
  if (timesheetSheetMessageEl) {
    timesheetSheetMessageEl.textContent = message ?? "";
  }
  if (timesheetDetached?.isConnected?.()) {
    pushTimesheetDetachedSnapshot();
  }
}

function hideTimesheetPreview({ keepSidebar = false } = {}) {
  if (!keepSidebar) {
    timesheetPreviewOpen = false;
    if (timesheetPreviewWrapEl) {
      timesheetPreviewWrapEl.hidden = true;
    }
  }
  timesheetSheetModal.close();
}

function resetTimesheetMeta() {
  timesheetEpisode = "";
  timesheetTitle = "";
  timesheetShowCellNumbers = true;
  timesheetSheetIndex = 0;
  timesheetCutId = null;
  timesheetPreviewOpen = false;
  timesheetExporting = false;
  resetXdtsTimesheet();
  motionFixMessage = "";
  motionFixPanelId = null;
  if (timesheetEpisodeInput) {
    timesheetEpisodeInput.value = "";
  }
  if (timesheetTitleInput) {
    timesheetTitleInput.value = "";
  }
  hideTimesheetPreview();
  setTimesheetMessage("");
  setTimesheetSheetMessage("");
  timesheetInkSession.clearAll();
  clearTimesheetAnnotations();
  lastTimesheetFactSig = "";
  timesheetBridge.invalidateSession();
  timesheetDetached.invalidate("project-switch");
  rememberGeneratedFactSignature();
  refreshTimesheetStaleUi();
}

function timesheetLookup() {
  return {
    getCutById: (id) => cutStore.getById(id),
    getTimelineByCutId: (id) => timelineStore.getByCutId(id),
    listMotionsByCutId: (id) => motionStore.listByCutId(id),
    episodeNumber: timesheetEpisode,
    title: timesheetTitle,
  };
}

function currentTimesheetModel() {
  return timesheetModelForCut(selectedCutId, timesheetLookup());
}

function currentTimesheetWorkspaceModel() {
  return timesheetModelForCut(timesheetCutId, timesheetLookup());
}

function syncTimesheetCutSelector() {
  const cuts = cutStore.listAll();
  const options = timesheetCutSelectOptions(cuts);
  if (timesheetCutSelectEl) {
    const same =
      timesheetCutSelectEl.options.length === options.length &&
      options.every((option, index) => timesheetCutSelectEl.options[index]?.value === option.id);
    if (!same) {
      timesheetCutSelectEl.replaceChildren();
      for (const option of options) {
        const el = document.createElement("option");
        el.value = option.id;
        el.textContent = option.label;
        timesheetCutSelectEl.append(el);
      }
    }
    if (timesheetCutId) {
      timesheetCutSelectEl.value = timesheetCutId;
    }
  }
  const nav = timesheetCutNavState(cuts, timesheetCutId);
  if (timesheetCutPrevButton) {
    timesheetCutPrevButton.disabled = nav.prevDisabled;
  }
  if (timesheetCutNextButton) {
    timesheetCutNextButton.disabled = nav.nextDisabled;
  }
}

function clearTimesheetModalPaper() {
  if (!timesheetSheetPaperEl) {
    return;
  }
  const ctx = timesheetSheetPaperEl.getContext?.("2d");
  if (ctx) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = getTimesheetPaperColor();
    ctx.fillRect(0, 0, timesheetSheetPaperEl.width, timesheetSheetPaperEl.height);
    ctx.restore();
  }
  timesheetSheetModal.syncNav(0, 1);
}

function buildTimesheetEditorSnapshot(model) {
  const stored = timesheetCutId
    ? getTimesheetAnnotation(timesheetCutId, timesheetSheetIndex)
    : null;
  return {
    cuts: timesheetCutSelectOptions(cutStore.listAll()),
    cutId: timesheetCutId,
    cutStatus: timesheetCutStatusLabel(model?.ok),
    sheetIndex: timesheetSheetIndex,
    sheetTotal: model?.ok ? model.sheetTotal : 1,
    sheetView: model?.ok ? buildSheetView(model, timesheetSheetIndex) : null,
    message: !timesheetCutId
      ? "Cutを選んでください。"
      : model?.ok
        ? ""
        : String(model?.message ?? ""),
    strokes: stored?.strokes ?? timesheetInkSession.committedStrokes(),
    sourceFingerprint:
      stored?.sourceFingerprint ?? timesheetInkSession.getSourceFingerprint(),
    inkKey: currentTimesheetInkKey(),
    stale: isTimesheetHandwritingStale(),
    tool: timesheetEditor.getTool(),
    penWidth: timesheetEditor.getPenWidth(),
    eraserSize: timesheetEditor.getEraserSize(),
    exportState: {
      format: timesheetExportFormat,
      busy: timesheetExporting,
      message: "",
      selectedDisabled:
        !timesheetCutId || timesheetExporting || !canExportProduction(),
      allDisabled:
        cutStore.listAll().length === 0 ||
        timesheetExporting ||
        !canExportProduction(),
      formatDisabled: timesheetExporting,
    },
    readOnly: !canEditProduction(),
  };
}

function applyTimesheetEditorSnapshot(model) {
  timesheetEditor.applySnapshot(
    timesheetBridge.getSnapshot() ?? buildTimesheetEditorSnapshot(model),
  );
  rememberGeneratedFactSignature();
}

function refreshTimesheetModal() {
  syncTimesheetCutSelector();
  syncTimesheetExportControls();
  if (!timesheetCutId) {
    clearTimesheetModalPaper();
    timesheetInkSession.setTarget(null);
    if (timesheetCutStatusEl) {
      timesheetCutStatusEl.textContent = timesheetCutStatusLabel(false);
    }
    setTimesheetSheetMessage("Cutを選んでください。");
    applyTimesheetEditorSnapshot(null);
    return;
  }
  const model = currentTimesheetWorkspaceModel();
  if (timesheetCutStatusEl) {
    timesheetCutStatusEl.textContent = timesheetCutStatusLabel(model.ok);
  }
  if (!model.ok) {
    clearTimesheetModalPaper();
    setTimesheetSheetMessage(model.message);
    syncTimesheetHandwriting();
    if (timesheetSheetModal.isOpen()) {
      timesheetInkOverlay.redraw();
    }
    applyTimesheetEditorSnapshot(model);
    return;
  }
  setTimesheetSheetMessage("");
  const maxIndex = Math.max(0, model.sheetTotal - 1);
  timesheetSheetIndex = Math.min(timesheetSheetIndex, maxIndex);
  const view = buildSheetView(model, timesheetSheetIndex);
  timesheetSheetModal.paintView(view);
  timesheetSheetModal.syncNav(timesheetSheetIndex, model.sheetTotal);
  syncTimesheetHandwriting();
  if (timesheetSheetModal.isOpen()) {
    timesheetInkOverlay.redraw();
  }
  applyTimesheetEditorSnapshot(model);
}

function applyTimesheetCut(cutId) {
  const cut = cutId ? cutStore.getById(cutId) : null;
  if (!cut) {
    return;
  }
  applyTimesheetWorkspaceCutPlan(
    planTimesheetWorkspaceCutSync({
      selectedCutId,
      timesheetCutId,
      nextCutId: cut.id,
      hasCut: (id) => Boolean(cutStore.getById(id)),
    }),
  );
  refreshTimesheetModal();
}

function handleTimesheetCutStep(delta) {
  const next = stepTimesheetCutId(cutStore.listAll(), timesheetCutId, delta);
  if (!next.cutId || next.cutId === timesheetCutId) {
    return;
  }
  applyTimesheetCut(next.cutId);
}

function handleTimesheetCutSelect() {
  const nextId = timesheetCutSelectEl?.value ?? "";
  if (!nextId || nextId === timesheetCutId) {
    return;
  }
  applyTimesheetCut(nextId);
}

function syncTimesheetInputs() {
  if (timesheetEpisodeInput && timesheetEpisodeInput.value !== timesheetEpisode) {
    timesheetEpisodeInput.value = timesheetEpisode;
  }
  if (timesheetTitleInput && timesheetTitleInput.value !== timesheetTitle) {
    timesheetTitleInput.value = timesheetTitle;
  }
}

function syncTimesheetExportControls() {
  const hasCuts = cutStore.listAll().length > 0;
  if (timesheetCutExportButton) {
    timesheetCutExportButton.disabled =
      !timesheetCutId || timesheetExporting || !canExportProduction();
  }
  if (timesheetAllExportButton) {
    timesheetAllExportButton.disabled =
      !hasCuts || timesheetExporting || !canExportProduction();
  }
  if (timesheetExportFormatEl) {
    timesheetExportFormatEl.disabled = timesheetExporting;
    if (timesheetExportFormatEl.value !== timesheetExportFormat) {
      timesheetExportFormatEl.value = timesheetExportFormat;
    }
  }
}

function updateTimesheetUi() {
  const cuts = cutStore.listAll();
  const hasCuts = cuts.length > 0;
  if (!hasCuts) {
    timesheetCutId = null;
  } else {
    const selectedValid = Boolean(selectedCutId && cutStore.getById(selectedCutId));
    const timesheetValid = Boolean(timesheetCutId && cutStore.getById(timesheetCutId));
    if (selectedValid && timesheetCutId !== selectedCutId) {
      applyTimesheetWorkspaceCutPlan(
        planTimesheetWorkspaceCutSync({
          selectedCutId,
          timesheetCutId,
          nextCutId: selectedCutId,
          hasCut: (id) => Boolean(cutStore.getById(id)),
        }),
      );
    } else if (!timesheetValid) {
      timesheetCutId = resolveTimesheetCutId({
        timesheetCutId: null,
        selectedCutId: selectedValid ? selectedCutId : null,
        cuts,
      });
      timesheetSheetIndex = 0;
    }
  }
  const factsChanged = maybeNoteTimesheetGeneratedFacts();
  if (factsChanged || timesheetExporting || timesheetDetached.isConnected()) {
    pushTimesheetDetachedSnapshot();
  }
  const hasWorkspaceCut = Boolean(selectedCutId && cutStore.getById(selectedCutId));
  const workspaceModel = hasWorkspaceCut
    ? currentTimesheetModel()
    : { ok: false, message: "Cutを選んでください。" };
  if (timesheetPreviewButton) {
    timesheetPreviewButton.disabled = !hasWorkspaceCut || timesheetExporting;
  }
  if (timesheetEpisodeInput) {
    timesheetEpisodeInput.disabled = !hasWorkspaceCut || !canEditProduction();
  }
  if (timesheetTitleInput) {
    timesheetTitleInput.disabled = !hasWorkspaceCut || !canEditProduction();
  }
  syncTimesheetInputs();
  if (!hasCuts) {
    syncTimesheetExportControls();
    hideTimesheetPreview();
    return;
  }
  syncTimesheetExportControls();
  if (timesheetSheetModal.isOpen()) {
    refreshTimesheetModal();
  }
  if (!timesheetPreviewOpen) {
    return;
  }
  if (workspaceModel.ok) {
    paintCurrentTimesheetPreview(workspaceModel);
    return;
  }
  timesheetPreviewOpen = false;
  if (timesheetPreviewWrapEl) {
    timesheetPreviewWrapEl.hidden = true;
  }
  if (!timesheetSheetModal.isOpen()) {
    setTimesheetMessage(workspaceModel.message);
  }
}

subscribeTimesheetPaperColor(() => {
  if (!timesheetPreviewOpen) {
    return;
  }
  paintCurrentTimesheetPreview(currentTimesheetModel());
});

function paintCurrentTimesheetPreview(model) {
  if (!model?.ok) {
    return;
  }
  const maxIndex = Math.max(0, model.sheetTotal - 1);
  timesheetSheetIndex = Math.min(timesheetSheetIndex, maxIndex);
  const view = buildSheetView(model, timesheetSheetIndex);
  const cutId = timesheetCutId || selectedCutId;
  const stored = cutId
    ? getTimesheetAnnotation(cutId, timesheetSheetIndex)
    : null;
  if (timesheetPreviewCanvasEl) {
    paintTimesheetPreviewWithInk(
      timesheetPreviewCanvasEl,
      view,
      stored?.strokes ?? [],
      { showCellNumbers: timesheetShowCellNumbers !== false },
    );
  }
  if (timesheetSheetInfoEl) {
    timesheetSheetInfoEl.textContent = `sheet ${view.sheetNumber} / ${view.sheetTotal}`;
  }
  if (timesheetPrevSheetButton) {
    timesheetPrevSheetButton.disabled = timesheetSheetIndex <= 0;
  }
  if (timesheetNextSheetButton) {
    timesheetNextSheetButton.disabled = timesheetSheetIndex >= maxIndex;
  }
  if (timesheetPreviewWrapEl) {
    timesheetPreviewWrapEl.hidden = false;
  }
}

function handleTimesheetPreview() {
  if (timesheetDetached.isConnected()) {
    const focused = timesheetDetached.focusExisting();
    if (focused) {
      setTimesheetMessage("別ウィンドウで編集中");
      return;
    }
  }
  const cuts = cutStore.listAll();
  const alignedCutId = resolveTimesheetCutId({
    timesheetCutId,
    selectedCutId,
    cuts,
  });
  if (!alignedCutId) {
    setTimesheetMessage("Cutを選んでください。");
    hideTimesheetPreview();
    return;
  }
  applyTimesheetWorkspaceCutPlan(
    planTimesheetWorkspaceCutSync({
      selectedCutId,
      timesheetCutId,
      nextCutId: alignedCutId,
      hasCut: (id) => Boolean(cutStore.getById(id)),
    }),
  );
  timesheetSheetIndex = 0;
  const workspaceModel = currentTimesheetModel();
  if (workspaceModel.ok) {
    setTimesheetMessage("");
    timesheetPreviewOpen = true;
    paintCurrentTimesheetPreview(workspaceModel);
  } else {
    timesheetPreviewOpen = false;
    if (timesheetPreviewWrapEl) {
      timesheetPreviewWrapEl.hidden = true;
    }
    setTimesheetMessage(workspaceModel.message);
  }
  refreshTimesheetModal();
  timesheetSheetModal.show(timesheetPreviewButton);
  timesheetInkOverlay.redraw();
}

function handleTimesheetSheetStep(delta) {
  const model = currentTimesheetModel();
  if (!model.ok || !timesheetPreviewOpen) {
    return;
  }
  const maxIndex = Math.max(0, model.sheetTotal - 1);
  const next = Math.min(Math.max(0, timesheetSheetIndex + delta), maxIndex);
  if (next === timesheetSheetIndex) {
    return;
  }
  dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SELECT_SHEET, {
    sheetIndex: next,
  });
}

function handleTimesheetWorkspaceSheetStep(delta) {
  const model = currentTimesheetWorkspaceModel();
  if (!model.ok) {
    return;
  }
  const maxIndex = Math.max(0, model.sheetTotal - 1);
  const next = Math.min(Math.max(0, timesheetSheetIndex + delta), maxIndex);
  if (next === timesheetSheetIndex) {
    return;
  }
  dispatchTimesheetCommand(TIMESHEET_BRIDGE_COMMAND.SELECT_SHEET, {
    sheetIndex: next,
  });
}

function handleTimesheetExportFormatChange() {
  timesheetExportFormat = normalizeTimesheetExportFormat(
    timesheetExportFormatEl?.value,
  );
}

function timesheetExportProgressMessage(format) {
  if (format === TIMESHEET_EXPORT_FORMAT_PNG) {
    return "PNGを作成しています…";
  }
  if (format === TIMESHEET_EXPORT_FORMAT_JPEG) {
    return "JPEGを作成しています…";
  }
  return "PDFを作成しています…";
}

async function handleTimesheetExport() {
  if (rejectReadOnlyExport()) {
    return;
  }
  if (timesheetExporting) {
    return;
  }
  const exportCutId = timesheetCutId;
  if (!exportCutId) {
    setTimesheetSheetMessage("Cutを選んでください。");
    return;
  }
  const model = timesheetModelForCut(exportCutId, timesheetLookup());
  const format = normalizeTimesheetExportFormat(timesheetExportFormat);
  timesheetExporting = true;
  updateTimesheetUi();
  let resultMessage = timesheetExportProgressMessage(format);
  setTimesheetSheetMessage(resultMessage);
  try {
    const result = await exportTimesheetCut({
      timesheetCutId: exportCutId,
      model,
      format,
      pdfFileName: session?.fileName,
      getAnnotation: getTimesheetAnnotation,
      fingerprintForSheet: (sheetIndex) =>
        currentTimesheetSourceFingerprint(exportCutId, sheetIndex),
      buildPdf: buildTimesheetPdf,
      showCellNumbers: timesheetShowCellNumbers !== false,
    });
    if (!result.ok) {
      resultMessage = result.message;
      return;
    }
    resultMessage = timesheetExportSaveMessage(
      await deliverTimesheetExportFiles(result.files, {
        format,
        downloadBlob,
      }),
    );
  } catch (error) {
    console.error(error);
    resultMessage =
      `タイムシートを書き出せませんでした。${error?.message ?? ""}`.trim();
  } finally {
    timesheetExporting = false;
    setTimesheetSheetMessage(resultMessage);
    updateTimesheetUi();
  }
}

async function handleTimesheetAllExport() {
  if (rejectReadOnlyExport()) {
    return;
  }
  if (timesheetExporting) {
    return;
  }
  const format = normalizeTimesheetExportFormat(timesheetExportFormat);
  timesheetExporting = true;
  updateTimesheetUi();
  let resultMessage = "確認しています…";
  setTimesheetSheetMessage(resultMessage);
  try {
    const lookup = timesheetLookup();
    let delivery = null;
    const result = await exportTimesheetAllCuts({
      cuts: cutStore.listAll(),
      format,
      pdfFileName: session?.fileName,
      showCellNumbers: timesheetShowCellNumbers !== false,
      modelForCut: (cutId) => timesheetModelForCut(cutId, lookup),
      getAnnotation: getTimesheetAnnotation,
      fingerprintForCutSheet: (cutId, sheetIndex) =>
        currentTimesheetSourceFingerprint(cutId, sheetIndex),
      buildAllPdf: buildTimesheetAllPdf,
      onProgress({ done, total, phase }) {
        resultMessage =
          phase === "zip" ? "ZIP作成中…" : `書き出し中 ${done} / ${total}`;
        setTimesheetSheetMessage(resultMessage);
      },
      async onFile(file) {
        delivery = await deliverTimesheetExportFiles([file], {
          format,
          downloadBlob,
        });
      },
    });
    if (!result.ok) {
      resultMessage = result.message;
      return;
    }
    resultMessage = timesheetExportSaveMessage(delivery);
  } catch (error) {
    console.error(error);
    resultMessage =
      `タイムシートを書き出せませんでした。${error?.message ?? ""}`.trim();
  } finally {
    timesheetExporting = false;
    setTimesheetSheetMessage(resultMessage);
    updateTimesheetUi();
  }
}

function setXdtsMessage(message) {
  if (xdtsMessageEl) {
    xdtsMessageEl.textContent = message ?? "";
  }
}

function resetXdtsTimesheet() {
  xdtsModel = null;
  xdtsPreviewIndex = 0;
  xdtsExporting = false;
  if (xdtsFileInput) {
    xdtsFileInput.value = "";
  }
  if (xdtsSummaryEl) {
    xdtsSummaryEl.replaceChildren();
    xdtsSummaryEl.hidden = true;
  }
  if (xdtsWarningsEl) {
    xdtsWarningsEl.replaceChildren();
    xdtsWarningsEl.hidden = true;
  }
  if (xdtsPreviewWrapEl) {
    xdtsPreviewWrapEl.hidden = true;
  }
  if (xdtsExportButton) {
    xdtsExportButton.disabled = true;
  }
  setXdtsMessage("");
}

function renderXdtsSummary() {
  if (!xdtsSummaryEl || !xdtsWarningsEl || !xdtsExportButton) {
    return;
  }
  xdtsSummaryEl.replaceChildren();
  xdtsWarningsEl.replaceChildren();
  if (!xdtsModel?.ok) {
    xdtsSummaryEl.hidden = true;
    xdtsWarningsEl.hidden = true;
    xdtsExportButton.disabled = true;
    if (xdtsPreviewWrapEl) {
      xdtsPreviewWrapEl.hidden = true;
    }
    return;
  }
  const summary = summarizeXdtsTimesheet(xdtsModel);
  const rows = [
    ["ファイル", summary.fileName],
    ["カット", summary.cut],
    ["尺", `${summary.durationLabel}（${summary.durationFrames}f）`],
    ["トラック", String(summary.trackCount)],
    ["シート", String(summary.sheetTotal)],
  ];
  for (const [label, value] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value ? String(value) : "—";
    xdtsSummaryEl.append(dt, dd);
  }
  xdtsSummaryEl.hidden = false;
  for (const item of summary.warnings ?? []) {
    const li = document.createElement("li");
    li.textContent = item;
    xdtsWarningsEl.append(li);
  }
  xdtsWarningsEl.hidden = (summary.warnings ?? []).length === 0;
  xdtsExportButton.disabled = xdtsExporting || !canExportProduction();
  paintXdtsPreview();
}

function paintXdtsPreview() {
  if (!xdtsModel?.ok || !xdtsPreviewCanvasEl) {
    return;
  }
  const maxIndex = Math.max(0, xdtsModel.sheetTotal - 1);
  xdtsPreviewIndex = Math.min(xdtsPreviewIndex, maxIndex);
  const view = buildXdtsSheetView(xdtsModel, xdtsPreviewIndex);
  paintTimesheetOnto(xdtsPreviewCanvasEl, view, 4);
  if (xdtsSheetInfoEl) {
    xdtsSheetInfoEl.textContent = `sheet ${view.sheetNumber} / ${view.sheetTotal}`;
  }
  if (xdtsPrevSheetButton) {
    xdtsPrevSheetButton.disabled = xdtsPreviewIndex <= 0;
  }
  if (xdtsNextSheetButton) {
    xdtsNextSheetButton.disabled = xdtsPreviewIndex >= maxIndex;
  }
  if (xdtsPreviewWrapEl) {
    xdtsPreviewWrapEl.hidden = false;
  }
}

function handleXdtsSheetStep(delta) {
  if (!xdtsModel?.ok) {
    return;
  }
  xdtsPreviewIndex = Math.min(
    Math.max(0, xdtsPreviewIndex + delta),
    xdtsModel.sheetTotal - 1,
  );
  paintXdtsPreview();
}

function pickXdtsFile() {
  xdtsFileInput?.click();
}

async function loadXdtsFile(file) {
  if (!file) {
    return;
  }
  try {
    const text = await file.text();
    const parsed = parseXdts(text, {
      fileName: file.name,
      byteLength: file.size,
    });
    if (!parsed.ok) {
      xdtsModel = null;
      renderXdtsSummary();
      setXdtsMessage(parsed.message);
      return;
    }
    xdtsModel = buildXdtsTimesheet(parsed);
    xdtsPreviewIndex = 0;
    renderXdtsSummary();
    setXdtsMessage("");
  } catch (error) {
    console.error(error);
    xdtsModel = null;
    renderXdtsSummary();
    setXdtsMessage(`XDTSを開けませんでした。${error?.message ?? ""}`.trim());
  }
}

async function handleXdtsOpen() {
  pickXdtsFile();
}

async function handleXdtsExport() {
  if (rejectReadOnlyExport()) {
    return;
  }
  if (xdtsExporting || !xdtsModel?.ok) {
    return;
  }
  xdtsExporting = true;
  if (xdtsExportButton) {
    xdtsExportButton.disabled = true;
  }
  setXdtsMessage("PDFを作成しています…");
  try {
    const result = await buildXdtsTimesheetPdf(xdtsModel);
    downloadBlob(
      result.blob,
      xdtsTimesheetFileName(xdtsModel.sourceName, xdtsModel.metadata.cut),
    );
    if (result.japanese && result.japanese !== "vendor/timesheet-font/NotoSansJP-subset.otf") {
      setXdtsMessage(result.japanese);
    } else {
      setXdtsMessage("");
    }
  } catch (error) {
    console.error(error);
    setXdtsMessage(
      `XDTSタイムシートPDFを作れませんでした。${error?.message ?? ""}`.trim(),
    );
  } finally {
    xdtsExporting = false;
    if (xdtsExportButton) {
      xdtsExportButton.disabled = !xdtsModel?.ok || !canExportProduction();
    }
  }
}

function renderTimelineViews() {
  renderCutTimelineStrip();
  renderMotionEditor();
  updateTimesheetUi();
}

function maybeInitSinglePanelTimeline(cut) {
  if (!canEditProduction()) {
    return;
  }
  if (!cut || cut.panelIds.length !== 1) {
    return;
  }
  if (timelineStore.getByCutId(cut.id)) {
    return;
  }
  timelineStore.create(cut.id, [
    {
      panelId: cut.panelIds[0],
      startFrame: 0,
      durationFrames: cut.durationFrames,
    },
  ]);
  markRushDirty();
  scheduleDraftSave();
}

function closeTimelineEditor() {
  timelineCutId = null;
  selectedTimelinePanelId = null;
  selectedPlacementId = null;
  syncHighlightedCutPanel();
  clearTimelineDrafts();
  timelineAddDrafts.clear();
  setTimelineMessage("");
  motionEditor.render(null);
  renderPanelPlacementEditor();
}

function selectCut(cutId, { fillForm = true, scrollIntoView = true } = {}) {
  abortConfirmedPanelDrag();
  const cut = cutStore.getById(cutId);
  if (!cut) {
    clearCutSelection();
    return;
  }
  if (selectedCutId === cut.id) {
    if (scrollIntoView) {
      renderCutList({ ensureSelectedVisible: true });
    }
    return;
  }
  if (selectedCutId !== cut.id) {
    timeJumpCandidateIndex = 0;
    timeJumpHighlightState = null;
    overlay.clearTimeJumpHighlight?.();
    setTimePdfJumpStatus("");
    if (timePdfJumpNextButton) timePdfJumpNextButton.hidden = true;
  }
  selectedCutId = cut.id;
  cutDurationEdited = false;
  timelineCutId = cut.id;
  clearTimelineDrafts();
  timelineAddDrafts.clear();
  maybeInitSinglePanelTimeline(cut);
  if (!selectedTimelinePanelId || !cut.panelIds.includes(selectedTimelinePanelId)) {
    selectedTimelinePanelId = cut.panelIds[0] ?? null;
  }
  const placement = resolvePlacementForPanel(cut, selectedTimelinePanelId, null);
  selectedPlacementId = placement?.id ?? null;
  syncHighlightedCutPanel();
  setTimelineMessage("");
  if (fillForm) {
    fillDetailForm(cut);
  }
  if (!synchronizingCutSelection) {
    applyTimesheetWorkspaceCutPlan(
      planTimesheetWorkspaceCutSync({
        selectedCutId: cut.id,
        timesheetCutId,
        nextCutId: cut.id,
        hasCut: (id) => Boolean(cutStore.getById(id)),
      }),
    );
  }
  renderCutList({ ensureSelectedVisible: scrollIntoView, reuseRows: true });
  renderCutDetail();
  syncCutRegisterButtons();
  renderTimelineViews();
  const thumbPanelId = cutListThumbnailPanelId(cut);
  if (thumbPanelId) {
    requestCutListThumbnail(panelStore.getById(thumbPanelId), THUMBNAIL_PRIORITY.SELECTED);
  }
  for (const panelId of cut.panelIds) {
    requestThumbnail(panelStore.getById(panelId), THUMBNAIL_PRIORITY.SELECTED);
  }
  if (rushPlaybackScope === PLAYBACK_SCOPE_CUT && rushPlayer.hasSnapshot()) {
    applyRushPlaybackScope(PLAYBACK_SCOPE_CUT);
    renderRush();
  }
}

function fillDetailForm(cut) {
  detailCutNumberInput.value = cut.cutNumber;
  const sidecar = provisionalDevSession?.metaByCutId?.get?.(cut.id)?.numberSidecar;
  detailCutNumberInput.title = numberInputTitle(sidecar);
  applyDurationParts(
    detailCutDurationSecondsInput,
    detailCutDurationFramesInput,
    detailCutDurationInput,
    cut.durationFrames,
  );
}

function clearCutSelection() {
  abortConfirmedPanelDrag();
  selectedCutId = null;
  cutDurationEdited = false;
  timeJumpCandidateIndex = 0;
  timeJumpHighlightState = null;
  overlay.clearTimeJumpHighlight?.();
  setTimePdfJumpStatus("");
  if (timePdfJumpNextButton) timePdfJumpNextButton.hidden = true;
  closeTimelineEditor();
  detailCutNumberInput.value = "";
  applyDurationParts(
    detailCutDurationSecondsInput,
    detailCutDurationFramesInput,
    detailCutDurationInput,
    "",
  );
  renderCutList();
  renderCutDetail();
  renderTimelineViews();
  syncCutRegisterButtons();
  if (rushPlaybackScope === PLAYBACK_SCOPE_CUT && rushPlayer.hasSnapshot()) {
    applyRushPlaybackScope(PLAYBACK_SCOPE_CUT);
    renderRush();
  }
}

function createTimelineThumbEl(panelId) {
  const wrap = document.createElement("div");
  wrap.className = "timeline-row-thumb";
  const cached = thumbnailCache.get(panelId);
  if (cached?.url) {
    const image = document.createElement("img");
    image.alt = "Panel のプレビュー";
    image.src = cached.url;
    wrap.append(image);
  } else {
    wrap.textContent = "…";
  }
  return wrap;
}

function addTimelinePlacement(cutId, panelId, rawValue) {
  const cut = cutStore.getById(cutId);
  if (!cut) {
    setTimelineMessage("Cutが見つかりません。");
    return;
  }
  const parsed = parseStartFrameInput(rawValue);
  if (!parsed.ok) {
    setTimelineMessage(parsed.message);
    return;
  }
  addPlacementWithHistory(cut, {
    panelId,
    startFrame: parsed.startFrame,
  });
}

function deleteTimelinePlacement(cutId, placementId) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const cut = cutStore.getById(cutId);
  if (!cut) {
    setTimelineMessage("Cutが見つかりません。");
    return;
  }
  const previous = timelineStore.getPlacementById(cutId, placementId);
  if (!previous) {
    return;
  }
  const result = timelineStore.removePlacement(cutId, placementId);
  if (!result.ok) {
    setTimelineMessage(result.message);
    return;
  }
  timelineDrafts.delete(placementId);
  timelineDurationDrafts.delete(placementId);
  if (selectedPlacementId === placementId) {
    selectedPlacementId = null;
  }
  setTimelineMessage("");
  refreshTimelineUi();
  history.push({
    label: "placementを削除",
    undo() {
      const currentCut = cutStore.getById(cutId);
      const restored = timelineStore.addPlacement(
        cutId,
        {
          id: previous.id,
          panelId: previous.panelId,
          startFrame: previous.startFrame,
          durationFrames: previous.durationFrames,
        },
        currentCut,
      );
      if (!restored.ok) {
        setTimelineMessage(restored.message);
        return;
      }
      rememberPlacementDrafts(previous);
      selectTimelinePlacement({
        placementId: previous.id,
        panelId: previous.panelId,
      });
      setTimelineMessage("");
      refreshTimelineUi();
    },
    redo() {
      timelineStore.removePlacement(cutId, previous.id);
      forgetPlacementDrafts(previous.id);
      if (selectedPlacementId === previous.id) {
        selectedPlacementId = null;
      }
      refreshTimelineUi();
    },
  });
  updateHistoryButtons();
}

function holdHintText(raw) {
  const parsed = parseHoldFrames(raw);
  if (!parsed.ok) {
    return "";
  }
  return `= ${formatFrameTime(parsed.holdFrames)}`;
}

function syncRepeatHoldHint() {
  const hint = holdHintText(repeatHoldRaw);
  if (cutTimelineRepeatHintEl) {
    cutTimelineRepeatHintEl.textContent = hint;
  }
  if (
    cutTimelineRepeatHoldInput &&
    document.activeElement !== cutTimelineRepeatHoldInput
  ) {
    cutTimelineRepeatHoldInput.value = repeatHoldRaw;
  }
}

function syncCutTimelineOps(editable = canEditProduction()) {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  const selectedPlacement =
    cut && selectedPlacementId
      ? timelineStore.getPlacementById(cut.id, selectedPlacementId)
      : null;
  if (cutTimelineDeleteButton) {
    cutTimelineDeleteButton.disabled = !editable || !selectedPlacement;
  }
  if (cutTimelineRepeatHoldInput) {
    cutTimelineRepeatHoldInput.disabled = !editable || !cut;
  }
  if (cutTimelineRepeatApplyButton) {
    cutTimelineRepeatApplyButton.disabled = !editable || !cut;
  }
  const evenPlaceButton = cutTimelineStripEl?.querySelector(
    "[data-role='even-place']",
  );
  if (evenPlaceButton) {
    evenPlaceButton.disabled = !editable || !cut;
  }
}

function deleteSelectedTimelinePlacement() {
  if (!selectedCutId || !selectedPlacementId) {
    return;
  }
  deleteTimelinePlacement(selectedCutId, selectedPlacementId);
}

function resolveEvenPlaceSelection(placements) {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (
    selectedTimelinePanelId &&
    cut &&
    !cut.panelIds.includes(selectedTimelinePanelId)
  ) {
    selectedTimelinePanelId = null;
  }
  const match = (placements ?? []).find(
    (item) => item.panelId === selectedTimelinePanelId,
  );
  selectedPlacementId = match?.id ?? null;
}

function commitAuthorizedEvenPlacement() {
  return runEvenPanelPlaceFromUi({
    selectedCutId,
    cutStore,
    timelineStore,
    history,
    authorized: true,
    getCut: (cutId) => cutStore.getById(cutId),
    onMessage: setTimelineMessage,
    onChange({ placements, ok, message }) {
      if (ok === false) {
        setTimelineMessage(message || "Timelineを戻せませんでした。");
        return;
      }
      clearTimelineDrafts();
      resolveEvenPlaceSelection(placements);
      setTimelineMessage("");
      refreshTimelineUi();
    },
  });
}

function applyEvenPlacementToSelectedCut() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (evenPlaceConfirm?.isOpen()) {
    return;
  }
  const preview = inspectEvenPanelPlaceFromUi({
    selectedCutId,
    cutStore,
    timelineStore,
    onMessage: setTimelineMessage,
  });
  if (!preview.ok) {
    return;
  }
  if (preview.needsConfirm) {
    evenPlaceConfirm?.open();
    return;
  }
  commitAuthorizedEvenPlacement();
}

async function applyRepeat() {
  if (applyRepeatPending) {
    return;
  }
  if (rejectReadOnlyEdit()) {
    return;
  }
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut) {
    setTimelineMessage("Cutが見つかりません。");
    return;
  }
  const parsed = parseHoldFrames(repeatHoldRaw);
  if (!parsed.ok) {
    setTimelineMessage(parsed.message);
    return;
  }
  const expanded = expandRepeat(
    cut.panelIds,
    parsed.holdFrames,
    cut.durationFrames,
  );
  if (!expanded.ok) {
    setTimelineMessage(expanded.message);
    return;
  }
  const before = clonePlacementList(
    timelineStore.getByCutId(cut.id)?.placements ?? [],
  );
  if (before.length > 0) {
    const projectId = currentProjectId;
    const sessionToken = session;
    applyRepeatPending = true;
    let confirmed = false;
    try {
      confirmed = await requestProjectConfirm(
        "現在の Timeline を置き換えます。Undo で戻せます。",
        "続ける",
      );
    } finally {
      applyRepeatPending = false;
    }
    if (!confirmed) {
      return;
    }
    if (rejectReadOnlyEdit()) {
      return;
    }
    if (session !== sessionToken || currentProjectId !== projectId) {
      return;
    }
    if (selectedCutId !== cut.id || !cutStore.getById(cut.id)) {
      return;
    }
  }
  const result = timelineStore.replacePlacements(cut.id, expanded.placements, cut);
  if (!result.ok) {
    setTimelineMessage(result.message);
    return;
  }
  const after = clonePlacementList(result.timeline.placements);
  clearTimelineDrafts();
  selectedPlacementId = after[0]?.id ?? null;
  if (after[0]) {
    selectedTimelinePanelId = after[0].panelId;
  }
  setTimelineMessage("");
  refreshTimelineUi();
  history.push({
    label: "Repeat",
    undo() {
      const restored = timelineStore.restorePlacements(cut.id, before, cut);
      if (!restored.ok) {
        setTimelineMessage(restored.message);
        return;
      }
      clearTimelineDrafts();
      selectedPlacementId = before[0]?.id ?? null;
      refreshTimelineUi();
    },
    redo() {
      const restored = timelineStore.restorePlacements(cut.id, after, cut);
      if (!restored.ok) {
        setTimelineMessage(restored.message);
        return;
      }
      clearTimelineDrafts();
      selectedPlacementId = after[0]?.id ?? null;
      refreshTimelineUi();
    },
  });
  updateHistoryButtons();
}

function rememberCreatedCutNumber(cutNumber) {
  const value = normalizeCutNumber(cutNumber);
  if (/^\d+$/.test(value)) {
    lastCreatedNumericCutNumber = value;
  }
}

function forgetCreatedCutNumberIfMissing() {
  if (
    lastCreatedNumericCutNumber &&
    !cutStore.hasCutNumber(lastCreatedNumericCutNumber)
  ) {
    lastCreatedNumericCutNumber = null;
  }
}

function fillNewCutNumberDefault({ force = false } = {}) {
  forgetCreatedCutNumberIfMissing();
  if (!cutNumberInput) {
    return;
  }
  const next = proposeNextCutNumber({
    cutNumbers: cutStore.listAll().map((cut) => cut.cutNumber),
    lastCreatedNumeric: lastCreatedNumericCutNumber,
  });
  const current = cutNumberInput.value;
  if (force || current === "" || current === lastFilledCutNumberProposal) {
    cutNumberInput.value = next;
    lastFilledCutNumberProposal = next;
  }
}

function resetCutForm() {
  fillNewCutNumberDefault({ force: true });
  applyNewCutDurationDefault({ force: true });
  cutDurationEdited = false;
}

function syncCutOrderButtons() {
  cutOrderNumberButton?.setAttribute("aria-pressed", cutListMode === "number" ? "true" : "false");
  cutOrderPdfButton?.setAttribute("aria-pressed", cutListMode === "pdf" ? "true" : "false");
}

function setCutListMode(mode) {
  const next = mode === "pdf" ? "pdf" : "number";
  if (next === cutListMode) return;
  cutListMode = next;
  syncCutOrderButtons();
  renderCutList({ ensureSelectedVisible: true });
  markRushDirty();
  scheduleDraftSave();
}

function syncCutRegisterButtons() {
  const selected = Boolean(selectedCutId && cutStore.getById(selectedCutId));
  if (cutInsertButton) cutInsertButton.disabled = !selected;
  if (cutAddButton) cutAddButton.disabled = false;
}

function registerNumberWasHandEdited(cutNumber) {
  return String(cutNumber ?? "") !== String(lastFilledCutNumberProposal ?? "");
}

function currentPanelListItems() {
  return composePanelListItems({
    drafts: autoAcquireDrafts,
    tailPanels: panelStore.listInRegistrationOrder().filter((panel) => isMediaPanel(panel)),
  });
}

const CUT_LIST_THUMB_PREFIX = "cut-list:";

function cutListThumbCacheId(panelId) {
  return panelId ? `${CUT_LIST_THUMB_PREFIX}${panelId}` : "";
}

function parseCutListThumbCacheId(cacheId) {
  const value = String(cacheId ?? "");
  if (!value.startsWith(CUT_LIST_THUMB_PREFIX)) {
    return null;
  }
  return value.slice(CUT_LIST_THUMB_PREFIX.length) || null;
}

function thumbnailSubjectExists(panelId) {
  const cutListPanelId = parseCutListThumbCacheId(panelId);
  if (cutListPanelId) {
    return panelExists(cutListPanelId);
  }
  const draftId = parseDraftListId(panelId);
  if (draftId) {
    return Boolean(findDraft(autoAcquireDrafts, draftId));
  }
  return panelExists(panelId);
}

function requestCutListThumbnail(panel, priority = THUMBNAIL_PRIORITY.VISIBLE) {
  if (!panel?.id) {
    return;
  }
  requestThumbnail(
    {
      ...panel,
      id: cutListThumbCacheId(panel.id),
    },
    priority,
  );
}

function requestDraftThumbnail(draft, priority = THUMBNAIL_PRIORITY.VISIBLE) {
  const panel = draftToPanelLike(draft);
  if (!panel) {
    return;
  }
  requestThumbnail(panel, priority);
}

function invalidateDraftThumbnail(draftId) {
  const id = draftListId(draftId);
  if (!id) {
    return;
  }
  cancelQueuedThumbnail(id);
  thumbnailCache.delete(id);
  failedThumbnailIds.delete(id);
}

function clearDraftThumbnails() {
  for (const key of thumbnailCache.keys()) {
    if (!parseDraftListId(key)) {
      continue;
    }
    cancelQueuedThumbnail(key);
    thumbnailCache.delete(key);
    failedThumbnailIds.delete(key);
  }
}

let draftThumbRefreshTimer = 0;
function scheduleDraftThumbnailRefresh(draftId) {
  window.clearTimeout(draftThumbRefreshTimer);
  draftThumbRefreshTimer = window.setTimeout(() => {
    const draft = findDraft(autoAcquireDrafts, draftId);
    if (!draft) {
      return;
    }
    invalidateDraftThumbnail(draftId);
    requestDraftThumbnail(draft, THUMBNAIL_PRIORITY.SELECTED);
    renderPanelList();
  }, 80);
}

function ensurePanelListDraftVisible(draftId) {
  if (!panelListEl || !draftId) {
    return;
  }
  const index = listItemIndexByDraftId(currentPanelListItems(), draftId);
  if (index < 0) {
    return;
  }
  const nextTop = scrollTopForIndex(index, {
    viewportHeight: panelListEl.clientHeight || 224,
    itemHeight: PANEL_ROW_HEIGHT_PX,
    currentScrollTop: panelListEl.scrollTop,
  });
  if (nextTop !== panelListEl.scrollTop) {
    panelListEl.scrollTop = nextTop;
  }
}

function scrollSelectedDraftListItemIntoView() {
  if (!panelListEl || !selectedDraftId) {
    return;
  }
  ensurePanelListDraftVisible(selectedDraftId);
  const item = panelListEl.querySelector(
    `.panel-item[data-draft-id="${selectedDraftId}"]`,
  );
  item?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

async function selectProvisionalListDraft(draftId) {
  const draft = findDraft(autoAcquireDrafts, draftId);
  if (!draft) {
    return;
  }
  selectedDraftId = draft.id;
  overlay.setSelectedDraftId(selectedDraftId);
  const alreadyShowing =
    Boolean(session) &&
    draft.pageNumber === session.currentPage &&
    viewer.getLastRenderedPage() === draft.pageNumber;
  if (alreadyShowing) {
    refreshAcquireDraftOverlay();
    renderPanelList();
    scrollSelectedDraftListItemIntoView();
    updatePlaceUi();
    return;
  }
  await goToPage(draft.pageNumber);
  renderPanelList();
  scrollSelectedDraftListItemIntoView();
  updatePlaceUi();
}

function thumbnailStatus(panelId) {
  if (thumbnailCache.has(panelId)) {
    return "ready";
  }
  if (failedThumbnailIds.has(panelId)) {
    return "error";
  }
  if (thumbnailQueue.isInFlight(panelId)) {
    return "generating";
  }
  if (thumbnailQueue.isQueued(panelId)) {
    return "queued";
  }
  return "idle";
}

function createThumbnailEl(panel) {
  const wrap = document.createElement("div");
  wrap.className = "panel-thumb";
  const cached = thumbnailCache.get(panel.id);

  if (cached?.url) {
    const image = document.createElement("img");
    image.alt = `${panelSourceLabel(panel)} の Panel プレビュー`;
    image.src = cached.url;
    wrap.append(image);
    return wrap;
  }

  const status = document.createElement("p");
  status.className = "panel-thumb-status";
  const kind = thumbnailStatus(panel.id);
  if (missingMediaIds.has(panel.id) || (isMediaPanel(panel) && !panelMediaStore.has(panel.id))) {
    status.classList.add("is-error");
    status.textContent = "画像を復元できませんでした";
  } else if (kind === "error") {
    status.classList.add("is-error");
    status.textContent = "画像を作れませんでした";
  } else if (kind === "generating") {
    status.textContent = "生成中…";
  } else if (kind === "queued") {
    status.textContent = "生成待ち";
  } else {
    status.textContent = "プレビュー未生成";
  }
  wrap.append(status);
  return wrap;
}

function panelDeletionReferences() {
  return {
    cuts: cutStore.listAll(),
    timelineReferenced: id => timelineStore.hasPanelReference(id),
    motions: motionStore.listAll(),
  };
}

function renderPanelPool() {
  const list = document.querySelector("#panel-pool");
  if (!list) return;
  list.replaceChildren();
  const counts = document.querySelector("#panel-pool-counts");
  if (counts) counts.textContent = "";
}

function createConfirmedMaterialItemEl(listItem, currentPage) {
  const panel = listItem.panel;
  const item = document.createElement("li");
  item.className = "panel-item is-confirmed";
  item.dataset.panelId = panel.id;
  if (Number.isInteger(panel.pageNumber) && panel.pageNumber === currentPage) {
    item.classList.add("is-current-page");
  }
  const references = panelDeletionReferences();
  const owned = new Set(references.cuts.flatMap((cut) => cut.panelIds ?? []));
  const available = !owned.has(panel.id);
  const select = document.createElement("input");
  select.type = "checkbox";
  select.className = "panel-select";
  select.checked = selectedPoolPanelIds.has(panel.id);
  select.disabled = !canEditProduction() || !available;
  select.title = "Cutへ所属させる";
  select.setAttribute("aria-label", "Cutへ所属させる");
  select.addEventListener("change", () => {
    if (select.checked) selectedPoolPanelIds.add(panel.id);
    else selectedPoolPanelIds.delete(panel.id);
    updateCutFormTarget();
  });
  const pageEl = document.createElement("span");
  pageEl.className = "panel-page";
  pageEl.textContent = panelSourceLabel(panel);
  const actions = document.createElement("div");
  actions.className = "panel-item-actions";
  const exporting = panelExportBusy.has(panel.id);
  const exportable = canExportProduction();
  const editable = canEditProduction();
  function actionButton(text, handler, disabled, title = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.disabled = disabled;
    button.title = title;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      handler();
    });
    actions.append(button);
  }
  actionButton(exporting ? "書き出し中…" : "PNG", () => handleExportPanelImage(panel.id, "png"), !exportable || exporting);
  actionButton("JPEG", () => handleExportPanelImage(panel.id, "jpeg"), !exportable || exporting);
  if (panel.source === "upload") {
    actionButton("差し替え", () => handleReplaceUpload(panel.id), !editable || exporting);
  }
  if (panel.source === "drawing") {
    actionButton("再編集", () => handleEditDrawing(panel.id), !editable || exporting);
  }
  const reason = panelDeleteBlockReason(panel.id, references);
  actionButton("削除", () => deletePanel(panel.id), !editable || exporting || Boolean(reason), reason || "このPanelと画像を削除（Undo可能）");
  item.append(select, pageEl, actions, createThumbnailEl(panel));
  return item;
}

function createProvisionalPanelItemEl(listItem, currentPage) {
  const draft = listItem.draft;
  const item = document.createElement("li");
  item.className = "panel-item is-provisional";
  item.dataset.draftId = draft.id;
  if (draft.pageNumber === currentPage) {
    item.classList.add("is-current-page");
  }
  if (draft.id === selectedDraftId) {
    item.classList.add("is-selected");
  }

  const select = document.createElement("input");
  select.type = "checkbox";
  select.className = "panel-select";
  select.checked = selectedDraftIdsForCut.has(draft.id);
  select.disabled = !canEditProduction();
  select.title = "Cutへ所属させる";
  select.setAttribute("aria-label", "Cutへ所属させる");
  select.addEventListener("change", () => {
    if (select.checked) {
      selectedDraftIdsForCut.add(draft.id);
    } else {
      selectedDraftIdsForCut.delete(draft.id);
    }
    updateCutFormTarget();
  });

  const idEl = document.createElement("span");
  idEl.className = "panel-id";
  if (isResearchAcquireHost()) {
    idEl.textContent = draft.id;
    idEl.title = draft.id;
  } else {
    idEl.hidden = true;
  }

  const pageEl = document.createElement("span");
  pageEl.className = "panel-page";
  pageEl.textContent = panelSourceLabel(listItem.panel);

  const actions = document.createElement("div");
  actions.className = "panel-item-actions";
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "削除";
  deleteButton.disabled = !canEditProduction();
  deleteButton.addEventListener("click", (event) => {
    event.stopPropagation();
    selectedDraftId = draft.id;
    deleteSelectedProvisionalFrame();
  });
  actions.append(deleteButton);

  item.append(select, pageEl, actions, idEl, createThumbnailEl(listItem.panel));
  return item;
}

function renderProvisionalPanelWindow() {
  bindPanelListOnce();
  const currentPage = session?.currentPage ?? null;
  const items = currentPanelListItems();
  const pageCount = countListItemsOnPage(items, currentPage);
  const candidates = document.querySelector("#material-candidates");
  if (candidates) {
    candidates.hidden = false;
  }
  if (panelCountsEl) {
    panelCountsEl.hidden = false;
    panelCountsEl.textContent = `全${items.length}件 / このページ${pageCount}件`;
  }
  panelListEl.style.height = `${Math.min(items.length * PANEL_ROW_HEIGHT_PX, 224)}px`;
  const viewportHeight = panelListEl.clientHeight || 224;
  const scrollTop = panelListEl.scrollTop;
  const windowRange = visibleRange({
    scrollTop,
    viewportHeight,
    itemCount: items.length,
    itemHeight: PANEL_ROW_HEIGHT_PX,
  });
  panelListEl.replaceChildren();
  panelListEl.append(createVirtualSpacer(windowRange.padTop));

  for (let index = windowRange.start; index < windowRange.end; index += 1) {
    const listItem = items[index];
    panelListEl.append(
      listItem.kind === LIST_KIND_CONFIRMED
        ? createConfirmedMaterialItemEl(listItem, currentPage)
        : createProvisionalPanelItemEl(listItem, currentPage),
    );
  }
  panelListEl.append(createVirtualSpacer(windowRange.padBottom));
  panelListEl.scrollTop = scrollTop;
}

function renderPanelList() {
  renderPanelPool();
  renderProvisionalPanelWindow();
  updateCutFormTarget();
}

function bindCutMembersOnce() {
  if (cutMembersListenersBound || !cutMembersEl) {
    return;
  }
  cutMembersListenersBound = true;
  cutMembersEl.addEventListener("click", (event) => {
    if (suppressConfirmedPanelDragClick) {
      return;
    }
    if (event.target.closest("button")) {
      return;
    }
    const row = event.target.closest(".cut-member[data-panel-id]");
    if (!row?.dataset.panelId) {
      return;
    }
    selectTimelinePanel(row.dataset.panelId);
  });
}

function refreshConfirmedPanelOrderUi() {
  renderCutList();
  renderCutDetail();
  renderTimelineViews();
}

function commitSelectedCutPanelOrder({ cutId, panelId, delta, insertIndex }) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const result = commitConfirmedPanelReorder({
    cutStore,
    cutId,
    panelId,
    delta,
    insertIndex,
    selectedCutId,
    history,
    onChange() {
      if (
        selectedCutId === cutId &&
        selectedTimelinePanelId &&
        !cutStore.getById(cutId)?.panelIds.includes(selectedTimelinePanelId)
      ) {
        selectedTimelinePanelId = panelId;
      }
      setCutMessage("");
      refreshConfirmedPanelOrderUi();
    },
  });
  if (!result.ok) {
    return;
  }
  updateHistoryButtons();
}

function moveConfirmedPanelInSelectedCut(cutId, panelId, delta) {
  commitSelectedCutPanelOrder({ cutId, panelId, delta });
}

function confirmedPanelRowCenters() {
  return [...(cutMembersEl?.querySelectorAll(".cut-member") ?? [])].map((row) => {
    const box = row.getBoundingClientRect();
    return box.top + box.height / 2;
  });
}

function paintConfirmedPanelDrag(panelId, insertIndex, { listActive = true } = {}) {
  const rows = [...(cutMembersEl?.querySelectorAll(".cut-member") ?? [])];
  cutMembersEl?.classList.add("is-reordering");
  rows.forEach((row, index) => {
    row.classList.toggle("is-dragging", row.dataset.panelId === panelId);
    row.classList.toggle("is-drop-before", listActive && index === insertIndex);
  });
  cutMembersEl?.classList.toggle("is-drop-end", listActive && insertIndex === rows.length);
}

function clearConfirmedPanelDragPaint() {
  cutMembersEl?.classList.remove("is-reordering", "is-drop-end");
  cutMembersEl?.querySelectorAll(".cut-member").forEach((row) => {
    row.classList.remove("is-dragging", "is-drop-before");
  });
}

function abortConfirmedPanelDrag() {
  const state = confirmedPanelDragState;
  confirmedPanelDragState = null;
  clearConfirmedPanelDragSelecting();
  if (!state) {
    clearConfirmedPanelDragGhost();
    return;
  }
  state.handle.removeEventListener("pointermove", onConfirmedPanelDragMove);
  state.handle.removeEventListener("pointerup", onConfirmedPanelDragUp);
  state.handle.removeEventListener("pointercancel", onConfirmedPanelDragCancel);
  state.handle.removeEventListener("lostpointercapture", onConfirmedPanelDragLost);
  window.removeEventListener("pointermove", onConfirmedPanelDragMove, true);
  window.removeEventListener("pointerup", onConfirmedPanelDragUp, true);
  window.removeEventListener("pointercancel", onConfirmedPanelDragCancel, true);
  window.removeEventListener("keydown", onConfirmedPanelDragKeydown);
  try {
    state.handle.releasePointerCapture(state.pointerId);
  } catch {
    // already released
  }
  clearConfirmedPanelDragPaint();
  clearConfirmedPanelDragGhost();
  cutTimelineEditor.clearDropPreview();
}

function suppressNextTimelineInsertClick() {
  suppressTimelineInsertClick = true;
  const clear = () => {
    suppressTimelineInsertClick = false;
    window.removeEventListener("click", clear, true);
  };
  window.addEventListener("click", clear, true);
}

function suppressNextConfirmedPanelDragClick() {
  suppressConfirmedPanelDragClick = true;
  const clear = () => {
    suppressConfirmedPanelDragClick = false;
    window.removeEventListener("click", clear, true);
  };
  window.addEventListener("click", clear, true);
}

function confirmedPanelDropTarget(clientX, clientY) {
  const handle = confirmedPanelDragState?.handle ?? null;
  const doc = handle?.ownerDocument ?? document;
  const hit = hitElementFromPoint(clientX, clientY, {
    ignoreEl: handle,
    elementFromPoint: doc.elementFromPoint?.bind(doc),
    elementsFromPoint: doc.elementsFromPoint?.bind(doc),
  });
  return resolveConfirmedPanelDropDestination(clientX, clientY, {
    hitEl: hit,
    ignoreEl: handle,
    listRect: cutMembersEl?.getBoundingClientRect() ?? null,
    timelineRect:
      cutTimelineStripEl?.querySelector("[data-role='scroll']")?.getBoundingClientRect() ??
      cutTimelineStripEl?.querySelector("[data-role='track']")?.getBoundingClientRect() ??
      null,
  });
}

function isSelectedCutDropFrameOccupied(frame) {
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut) {
    return true;
  }
  return isConfirmedPanelTimelineFrameOccupied(timelineStore.rangesFor(cut), frame);
}

function showConfirmedPanelDragGhost(sourceEl, clientX, clientY) {
  clearConfirmedPanelDragGhost();
  const ghost = document.createElement("div");
  ghost.className = "cut-member-drag-ghost";
  ghost.setAttribute("aria-hidden", "true");
  const img = sourceEl?.closest?.(".cut-member")?.querySelector(".cut-member-thumb img");
  if (img?.src) {
    const clone = document.createElement("img");
    clone.alt = "";
    clone.draggable = false;
    clone.src = img.src;
    ghost.append(clone);
  }
  document.body.append(ghost);
  confirmedPanelDragGhostEl = ghost;
  applyConfirmedPanelDragGhostPosition(ghost.style, clientX, clientY);
}

function moveConfirmedPanelDragGhost(clientX, clientY) {
  if (!confirmedPanelDragGhostEl) {
    return;
  }
  applyConfirmedPanelDragGhostPosition(
    confirmedPanelDragGhostEl.style,
    clientX,
    clientY,
  );
}

function clearConfirmedPanelDragGhost() {
  confirmedPanelDragGhostEl?.remove();
  confirmedPanelDragGhostEl = null;
}

function onConfirmedPanelDragSelectStart(event) {
  event.preventDefault();
}

function setConfirmedPanelDragSelecting(active) {
  document.documentElement.classList.toggle("confirmed-panel-drag-active", active);
  if (active) {
    window.addEventListener("selectstart", onConfirmedPanelDragSelectStart, true);
    window.getSelection()?.removeAllRanges();
    return;
  }
  window.removeEventListener("selectstart", onConfirmedPanelDragSelectStart, true);
}

function clearConfirmedPanelDragSelecting() {
  setConfirmedPanelDragSelecting(false);
}

function activateConfirmedPanelDrag(event) {
  const state = confirmedPanelDragState;
  if (!state || state.active) {
    return;
  }
  state.active = true;
  setConfirmedPanelDragSelecting(true);
  showConfirmedPanelDragGhost(state.handle, event.clientX, event.clientY);
  paintConfirmedPanelDrag(state.session.panelId, state.session.insertIndex);
}

function onConfirmedPanelDragKeydown(event) {
  if (event.key !== "Escape") {
    return;
  }
  event.preventDefault();
  abortConfirmedPanelDrag();
}

function onConfirmedPanelDragMove(event) {
  if (!confirmedPanelDragState || event.pointerId !== confirmedPanelDragState.pointerId) {
    return;
  }
  if (!confirmedPanelDragState.active) {
    if (
      !hasConfirmedPanelDragMoved(
        confirmedPanelDragState.startX,
        confirmedPanelDragState.startY,
        event.clientX,
        event.clientY,
      )
    ) {
      return;
    }
    activateConfirmedPanelDrag(event);
  }
  event.preventDefault();
  moveConfirmedPanelDragGhost(event.clientX, event.clientY);
  const destination = confirmedPanelDropTarget(event.clientX, event.clientY);
  const insertIndex = insertIndexFromRowCenters(
    confirmedPanelRowCenters(),
    event.clientY,
  );
  confirmedPanelDragState.session.insertIndex = insertIndex;
  if (destination === CONFIRMED_PANEL_DROP_TIMELINE) {
    const frame = cutTimelineEditor.frameAtClientX(event.clientX);
    cutTimelineEditor.setDropPreview(frame, {
      valid: !isSelectedCutDropFrameOccupied(frame),
    });
    paintConfirmedPanelDrag(confirmedPanelDragState.session.panelId, insertIndex, {
      listActive: false,
    });
    return;
  }
  cutTimelineEditor.clearDropPreview();
  paintConfirmedPanelDrag(confirmedPanelDragState.session.panelId, insertIndex, {
    listActive: destination === CONFIRMED_PANEL_DROP_LIST,
  });
}

function onConfirmedPanelDragCancel(event) {
  if (!confirmedPanelDragState || event.pointerId !== confirmedPanelDragState.pointerId) {
    return;
  }
  abortConfirmedPanelDrag();
}

function onConfirmedPanelDragLost(event) {
  if (!confirmedPanelDragState || event.pointerId !== confirmedPanelDragState.pointerId) {
    return;
  }
  // Pointer capture may be lost when leaving the source; window listeners keep the session.
}

function onConfirmedPanelDragUp(event) {
  if (!confirmedPanelDragState || event.pointerId !== confirmedPanelDragState.pointerId) {
    return;
  }
  const state = confirmedPanelDragState;
  if (!state.active) {
    abortConfirmedPanelDrag();
    return;
  }
  const destination = confirmedPanelDropTarget(event.clientX, event.clientY);
  const insertIndex = insertIndexFromRowCenters(
    confirmedPanelRowCenters(),
    event.clientY,
  );
  const frame = cutTimelineEditor.frameAtClientX(event.clientX);
  abortConfirmedPanelDrag();
  suppressNextTimelineInsertClick();
  suppressNextConfirmedPanelDragClick();
  if (destination === CONFIRMED_PANEL_DROP_TIMELINE) {
    const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
    const occupied = isSelectedCutDropFrameOccupied(frame);
    const resolved = resolveConfirmedPanelTimelineDrop(state.session, {
      selectedCutId,
      startFrame: frame,
      occupied,
    });
    if (!resolved.ok || !cut) {
      return;
    }
    addPlacementWithHistory(cut, {
      panelId: resolved.panelId,
      startFrame: resolved.startFrame,
    });
    return;
  }
  if (destination !== CONFIRMED_PANEL_DROP_LIST) {
    return;
  }
  const resolved = resolveConfirmedPanelDrag(state.session, {
    insertIndex,
    selectedCutId,
  });
  if (!resolved.ok) {
    clearConfirmedPanelDragPaint();
    return;
  }
  commitSelectedCutPanelOrder({
    cutId: resolved.cutId,
    panelId: resolved.panelId,
    insertIndex: resolved.insertIndex,
  });
}

function beginConfirmedPanelDrag(event, cutId, panelId, handle) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (!isConfirmedPanelDragSource(handle)) {
    return;
  }
  if (event.pointerType === "mouse" && event.button !== 0) {
    return;
  }
  if (confirmedPanelDragState) {
    abortConfirmedPanelDrag();
  }
  const cut = cutStore.getById(cutId);
  if (!cut || selectedCutId !== cutId || !cut.panelIds.includes(panelId)) {
    return;
  }
  const fromIndex = cut.panelIds.indexOf(panelId);
  if (fromIndex < 0) {
    return;
  }
  const fromHandle = Boolean(handle.closest(".cut-member-drag"));
  if (fromHandle) {
    event.preventDefault();
    event.stopPropagation();
  }
  closeInsertMenu();
  const session = createConfirmedPanelDragSession({
    cutId,
    panelId,
    fromIndex,
    panelIds: cut.panelIds,
  });
  confirmedPanelDragState = {
    session,
    pointerId: event.pointerId,
    handle,
    startX: event.clientX,
    startY: event.clientY,
    active: false,
  };
  handle.addEventListener("pointermove", onConfirmedPanelDragMove);
  handle.addEventListener("pointerup", onConfirmedPanelDragUp);
  handle.addEventListener("pointercancel", onConfirmedPanelDragCancel);
  handle.addEventListener("lostpointercapture", onConfirmedPanelDragLost);
  window.addEventListener("pointermove", onConfirmedPanelDragMove, true);
  window.addEventListener("pointerup", onConfirmedPanelDragUp, true);
  window.addEventListener("pointercancel", onConfirmedPanelDragCancel, true);
  window.addEventListener("keydown", onConfirmedPanelDragKeydown);
  try {
    handle.setPointerCapture(event.pointerId);
  } catch {
    abortConfirmedPanelDrag();
    return;
  }
  if (fromHandle) {
    activateConfirmedPanelDrag(event);
  }
}

function createCutMemberEl(cutId, listItem) {
  const cut = cutStore.getById(cutId);
  const panelId = listItem.panelId;
  const panel = listItem.panel;
  const item = document.createElement("li");
  item.className = "cut-member";
  item.dataset.panelId = panelId;
  if (listItem.missing) {
    item.classList.add("is-missing");
  }
  if (selectedTimelinePanelId === panelId) {
    item.classList.add("is-selected");
  }

  const dragHandle = document.createElement("button");
  dragHandle.type = "button";
  dragHandle.className = "cut-member-drag";
  dragHandle.textContent = "::";
  dragHandle.setAttribute("aria-label", "このPanelを並べ替え");
  dragHandle.disabled = !canEditProduction();
  dragHandle.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    beginConfirmedPanelDrag(event, cutId, panelId, dragHandle);
  });
  dragHandle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  item.append(dragHandle);

  const mark = formatPanelNumberMark(cutPanelNumber(cut, panelId));
  const cached = !listItem.missing ? thumbnailCache.get(panelId) : null;
  const thumb = document.createElement("span");
  thumb.className = "cut-member-thumb";
  if (cached?.url) {
    const image = document.createElement("img");
    image.alt = `${mark || "確定Panel"} の確定Panel`;
    image.src = cached.url;
    image.draggable = false;
    image.addEventListener("dragstart", (event) => {
      event.preventDefault();
    });
    thumb.append(image);
  } else {
    const placeholder = document.createElement("span");
    placeholder.className = "cut-member-thumb-placeholder";
    if (listItem.missing) {
      placeholder.classList.add("is-error");
      placeholder.textContent = "見つかりません";
    } else {
      placeholder.textContent = "…";
    }
    thumb.append(placeholder);
  }
  if (canEditProduction()) {
    thumb.addEventListener("pointerdown", (event) => {
      beginConfirmedPanelDrag(event, cutId, panelId, thumb);
    });
  }
  item.append(thumb);

  const numberEl = document.createElement("span");
  numberEl.className = "cut-member-number";
  numberEl.textContent = mark || "—";
  item.append(numberEl);

  const idEl = document.createElement("span");
  idEl.className = "cut-member-id";
  idEl.textContent = listItem.missing
    ? "見つかりません"
    : panelSourceLabel(panel);
  idEl.title = panelId;
  item.append(idEl);

  if (
    !listItem.missing &&
    isCutMemberUnplaced(
      cut,
      panelId,
      timelineStore.getByCutId(cutId)?.placements ?? [],
    )
  ) {
    item.classList.add("is-unplaced");
    const statusEl = document.createElement("span");
    statusEl.className = "cut-member-status";
    statusEl.textContent = "未配置";
    statusEl.title = "Timelineに配置されていません";
    item.append(statusEl);
  }

  const actions = document.createElement("div");
  actions.className = "cut-member-actions";

  const earlierButton = document.createElement("button");
  earlierButton.type = "button";
  earlierButton.className = "cut-member-move";
  earlierButton.textContent = "←";
  earlierButton.setAttribute("aria-label", "このPanelを前へ");
  earlierButton.disabled =
    !canEditProduction() ||
    !canMoveConfirmedPanel(cut?.panelIds, panelId, CONFIRMED_PANEL_MOVE_EARLIER);
  earlierButton.addEventListener("click", (event) => {
    event.stopPropagation();
    moveConfirmedPanelInSelectedCut(cutId, panelId, CONFIRMED_PANEL_MOVE_EARLIER);
  });

  const laterButton = document.createElement("button");
  laterButton.type = "button";
  laterButton.className = "cut-member-move";
  laterButton.textContent = "→";
  laterButton.setAttribute("aria-label", "このPanelを後ろへ");
  laterButton.disabled =
    !canEditProduction() ||
    !canMoveConfirmedPanel(cut?.panelIds, panelId, CONFIRMED_PANEL_MOVE_LATER);
  laterButton.addEventListener("click", (event) => {
    event.stopPropagation();
    moveConfirmedPanelInSelectedCut(cutId, panelId, CONFIRMED_PANEL_MOVE_LATER);
  });

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.textContent = "外す";
  removeButton.disabled = !canEditProduction();
  removeButton.addEventListener("click", () => {
    if (rejectReadOnlyEdit()) {
      return;
    }
    cutStore.removePanel(cutId, panelId);
    timelineStore.removePlacementsByPanelId(cutId, panelId);
    motionStore.remove(cutId, panelId);
    if (selectedTimelinePanelId === panelId) {
      selectedTimelinePanelId = null;
    }
    if (highlightedCutPanelId === panelId) {
      highlightedCutPanelId = null;
    }
    if (
      selectedPlacementId &&
      !timelineStore.getPlacementById(cutId, selectedPlacementId)
    ) {
      selectedPlacementId = null;
    }
    markRushDirty();
    setCutMessage("");
    renderCutList();
    renderCutDetail();
    renderTimelineViews();
    scheduleDraftSave();
  });
  actions.append(earlierButton, laterButton, removeButton);
  item.append(actions);

  return item;
}

function applyCutListSelectionClass() {
  if (!cutListEl) {
    return;
  }
  for (const row of cutListEl.querySelectorAll(".cut-row")) {
    row.classList.toggle("is-selected", row.dataset.cutId === selectedCutId);
  }
}

function patchCutListThumbnail(panelId) {
  if (!cutListEl || !panelId) {
    return;
  }
  const cached = thumbnailCache.get(cutListThumbCacheId(panelId));
  const thumbs = cutListEl.querySelectorAll(".cut-row-thumb");
  for (const thumbEl of thumbs) {
    if (thumbEl.dataset.panelId !== panelId) {
      continue;
    }
    if (!cached?.url) {
      thumbEl.replaceChildren();
      continue;
    }
    let image = thumbEl.querySelector("img");
    if (!image) {
      image = document.createElement("img");
      image.alt = "";
      image.decoding = "async";
      image.draggable = false;
      image.dataset.panelId = panelId;
      thumbEl.append(image);
    }
    if (image.src !== cached.url) {
      image.src = cached.url;
    }
  }
}

function renderCutList({ ensureSelectedVisible = false, reuseRows = false } = {}) {
  bindCutListOnce();
  const cuts = orderCutsForDisplay(cutStore.listAll(), cutListMode);
  const viewportHeight = cutListEl.clientHeight || 224;
  let scrollTop = cutListEl.scrollTop;
  if (ensureSelectedVisible && selectedCutId) {
    const selectedIndex = cuts.findIndex((cut) => cut.id === selectedCutId);
    if (selectedIndex >= 0) {
      scrollTop = scrollTopForIndex(selectedIndex, {
        viewportHeight,
        itemHeight: CUT_ROW_HEIGHT_PX,
        currentScrollTop: scrollTop,
      });
    }
  }
  const windowRange = visibleRange({
    scrollTop,
    viewportHeight,
    itemCount: cuts.length,
    itemHeight: CUT_ROW_HEIGHT_PX,
  });
  const windowKey = `${cuts.length}|${cutListMode}|${windowRange.start}|${windowRange.end}`;
  if (reuseRows && cutListWindowKey === windowKey && cutListEl.querySelector(".cut-row")) {
    applyCutListSelectionClass();
    if (cutListEl.scrollTop !== scrollTop) {
      cutListScrollQuiet = true;
      cutListEl.scrollTop = scrollTop;
      cutListScrollQuiet = false;
    }
    for (let index = windowRange.start; index < windowRange.end; index += 1) {
      const panelId = cutListThumbnailPanelId(cuts[index]);
      const cacheId = cutListThumbCacheId(panelId);
      if (!panelId || thumbnailCache.has(cacheId) || failedThumbnailIds.has(cacheId)) continue;
      requestCutListThumbnail(panelStore.getById(panelId), THUMBNAIL_PRIORITY.VISIBLE);
    }
    updateTimeReviewOpenButton();
    return;
  }
  cutListWindowKey = windowKey;
  cutListScrollQuiet = true;
  try {
  cutListEl.replaceChildren();
  cutListEl.append(createVirtualSpacer(windowRange.padTop));

  for (let index = windowRange.start; index < windowRange.end; index += 1) {
    const cut = cuts[index];
    const complete = timelineStore.isComplete(cut);
    const item = document.createElement("li");
    item.className = "cut-row";
    item.tabIndex = 0;
    item.dataset.cutId = cut.id;
    if (cut.id === selectedCutId) {
      item.classList.add("is-selected");
    }

    const numberEl = document.createElement("span");
    numberEl.className = "cut-row-number";
    const reviewLabel = cutReviewLabel(cut, provisionalDevSession);
    const sidecar = provisionalDevSession?.metaByCutId?.get?.(cut.id)?.numberSidecar;
    numberEl.textContent = reviewLabel;
    numberEl.title = numberInputTitle(sidecar) || reviewLabel;
    if (provisionalDevSession?.metaByCutId?.get?.(cut.id)?.reviewState === "provisional") {
      item.classList.add("is-review");
    }

    const thumbPanelId = cutListThumbnailPanelId(cut);
    const thumbEl = document.createElement("span");
    thumbEl.className = "cut-row-thumb";
    thumbEl.dataset.panelId = thumbPanelId;
    const cachedThumb = thumbPanelId ? thumbnailCache.get(cutListThumbCacheId(thumbPanelId)) : null;
    if (cachedThumb?.url) {
      const image = document.createElement("img");
      image.alt = "";
      image.decoding = "async";
      image.src = cachedThumb.url;
      image.draggable = false;
      image.dataset.panelId = thumbPanelId;
      thumbEl.append(image);
    }

    const durationEl = document.createElement("span");
    durationEl.className = "cut-row-duration";
    durationEl.textContent = formatDuration(cut.durationFrames);

    const framesEl = document.createElement("span");
    framesEl.className = "cut-row-frames";
    framesEl.textContent = `${cut.durationFrames}f`;

    const countEl = document.createElement("span");
    countEl.className = "cut-row-count";
    countEl.textContent = `P${cut.panelIds.length}`;

    const completeEl = document.createElement("span");
    completeEl.className = "cut-row-complete";
    completeEl.classList.toggle("is-complete", complete);
    completeEl.classList.toggle("is-incomplete", !complete);
    completeEl.textContent = complete ? "✓" : "!";
    completeEl.title = complete ? "Timeline 完成" : "Timeline 未完成";

    item.append(numberEl, thumbEl, durationEl, framesEl, countEl, completeEl);
    cutListEl.append(item);
  }
  cutListEl.append(createVirtualSpacer(windowRange.padBottom));
  if (cutListEl.scrollTop !== scrollTop) {
    cutListEl.scrollTop = scrollTop;
  }
  } finally {
    cutListScrollQuiet = false;
  }
  for (let index = windowRange.start; index < windowRange.end; index += 1) {
    const panelId = cutListThumbnailPanelId(cuts[index]);
    const cacheId = cutListThumbCacheId(panelId);
    if (!panelId || thumbnailCache.has(cacheId) || failedThumbnailIds.has(cacheId)) continue;
    requestCutListThumbnail(panelStore.getById(panelId), THUMBNAIL_PRIORITY.VISIBLE);
  }
  updateTimeReviewOpenButton();
}

function renderCutDetail() {
  renderPanelPool();
  if (confirmedPanelDragState) {
    return;
  }
  bindCutMembersOnce();
  const cut = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (!cut) {
    if (selectedCutId) {
      selectedCutId = null;
      closeTimelineEditor();
      syncCutRegisterButtons();
    }
    syncHighlightedCutPanel();
    cutPanelListCutId = null;
    cutDetailEmptyEl.hidden = true;
    cutDetailBodyEl.hidden = true;
    cutDetailTitleEl.textContent = "選択Cut";
    if (cutPanelListLabelEl) {
      cutPanelListLabelEl.textContent = "このCutのPanel";
    }
    if (cutPanelsEmptyEl) {
      cutPanelsEmptyEl.hidden = true;
    }
    cutMembersEl.replaceChildren();
    updateCutMediaActions();
    syncStageBWorkspaceSizing();
    renderPanelPlacementEditor();
    renderCutTimelineStrip();
    return;
  }

  cutPanelListCutId = cut.id;
  syncHighlightedCutPanel();

  cutDetailEmptyEl.hidden = true;
  cutDetailBodyEl.hidden = false;
  cutDetailTitleEl.textContent = `CUT ${cutReviewLabel(cut, provisionalDevSession)}`;
  const items = cutPanelListForCut(cut, (panelId) => panelStore.getById(panelId));
  if (cutPanelListLabelEl) {
    cutPanelListLabelEl.textContent = `このCutのPanel（${items.length}）`;
  }
  if (cutPanelsEmptyEl) {
    cutPanelsEmptyEl.hidden = items.length > 0;
  }
  cutMembersEl.replaceChildren();
  for (const listItem of items) {
    cutMembersEl.append(createCutMemberEl(cut.id, listItem));
  }
  updateCutMediaActions();
  syncStageBWorkspaceSizing();
}

function deleteSelectedCut() {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (!selectedCutId) {
    return;
  }
  const cutId = selectedCutId;
  const orderedBeforeDelete = orderCutsForDisplay(cutStore.listAll(), cutListMode);
  const nextAfterDeleted = orderedBeforeDelete[orderedBeforeDelete.findIndex((cut) => cut.id === cutId) + 1]?.id ?? null;
  const remaining = orderedBeforeDelete.filter((cut) => cut.id !== cutId);
  const plan = provisionalRenumberPlan(remaining);
  if (plan.apply) {
    const numbered = cutStore.applyNumberPlan({ updates: plan.updates, removeId: cutId });
    if (!numbered.ok) {
      setCutMessage("番号を振り直せなかったため、削除を中止しました。");
      return;
    }
  } else if (!cutStore.remove(cutId)) {
    return;
  }
  for (const cut of cutStore.listAll()) {
    if (cut.insertBeforeCutId === cutId) {
      cutStore.update(cut.id, { insertBeforeCutId: nextAfterDeleted });
    }
  }
  timelineStore.removeByCutId(cutId);
  motionStore.removeByCutId(cutId);
  timesheetInkSession.removeByCutId(cutId);
  removeTimesheetCutAnnotations(cutId);
  markRushDirty();
  setCutMessage("");
  clearCutSelection();
  fillNewCutNumberDefault();
  scheduleDraftSave();
}

function commitSelectedCutDetail({ report = false } = {}) {
  if (rejectReadOnlyEdit()) {
    return false;
  }
  if (!selectedCutId) {
    return false;
  }
  const currentCutForNumber = cutStore.getById(selectedCutId);
  const resolvedNumber = resolveManualCutNumber(
    currentCutForNumber?.cutNumber,
    detailCutNumberInput.value,
  );
  if (!resolvedNumber.ok) {
    if (report) {
      setCutMessage(resolvedNumber.message);
    }
    return false;
  }
  const cutNumber = resolvedNumber.cutNumber;
  if (!cutNumber) {
    if (report) {
      setCutMessage("CUT番号を入力してください。");
    }
    return false;
  }
  const duration = readDurationFields(
    detailCutDurationSecondsInput,
    detailCutDurationFramesInput,
    detailCutDurationInput,
  );
  if (!duration.ok) {
    if (report) {
      setCutMessage(duration.message);
    }
    return false;
  }
  if (cutStore.hasCutNumber(cutNumber, selectedCutId)) {
    if (report) {
      setCutMessage("同じCUT番号がすでにあります。");
    }
    return false;
  }
  const currentCut = cutStore.getById(selectedCutId);
  if (
    currentCut &&
    currentCut.cutNumber === cutNumber &&
    currentCut.durationFrames === duration.durationFrames
  ) {
    return false;
  }
  const clamped = timelineStore.clampToDuration(
    selectedCutId,
    duration.durationFrames,
    currentCut,
  );
  if (!clamped.ok) {
    if (report) {
      setCutMessage(clamped.message);
      if (currentCut) {
        fillDetailForm(currentCut);
      }
    }
    return false;
  }
  cutStore.update(selectedCutId, {
    cutNumber,
    durationFrames: duration.durationFrames,
    ...(currentCut?.cutNumber !== cutNumber ? { numberOrigin: "edited" } : {}),
  });
  noteProvisionalEdit(provisionalDevSession, selectedCutId, cutNumber);
  markRushDirty();
  setCutMessage("");
  const cut = cutStore.getById(selectedCutId);
  if (cut) {
    fillDetailForm(cut);
  }
  renderCutList();
  renderCutDetail();
  renderTimelineViews();
  fillNewCutNumberDefault();
  scheduleDraftSave();
  return true;
}

function saveSelectedCut(event) {
  event.preventDefault();
  commitSelectedCutDetail({ report: true });
}

function hasUncommittedCutDetail() {
  if (!selectedCutId) {
    return false;
  }
  const cut = cutStore.getById(selectedCutId);
  if (!cut) {
    return false;
  }
  if (String(detailCutNumberInput?.value ?? "") !== String(cut.cutNumber)) {
    return true;
  }
  const duration = readDurationFields(
    detailCutDurationSecondsInput,
    detailCutDurationFramesInput,
    detailCutDurationInput,
  );
  if (!duration.ok) {
    return true;
  }
  return duration.durationFrames !== cut.durationFrames;
}

function currentCutPicks() {
  return [
    ...selectedCutPicksInListOrder({
      listItems: currentPanelListItems(), selectedDraftIds: selectedDraftIdsForCut,
    }),
    ...unassignedPanelPicks(panelStore.listInRegistrationOrder(), cutStore.listAll(), selectedPoolPanelIds),
  ];
}

function addPanelFromDraftForAdoption(draft) {
  const crop = cropFromDraft(draft);
  const panel = addConfirmedPanelFromCrop(panelStore, crop);
  if (!panel) {
    throw new Error("仮FrameからPanelを作れませんでした。");
  }
  requestThumbnail(panel);
  return panel;
}

function rollbackNewlyAdoptedPanels(createdIds) {
  for (const panelId of createdIds ?? []) {
    if (!panelId) {
      continue;
    }
    if (cutStore.findCutIdByPanelId(panelId)) {
      continue;
    }
    if (!panelStore.getById(panelId)) {
      continue;
    }
    panelStore.remove(panelId);
    panelMediaStore.delete(panelId);
    forgetPersistedSnapshot(panelId);
    cancelQueuedThumbnail(panelId);
    thumbnailCache.delete(panelId);
    rushImageCache.delete(panelId);
    failedThumbnailIds.delete(panelId);
  }
}

function ownerCutNumbers(ownedPicks) {
  return [
    ...new Set(
      (ownedPicks ?? []).map((pick) => {
        const owner = cutStore.getById(pick.ownerId);
        return owner?.cutNumber ?? pick.ownerId;
      }),
    ),
  ];
}

function addSelectedPanelsToCut(cutId) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const picks = currentCutPicks();
  if (picks.length === 0) {
    setCutMessage("追加するPanelを選択してください。");
    return false;
  }

  const cut = cutStore.getById(cutId);
  if (!cut) {
    setCutMessage("Cutが見つかりません。");
    return false;
  }

  const { toAdd, ownedByOther } = filterPicksForAppend(
    picks,
    cutId,
    (panelId) => cutStore.findCutIdByPanelId(panelId),
  );

  if (ownedByOther.length > 0) {
    setCutMessage(
      `別のCutに所属しているPanelがあります（${ownerCutNumbers(ownedByOther).join("、")}）。`,
    );
    return false;
  }
  if (toAdd.length === 0) {
    setCutMessage("追加できる新しいPanelがありません。");
    return false;
  }

  const outcome = adoptAndCommitCutMembership({
    picks: toAdd,
    drafts: autoAcquireDrafts,
    findDraft,
    addPanelFromDraft: addPanelFromDraftForAdoption,
    rollbackPanels: rollbackNewlyAdoptedPanels,
    commit(panelIds) {
      const appendedNew = [];
      try {
        for (const panelId of panelIds) {
          const ok = cutStore.appendPanel(cutId, panelId);
          if (!ok) {
            throw new Error("Cutが見つかりません。");
          }
          appendedNew.push(panelId);
        }
        return { ok: true };
      } catch (error) {
        for (const panelId of appendedNew) {
          cutStore.removePanel(cutId, panelId);
        }
        throw error;
      }
    },
  });
  if (!outcome.ok) {
    setCutMessage(outcome.message || "Cutに追加できませんでした。");
    renderPanelList();
    return false;
  }

  markRushDirty();
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  setCutMessage("");
  renderPanelList();
  renderCutList();
  renderCutDetail();
  renderTimelineViews();
  scheduleDraftSave();
  return true;
}

function prepareRangeReviewCut(candidateId) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  sidecarStartSession = clearSidecarStartPreparing(sidecarStartSession);
  cutFormIntent = emptyCutFormIntent();
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  setNextPanelStatus("");
  const entry = (rangeReviewSession.review ?? []).find((item) => item.candidateId === candidateId);
  if (!entry) {
    rangeReviewSession = clearReviewPreparing(rangeReviewSession);
    applyNewCutDurationDefault({ force: true });
    setCutMessage("要確認のCutがありません。");
    updateCutFormTarget();
    return;
  }
  const adoptedDraftIds = currentAdoptedDraftIds();
  const prepared = prepareReviewCut(entry, rangeReviewSession, { adoptedDraftIds });
  if (prepared.state === REVIEW_CUT_STATES.registered) {
    rangeReviewSession = markReviewCutResolved(rangeReviewSession, candidateId);
  }
  if (!prepared.ok) {
    rangeReviewSession = clearReviewPreparing(rangeReviewSession);
    cutFormIntent = emptyCutFormIntent();
    applyNewCutDurationDefault({ force: true });
    setCutMessage(prepared.message);
    renderResearchPreviewDev();
    updateCutFormTarget();
    return;
  }
  rangeReviewSession = prepared.session;
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  for (const draftId of prepared.draftIds) {
    if (findDraft(autoAcquireDrafts, draftId)) selectedDraftIdsForCut.add(draftId);
  }
  cutFormIntent = reviewCutFormIntent(
    prepared.candidateId,
    prepared.draftIds,
    formatPlace(entry.start?.pageNumber, entry.start?.rowNumber),
  );
  if (cutNumberInput) {
    cutNumberInput.value = prepared.cutNumber;
    lastFilledCutNumberProposal = prepared.cutNumber;
  }
  applyDurationParts(
    cutDurationSecondsInput,
    cutDurationFramesInput,
    cutDurationInput,
    prepared.durationFrames,
  );
  const missing = prepared.draftIds.length - selectedDraftIdsForCut.size;
  setCutMessage(
    missing > 0
      ? `要確認の番号候補 ${prepared.candidateCutNumber} をフォームに入れました。仮Frame ${missing}件はこのセッションにありません。確認してCutを作成してください。`
      : `要確認の番号候補 ${prepared.candidateCutNumber} をフォームに入れました。番号を確認して「追加」してください。`,
  );
  renderResearchPreviewDev();
  focusPreparedDrafts(prepared.draftIds, prepared.startPage);
}

function prepareSidecarStartCut(candidateId) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  rangeReviewSession = clearReviewPreparing(rangeReviewSession);
  cutFormIntent = emptyCutFormIntent();
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  setNextPanelStatus("");
  const entry = (sidecarStartSession.candidates ?? []).find((item) => item.candidateId === candidateId);
  if (!entry) {
    sidecarStartSession = clearSidecarStartPreparing(sidecarStartSession);
    applyNewCutDurationDefault({ force: true });
    setCutMessage("開始候補がありません。");
    updateCutFormTarget();
    renderResearchPreviewDev();
    return;
  }
  const ctx = sidecarPreviewContext();
  const prepared = prepareSidecarStart(entry, sidecarStartSession, {
    drafts: autoAcquireDrafts,
    adoptedDraftIds: currentAdoptedDraftIds(),
    pdfIdentity: ctx.pdfIdentity,
    projectId: ctx.projectId,
    windowKey: ctx.windowKey,
  });
  if (!prepared.ok) {
    sidecarStartSession = clearSidecarStartPreparing(sidecarStartSession);
    cutFormIntent = emptyCutFormIntent();
    applyNewCutDurationDefault({ force: true });
    setCutMessage(prepared.message);
    renderResearchPreviewDev();
    updateCutFormTarget();
    return;
  }
  sidecarStartSession = prepared.session;
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  for (const draftId of prepared.draftIds) {
    if (findDraft(autoAcquireDrafts, draftId)) selectedDraftIdsForCut.add(draftId);
  }
  cutFormIntent = sidecarCutFormIntent(
    prepared.candidateId,
    prepared.draftIds,
    formatPlace(entry.pageNumber, entry.rowNumber),
  );
  if (cutNumberInput) {
    cutNumberInput.value = prepared.cutNumber;
    lastFilledCutNumberProposal = prepared.cutNumber;
  }
  applyDurationParts(
    cutDurationSecondsInput,
    cutDurationFramesInput,
    cutDurationInput,
    prepared.durationFrames,
  );
  setCutMessage(
    prepared.cutNumber
      ? `未確定の開始候補 ${entry.pageNumber}ページ${entry.rowNumber}行をフォームに入れました。番号を確認して「追加」してください。`
      : `未確定の開始候補 ${entry.pageNumber}ページ${entry.rowNumber}行をフォームに入れました。Cut番号を入力して「追加」してください。`,
  );
  renderResearchPreviewDev();
  focusPreparedDrafts(prepared.draftIds, prepared.startPage);
}

function dismissSidecarStartCut(candidateId) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  const wasPreparing = sidecarStartSession.preparingCandidateId === candidateId;
  const preparedDraftId = sidecarStartSession.preparingDraftId;
  sidecarStartSession = dismissSidecarStart(sidecarStartSession, candidateId);
  if (wasPreparing) {
    if (preparedDraftId) selectedDraftIdsForCut.delete(preparedDraftId);
    cutFormIntent = emptyCutFormIntent();
    if (cutNumberInput && cutNumberInput.value === lastFilledCutNumberProposal) {
      fillNewCutNumberDefault({ force: true });
    }
    applyNewCutDurationDefault({ force: true });
    setCutMessage("開始候補を無視しました。Cutは変更していません。");
  }
  renderPanelList();
  renderResearchPreviewDev();
  updateCutFormTarget();
}

function restoreSidecarStartCut(candidateId) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  sidecarStartSession = restoreSidecarStart(sidecarStartSession, candidateId);
  renderResearchPreviewDev();
  updateCutFormTarget();
}

function handleCutFormSubmit(event) {
  event.preventDefault();
}

function createCutFromRegisterForm(placement) {
  if (rejectReadOnlyEdit()) {
    return;
  }
  if (placement === "before") {
    if (!selectedCutId || !cutStore.getById(selectedCutId)) {
      setCutMessage("挿入するCutを選択してください。");
      return;
    }
  }

  const duration = readDurationFields(
    cutDurationSecondsInput,
    cutDurationFramesInput,
    cutDurationInput,
  );
  if (!duration.ok) {
    setCutMessage(duration.message);
    return;
  }

  const existing = cutStore.listAll();
  const formResolved = resolveManualCutNumber("", cutNumberInput.value);
  const formNumber = formResolved.ok ? formResolved.cutNumber : String(cutNumberInput?.value ?? "").trim();
  const willRenumber = renumberApplies(existing, {
    handEdited: registerNumberWasHandEdited(formNumber),
  });

  let cutNumber = "";
  let autoInserted = false;
  if (placement === "before" && !willRenumber && cutListMode !== "pdf") {
    if (isProvisionalSequence(existing)) {
      setCutMessage("仮連番の番号欄を手入力したため、既存番号を振り直さずに挿入を中止しました。");
      return;
    }
    const ordered = orderCutsForPlayback(existing);
    const selectedIndex = ordered.findIndex((cut) => cut.id === selectedCutId);
    const proposal = proposeInsertedCutNumber({
      previousNumber: selectedIndex > 0 ? ordered[selectedIndex - 1].cutNumber : null,
      selectedNumber: ordered[selectedIndex]?.cutNumber,
      usedNumbers: existing.map((cut) => cut.cutNumber),
    });
    if (!proposal.ok) {
      setCutMessage(proposal.message);
      return;
    }
    cutNumber = proposal.cutNumber;
    autoInserted = true;
  } else {
    if (!formResolved.ok || !formResolved.cutNumber) {
      setCutMessage(formResolved.ok ? "CUT番号を入力してください。" : formResolved.message);
      return;
    }
    cutNumber = formResolved.cutNumber;
  }

  if (cutStore.hasCutNumber(cutNumber)) {
    setCutMessage("同じCUT番号がすでにあります。");
    return;
  }

  const picks = currentCutPicks();
  if (picks.length === 0) {
    setCutMessage("所属させるPanelを1件以上選択してください。");
    return;
  }

  const { toAdd, owned } = filterPicksForCreate(picks, (panelId) =>
    cutStore.findCutIdByPanelId(panelId),
  );
  if (owned.length > 0) {
    setCutMessage(
      `別のCutに所属しているPanelがあります（${ownerCutNumbers(owned).join("、")}）。`,
    );
    return;
  }
  if (toAdd.length === 0) {
    setCutMessage("所属させるPanelを1件以上選択してください。");
    return;
  }

  const usedDraftsForIntent = toAdd
    .filter((pick) => pick.kind === CUT_PICK_PROVISIONAL)
    .map((pick) => pick.draftId);
  const intentCheck = validateCutFormIntentCommit({
    intent: cutFormIntent,
    reviewPreparingId: rangeReviewSession.preparingCandidateId,
    sidecarPreparingId: sidecarStartSession.preparingCandidateId,
    sidecarPreparedDraftId: sidecarStartSession.preparingDraftId,
    usedDraftIds: usedDraftsForIntent,
  });
  if (!intentCheck.ok) {
    setCutMessage(intentCheck.message);
    return;
  }

  if (intentCheck.resolve === CUT_FORM_KIND.review) {
    const entry = (rangeReviewSession.review ?? []).find((item) => item.candidateId === intentCheck.candidateId);
    const reviewCheck = validateReviewCutCommit({
      cutNumber,
      draftIds: unusedReviewDraftIds(entry ?? { draftIds: [...selectedDraftIdsForCut] }, currentAdoptedDraftIds()),
      existingCutNumbers: cutStore.listAll().map((cut) => cut.cutNumber),
      adoptedDraftIds: currentAdoptedDraftIds(),
    });
    if (!reviewCheck.ok) {
      setCutMessage(reviewCheck.message);
      return;
    }
  }

  const outcome = adoptAndCommitCutMembership({
    picks: toAdd,
    drafts: autoAcquireDrafts,
    findDraft,
    addPanelFromDraft: addPanelFromDraftForAdoption,
    rollbackPanels: rollbackNewlyAdoptedPanels,
    commit(panelIds) {
      const created = cutStore.add({
        cutNumber,
        durationFrames: duration.durationFrames,
        panelIds,
        ...(willRenumber
          ? { numberOrigin: "provisional" }
          : autoInserted || registerNumberWasHandEdited(formNumber)
            ? { numberOrigin: "edited" }
            : {}),
        ...(placement === "before" ? { insertBeforeCutId: selectedCutId } : {}),
      });
      return { ok: true, created };
    },
  });
  if (!outcome.ok) {
    setCutMessage(outcome.message || "Cutを作成できませんでした。");
    renderPanelList();
    return;
  }

  const created = outcome.result.created;
  const even = evenPlacements(created.durationFrames, created.panelIds);
  if (even.ok) {
    timelineStore.create(created.id, even.placements);
  }
  if (willRenumber) {
    const sequence = orderForRegistration({
      orderedExisting: orderCutsForDisplay(existing, cutListMode),
      created,
      beforeId: placement === "before" ? selectedCutId : null,
    });
    const plan = sequence ? provisionalRenumberPlan(sequence) : { apply: false, updates: [] };
    const numbered = plan.apply
      ? cutStore.applyNumberPlan({ updates: plan.updates })
      : { ok: false };
    if (!numbered.ok) {
      timelineStore.removeByCutId(created.id);
      motionStore.removeByCutId(created.id);
      cutStore.remove(created.id);
      setCutMessage("番号を振り直せなかったため、Cutの作成を中止しました。");
      renderPanelList();
      return;
    }
  }
  const storedCut = cutStore.getById(created.id) ?? created;
  const heldProvisionalNumbers = !willRenumber
    && existing.some((cut) => cut.numberOrigin === "provisional");
  const usedDrafts = usedDraftsForIntent;
  let matchedSidecar = null;
  let matchedReview = null;
  if (intentCheck.resolve === CUT_FORM_KIND.sidecar) {
    matchedSidecar = matchSidecarStartForCommit(sidecarStartSession, usedDrafts)
      ?? (sidecarStartSession.candidates ?? []).find((item) => item.candidateId === intentCheck.candidateId)
      ?? { candidateId: intentCheck.candidateId };
    sidecarStartSession = markSidecarStartCreated(sidecarStartSession, intentCheck.candidateId);
  } else if (intentCheck.resolve === CUT_FORM_KIND.review) {
    matchedReview = matchReviewCutByDrafts(rangeReviewSession, usedDrafts)
      ?? (rangeReviewSession.review ?? []).find((item) => item.candidateId === intentCheck.candidateId)
      ?? { candidateId: intentCheck.candidateId };
    rangeReviewSession = markReviewCutResolved(rangeReviewSession, intentCheck.candidateId);
  }
  rangeReviewSession = clearReviewPreparing(rangeReviewSession);
  sidecarStartSession = clearSidecarStartPreparing(sidecarStartSession);
  cutFormIntent = emptyCutFormIntent();
  markRushDirty();
  selectedDraftIdsForCut.clear();
  selectedPoolPanelIds.clear();
  rememberCreatedCutNumber(storedCut.cutNumber);
  resetCutForm();
  updateCutFormTarget();
  setCutMessage(
    matchedSidecar
      ? `開始候補から ${storedCut.cutNumber} をCutとして追加しました。`
      : matchedReview
        ? `要確認 ${storedCut.cutNumber} をCutとして追加しました。`
        : autoInserted
          ? `${storedCut.cutNumber} を挿入しました。既存の番号は変えていません。`
          : heldProvisionalNumbers
            ? "入力した番号で追加しました。既存の番号は振り直していません。"
            : "",
  );
  renderPanelList();
  renderResearchPreviewDev();
  selectCut(storedCut.id);
  scheduleDraftSave();
  if (!even.ok) {
    setTimelineMessage(even.message);
  }
}

function createVirtualSpacer(height) {
  const spacer = document.createElement("li");
  spacer.className = "virtual-spacer";
  spacer.setAttribute("aria-hidden", "true");
  spacer.style.height = `${Math.max(0, height)}px`;
  return spacer;
}

function isCutListArrowScope(event) {
  if (isTextEditingTarget(event.target) || isTextEditingTarget(document.activeElement)) {
    return false;
  }
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("#cut-list, .cut-list-region")) {
    return true;
  }
  if (cutListEl?.contains(document.activeElement)) {
    return true;
  }
  return cutListArrowScope;
}

function keepCutListArrowFocus() {
  if (!cutListEl) {
    return;
  }
  cutListEl.tabIndex = -1;
  cutListEl.focus({ preventScroll: true });
}

function firstPdfPageNumberOfCut(cut) {
  const firstPanelId = cutListThumbnailPanelId(cut);
  if (!firstPanelId) {
    return null;
  }
  const panel = panelStore.getById(firstPanelId);
  if (!isPdfPanel(panel)) {
    return null;
  }
  const pageNumber = Number(panel.pageNumber);
  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    return null;
  }
  return pageNumber;
}

function goToFirstPdfPageOfCut(cutId) {
  const cut = cutId ? cutStore.getById(cutId) : null;
  const pageNumber = firstPdfPageNumberOfCut(cut);
  if (pageNumber == null) {
    return;
  }
  void goToPage(pageNumber);
}

function selectAdjacentCut(delta) {
  const cuts = orderCutsForDisplay(cutStore.listAll(), cutListMode);
  if (cuts.length === 0) {
    return;
  }
  const currentIndex = selectedCutId
    ? cuts.findIndex((cut) => cut.id === selectedCutId)
    : -1;
  const nextIndex =
    currentIndex < 0
      ? delta > 0
        ? 0
        : cuts.length - 1
      : Math.min(cuts.length - 1, Math.max(0, currentIndex + delta));
  const next = cuts[nextIndex];
  if (!next || next.id === selectedCutId) {
    keepCutListArrowFocus();
    return;
  }
  selectCut(next.id, { scrollIntoView: true });
  keepCutListArrowFocus();
}

function bindCutListOnce() {
  if (cutListListenersBound || !cutListEl) {
    return;
  }
  cutListListenersBound = true;
  cutListEl.tabIndex = -1;
  const cutListRegionEl = cutListEl.closest(".cut-list-region") ?? cutListEl;
  cutListRegionEl.addEventListener("pointerdown", () => {
    cutListArrowScope = true;
  });
  window.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest("#cut-list, .cut-list-region")) {
      cutListArrowScope = false;
    }
  });
  window.addEventListener(
    "keydown",
    (event) => {
      if (!appActive) {
        return;
      }
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
        return;
      }
      if (drawingEditor.isOpen()) {
        return;
      }
      if (timesheetSheetModal?.isOpen?.()) {
        return;
      }
      if (!isCutListArrowScope(event)) {
        return;
      }
      event.preventDefault();
      selectAdjacentCut(event.key === "ArrowDown" ? 1 : -1);
    },
    true,
  );
  cutListEl.addEventListener(
    "scroll",
    () => {
      if (cutListScrollQuiet) {
        return;
      }
      if (cutListScrollRaf) {
        return;
      }
      cutListScrollRaf = requestAnimationFrame(() => {
        cutListScrollRaf = 0;
        if (cutListScrollQuiet) {
          return;
        }
        renderCutList({ reuseRows: true });
      });
    },
    { passive: true },
  );
  cutListEl.addEventListener("click", (event) => {
    const row = event.target.closest(".cut-row");
    if (!row?.dataset.cutId) {
      return;
    }
    selectCut(row.dataset.cutId, { scrollIntoView: false });
    keepCutListArrowFocus();
    if (event.target.closest(".cut-row-thumb")) {
      goToFirstPdfPageOfCut(row.dataset.cutId);
    }
  });
  cutListEl.addEventListener("keydown", (event) => {
    if (isTextEditingTarget(event.target)) {
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    const row = event.target.closest(".cut-row");
    if (!row?.dataset.cutId) {
      return;
    }
    event.preventDefault();
    selectCut(row.dataset.cutId, { scrollIntoView: false });
    keepCutListArrowFocus();
  });
}

function bindPanelListOnce() {
  if (panelListListenersBound || !panelListEl) {
    return;
  }
  panelListListenersBound = true;
  panelListEl.addEventListener(
    "scroll",
    () => {
      renderProvisionalPanelWindow();
      requestVisibleProvisionalThumbnails();
    },
    { passive: true },
  );
  panelListEl.addEventListener("click", (event) => {
    if (event.target.closest("button, input, a, label")) {
      return;
    }
    const row = event.target.closest(".panel-item[data-draft-id]");
    if (!row?.dataset.draftId) {
      return;
    }
    void selectProvisionalListDraft(row.dataset.draftId);
  });
}

function refreshThumbnailSurfaces(panelId) {
  // Updating a thumbnail must not rebuild every acquired card.
  const cutListPanelId = parseCutListThumbCacheId(panelId);
  const surfaceId = cutListPanelId ?? panelId;
  refreshingPoolThumbnailId = surfaceId;
  try {
    if (!cutListPanelId) {
      renderPanelList();
      const selected = selectedCutId ? cutStore.getById(selectedCutId) : null;
      if (selected?.panelIds.includes(surfaceId)) {
        renderCutDetail();
        renderTimelineViews();
      }
    }
    if (cutStore.listAll().some((cut) => cutListThumbnailPanelId(cut) === surfaceId)) {
      patchCutListThumbnail(surfaceId);
    }
  } finally {
    refreshingPoolThumbnailId = null;
  }
}

async function generateThumbnailJob(job) {
  if (job.generation !== thumbnailQueue.generation()) {
    return;
  }
  if (!thumbnailSubjectExists(job.panel.id) || thumbnailCache.has(job.panel.id)) {
    return;
  }
  if (isPdfPanel(job.panel) && !session?.document) {
    return;
  }
  refreshThumbnailSurfaces(job.panel.id);
  try {
    const thumbScale = parseCutListThumbCacheId(job.panel.id)
      ? THUMBNAIL_SCALE
      : PREVIEW_SCALE;
    const cutListPanelId = parseCutListThumbCacheId(job.panel.id);
    const draftThumbId = parseDraftListId(job.panel.id);
    const sourcePanel = cutListPanelId
      ? panelStore.getById(cutListPanelId)
      : job.panel;
    if (!sourcePanel) {
      return;
    }
    const work = () =>
      panelImageProvider.getRenderable(sourcePanel, {
        purpose: "thumbnail",
        scale: thumbScale,
        pdfDocument: session?.document,
      });
    const rendered = draftThumbId || (
      isPdfPanel(sourcePanel) && !isCanonicalPngMedia(panelMediaStore.get(sourcePanel.id))
    )
      ? await enqueuePanelCrop(work, {
        key: `thumb:${job.panel.id}`,
        priority: CROP_PRIORITY.THUMBNAIL,
      })
      : await work();
    if (rendered?.cancelled) return;
    if (
      job.generation !== thumbnailQueue.generation() ||
      !thumbnailSubjectExists(job.panel.id)
    ) {
      return;
    }
    const url = await renderableToObjectUrl(rendered);
    if (
      job.generation !== thumbnailQueue.generation() ||
      !thumbnailSubjectExists(job.panel.id)
    ) {
      URL.revokeObjectURL(url);
      return;
    }
    const draftId = parseDraftListId(job.panel.id);
    thumbnailCache.set(job.panel.id, {
      url,
      ...(draftId ? { geometryKey: draftGeometryKey(job.panel) } : {}),
    });
    failedThumbnailIds.delete(job.panel.id);
    refreshThumbnailSurfaces(job.panel.id);
  } catch (error) {
    console.error(error);
    if (
      job.generation === thumbnailQueue.generation() &&
      thumbnailSubjectExists(job.panel.id)
    ) {
      failedThumbnailIds.add(job.panel.id);
      refreshThumbnailSurfaces(job.panel.id);
    }
  }
}

function cancelQueuedThumbnail(panelId) {
  thumbnailQueue.cancel(panelId);
}

function requestThumbnail(panel, priority = THUMBNAIL_PRIORITY.VISIBLE) {
  if (!panel) {
    return;
  }
  if (isPdfPanel(panel) && !session?.document) {
    return;
  }
  if (isMediaPanel(panel) && !panelMediaStore.has(panel.id)) {
    failedThumbnailIds.add(panel.id);
    missingMediaIds.add(panel.id);
    return;
  }
  if (thumbnailCache.has(panel.id)) {
    if (
      parseDraftListId(panel.id) &&
      isDraftThumbnailStale(thumbnailCache.get(panel.id), panel)
    ) {
      thumbnailCache.delete(panel.id);
    } else {
      return;
    }
  }
  thumbnailQueue.enqueue(panel, priority);
  void thumbnailQueue.drain();
}

function requestVisibleProvisionalThumbnails() {
  const items = currentPanelListItems();
  const viewportHeight = panelListEl?.clientHeight || 224;
  const windowRange = visibleRange({
    scrollTop: panelListEl?.scrollTop ?? 0,
    viewportHeight,
    itemCount: items.length,
    itemHeight: PANEL_ROW_HEIGHT_PX,
  });
  if (selectedDraftId) {
    requestDraftThumbnail(
      findDraft(autoAcquireDrafts, selectedDraftId),
      THUMBNAIL_PRIORITY.SELECTED,
    );
  }
  for (let index = windowRange.start; index < windowRange.end; index += 1) {
    requestThumbnail(items[index].panel, THUMBNAIL_PRIORITY.VISIBLE);
  }
  void thumbnailQueue.drain();
}

function requestPriorityThumbnails() {
  if (selectedTimelinePanelId) {
    requestThumbnail(
      panelStore.getById(selectedTimelinePanelId),
      THUMBNAIL_PRIORITY.SELECTED,
    );
  }
  const selected = selectedCutId ? cutStore.getById(selectedCutId) : null;
  if (selected) {
    for (const panelId of selected.panelIds) {
      requestThumbnail(panelStore.getById(panelId), THUMBNAIL_PRIORITY.SELECTED);
    }
  }
  const timelineCut = timelineCutId ? cutStore.getById(timelineCutId) : null;
  if (timelineCut && timelineCut.id !== selected?.id) {
    for (const panelId of timelineCut.panelIds) {
      requestThumbnail(panelStore.getById(panelId), THUMBNAIL_PRIORITY.TIMELINE);
    }
  }
  requestVisibleProvisionalThumbnails();
}

function resetThumbnails() {
  thumbnailQueue.bumpGeneration();
  failedThumbnailIds.clear();
  thumbnailCache.clear();
}

function deletePanel(panelId) {
  if (rejectReadOnlyEdit()) return;
  const showBlocked = message => {
    document.querySelector("#panel-pool-message").textContent = message;
  };
  const remove = () => {
    if (drawingEditor.isOpen() || panelExportBusy.has(panelId)) {
      showBlocked("編集中・書き出し中のPanelは削除できません。");
      return false;
    }
    const result = deleteUnreferencedPanel(panelId, panelDeletionReferences(), id => {
      selectedPoolPanelIds.delete(id);
      removePanelInternal(id);
    });
    if (!result.ok) showBlocked(result.message);
    return result.ok;
  };
  const snapshot = capturePanelSnapshot(panelId);
  if (!snapshot || !remove()) return;
  document.querySelector("#panel-pool-message").textContent = "";
  history.push({
    label: "Panelを削除",
    undo() {
      if (panelStore.getById(panelId) || panelDeleteBlockReason(panelId, panelDeletionReferences())) {
        showBlocked("Panelの状態が変わったため復元できません。");
        return;
      }
      restorePanelSnapshot(snapshot);
    },
    redo() { remove(); },
  });
  updateHistoryButtons();
  scheduleDraftSave();
}

function clearSessionData() {
  withProductionWriteBypass(() => {
    drawingEditor.close();
    setPanelPlaceMessage("");
    resetThumbnails();
    missingMediaIds.clear();
    panelStore.clear();
    panelMediaStore.clear();
    panelSnapshotPilot.clear();
    snapshotSchemaRequired = false;
    snapshotFixQueue.clear();
    snapshotFixEpoch.clear();
    cutStore.clear();
    timelineStore.clear();
    motionStore.clear();
    selectedDraftIdsForCut.clear();
    selectedPoolPanelIds.clear();
    selectedTimelinePanelId = null;
    selectedPlacementId = null;
    clearTimelineDrafts();
    timelineAddDrafts.clear();
    selectedCutId = null;
    timelineCutId = null;
    highlightedCutPanelId = null;
    cutPanelListCutId = null;
    lastCreatedNumericCutNumber = null;
    lastFilledCutNumberProposal = "";
    resetCutForm();
    detailCutNumberInput.value = "";
    applyDurationParts(
      detailCutDurationSecondsInput,
      detailCutDurationFramesInput,
      detailCutDurationInput,
      "",
    );
    setCutMessage("");
    setTimelineMessage("");
    resetPanelPlaceState();
    history.clear();
    autoAcquireDrafts = [];
    provisionalDevReport = { enabled: false, productRegister: 0 };
    provisionalDevSession = emptyProvisionalSession();
    registrationAnalysis.clear();
    cutNumberOcrCache.clear();
    localTimeDurationCandidates = [];
    localCutNumberReads = [];
    localCutAnalysis = { rows: [], registrableCount: 0 };
    researchManualFrames = null;
    researchPlayback = null;
    localResearchTrace = [];
    localRangeLines = [];
    rangeReviewSession = createRangeReviewSession();
    sidecarStartSession = createSidecarStartSession();
    sidecarCapturePages = [];
    cutFormIntent = emptyCutFormIntent();
    revokeTimeReviewBridge();
    updateTimeReviewOpenButton();
    timePdfJumpCache.clear();
    timeJumpHighlightState = null;
    timeJumpCandidateIndex = 0;
    timeJumpBusy = false;
    overlay.clearTimeJumpHighlight?.();
    setTimePdfJumpStatus("");
    if (timePdfJumpNextButton) timePdfJumpNextButton.hidden = true;
    syncCutGroups();
    autoAcquireCompleted = false;
    autoAcquireProgress = null;
    selectedDraftId = null;
    pageViewZoom = VIEW_ZOOM_FIT;
    overlay.clear();
    cutTimelineEditor.clear();
    motionEditor.clear();
    discardRush();
    resetTimesheetMeta();
  });
}

function syncPanels() {
  overlay.renderPanels([]);
  refreshAcquireDraftOverlay();
  overlay.clampFrame();
  applyPendingTimeJumpHighlight();
  applyCurrentViewZoom();
  renderPanelList();
  renderCutList();
  renderCutDetail();
  renderTimelineViews();
  renderRush();
  requestPriorityThumbnails();
}

function showIdle() {
  fileNameEl.textContent = "";
  viewer.clear();
  overlay.setEnabled(false);
  overlay.clear();
  history.clear();
  resetPanelPlaceState();
  updatePager();
  updatePlaceUi();
  renderPanelList();
  renderCutList();
  renderCutDetail();
  renderTimelineViews();
  renderRush();
  setState("idle", "");
  updateSaveActionState();
  renderSaveStatus();
}

function waitForViewerLayout() {
  if (viewerEl) {
    void viewerEl.offsetHeight;
  }
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(resolve);
    });
  });
}

async function showPage() {
  if (!session) {
    return;
  }
  await waitForViewerLayout();
  await viewer.renderPage(session.document, session.currentPage);
  updatePager();
  syncPanels();
  updatePlaceUi();
}

async function replaceSession(nextSession) {
  const previous = session;
  session = nextSession;
  if ((previous?.sourcePdfSha256 ?? "") !== (nextSession?.sourcePdfSha256 ?? "")) {
    cutNumberOcrCache.clear();
  }
  if (autoAcquireFromInput) {
    autoAcquireFromInput.value = "1";
  }
  if (autoAcquireToInput) {
    autoAcquireToInput.value = String(nextSession?.pageCount || 1);
  }
  panelSnapshotPilot.bindPdf(nextSession?.sourcePdfSha256 ?? "");
  panelImageProvider.clearPageSurfaces?.();
  if (previous?.document) {
    await destroyPdfDocument(previous.document);
  }
  pageViewZoom = VIEW_ZOOM_FIT;
}

function formatProjectUpdatedAt(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleString("ja-JP");
}

function setProjectsStatus(message) {
  if (projectsStatusEl) {
    projectsStatusEl.textContent = message || "";
  }
}

function setProjectsBusy(busy) {
  projectsBusy = busy;
  if (projectsOverlay) {
    projectsOverlay.setAttribute("aria-busy", busy ? "true" : "false");
  }
  if (projectsButton) {
    projectsButton.disabled = busy;
  }
  if (projectsNewPdfInput) {
    projectsNewPdfInput.disabled = busy || !canEditProduction();
  }
  if (projectsImportButton) {
    projectsImportButton.disabled = busy;
  }
  if (projectsCloseButton) {
    projectsCloseButton.disabled = busy;
  }
  projectsListEl?.querySelectorAll("button").forEach((button) => {
    button.disabled = busy;
  });
  updateSaveActionState();
}

function canSaveCurrentProject() {
  return Boolean(appActive && persistenceUserId && currentProjectId && session);
}

async function confirmLargeArchive(byteSize, kind) {
  if (!shouldWarnLargeArchive(byteSize)) {
    return true;
  }
  const sizeLabel = formatProjectByteSize(byteSize);
  const message =
    kind === "import"
      ? largeArchiveImportMessage(sizeLabel)
      : largeArchiveExportMessage(sizeLabel);
  return requestProjectConfirm(message, "続ける");
}

async function confirmLongMp4Export(totalFrames) {
  if (!shouldWarnLongMp4(totalFrames)) {
    return true;
  }
  return requestProjectConfirm(longMp4ExportMessage(), "続ける");
}

async function confirmLargeProjectCopy(byteSizeEstimate) {
  if (!shouldWarnLargeProjectCopy(byteSizeEstimate)) {
    return true;
  }
  const sizeLabel = formatProjectByteSize(byteSizeEstimate);
  const message = `このプロジェクトは約 ${sizeLabel} あります。複製すると容量が増えます。続けますか？`;
  return requestProjectConfirm(message, "続ける");
}

function requestProjectName(currentName) {
  if (typeof projectNameDialog?.ask === "function") {
    return projectNameDialog.ask({
      initialName: currentName || "",
      title: "プロジェクト名",
      acceptLabel: "変更",
    });
  }
  const nextName = window.prompt("プロジェクト名", currentName || "");
  return Promise.resolve(nextName);
}

export function requestProjectConfirm(message, acceptLabel) {
  if (typeof evenPlaceConfirm?.ask === "function") {
    return evenPlaceConfirm.ask({
      message,
      acceptLabel,
    });
  }
  return Promise.resolve(window.confirm(message));
}

function updateSaveActionState() {
  renderSaveStatus();
}

function closeProjectsOverlay() {
  if (projectsOverlay) {
    projectsOverlay.hidden = true;
  }
}

function escapeProjectText(value) {
  return String(value ?? "");
}

async function refreshProjectsStorage() {
  if (projectsStorageEl) {
    const estimate = await readOriginStorageEstimate();
    projectsStorageEl.textContent = formatOriginStorageLine(estimate);
    if (projectsStorageWarningEl) {
      const warning = originStorageWarningText(estimate);
      projectsStorageWarningEl.hidden = !warning;
      projectsStorageWarningEl.textContent = warning;
    }
  }
}

async function refreshProjectsList() {
  if (!projectsListEl) {
    return;
  }
  projectsListEl.replaceChildren();
  await refreshProjectsStorage();
  if (isDemoSession()) {
    setProjectsStatus("デモ作業はタブ内のみです。保存済みプロジェクトは開きません。");
    return;
  }
  if (!persistenceUserId) {
    setProjectsStatus("ログイン中のユーザーのプロジェクトを表示します。");
    return;
  }
  const items = await listUserProjects(persistenceUserId);
  if (items.length === 0) {
    const empty = document.createElement("li");
    empty.className = "projects-item";
    empty.textContent = "プロジェクトはまだありません。";
    projectsListEl.append(empty);
    setProjectsStatus("");
    updateSaveActionState();
    return;
  }
  setProjectsStatus("");
  for (const item of items) {
    const li = document.createElement("li");
    li.className = "projects-item";
    if (item.projectId === currentProjectId) {
      li.classList.add("is-current");
    }
    li.dataset.projectId = item.projectId;

    const main = document.createElement("div");
    main.className = "projects-item-main";

    const name = document.createElement("p");
    name.className = "projects-item-name";
    name.append(escapeProjectText(item.projectName || "Untitled"));
    if (item.projectId === currentProjectId) {
      const badge = document.createElement("span");
      badge.className = "projects-item-current";
      badge.textContent = "開いています";
      name.append(badge);
    }

    const meta = document.createElement("p");
    meta.className = "projects-item-meta";
    const episode = escapeProjectText(item.episode || "—");
    const title = escapeProjectText(item.title || "—");
    meta.textContent = `話数 ${episode} / タイトル ${title}`;

    const file = document.createElement("p");
    file.className = "projects-item-file";
    file.textContent = `PDF ${escapeProjectText(item.fileName || "—")}`;

    const counts = document.createElement("p");
    counts.className = "projects-item-counts";
    counts.textContent = `Cut ${item.cutCount ?? 0} / Panel ${item.panelCount ?? 0}`;

    const size = document.createElement("p");
    size.className = "projects-item-size";
    size.textContent = `約 ${formatProjectByteSize(item.byteSizeEstimate ?? 0)}`;

    const updated = document.createElement("p");
    updated.className = "projects-item-updated";
    updated.textContent = `更新 ${formatProjectUpdatedAt(item.updatedAt)}`;

    main.append(name, meta, file, counts, size, updated);

    const actions = document.createElement("div");
    actions.className = "projects-item-actions";
    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.textContent = "Open";
    openButton.disabled = projectsBusy || !canOpenExistingProduction();
    openButton.addEventListener("click", () => {
      void handleOpenProject(item.projectId);
    });
    const renameButton = document.createElement("button");
    renameButton.type = "button";
    renameButton.textContent = "Rename";
    renameButton.disabled = projectsBusy || !canEditProduction();
    renameButton.addEventListener("click", () => {
      void handleRenameProject(item.projectId, item.projectName);
    });
    const duplicateButton = document.createElement("button");
    duplicateButton.type = "button";
    duplicateButton.textContent = "Duplicate";
    duplicateButton.disabled = projectsBusy || !canEditProduction();
    duplicateButton.addEventListener("click", () => {
      void handleDuplicateProject(item.projectId, item.projectName, item.byteSizeEstimate);
    });
    const exportProjectButton = document.createElement("button");
    exportProjectButton.type = "button";
    exportProjectButton.textContent = "Export";
    exportProjectButton.disabled =
      projectsBusy || !canExportProduction() || isDemoSession();
    exportProjectButton.addEventListener("click", () => {
      void handleExportConterush(item.projectId);
    });
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "projects-delete";
    deleteButton.textContent = "Delete";
    deleteButton.disabled = projectsBusy || !canEditProduction();
    deleteButton.addEventListener("click", () => {
      void handleDeleteProject(item.projectId, item.projectName);
    });
    actions.append(openButton, renameButton, duplicateButton, exportProjectButton, deleteButton);
    li.append(main, actions);
    projectsListEl.append(li);
  }
  updateSaveActionState();
}

async function openProjectsOverlay() {
  if (!appActive) {
    return;
  }
  if (projectsOverlay) {
    projectsOverlay.hidden = false;
  }
  setProjectsStatus("");
  await refreshProjectsList();
}

async function applyOpenedDraft(draft, project, inspected = {}) {
  const token = ++loadToken;
  currentProjectId = project.projectId;
  const restored = await restoreDraftSession(draft, token);
  if (token !== loadToken || restored.stale || !restored.ok) {
    return {
      ok: false,
      reason: restored.reason || RESTORE_REASON.PDF_LOAD,
      message: restored.message || "プロジェクトを表示できませんでした。",
    };
  }
  draftController.rememberMedia(collectDraftMedia());
  draftController.acceptRestored(project.summary ?? null);
  noteMissingMedia(inspected.missingMediaIds ?? []);
  hideRestoreRecovery();
  updateSaveActionState();
  return { ok: true };
}

async function handleOpenProject(projectId) {
  if (!canOpenExistingProduction()) {
    showPersistToast(readOnlyEditMessage());
    return;
  }
  const result = await projectOpGate.run(async () => {
    setProjectsBusy(true);
    restoringDraft = true;
    try {
      if (!persistenceUserId) {
        return { ok: false, message: "ログインしてください。" };
      }
      if (exportBusy()) {
        return { ok: false, message: EXPORT_BLOCK_MESSAGES.switchProject };
      }
      const opened = await openProjectSafely({
        userId: persistenceUserId,
        targetProjectId: projectId,
        currentProjectId,
        prepareProjectSwitch: () =>
          canEditProduction()
            ? persistCurrentProjectForNavigation()
            : Promise.resolve(),
        applyDraft: applyOpenedDraft,
        inspectOptions: { requireMediaBlobs: false },
      });
      if (opened.ok) {
        hideRestoreRecovery();
        showPersistToast(
          opened.switched ? "プロジェクトを開きました" : "このプロジェクトはすでに開いています",
        );
        closeProjectsOverlay();
      } else {
        recordPersistDiag("open-project", new Error(opened.message || "open failed"));
        const userMessage =
          restoreFailureUserMessage(opened.reason, {
            stateOk: opened.stateOk,
          }) || opened.message;
        presentRestoreRecovery({
          reason: opened.reason,
          projectId,
          canReconnect: opened.canReconnect,
          expectedFileName: opened.expectedFileName,
          expectedFileSize: opened.expectedFileSize,
          pageCount: opened.pageCount,
          stateOk: opened.stateOk,
          message: userMessage,
        });
        showPersistToast(userMessage || "プロジェクトを開けませんでした。");
      }
      return opened;
    } finally {
      restoringDraft = false;
      setProjectsBusy(false);
      await refreshProjectsList();
    }
  });
  if (result?.busy) {
    showPersistToast(result.message);
  }
}

async function handleRenameProject(projectId, currentName) {
  if (rejectReadOnlyEdit() || rejectReadOnlyPersist()) {
    return;
  }
  const result = await projectOpGate.run(async () => {
    setProjectsBusy(true);
    try {
      if (!persistenceUserId) {
        return { ok: false, message: "ログインしてください。" };
      }
      const nextName = await requestProjectName(currentName);
      if (nextName === null) {
        return { ok: true, cancelled: true };
      }
      const renamed = await renameProject(persistenceUserId, projectId, nextName);
      if (!renamed.ok) {
        showPersistToast(renamed.message || "名前を変更できませんでした。");
        return renamed;
      }
      if (projectId === currentProjectId && renamed.summary) {
        draftController.rememberSummary(renamed.summary);
      }
      return renamed;
    } finally {
      setProjectsBusy(false);
      await refreshProjectsList();
    }
  });
  if (result?.busy) {
    showPersistToast(result.message);
  }
}

async function handleDuplicateProject(projectId, projectName, byteSizeEstimate) {
  if (rejectReadOnlyEdit() || rejectReadOnlyPersist()) {
    return;
  }
  if (!(await confirmLargeProjectCopy(byteSizeEstimate))) {
    return;
  }
  const result = await projectOpGate.run(async () => {
    setProjectsBusy(true);
    try {
      if (!persistenceUserId) {
        return { ok: false, message: "ログインしてください。" };
      }
      if (exportBusy()) {
        return { ok: false, message: EXPORT_BLOCK_MESSAGES.duplicate };
      }
      if (currentProjectId && session) {
        try {
          await draftController.flushOrThrow();
        } catch (error) {
          console.error(error);
          showPersistToast("直前の作業を保存できなかったため、複製を中止しました。");
          return { ok: false, message: error.message };
        }
      }
      const copied = await copyProject(persistenceUserId, projectId, {
        projectName: nextCopiedProjectName(projectName),
        switchToCopy: false,
      });
      if (!copied.ok) {
        showPersistToast(copied.message || "複製できませんでした。");
        return copied;
      }
      showPersistToast("プロジェクトを複製しました");
      return copied;
    } catch (error) {
      console.error(error);
      const message = isQuotaError(error)
        ? "保存容量が足りないため複製できませんでした。"
        : "複製できませんでした。";
      showPersistToast(message);
      return { ok: false, message };
    } finally {
      setProjectsBusy(false);
      await refreshProjectsList();
    }
  });
  if (result?.busy) {
    showPersistToast(result.message);
  }
}

function downloadBlobFile(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function handleExportConterush(projectId) {
  if (isDemoSession() || rejectReadOnlyExport()) {
    if (isDemoSession()) {
      const message = exportBlockedMessage();
      showPersistToast(message);
      setProjectsStatus(message);
    }
    return;
  }
  const result = await projectOpGate.run(async () => {
    setProjectsBusy(true);
    setProjectsStatus("プロジェクトを書き出しています…");
    let overlayStatus = "";
    try {
      if (!persistenceUserId) {
        overlayStatus = "ログインしてください。";
        showPersistToast(overlayStatus);
        return { ok: false, message: overlayStatus };
      }
      if (exportBusy()) {
        overlayStatus = EXPORT_BLOCK_MESSAGES.exportArchive;
        showPersistToast(overlayStatus);
        return { ok: false, message: overlayStatus };
      }
      if (projectId === currentProjectId && session && canEditProduction()) {
        try {
          await commitVisibleProductionEdits();
          await draftController.flushOrThrow();
        } catch (error) {
          console.error(error);
          recordPersistDiag("export-flush", error);
          overlayStatus = `${userFacingPersistError(error)} 書き出しを中止しました。`;
          showPersistToast(overlayStatus);
          return { ok: false, message: error.message };
        }
      }
      const listed = await listUserProjects(persistenceUserId);
      const summary = listed.find((item) => item.projectId === projectId);
      if (!(await confirmLargeArchive(summary?.byteSizeEstimate, "export"))) {
        overlayStatus = "書き出しをキャンセルしました。";
        return { ok: false, cancelled: true, message: overlayStatus };
      }
      await yieldForPaint();
      const expectedSource = projectId === currentProjectId && session
        ? captureCurrentPdfSourceIdentity() : null;
      const exported = await exportConterushArchive(persistenceUserId, projectId, {
        expectedSource, getCurrentSource: captureCurrentPdfSourceIdentity,
      });
      if (!exported.ok) {
        overlayStatus = exported.message || "プロジェクトを書き出せませんでした。";
        showPersistToast(overlayStatus);
        return exported;
      }
      const delivery = await deliverConterushArchive(exported.blob, exported.fileName, {
        downloadBlob: downloadBlobFile,
        isLocal: isLocalTimesheetWindowAvailable(),
      });
      if (delivery.status === CONTERUSH_EXPORT_SAVE_STATUS.CANCELLED) {
        overlayStatus = conterushExportSaveMessage(delivery);
        return { ok: true, cancelled: true, message: overlayStatus };
      }
      if (
        delivery.status !== CONTERUSH_EXPORT_SAVE_STATUS.SAVED &&
        delivery.status !== CONTERUSH_EXPORT_SAVE_STATUS.DOWNLOADED
      ) {
        overlayStatus = conterushExportSaveMessage(delivery);
        showPersistToast(overlayStatus);
        return { ok: false, message: overlayStatus };
      }
      const stamped = await markBackupExport(persistenceUserId, projectId);
      if (stamped.ok && projectId === currentProjectId) {
        draftController.rememberSummary(stamped.summary);
        renderSaveStatus();
      }
      overlayStatus = "プロジェクトを書き出しました";
      showPersistToast(overlayStatus);
      return exported;
    } catch (error) {
      console.error(error);
      overlayStatus = isQuotaError(error)
        ? "保存容量が足りないため書き出せませんでした。"
        : "プロジェクトを書き出せませんでした。";
      showPersistToast(overlayStatus);
      return { ok: false, message: overlayStatus };
    } finally {
      setProjectsBusy(false);
      await refreshProjectsList();
      setProjectsStatus(overlayStatus);
    }
  });
  if (result?.busy) {
    showPersistToast(result.message);
    setProjectsStatus(result.message || "");
  }
}

async function handleImportConterush(file) {
  if (rejectReadOnlyEdit() || rejectReadOnlyPersist()) {
    return;
  }
  const result = await projectOpGate.run(async () => {
    setProjectsBusy(true);
    setProjectsStatus("プロジェクトを読み込んでいます…");
    restoringDraft = true;
    try {
      if (!persistenceUserId) {
        return { ok: false, message: "ログインしてください。" };
      }
      if (exportBusy()) {
        return { ok: false, message: EXPORT_BLOCK_MESSAGES.importArchive };
      }
      if (!file) {
        return { ok: false, message: ".conterush ファイルを選んでください。" };
      }
      if (!(await confirmLargeArchive(file.size, "import"))) {
        return { ok: false, cancelled: true, message: "読み込みをキャンセルしました。" };
      }
      await yieldForPaint();
      if (currentProjectId && session) {
        try {
          await persistCurrentProjectForNavigation();
        } catch (error) {
          console.error(error);
          showPersistToast("直前の作業を保存できなかったため、読み込みを中止しました。");
          return { ok: false, message: error.message };
        }
      }
      const imported = await importConterushArchive(persistenceUserId, file);
      if (!imported.ok) {
        showPersistToast(imported.message || "プロジェクトを読み込めませんでした。");
        return imported;
      }
      const applied = await applyOpenedDraft(imported.draft, imported.project);
      if (!applied.ok) {
        showPersistToast(applied.message || "読み込んだプロジェクトを表示できませんでした。");
        return applied;
      }
      closeProjectsOverlay();
      showPersistToast("プロジェクトを読み込みました");
      return imported;
    } catch (error) {
      console.error(error);
      const message = isQuotaError(error)
        ? "保存容量が足りないため読み込めませんでした。"
        : "プロジェクトを読み込めませんでした。";
      showPersistToast(message);
      return { ok: false, message };
    } finally {
      restoringDraft = false;
      setProjectsBusy(false);
      setProjectsStatus("");
      await refreshProjectsList();
    }
  });
  if (result?.busy) {
    showPersistToast(result.message);
  }
}

async function handleDeleteProject(projectId, projectName) {
  if (rejectReadOnlyEdit() || rejectReadOnlyPersist()) {
    return;
  }
  const label = String(projectName || "").trim() || "Untitled";
  const confirmed = await requestProjectConfirm(
    `「${label}」を削除します。このプロジェクトを削除します。この操作は元に戻せません。`,
    "削除",
  );
  if (!confirmed) {
    return;
  }
  const result = await projectOpGate.run(async () => {
    setProjectsBusy(true);
    restoringDraft = true;
    try {
      if (!persistenceUserId) {
        return { ok: false, message: "ログインしてください。" };
      }
      if (exportBusy()) {
        return { ok: false, message: EXPORT_BLOCK_MESSAGES.deleteProject };
      }
      const deletingActive = projectId === currentProjectId;
      if (deletingActive) {
        try {
          await persistCurrentProjectForNavigation();
        } catch (error) {
          console.error(error);
          showPersistToast("直前の作業を保存できなかったため、削除を中止しました。");
          return { ok: false, message: error.message };
        }
        draftController.cancel();
        currentProjectId = null;
        clearSessionData();
        await replaceSession(null);
        showIdle();
      }
      const deleted = await deleteProjectAndRepair(persistenceUserId, projectId);
      if (!deleted.wasActive) {
        showPersistToast("プロジェクトを削除しました");
        return { ok: true, ...deleted };
      }
      if (!deleted.nextProjectId) {
        currentProjectId = null;
        draftController.forgetMedia();
        showIdle();
        showPersistToast("プロジェクトを削除しました");
        return { ok: true, ...deleted };
      }
      const opened = await openProjectSafely({
        userId: persistenceUserId,
        targetProjectId: deleted.nextProjectId,
        currentProjectId: null,
        applyDraft: applyOpenedDraft,
        inspectOptions: { requireMediaBlobs: false },
      });
      if (opened.ok) {
        showPersistToast("プロジェクトを削除し、別のプロジェクトを開きました");
      } else {
        currentProjectId = null;
        showIdle();
        showPersistToast("プロジェクトを削除しました。残りのプロジェクトは一覧から開けます。");
      }
      return { ok: true, ...deleted, opened };
    } finally {
      restoringDraft = false;
      setProjectsBusy(false);
      await refreshProjectsList();
    }
  });
  if (result?.busy) {
    showPersistToast(result.message);
  }
}

let allowingNewProjectPdf = false;
let loadedDevRevisionPromise = null;

function ensureLoadedDevRevision() {
  if (!isLocalDevBypassEnabled({ hostname: location.hostname, search: location.search })) {
    return null;
  }
  if (!loadedDevRevisionPromise) {
    loadedDevRevisionPromise = readDevRevision().catch(() => null);
  }
  return loadedDevRevisionPromise;
}

function handleNewProjectClick(event) {
  if (allowingNewProjectPdf) return;
  if (rejectReadOnlyEdit()) {
    event.preventDefault();
    return;
  }
  if (!isDemoSession() && rejectReadOnlyPersist()) {
    event.preventDefault();
    return;
  }
  if (projectOpGate.isBusy() || projectsBusy) {
    event.preventDefault();
    showPersistToast("別のプロジェクト操作が完了するまで待ってください。");
    return;
  }
  if (!appActive || !persistenceUserId) {
    event.preventDefault();
    showPersistToast("ログインしてください。");
    return;
  }
  if (exportBusy()) {
    event.preventDefault();
    showPersistToast(EXPORT_BLOCK_MESSAGES.newProject);
    return;
  }
  if (!isLocalDevBypassEnabled({ hostname: location.hostname, search: location.search })) return;
  event.preventDefault();
  void continueNewProjectPdf(event.currentTarget);
}

async function handleFileChange(event, { forceNew = false } = {}) {
  if (!appActive) {
    event.target.value = "";
    return;
  }
  const fileProbe = event.target.files?.[0];
  const reconnectingProbe = !forceNew && isSamePdfReconnect(session, fileProbe);
  if (!canEditProduction() && (forceNew || !reconnectingProbe)) {
    event.target.value = "";
    showPersistToast(readOnlyEditMessage());
    return;
  }
  if (!canPersistProduction() && !isDemoSession() && (forceNew || !session)) {
    event.target.value = "";
    showPersistToast(persistBlockedMessage());
    return;
  }
  if (exportBusy()) {
    event.target.value = "";
    setExportMessage(EXPORT_BLOCK_MESSAGES.replacePdf, true);
    return;
  }
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) {
    return;
  }

  const result = await projectOpGate.run(async () => {
    setProjectsBusy(true);
    restoringDraft = false;
    const reconnecting = !forceNew && isSamePdfReconnect(session, file);
    const pdfBlob = file.slice(0, file.size, file.type || "application/pdf");
    const token = ++loadToken;
    fileNameEl.textContent = file.name;
    prevButton.disabled = true;
    nextButton.disabled = true;
    setState("loading", reconnecting ? "PDFを再接続しています…" : "読み込み中…");

    try {
      const loaded = await loadPdfFromFile(file);
      if (token !== loadToken) {
        await destroyPdfDocument(loaded.document);
        return { ok: false, stale: true };
      }

      if (reconnecting) {
        const currentPage = Math.min(
          Math.max(session.currentPage || 1, 1),
          loaded.pageCount,
        );
        await replaceSession({
          fileName: file.name,
          fileSize: file.size,
          pageCount: loaded.pageCount,
          currentPage,
          document: loaded.document,
          sourcePdfSha256: loaded.sourcePdfSha256,
        });
      } else {
        try {
          await persistCurrentProjectForNavigation();
        } catch (error) {
          console.error(error);
          await destroyPdfDocument(loaded.document);
          showPersistToast("直前の作業を保存できなかったため、新しいPDFを開きませんでした。");
          if (session) {
            setState("viewing", "");
          } else {
            showIdle();
          }
          return { ok: false, message: error.message };
        }
        if (isDemoSession()) {
          currentProjectId = currentProjectId || createDemoProjectId();
        } else {
          currentProjectId = createProjectId();
        }
        clearSessionData();
        await replaceSession({
          fileName: file.name,
          fileSize: file.size,
          pageCount: loaded.pageCount,
          currentPage: 1,
          document: loaded.document,
          sourcePdfSha256: loaded.sourcePdfSha256,
        });
        markE2e246("pdf-loaded", {
          fileName: file.name,
          pageCount: loaded.pageCount,
          sha: loaded.sourcePdfSha256,
          bytes: file.size,
        });
      }
      await draftController.replacePdf({
        blob: pdfBlob,
        fileName: file.name,
        fileSize: file.size,
        pageCount: loaded.pageCount,
      });
      if (!reconnecting && canPersistProduction() && !isDemoSession()) {
        await writeUserMeta(persistenceUserId, {
          lastActiveProjectId: currentProjectId,
        });
      }
      updateSaveActionState();
      renderPanelList();
      renderCutList();
      renderTimelineViews();
      setState("viewing", "読み込み中…");
      void viewerEl.offsetHeight;

      try {
        await showPage();
      } catch (renderError) {
        if (token !== loadToken) {
          return { ok: false, stale: true };
        }
        if (renderError?.name === "RenderingCancelledException") {
          return { ok: false, stale: true };
        }
        console.error(renderError);
        setState("error", "ページを表示できませんでした。");
        updatePager();
        syncPanels();
        return { ok: false };
      }

      if (token !== loadToken) {
        return { ok: false, stale: true };
      }
      setState("viewing", "");
      initSelectionFrame();
      if (!reconnecting) {
        prepareFreshPdfPlaceUi();
      }
      if (reconnecting) {
        requestAllThumbnails();
      }
      syncPanels();
      return { ok: true };
    } catch (error) {
      if (token !== loadToken) {
        return { ok: false, stale: true };
      }
      console.error(error);
      if (session) {
        fileNameEl.textContent = session.fileName;
        stopRushKeepData();
        setState(
          "viewing",
          "新しいPDFを読み込めませんでした。直前のPDFを表示しています。",
        );
        updatePager();
        syncPanels();
        return { ok: false };
      }
      fileNameEl.textContent = "";
      viewer.clear();
      overlay.clear();
      updatePager();
      renderPanelList();
      renderCutList();
      renderCutDetail();
      renderTimelineViews();
      renderRush();
      setState(
        "error",
        "PDFを読み込めませんでした。ファイルが壊れているか、PDFではない可能性があります。",
      );
      return { ok: false };
    } finally {
      setProjectsBusy(false);
    }
  });
  if (result?.busy) {
    showPersistToast(result.message);
  }
}

function openNewProjectPdfPicker(input) {
  allowingNewProjectPdf = true;
  try {
    if (typeof input?.showPicker === "function") {
      input.showPicker();
      return;
    }
    input?.click();
  } catch {
    try {
      input?.click();
    } catch {
      // Leave the dialog closed when the browser rejects both calls.
    }
  } finally {
    allowingNewProjectPdf = false;
  }
}

async function continueNewProjectPdf(input) {
  const watch = ensureLoadedDevRevision();
  let decision = "pick";
  let latest = null;
  try {
    const loaded = watch ? await watch : null;
    latest = await readDevRevision();
    const cached = await readDevRevision(globalThis.fetch, { cache: "force-cache" });
    decision = decideDevProjectReload({
      enabled: true,
      loaded,
      latest,
      cached,
      alreadyReloadedFor: sessionStorage.getItem(DEV_REVISION_RELOAD_KEY),
    });
  } catch (error) {
    console.error(error);
    decision = "pick";
  }
  if (decision !== "reload") {
    openNewProjectPdfPicker(input);
    return;
  }
  const outcome = await applyDevProjectReload({
    decision,
    latest,
    persist: () => persistCurrentProjectForNavigation(),
    remember: (revision) => {
      sessionStorage.setItem(DEV_REVISION_RELOAD_KEY, revision);
      sessionStorage.setItem(DEV_REVISION_RETURN_KEY, location.href);
    },
    reload: () => {
      location.assign("/dev-refresh.html");
    },
  });
  if (outcome === "stay") {
    showPersistToast("直前の作業を保存できなかったため、ページを更新しませんでした。");
  }
}

async function goToPage(pageNumber, { persist = true } = {}) {
  if (!session) {
    return;
  }
  const nextPage = Math.min(Math.max(pageNumber, 1), session.pageCount);
  const alreadyShowing =
    nextPage === session.currentPage && viewer.getLastRenderedPage() === nextPage;
  if (alreadyShowing) {
    if (persist) {
      scheduleDraftSave();
    }
    return;
  }
  session.currentPage = nextPage;
  clearOffPageFrameSelection();
  updatePlaceUi();
  refreshAcquireDraftOverlay();
  if (scrubberPointerActive) {
    previewPageFromScrubber();
  } else {
    updatePager();
  }
  if (persist) {
    scheduleDraftSave();
  }
  try {
    const rendered = await viewer.renderPage(session.document, nextPage);
    if (!session || session.currentPage !== nextPage || rendered?.ok !== true) {
      return;
    }
    setState("viewing", "");
    syncPanels();
    updatePlaceUi();
  } catch (error) {
    if (error?.name === "RenderingCancelledException") {
      return;
    }
    if (!session || session.currentPage !== nextPage) {
      return;
    }
    console.error(error);
    setState("error", "ページを表示できませんでした。");
    syncPanels();
    updatePlaceUi();
  }
}

function scheduleRefit() {
  if (!appActive || !session || document.body.dataset.state !== "viewing") {
    return;
  }
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    showPage().catch((error) => {
      if (error?.name === "RenderingCancelledException") {
        return;
      }
      console.error(error);
    });
  }, 100);
}

function showPersistToast(message) {
  if (!persistToastEl || !message) {
    return;
  }
  persistToastEl.textContent = message;
  persistToastEl.hidden = false;
  window.clearTimeout(persistToastTimer);
  persistToastTimer = window.setTimeout(() => {
    persistToastEl.hidden = true;
    persistToastEl.textContent = "";
  }, 3200);
}

function noteVisibleProductionEdit() {
  draftController?.refreshStatus?.();
}

function renderSaveStatus(snapshot = draftController.getSnapshot?.()) {
  if (!saveStatusEl) {
    return;
  }
  if (isDemoSession()) {
    saveStatusEl.hidden = true;
    if (saveBackupHintEl) {
      saveBackupHintEl.hidden = true;
    }
    if (persistRetryButton) {
      persistRetryButton.hidden = true;
    }
    return;
  }
  const hasProject = Boolean(appActive && persistenceUserId && currentProjectId && session);
  const kind = hasProject
    ? snapshot?.kind ?? SAVE_KIND.idle
    : SAVE_KIND.idle;
  const label = formatSaveStatusLabel(kind, {
    lastPersistedAt: snapshot?.lastPersistedAt,
  });
  saveStatusEl.hidden = !label;
  saveStatusEl.textContent = label;
  saveStatusEl.classList.toggle("is-error", kind === SAVE_KIND.error);
  saveStatusEl.classList.toggle("is-unsaved", kind === SAVE_KIND.unsaved);
  saveStatusEl.title =
    kind === SAVE_KIND.error && snapshot?.lastError
      ? `${userFacingPersistError(snapshot.lastError)} ${SAVE_STATUS_HELP}`
      : SAVE_STATUS_HELP;

  if (persistRetryButton) {
    const showRetry =
      hasProject &&
      canEditProduction() &&
      shouldShowPersistRetry({ kind });
    persistRetryButton.hidden = !showRetry;
    persistRetryButton.disabled = !showRetry || projectsBusy || persistRetryBusy;
  }

  if (saveBackupHintEl) {
    const summary = draftController.getSummary?.();
    const showHint =
      hasProject &&
      kind !== SAVE_KIND.error &&
      shouldShowBackupReminder({
        cutCount: summary?.cutCount ?? cutStore.listAll().length,
        panelCount: summary?.panelCount ?? panelStore.count(),
        lastBackupExportAt: summary?.lastBackupExportAt,
      });
    saveBackupHintEl.hidden = !showHint;
    if (showHint) {
      saveBackupHintEl.textContent = BACKUP_REMINDER_TEXT;
    }
  }
}

function hideRestoreRecovery() {
  restoreRecovery = null;
  if (restoreRecoveryEl) {
    restoreRecoveryEl.hidden = true;
  }
}

function presentRestoreRecovery(info) {
  restoreRecovery = info;
  if (!restoreRecoveryEl || !info) {
    hideRestoreRecovery();
    return;
  }
  const message =
    info.message ||
    restoreFailureUserMessage(info.reason, { stateOk: info.stateOk });
  if (restoreRecoveryMessageEl) {
    restoreRecoveryMessageEl.textContent = message;
  }
  restoreRecoveryEl.hidden = false;
  if (restoreRecoveryRetryButton) {
    restoreRecoveryRetryButton.hidden = !info.projectId;
  }
  if (restoreRecoveryPdfButton) {
    restoreRecoveryPdfButton.hidden = !canReconnectPdf(info.reason, {
      canReconnect: info.canReconnect,
    });
  }
}

function noteMissingMedia(ids) {
  missingMediaIds.clear();
  for (const id of ids ?? []) {
    missingMediaIds.add(id);
  }
  if (missingMediaIds.size > 0) {
    showPersistToast(MISSING_MEDIA_WARNING);
  }
}

async function requestPersistentStorageOnce() {
  if (!canPersistProduction() || isDemoSession()) {
    return;
  }
  if (persistStorageRequested) {
    return;
  }
  persistStorageRequested = true;
  try {
    await maybeRequestPersistentStorage();
  } catch (error) {
    console.error(error);
  }
}

function recordPersistDiag(operation, error, extra) {
  recordDiagEvent({
    operation,
    error,
    projectId: currentProjectId,
    schemaVersion: DRAFT_SCHEMA_VERSION,
    extra,
  });
}

function collectDraftState() {
  const omitted = omitProvisionalSessionFromPersist({
    panels: panelStore.listInRegistrationOrder(),
    cuts: cutStore.listAll(),
    timelines: cutStore
      .listAll()
      .map((cut) => timelineStore.getByCutId(cut.id))
      .filter(Boolean),
    motions: motionStore.listAll(),
    researchTrace: sanitizeResearchTrace(localResearchTrace).filter((item) =>
      cutStore.getById(item.cutId),
    ),
  }, provisionalDevSession);
  return serializeProjectState({
    userId: persistenceUserId,
    projectId: currentProjectId,
    currentPage: session?.currentPage ?? 1,
    panels: omitted.panels,
    cuts: omitted.cuts,
    timelines: omitted.timelines,
    motions: omitted.motions,
    metadata: {
      timesheetEpisode,
      timesheetTitle,
      selectedCutId: provisionalDevSession?.cutIds?.has?.(selectedCutId)
        ? null
        : selectedCutId,
      cutListMode,
      timesheetShowCellNumbers,
    },
    provisionalFrames: serializeProvisionalFrames(autoAcquireDrafts),
    researchTrace: omitted.researchTrace,
    autoAcquire: autoAcquireCompleted ? { status: "completed" } : undefined,
    timesheetAnnotations: serializeLoadedTimesheetAnnotations(),
    sourcePdfSha256: session?.sourcePdfSha256,
  });
}

function collectDraftMedia() {
  const entries = panelMediaStore.listEntries();
  if (!provisionalDevSession?.active) {
    return entries;
  }
  const panelIds = provisionalDevSession.panelIds instanceof Set
    ? provisionalDevSession.panelIds
    : new Set(provisionalDevSession.panelIds ?? []);
  return entries.filter((entry) => !panelIds.has(entry.panelId));
}

const draftController = createDraftController({
  getUserId: () => persistenceUserId,
  getProjectId: () => currentProjectId,
  hasSession: () => Boolean(session) && appActive && !restoringDraft,
  collectState: collectDraftState,
  collectMedia: collectDraftMedia,
  usesSnapshotSchema: () => snapshotSchemaRequired,
  hasUncommittedVisibleProduction: () =>
    hasUncommittedVisibleProductionEdit({
      cutDetail: hasUncommittedCutDetail,
      timelineNumeric: () => Boolean(cutTimelineEditor.hasPendingNumeric?.()),
      timelineDrag: () => Boolean(cutTimelineEditor.isDragging?.()),
      motionInputs: () => Boolean(motionEditor.hasPendingInputs?.()),
      motionDrag: () => Boolean(motionEditor.hasPendingDrag?.()),
      timesheetInk: () => Boolean(timesheetEditor.hasInProgressInk?.()),
      detachedInk: () => Boolean(timesheetDetached.hasTransientInk?.()),
      panelDrawing: () => Boolean(drawingEditor.hasUncommittedVisibleProduction?.()),
    }),
  onError(error) {
    console.error(error);
    recordPersistDiag("autosave", error);
    showPersistToast(userFacingPersistError(error));
  },
  onStatusChange() {
    renderSaveStatus();
  },
});
drawingEditor.setOnVisibleEditChange?.(noteVisibleProductionEdit);

function scheduleDraftSave() {
  if (!canPersistProduction()) {
    return;
  }
  if (!canEditProduction()) {
    return;
  }
  if (!appActive || restoringDraft || !persistenceUserId || !currentProjectId || !session) {
    return;
  }
  draftController.schedule();
}

function commitTimesheetFieldsFromInputs() {
  if (!canEditProduction()) {
    return false;
  }
  let changed = false;
  if (timesheetEpisodeInput && timesheetEpisodeInput.value !== timesheetEpisode) {
    timesheetEpisode = timesheetEpisodeInput.value;
    changed = true;
  }
  if (timesheetTitleInput && timesheetTitleInput.value !== timesheetTitle) {
    timesheetTitle = timesheetTitleInput.value;
    changed = true;
  }
  if (changed) {
    if (timesheetPreviewOpen || timesheetSheetModal.isOpen()) {
      updateTimesheetUi();
    }
    scheduleDraftSave();
  }
  return changed;
}

async function finalizePanelDrawingForPersist() {
  if (!drawingEditor.isOpen()) {
    return;
  }
  drawingEditor.finalizeActiveStroke();
  if (
    !drawingEditor.hasPendingCommands()
    && !drawingEditor.hasUncommittedVisibleProduction()
  ) {
    await drawingEditor.close();
    await drawingApplyDone;
    return;
  }
  await drawingEditor.commit();
  await drawingApplyDone;
}

const visibleProductionCommit = createVisibleProductionCommit({
  commitTimesheetFields: commitTimesheetFieldsFromInputs,
  commitCutDetail: () => commitSelectedCutDetail(),
  commitTimelineNumeric() {
    commitSelectedPlacement();
    cutTimelineEditor.commitPendingNumeric?.();
  },
  commitTimelineDrag() {
    cutTimelineEditor.commitPendingDrag?.();
  },
  commitMotionInputs() {
    motionEditor.commitPendingInputs?.();
  },
  commitMotionDrag() {
    motionEditor.commitPendingDrag?.();
  },
  finalizeTimesheetInk() {
    timesheetInkSession.finishInProgress?.();
  },
  prepareDetachedTimesheet() {
    return timesheetDetached.prepareForPersist?.();
  },
  finalizePanelDrawing: finalizePanelDrawingForPersist,
});

export function captureCurrentPdfSourceIdentity() {
  return Object.freeze({ userId: persistenceUserId, projectId: currentProjectId,
    generation: loadToken, sha256: session?.sourcePdfSha256 });
}

// For artifact preparation only: callers keep the binding and assert again after
// any further asynchronous assembly, before delivering their captured artifact.
export async function readCurrentProjectSourcePdf(expected = captureCurrentPdfSourceIdentity()) {
  return readVerifiedProjectPdf(expected, captureCurrentPdfSourceIdentity);
}

export function assertCurrentProjectSourcePdf(expected) {
  assertCurrentPdfSource(expected, captureCurrentPdfSourceIdentity);
}

export async function commitVisibleProductionEdits() {
  await visibleProductionCommit.commitVisibleProductionEdits();
}

function bindHistoryAutosaveOnce() {
  if (historyAutosaveBound) {
    return;
  }
  historyAutosaveBound = true;
  const push = history.push.bind(history);
  history.push = (entry) => {
    push(entry);
    scheduleDraftSave();
  };
}

function bindPersistFlushListenersOnce() {
  if (persistListenersBound) {
    return;
  }
  persistListenersBound = true;
  // Web cannot wait for IndexedDB after pagehide/beforeunload. This is an
  // opportunistic flush only; it does not guarantee the latest revision is
  // committed. Local close uses flushLatestForClose via the Tauri barrier.
  const flushDraft = () => {
    if (!canEditProduction()) {
      return;
    }
    if (!appActive || restoringDraft || !persistenceUserId || !currentProjectId || !session) {
      return;
    }
    void draftController.flush();
  };
  window.addEventListener("pagehide", flushDraft);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushDraft();
    }
  });
}

export async function flushLatestForClose() {
  // A load/navigation transition is not permission to terminate.
  if (restoringDraft || projectOpGate.isBusy()) {
    return { ok: false, error: new Error("プロジェクト操作中のため、閉じるのを中止しました。") };
  }
  if (!canEditProduction() || !canPersistProduction()) {
    return { ok: true, skipped: true };
  }
  if (!appActive || restoringDraft || !persistenceUserId || !currentProjectId || !session) {
    return { ok: true, skipped: true };
  }
  try {
    await commitVisibleProductionEdits();
    await draftController.flushOrThrow();
    return { ok: true };
  } catch (error) {
    console.error(error);
    recordPersistDiag("close-flush", error);
    showPersistToast(
      `${userFacingPersistError(error)} 最新の作業を保存できなかったため、閉じるのを中止しました。`,
    );
    return { ok: false, error };
  }
}

export async function retryFailedPersist() {
  if (!canEditProduction() || !canPersistProduction() || !canSaveCurrentProject()) {
    return { ok: false, skipped: true };
  }
  try {
    await commitVisibleProductionEdits();
    await draftController.flushOrThrow();
    return { ok: true };
  } catch (error) {
    console.error(error);
    recordPersistDiag("persist-retry", error);
    return { ok: false, error };
  }
}

async function handlePersistRetry() {
  if (persistRetryBusy || persistRetryButton?.hidden) {
    return;
  }
  persistRetryBusy = true;
  if (persistRetryButton) {
    persistRetryButton.disabled = true;
  }
  try {
    const result = await projectOpGate.run(async () => retryFailedPersist());
    if (result?.busy) {
      showPersistToast(result.message);
    }
  } finally {
    persistRetryBusy = false;
    renderSaveStatus();
  }
}

function requestAllThumbnails() {
  requestPriorityThumbnails();
}

async function restoreDraftSession(draft, token) {
  if (!draft?.pdf?.blob) {
    return {
      ok: false,
      reason: RESTORE_REASON.PDF_UNAVAILABLE,
      message: restoreFailureUserMessage(RESTORE_REASON.PDF_UNAVAILABLE),
    };
  }
  let loaded;
  try {
    const file = new File([draft.pdf.blob], draft.pdf.fileName, {
      type: draft.pdf.blob.type || "application/pdf",
    });
    loaded = await loadPdfFromFile(file, { restoring: true });
    assertPdfHash(draft.state?.sourcePdfSha256, loaded.sourcePdfSha256);
  } catch (error) {
    console.error(error);
    await destroyPdfDocument(loaded?.document);
    recordPersistDiag("restore-pdf", error);
    return {
      ok: false,
      reason: RESTORE_REASON.PDF_LOAD,
      message: restoreFailureUserMessage(RESTORE_REASON.PDF_LOAD),
    };
  }
  if (token !== loadToken) {
    await destroyPdfDocument(loaded.document);
    return { ok: false, stale: true };
  }

  // Empty live UI/stores only, then apply the saved draft. IndexedDB is not
  // deleted and this is not the user "new PDF" path.
  clearSessionData();
  const pageCount = loaded.pageCount;
  const currentPage = Math.min(
    Math.max(draft.state.currentPage || 1, 1),
    pageCount,
  );
  await replaceSession({
    fileName: draft.pdf.fileName,
    fileSize: draft.pdf.fileSize ?? draft.pdf.blob.size,
    pageCount,
    currentPage,
    document: loaded.document,
    sourcePdfSha256: loaded.sourcePdfSha256,
  });
  if (token !== loadToken) {
    return { ok: false, stale: true };
  }

  withProductionWriteBypass(() => {
    applyDraftToStores(draft, {
      panelStore,
      panelMediaStore,
      cutStore,
      timelineStore,
      motionStore,
    });
    panelSnapshotPilot.loadStored(draft.snapshots);
    snapshotSchemaRequired =
      draft.state?.schemaVersion === SNAPSHOT_SCHEMA_VERSION ||
      (draft.snapshots?.length ?? 0) > 0;
  });
  restorePersistedProvisionalFrames(draft.state, pageCount);
  localResearchTrace = sanitizeResearchTrace(draft.state.researchTrace);
  lastCreatedNumericCutNumber = null;
  fillNewCutNumberDefault({ force: true });
  applyNewCutDurationDefault({ force: true });
  draftController.rememberMedia(collectDraftMedia());

  timesheetEpisode = String(draft.state.metadata?.timesheetEpisode ?? "");
  timesheetTitle = String(draft.state.metadata?.timesheetTitle ?? "");
  timesheetShowCellNumbers =
    draft.state.metadata?.timesheetShowCellNumbers !== false;
  cutListMode = draft.state.metadata?.cutListMode === "pdf" ? "pdf" : "number";
  syncCutOrderButtons();
  loadTimesheetAnnotations(draft.state.timesheetAnnotations);
  timesheetInkSession.clearAll();
  lastTimesheetFactSig = "";
  timesheetBridge.invalidateSession();
  timesheetDetached.invalidate("project-switch");
  rememberGeneratedFactSignature();
  syncTimesheetInputs();

  fileNameEl.textContent = draft.pdf.fileName;
  setState("viewing", "");
  await waitForViewerLayout();
  await showPage();
  if (token !== loadToken) {
    return { ok: false, stale: true };
  }
  initSelectionFrame();
  const selectedId = draft.state.metadata?.selectedCutId ?? null;
  syncPanels();
  if (selectedId && cutStore.getById(selectedId)) {
    selectCut(selectedId);
  } else {
    requestPriorityThumbnails();
  }
  return { ok: true };
}

async function tryRestoreDraft() {
  if (!persistenceUserId || restoringDraft) {
    return;
  }
  restoringDraft = true;
  const userId = persistenceUserId;
  const token = ++loadToken;
  try {
    const raw = await readUserDraft(userId);
    if (token !== loadToken) {
      return;
    }
    if (!raw) {
      currentProjectId = null;
      return;
    }
    const projectId = raw.projectId ?? null;
    const inspected = projectId
      ? await inspectProjectForOpen(userId, projectId, {
          requireMediaBlobs: false,
        })
      : { ok: false, reason: RESTORE_REASON.NOT_FOUND, message: "プロジェクトが見つかりません。" };
    if (token !== loadToken) {
      return;
    }
    if (!inspected.ok) {
      currentProjectId = projectId;
      showIdle();
      recordPersistDiag("restore", new Error(inspected.message || "restore failed"));
      presentRestoreRecovery({
        ...inspected,
        projectId,
        message: restoreFailureUserMessage(inspected.reason, {
          stateOk: inspected.stateOk,
        }),
      });
      showPersistToast(inspected.message || restoreFailureUserMessage(inspected.reason));
      return;
    }
    currentProjectId = projectId;
    const restored = await restoreDraftSession(inspected.draft, token);
    if (token !== loadToken || restored.stale) {
      return;
    }
    if (!restored.ok) {
      clearSessionData();
      await replaceSession(null);
      showIdle();
      recordPersistDiag("restore-session", new Error(restored.message || "restore session failed"));
      presentRestoreRecovery({
        reason: restored.reason || RESTORE_REASON.PDF_LOAD,
        projectId,
        canReconnect: Boolean(raw.summary?.fileName && raw.summary?.fileSize),
        expectedFileName: raw.summary?.fileName || inspected.draft?.pdf?.fileName,
        expectedFileSize: raw.summary?.fileSize || inspected.draft?.pdf?.fileSize,
        pageCount: raw.summary?.pageCount || inspected.draft?.pdf?.pageCount,
        stateOk: true,
        message: restored.message,
      });
      showPersistToast(restored.message || restoreFailureUserMessage(restored.reason));
      return;
    }
    draftController.acceptRestored(raw.summary ?? inspected.project?.summary ?? null);
    noteMissingMedia(inspected.missingMediaIds ?? []);
    hideRestoreRecovery();
    showPersistToast("前回の作業を復元しました");
    void requestPersistentStorageOnce();
    updateSaveActionState();
  } catch (error) {
    console.error(error);
    if (token !== loadToken) {
      return;
    }
    recordPersistDiag("restore", error);
    clearSessionData();
    await replaceSession(null);
    showIdle();
    const message = error?.name === "StorageUpgradeBlockedError"
      ? userFacingPersistError(error)
      : restoreFailureUserMessage(RESTORE_REASON.STORAGE_READ);
    presentRestoreRecovery({
      reason: RESTORE_REASON.STORAGE_READ,
      projectId: currentProjectId,
      message,
    });
    showPersistToast(message);
  } finally {
    restoringDraft = false;
    renderSaveStatus();
  }
}

async function handleRestoreRetry() {
  const projectId = restoreRecovery?.projectId;
  if (!projectId) {
    await openProjectsOverlay();
    return;
  }
  await handleOpenProject(projectId);
}

async function handleRestoreReconnectFile(file) {
  const info = restoreRecovery;
  if (!info?.projectId || !file || !persistenceUserId) {
    return;
  }
  if (
    !isSamePdfReconnect(
      { fileName: info.expectedFileName, fileSize: info.expectedFileSize },
      file,
    )
  ) {
    showPersistToast(PDF_RECONNECT_MISMATCH_MESSAGE);
    return;
  }
  const pageCount = Number(info.pageCount) || 1;
  try {
    await writeProjectPdf(persistenceUserId, info.projectId, {
      blob: file.slice(0, file.size, file.type || "application/pdf"),
      fileName: file.name,
      fileSize: file.size,
      pageCount,
    });
  } catch (error) {
    console.error(error);
    recordPersistDiag("pdf-reconnect-write", error);
    showPersistToast(userFacingPersistError(error));
    return;
  }
  await handleOpenProject(info.projectId);
}

function bindAppListenersOnce() {
  if (appListenersBound) {
    return;
  }
  appListenersBound = true;
  bindHistoryAutosaveOnce();
  bindPersistFlushListenersOnce();
  bindNumericHalfWidthInputs(document);

  cutForm.addEventListener("submit", handleCutFormSubmit);
  cutOrderNumberButton?.addEventListener("click", () => setCutListMode("number"));
  cutOrderPdfButton?.addEventListener("click", () => setCutListMode("pdf"));
  syncCutOrderButtons();
  cutAddButton?.addEventListener("click", () => createCutFromRegisterForm("end"));
  cutInsertButton?.addEventListener("click", () => createCutFromRegisterForm("before"));
  for (const input of [cutDurationSecondsInput, cutDurationFramesInput]) {
    input?.addEventListener("input", () => {
      cutDurationEdited = true;
    });
  }
  syncCutRegisterButtons();
  for (const input of [cutNumberInput, detailCutNumberInput]) {
    const sanitizeCutNumberField = () => {
      const next = stripDisallowedCutNumberChars(toHalfWidthAlphanumeric(input.value));
      if (next === input.value) {
        return;
      }
      const cursor = Math.min(input.selectionStart ?? next.length, next.length);
      input.value = next;
      input.setSelectionRange(cursor, cursor);
    };
    input?.addEventListener("input", (event) => {
      if (event.isComposing || input.isComposing) {
        return;
      }
      sanitizeCutNumberField();
    });
    input?.addEventListener("compositionend", () => {
      sanitizeCutNumberField();
    });
  }
  document.querySelector("#cut-groups-dev-register")?.addEventListener("click", handleDevPlaybackRegistration);
  document.querySelector("#research-preview-play")?.addEventListener("click", handleResearchPreview);
  document.querySelector("#range-registration-play")?.addEventListener("click", () => {
    void handleRangeRegistration();
  });
  document.querySelector("#research-preview-clear")?.addEventListener("click", clearResearchPreview);
  document.querySelector("#time-review-open")?.addEventListener("click", () => {
    void handleTimeReviewOpen();
  });
  mountSavedTimeResearchView();
  if (session) {
    refreshSavedTimeResearchView({
      pageNumber: session.currentPage,
      pdfSha: session.sourcePdfSha256 ?? "",
    });
  }
  timePdfJumpButton?.addEventListener("click", () => {
    void handleTimePdfJump({ cycleNext: false });
  });
  timePdfJumpNextButton?.addEventListener("click", () => {
    void handleTimePdfJump({ cycleNext: true });
  });
  document.querySelector("#panel-snapshot-pilot")?.addEventListener("click", () => {
    void handlePanelSnapshotPilot();
  });
  document.querySelector("#panel-snapshot-pilot-use")?.addEventListener("change", (event) => {
    panelSnapshotPilot.setEnabled(event.target.checked);
    const status = document.querySelector("#panel-snapshot-pilot-status");
    if (!status) return;
    status.textContent = event.target.checked
      ? "Rushはメモリ上の固定JPEGを使います。無いPanelはPDF描画です。"
      : "固定JPEGを使わない状態です。RushはPDF描画に戻ります。";
  });
  document.querySelector("#research-duration-frames")?.addEventListener("input", () => {
    researchManualFrames = readResearchManualFrames();
    renderResearchPreviewDev();
  });
  cutDetailForm.addEventListener("submit", saveSelectedCut);
  cutDurationSecondsInput?.addEventListener("input", () => {
    syncDurationParts(
      cutDurationSecondsInput,
      cutDurationFramesInput,
      cutDurationInput,
    );
  });
  cutDurationFramesInput?.addEventListener("input", () => {
    syncDurationParts(
      cutDurationSecondsInput,
      cutDurationFramesInput,
      cutDurationInput,
    );
  });
  detailCutDurationSecondsInput?.addEventListener("input", () => {
    syncDurationParts(
      detailCutDurationSecondsInput,
      detailCutDurationFramesInput,
      detailCutDurationInput,
    );
    noteVisibleProductionEdit();
  });
  detailCutDurationFramesInput?.addEventListener("input", () => {
    syncDurationParts(
      detailCutDurationSecondsInput,
      detailCutDurationFramesInput,
      detailCutDurationInput,
    );
    noteVisibleProductionEdit();
  });
  detailCutNumberInput?.addEventListener("input", () => {
    noteVisibleProductionEdit();
  });
  detailCutDurationInput?.addEventListener("input", () => {
    noteVisibleProductionEdit();
  });
  cutNumberClear.addEventListener("click", () => {
    cutNumberInput.value = "";
    cutNumberInput.focus();
  });
  cutDurationClear.addEventListener("click", () => {
    applyDurationParts(
      cutDurationSecondsInput,
      cutDurationFramesInput,
      cutDurationInput,
      "",
    );
    cutDurationSecondsInput?.focus();
  });
  detailCutNumberClear.addEventListener("click", () => {
    detailCutNumberInput.value = "";
    detailCutNumberInput.focus();
    noteVisibleProductionEdit();
  });
  detailCutDurationClear.addEventListener("click", () => {
    applyDurationParts(
      detailCutDurationSecondsInput,
      detailCutDurationFramesInput,
      detailCutDurationInput,
      "",
    );
    detailCutDurationSecondsInput?.focus();
    noteVisibleProductionEdit();
  });
  cutAddSelectedButton.addEventListener("click", () => {
    if (selectedCutId) {
      addSelectedPanelsToCut(selectedCutId);
    }
  });
  cutDeleteButton.addEventListener("click", () => {
    deleteSelectedCut();
  });
  cutTimelineRepeatHoldInput?.addEventListener("input", () => {
    repeatHoldRaw = cutTimelineRepeatHoldInput.value;
    syncRepeatHoldHint();
  });
  cutTimelineRepeatApplyButton?.addEventListener("click", () => {
    void applyRepeat();
  });
  evenPlaceConfirm = bindEvenPlaceConfirm(
    document.getElementById("even-place-confirm"),
    {
      onAccept() {
        commitAuthorizedEvenPlacement();
      },
      keyTarget: document,
    },
  );
  projectNameDialog = bindSaveAsNameDialog(
    document.getElementById("save-as-name"),
    { keyTarget: document },
  );
  bindEvenPanelPlaceClick(cutTimelineStripEl, () => {
    applyEvenPlacementToSelectedCut();
  });
  cutTimelineDeleteButton?.addEventListener("click", () => {
    deleteSelectedTimelinePlacement();
  });
  timesheetEpisodeInput?.addEventListener("input", () => {
    if (!canEditProduction()) {
      syncTimesheetInputs();
      return;
    }
    timesheetEpisode = timesheetEpisodeInput.value;
    if (timesheetPreviewOpen || timesheetSheetModal.isOpen()) {
      updateTimesheetUi();
    }
    scheduleDraftSave();
  });
  timesheetEpisodeInput?.addEventListener("change", () => {
    if (!canEditProduction()) {
      syncTimesheetInputs();
      return;
    }
    timesheetEpisode = timesheetEpisodeInput.value;
    scheduleDraftSave();
  });
  timesheetTitleInput?.addEventListener("input", () => {
    if (!canEditProduction()) {
      syncTimesheetInputs();
      return;
    }
    timesheetTitle = timesheetTitleInput.value;
    if (timesheetPreviewOpen || timesheetSheetModal.isOpen()) {
      updateTimesheetUi();
    }
    scheduleDraftSave();
  });
  timesheetTitleInput?.addEventListener("change", () => {
    if (!canEditProduction()) {
      syncTimesheetInputs();
      return;
    }
    timesheetTitle = timesheetTitleInput.value;
    scheduleDraftSave();
  });
  timesheetPreviewButton?.addEventListener("click", () => {
    handleTimesheetPreview();
  });
  timesheetDetachButton?.addEventListener("click", () => {
    handleTimesheetDetach();
  });
  window.addEventListener("pagehide", () => {
    timesheetDetached.invalidate("main-gone");
  });
  timesheetPrevSheetButton?.addEventListener("click", () => {
    handleTimesheetSheetStep(-1);
  });
  timesheetNextSheetButton?.addEventListener("click", () => {
    handleTimesheetSheetStep(1);
  });
  xdtsOpenButton?.addEventListener("click", () => {
    handleXdtsOpen();
  });
  xdtsFileInput?.addEventListener("change", () => {
    const file = xdtsFileInput.files?.[0];
    if (file) {
      void loadXdtsFile(file);
    }
  });
  xdtsExportButton?.addEventListener("click", () => {
    void handleXdtsExport();
  });
  xdtsPrevSheetButton?.addEventListener("click", () => {
    handleXdtsSheetStep(-1);
  });
  xdtsNextSheetButton?.addEventListener("click", () => {
    handleXdtsSheetStep(1);
  });
  pageStageEl?.addEventListener("pointerdown", () => {
    if (manualAcquireUnlocked) {
      return;
    }
    if (document.body.dataset.state !== "viewing" || !session || !canEditProduction()) {
      return;
    }
    if (autoAcquireBusy) {
      return;
    }
    manualAcquireUnlocked = true;
    setPanelPlaceMode("frame");
  }, true);
  addSelectionFrameButton?.addEventListener("click", () => {
    addProvisionalFrame();
  });
  aspectLockInput.addEventListener("change", () => {
    overlay.setAspectLocked(aspectLockInput.checked);
    overlay.setDraftAspectLocked(aspectLockInput.checked);
    refreshAcquireDraftOverlay();
    updatePlaceUi();
  });
  capturePanelButton?.addEventListener("click", () => {
    captureCurrentFrame();
  });
  deleteSelectionFrameButton?.addEventListener("click", () => {
    deleteSelectedProvisionalFrame();
  });
  autoAcquireButton?.addEventListener("click", () => {
    void handleAutoAcquirePanels();
  });
  autoAcquireStopButton?.addEventListener("click", () => {
    if (!autoAcquireBusy) return;
    autoAcquireStopRequested = true;
    setPanelPlaceMessage("停止しています…", { info: true });
  });
  autoAcquireAddFrameButton?.addEventListener("click", () => {
    addProvisionalFrame();
  });
  autoAcquireDeleteFrameButton?.addEventListener("click", () => {
    deleteSelectedProvisionalFrame();
  });
  autoAcquireDiscardButton?.addEventListener("click", () => {
    discardAutoAcquireDrafts();
  });
  autoAcquireAllRadio?.addEventListener("change", () => {
    syncAutoAcquireUi();
  });
  autoAcquireRangeRadio?.addEventListener("change", () => {
    syncAutoAcquireUi();
  });
  manualPlaceToggle?.addEventListener("click", () => {
    if (!isAutoAcquireHost()) {
      return;
    }
    manualPlaceExpanded = !manualPlaceExpanded;
    updatePlaceUi();
  });
  syncAutoAcquireUi();
  cutOpenDrawingButton?.addEventListener("click", () => {
    handleCreateDrawing();
  });
  cutEditDrawingButton?.addEventListener("click", () => {
    handleEditSelectedConfirmedDrawing();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!appActive || !insertMenuState) {
      return;
    }
    if (event.target.closest(".cut-timeline-insert-menu")) {
      return;
    }
    if (event.target.closest(".cut-timeline-place-preview")) {
      return;
    }
    closeInsertMenu();
  });
  window.addEventListener("resize", () => {
    if (insertMenuState) {
      positionInsertMenu();
    }
    renderCutTimelineStrip();
  });
  cutUploadPanelButton?.addEventListener("click", () => {
    handleUploadPanel();
  });
  undoButton.addEventListener("click", () => {
    handleUndo();
  });
  redoButton.addEventListener("click", () => {
    handleRedo();
  });
  window.addEventListener("keydown", (event) => {
    if (!appActive) {
      return;
    }
    if (drawingEditor.isOpen()) {
      return;
    }
    if (isTimelinePlacementDeleteKey(event)) {
      if (timesheetSheetModal.isOpen()) {
        return;
      }
      if (
        isTextEditingTarget(event.target) ||
        isTextEditingTarget(document.activeElement)
      ) {
        return;
      }
      if (!selectedPlacementId) {
        return;
      }
      event.preventDefault();
      deleteSelectedTimelinePlacement();
      return;
    }
    const timelineScope = isTimelineKeyScope(event.target);
    const rushReady =
      rushPlayer.hasSnapshot() && !rushPreparing && !exportBusy();
    if (event.key === " " || event.code === "Space") {
      if (isTextEditingTarget(event.target)) {
        return;
      }
      if (timesheetSheetModal.isOpen()) {
        return;
      }
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement) {
        return;
      }
      event.preventDefault();
      if (rushPlayer.isPlaying()) {
        handleRushPause();
      } else {
        handleRushPlay();
      }
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (isTextEditingTarget(event.target)) {
        return;
      }
      if (cutTimelineEditor.isBusy()) {
        return;
      }
      const step = event.shiftKey ? 5 : 1;
      const delta = event.key === "ArrowLeft" ? -step : step;
      if (!timelineScope && rushReady) {
        event.preventDefault();
        handleRushStep(delta);
        return;
      }
      if (nudgeSelectedTimelinePanel(delta)) {
        event.preventDefault();
      }
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      if (isTextEditingTarget(event.target)) {
        return;
      }
      if (timelineScope || !rushReady) {
        return;
      }
      event.preventDefault();
      if (event.key === "Home") {
        rushPlayer.goHome();
      } else {
        rushPlayer.goEnd();
      }
      renderRush();
      return;
    }
    if (event.key === "l" || event.key === "L") {
      if (isTextEditingTarget(event.target)) {
        return;
      }
      if (timelineScope || !rushReady) {
        return;
      }
      event.preventDefault();
      handleRushLoopToggle();
      return;
    }
    const key = event.key.toLowerCase();
    const modifier = event.metaKey || event.ctrlKey;
    if (!modifier) {
      return;
    }
    if (isTextEditingTarget(event.target)) {
      return;
    }
    if (key === "y") {
      event.preventDefault();
      handleRedo();
      return;
    }
    if (key !== "z") {
      return;
    }
    event.preventDefault();
    if (event.shiftKey) {
      handleRedo();
      return;
    }
    handleUndo();
  });
  rushPlayButton.addEventListener("click", () => {
    handleRushPlay();
  });
  rushPauseButton.addEventListener("click", () => {
    handleRushPause();
  });
  rushResetButton.addEventListener("click", () => {
    handleRushReset();
  });
  rushStepPrevButton?.addEventListener("click", () => {
    handleRushStepCut(-1);
  });
  rushStepNextButton?.addEventListener("click", () => {
    handleRushStepCut(1);
  });
  rushLoopButton?.addEventListener("click", () => {
    handleRushLoopToggle();
  });
  rushSeekInput?.addEventListener("input", (event) => {
    handleRushSeek(event.target.value);
  });
  rushScopeAllButton?.addEventListener("click", () => {
    handleRushScope(PLAYBACK_SCOPE_ALL);
  });
  rushScopeCutButton?.addEventListener("click", () => {
    handleRushScope(PLAYBACK_SCOPE_CUT);
  });
  rushScopeRangeButton?.addEventListener("click", () => {
    handleRushScope(PLAYBACK_SCOPE_RANGE);
  });
  for (const input of [rushRangeStartInput, rushRangeEndInput]) {
    input?.addEventListener("change", () => {
      if (rushPlaybackScope === PLAYBACK_SCOPE_RANGE) {
        handleRushScope(PLAYBACK_SCOPE_RANGE);
      }
    });
  }
  exportButton?.addEventListener("click", () => {
    handleExportMp4("together");
  });
  exportCutsButton?.addEventListener("click", () => {
    handleExportMp4("cuts");
  });
  exportCancelButton?.addEventListener("click", () => {
    handleExportCancel();
  });
  pdfInput.addEventListener("change", handleFileChange);
  pdfEmptyOpenButton?.addEventListener("click", () => {
    if (pdfInput.disabled) {
      return;
    }
    pdfInput.click();
  });
  const pdfSurface = document.querySelector("[data-workspace-region='pdf']");
  pdfSurface?.addEventListener("dragover", (event) => {
    const types = event.dataTransfer?.types;
    if (!types || !Array.from(types).includes("Files")) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
  });
  pdfSurface?.addEventListener("drop", (event) => {
    const types = event.dataTransfer?.types;
    if (!types || !Array.from(types).includes("Files")) {
      return;
    }
    event.preventDefault();
    const files = Array.from(event.dataTransfer?.files || []);
    if (files.length !== 1) {
      return;
    }
    const file = files[0];
    const type = String(file.type || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();
    if (type !== "application/pdf" && !name.endsWith(".pdf")) {
      return;
    }
    void handleFileChange({ target: { files: [file], value: "" } });
  });
  ensureLoadedDevRevision();
  projectsNewPdfInput?.addEventListener("click", handleNewProjectClick);
  projectsNewPdfInput?.addEventListener("change", (event) => {
    closeProjectsOverlay();
    void handleFileChange(event, { forceNew: true });
  });
  projectsNewPdfInput?.addEventListener("cancel", () => {
    closeProjectsOverlay();
  });
  projectsButton?.addEventListener("click", () => {
    void openProjectsOverlay();
  });
  persistRetryButton?.addEventListener("click", () => {
    void handlePersistRetry();
  });
  restoreRecoveryProjectsButton?.addEventListener("click", () => {
    void openProjectsOverlay();
  });
  restoreRecoveryRetryButton?.addEventListener("click", () => {
    void handleRestoreRetry();
  });
  restoreRecoveryPdfButton?.addEventListener("click", () => {
    if (restoreReconnectPdfInput) {
      restoreReconnectPdfInput.value = "";
      restoreReconnectPdfInput.click();
    }
  });
  restoreReconnectPdfInput?.addEventListener("change", (event) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) {
      void handleRestoreReconnectFile(file);
    }
  });
  projectsCloseButton?.addEventListener("click", () => {
    if (!projectsBusy) {
      closeProjectsOverlay();
    }
  });
  projectsImportButton?.addEventListener("click", () => {
    if (projectsBusy) {
      return;
    }
    if (projectsImportFileInput) {
      projectsImportFileInput.value = "";
      projectsImportFileInput.click();
    }
  });
  projectsImportFileInput?.addEventListener("change", (event) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) {
      void handleImportConterush(file);
    }
  });
  projectsOverlay?.addEventListener("click", (event) => {
    if (event.target === projectsOverlay && !projectsBusy) {
      closeProjectsOverlay();
    }
  });
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }
    if (confirmedPanelDragState) {
      event.preventDefault();
      abortConfirmedPanelDrag();
      return;
    }
    if (timesheetSheetModal.handleKeydown(event)) {
      return;
    }
    if (!projectsOverlay || projectsOverlay.hidden || projectsBusy) {
      return;
    }
    closeProjectsOverlay();
  });
  pageJumpEl?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") {
      return;
    }
    event.preventDefault();
    commitPageJump();
  });
  pageJumpEl?.addEventListener("change", () => {
    commitPageJump();
  });
  prevButton.addEventListener("click", () => {
    if (session) {
      goToPage(session.currentPage - 1);
    }
  });
  nextButton.addEventListener("click", () => {
    if (session) {
      goToPage(session.currentPage + 1);
    }
  });
  viewZoomOutButton?.addEventListener("click", () => {
    changeViewZoom(stepViewZoom(pageViewZoom, -1));
  });
  viewZoomInButton?.addEventListener("click", () => {
    changeViewZoom(stepViewZoom(pageViewZoom, 1));
  });
  viewZoomFitButton?.addEventListener("click", () => {
    changeViewZoom(VIEW_ZOOM_FIT);
  });
  if (pageScrubberEl) {
    pageScrubberEl.addEventListener("pointerdown", () => {
      scrubberPointerActive = true;
    });
    const endScrubberPointer = () => {
      scrubberPointerActive = false;
    };
    pageScrubberEl.addEventListener("pointerup", endScrubberPointer);
    pageScrubberEl.addEventListener("pointercancel", endScrubberPointer);
    pageScrubberEl.addEventListener("input", () => {
      if (scrubberPointerActive) {
        previewPageFromScrubber();
        requestLiveScrubberPage();
        return;
      }
      navigateFromPageScrubber();
    });
    pageScrubberEl.addEventListener("change", () => {
      navigateFromPageScrubber();
    });
  }
  window.addEventListener("resize", scheduleRefit);
  document.querySelector("#cut-add-next-panel")?.addEventListener("click", () => {
    addNextPanelForCut();
  });
  document.querySelector("#cut-restore-required")?.addEventListener("click", () => {
    restoreRequiredDraftsForCut();
  });
  applyNewCutDurationDefault({ force: true });
  updateCutFormTarget();
}

export function startIsolatedDemoSession() {
  bindAppListenersOnce();
  enterDemoSession();
  persistenceUserId = DEMO_SESSION_USER_ID;
  currentProjectId = createDemoProjectId();
  appActive = true;
  restoringDraft = false;
  draftController.cancel();
  draftController.forgetMedia();
  hideRestoreRecovery();
  syncProductionPermissionUi();
  try {
    showIdle();
  } catch {
    // Tests may start demo without DOM.
  }
  return {
    userId: persistenceUserId,
    projectId: currentProjectId,
  };
}

export async function endIsolatedDemoSession() {
  draftController.cancel();
  await resetConteRushSession({ clearPersistence: false });
  exitDemoSession();
  syncProductionPermissionUi();
}

export async function initializeConteRush(userId) {
  bindAppListenersOnce();
/* @web-dev:start */
  installDevScaleHook();
/* @web-dev:end */
/* @web-dev:start */
  installDevPersistHook();
/* @web-dev:end */
/* @web-dev:start */
  installDevExportHook();
/* @web-dev:end */
  if (!userId) {
    return;
  }
  if (appActive && persistenceUserId === userId) {
    return;
  }
  persistenceUserId = userId;
  appActive = true;
  try {
    showIdle();
    if (!isDemoSession()) {
      await tryRestoreDraft();
    } else {
      currentProjectId = currentProjectId || createDemoProjectId();
    }
    if (session?.document) {
      await showPage();
    }
    syncProductionPermissionUi();
  } catch (error) {
    console.error(error);
    if (statusEl) {
      statusEl.textContent = `起動エラー: ${error.message}`;
      statusEl.hidden = false;
    }
    throw error;
  }
}

/* @web-dev:start */
function measureLiveScale() {
  return {
    cutCount: cutStore.listAll().length,
    panelCount: panelStore.count(),
    cutRows: cutListEl?.querySelectorAll(".cut-row").length ?? 0,
    panelRows: panelListEl?.querySelectorAll(".panel-item").length ?? 0,
    thumbnailCache: thumbnailCache.size(),
    thumbnailQueued: thumbnailQueue.queuedCount(),
    thumbnailInFlight: thumbnailQueue.inFlightCount(),
    rushCache: rushImageCache.size(),
  };
}

async function applySyntheticScale(cutCount) {
  if (!canEditProduction()) {
    throw new Error(readOnlyEditMessage());
  }
  if (!session) {
    throw new Error("PDFが読み込まれていません。");
  }
  const { createSyntheticProjectState } = await import("./scale-fixture.js?v=p5-1");
  const state = createSyntheticProjectState({ cutCount });
  resetThumbnails();
  panelStore.clear();
  panelMediaStore.clear();
  cutStore.clear();
  timelineStore.clear();
  motionStore.clear();
  discardRush();
  for (const panel of state.panels) {
    panelStore.restore(panel);
  }
  for (const cut of state.cuts) {
    cutStore.restore(cut);
  }
  for (const timeline of state.timelines) {
    const cut = cutStore.getById(timeline.cutId);
    timelineStore.restorePlacements(timeline.cutId, timeline.placements, cut);
  }
  timesheetTitle = state.metadata.timesheetTitle;
  timesheetShowCellNumbers = state.metadata?.timesheetShowCellNumbers !== false;
  syncTimesheetInputs();
  selectedCutId = state.metadata.selectedCutId;
  timelineCutId = selectedCutId;
  syncPanels();
  if (selectedCutId && cutStore.getById(selectedCutId)) {
    selectCut(selectedCutId);
  }
  scheduleDraftSave();
  return measureLiveScale();
}

function installDevExportHook() {
  if (typeof window === "undefined") {
    return;
  }
  if (
    !isTemporaryDevGateEnabled({
      hostname: window.location.hostname,
      search: window.location.search,
      runtime: window.__conteRushRuntime,
    })
  ) {
    return;
  }
  window.__conteRushDevExport = {
    job() {
      return { ...exportJob };
    },
    cache() {
      return lastExportCacheStats;
    },
    failSource(panelId = true) {
      exportSourceFault = panelId;
    },
    clearFault() {
      exportSourceFault = null;
    },
  };
}

function installDevPersistHook() {
  if (typeof window === "undefined") {
    return;
  }
  if (
    !isTemporaryDevGateEnabled({
      hostname: window.location.hostname,
      search: window.location.search,
      runtime: window.__conteRushRuntime,
    })
  ) {
    return;
  }
  window.__conteRushDevPersist = {
    failWrites(on = true) {
      setPersistWriteFault(on ? new Error("injected write failure") : null);
    },
    failQuota(on = true) {
      setPersistWriteFault(on ? createQuotaPersistError() : null);
    },
    failReads(on = true) {
      setPersistReadFault(on ? new Error("injected read failure") : null);
    },
    clearFaults() {
      clearPersistFaults();
    },
    diagnostics() {
      return listDiagEvents();
    },
    downloadDiagnostics() {
      const blob = new Blob([formatDiagExport()], { type: "application/json" });
      downloadBlobFile(blob, "conte-rush-diagnostics.json");
    },
    clearDiagnostics() {
      clearDiagEvents();
    },
    snapshot() {
      return draftController.getSnapshot();
    },
  };
}

function installDevScaleHook() {
  if (typeof window === "undefined") {
    return;
  }
  if (
    !isTemporaryDevGateEnabled({
      hostname: window.location.hostname,
      search: window.location.search,
      runtime: window.__conteRushRuntime,
    })
  ) {
    return;
  }
  window.__conteRushDevScale = {
    apply(cutCount = 1000) {
      return applySyntheticScale(cutCount);
    },
    measure: measureLiveScale,
    thumbnails() {
      return {
        ...measureLiveScale(),
        snapshot: thumbnailQueue.snapshot(),
        generation: thumbnailQueue.generation(),
        failed: [...failedThumbnailIds],
        draining: thumbnailQueue.isDraining(),
        active: thumbnailQueue.activeCount(),
      };
    },
    player() {
      const snapshot = rushPlayer.getSnapshot();
      const view = snapshot
        ? resolveFrame(snapshot, rushPlayer.getCurrentFrame())
        : null;
      return {
        frame: rushPlayer.getCurrentFrame(),
        range: rushPlayer.getRange(),
        loop: rushPlayer.getLoop(),
        status: playbackStatus({
          hasSnapshot: rushPlayer.hasSnapshot(),
          preparing: rushPreparing,
          error: Boolean(rushError),
          playing: rushPlayer.isPlaying(),
          ended: rushPlayer.hasEnded(),
        }),
        generation: rushPlayer.generation(),
        playing: rushPlayer.isPlaying(),
        ended: rushPlayer.hasEnded(),
        total: snapshot?.totalFrames ?? 0,
        scope: rushPlaybackScope,
        cutId: view?.cutId ?? null,
        panelId: view?.panelId ?? null,
        localFrame: view?.localFrame ?? null,
        cacheSize: rushImageCache.size(),
      };
    },
  };
}


/* @web-dev:end */
export async function resetConteRushSession({ clearPersistence = false } = {}) {
  void clearPersistence;
  appActive = false;
  restoringDraft = false;
  draftController.cancel();
  persistenceUserId = null;
  currentProjectId = null;
  handleExportCancel();
  if (exportJobPromise) {
    try {
      await exportJobPromise;
    } catch {
      // Cancelled or failed export; session clear continues.
    }
  }
  discardRush();
  clearSessionData();
  await replaceSession(null);
  if (pdfInput) {
    pdfInput.value = "";
  }
  draftController.forgetMedia();
  hideRestoreRecovery();
  persistStorageRequested = false;
  closeProjectsOverlay();
  setProjectsBusy(false);
  try {
    showIdle();
  } catch (error) {
    console.error(error);
  }
}

export async function persistCurrentProjectForNavigation() {
  await commitVisibleProductionEdits();
  await draftController.prepareProjectSwitch();
}

export async function prepareProjectSwitch() {
  await persistCurrentProjectForNavigation();
}

