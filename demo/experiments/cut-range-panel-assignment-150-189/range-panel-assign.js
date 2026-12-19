/**
 * 150.189 isolation only. Does not change 156 start selection.
 * Adopted starts stay as 156 overlay. Panel draftIds follow
 * [this adopted start, next adopted start).
 * Held start candidates are kept. Their drafts are not dropped from wanted.
 */

export function startPos(item) {
  return {
    page: Number(item?.start?.pageNumber ?? 0),
    row: Number(item?.start?.rowNumber ?? item?.start?.sourceRowNumber ?? 0),
  };
}

export function comparePos(left, right) {
  return left.page - right.page || left.row - right.row;
}

export function isAfterStart(pos, from) {
  return comparePos(pos, from) > 0;
}

export function isBeforeNext(pos, next) {
  if (!next) return true;
  return comparePos(pos, next) < 0;
}

function laterEnd(left, right) {
  if (!left) return right ?? null;
  if (!right) return left;
  const a = { page: Number(left.pageNumber ?? 0), row: Number(left.rowNumber ?? 0) };
  const b = { page: Number(right.pageNumber ?? 0), row: Number(right.rowNumber ?? 0) };
  return comparePos(a, b) >= 0 ? left : right;
}

function uniqueDrafts(ids, used) {
  const out = [];
  for (const id of ids ?? []) {
    if (!id || used.has(id)) continue;
    used.add(id);
    out.push(id);
  }
  return out;
}

/**
 * Copy drafts of held spans that sit after this adopted start
 * and before the next adopted start onto the adopted cut.
 * Does not register held spans as cuts. Does not drop held records.
 */
export function assignDraftsByAdoptedRange(plan) {
  const registrable = [...(plan.registrable ?? [])];
  const review = [...(plan.review ?? [])];
  const held = [...(plan.held ?? [])];
  const adopted = [...registrable, ...review]
    .map((item, index) => ({ item, index, pos: startPos(item) }))
    .sort((left, right) => comparePos(left.pos, right.pos) || left.index - right.index);
  const used = new Set();
  const attached = [];
  const rewrite = new Map();
  for (let i = 0; i < adopted.length; i += 1) {
    const current = adopted[i];
    const nextPos = adopted[i + 1]?.pos ?? null;
    const interiors = held
      .filter((item) => {
        const pos = startPos(item);
        return isAfterStart(pos, current.pos) && isBeforeNext(pos, nextPos);
      })
      .sort((left, right) => comparePos(startPos(left), startPos(right)));
    const draftIds = uniqueDrafts(
      [
        ...(current.item.draftIds ?? []),
        ...interiors.flatMap((item) => item.draftIds ?? []),
      ],
      used,
    );
    let end = current.item.end ?? null;
    for (const item of interiors) end = laterEnd(end, item.end ?? null);
    rewrite.set(current.item, {
      ...current.item,
      draftIds,
      end,
      rangeAssigned: true,
      attachedHeldStarts: interiors.map((item) => `${startPos(item).page}:${startPos(item).row}`),
    });
    for (const key of rewrite.get(current.item).attachedHeldStarts) attached.push(key);
  }
  return {
    ...plan,
    registrable: registrable.map((item) => rewrite.get(item) ?? item),
    review: review.map((item) => rewrite.get(item) ?? item),
    held,
    rangeAssign: true,
    attachedHeldStarts: [...new Set(attached)].sort(),
  };
}
