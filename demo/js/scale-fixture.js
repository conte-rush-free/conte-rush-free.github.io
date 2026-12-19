export function createSyntheticProjectState({
  cutCount = 100,
  panelsPerCut = 1,
  durationFrames = 24,
  selectedCutId = null,
} = {}) {
  const count = Math.max(0, Number(cutCount) || 0);
  const perCut = Math.max(1, Number(panelsPerCut) || 1);
  const duration = Math.max(1, Number(durationFrames) || 1);
  const panels = [];
  const cuts = [];
  const timelines = [];
  let panelSerial = 1;
  for (let index = 1; index <= count; index += 1) {
    const panelIds = [];
    for (let panelIndex = 0; panelIndex < perCut; panelIndex += 1) {
      const panelId = `panel-${panelSerial}`;
      panelSerial += 1;
      panelIds.push(panelId);
      panels.push({
        id: panelId,
        pageNumber: 1,
        x: 0.1,
        y: 0.1,
        width: 0.4,
        height: 0.4,
        source: "manual",
      });
    }
    const cutId = `cut-${index}`;
    cuts.push({
      id: cutId,
      cutNumber: String(index),
      durationFrames: duration,
      panelIds,
    });
    timelines.push({
      cutId,
      placements: panelIds.map((panelId, placementIndex) => ({
        id: `pl-${cutId}-${placementIndex}`,
        panelId,
        startFrame:
          placementIndex === 0
            ? 0
            : Math.min(duration - 1, placementIndex),
      })),
    });
  }
  return {
    currentPage: 1,
    panels,
    cuts,
    timelines,
    motions: [],
    metadata: {
      timesheetEpisode: "",
      timesheetTitle: `Scale ${count}`,
      selectedCutId: selectedCutId ?? cuts[0]?.id ?? null,
    },
  };
}
