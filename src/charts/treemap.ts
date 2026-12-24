export interface TreemapDatum {
  id: string;
  weight: number;
}

export interface TreemapRect<T extends TreemapDatum = TreemapDatum> {
  datum: T;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface AreaDatum<T extends TreemapDatum> {
  datum: T;
  area: number;
}

function worstAspect(areas: number[], side: number): number {
  const sum = areas.reduce((total, area) => total + area, 0);
  if (sum <= 0 || side <= 0) return Number.POSITIVE_INFINITY;
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  if (min <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(
    (side * side * max) / (sum * sum),
    (sum * sum) / (side * side * min),
  );
}

/**
 * Bruls 等人的 squarified treemap。
 * 输入权重已由调用方决定（本项目为 sqrt(珍贵文物数)），此处只按面积布局。
 * 矩形之间留 2px 纸色间隙通过 inset 完成，不改变相对面积映射。
 */
export function squarify<T extends TreemapDatum>(
  data: T[],
  width: number,
  height: number,
): Array<TreemapRect<T>> {
  const totalWeight = data.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0 || width <= 0 || height <= 0) return [];
  const scale = (width * height) / totalWeight;
  let remaining: Array<AreaDatum<T>> = data
    .map((datum) => ({ datum, area: datum.weight * scale }))
    .filter((item) => item.area > 0)
    .sort((a, b) => b.area - a.area);

  const result: Array<TreemapRect<T>> = [];
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;

  while (remaining.length > 0) {
    const countBefore = remaining.length;
    // Final compact bottom band: lay the last few wide-band tiles as one
    // horizontal row sharing the same height, so every tile in the bottom
    // row ends flush with the container's bottom edge. Widths stay
    // proportional to the input weights (area = width * shared height),
    // preserving the sqrt(value) area mapping.
    if (
      remaining.length >= 2 &&
      remaining.length <= 4 &&
      y >= height * 0.5 &&
      w >= h * 1.2
    ) {
      let offsetX = x;
      for (let index = 0; index < remaining.length; index += 1) {
        const item = remaining[index];
        const remainingWidth = x + w - offsetX;
        const itemWidth =
          index === remaining.length - 1 ? remainingWidth : item.area / h;
        result.push({
          datum: item.datum,
          x: offsetX,
          y,
          width: itemWidth,
          height: h,
        });
        offsetX += itemWidth;
      }
      remaining = [];
      break;
    }

    const side = Math.min(w, h);
    const row: Array<AreaDatum<T>> = [];
    let best = Number.POSITIVE_INFINITY;

    while (remaining.length > 0) {
      const next = remaining[0];
      const candidate = [...row, next];
      const worst = worstAspect(
        candidate.map((item) => item.area),
        side,
      );
      if (row.length > 0 && worst > best) break;
      row.push(next);
      remaining = remaining.slice(1);
      best = worst;
    }

    const rowArea = row.reduce((sum, item) => sum + item.area, 0);
    if (rowArea <= 0) break;

    // Near the end of squarify, prefer a horizontal strip when the
    // remaining rectangle is only mildly wider than tall. This keeps the
    // final small-tile band wide (rather than a narrow tall column) so it
    // can be flattened into a readable, bottom-aligned row at any treemap
    // height.
    const forceHorizontal =
      countBefore <= 6 && w >= h && w < h * 1.35;
    if (w >= h && !forceHorizontal) {
      const stripWidth = rowArea / h;
      let offsetY = y;
      for (const item of row) {
        const itemHeight = item.area / stripWidth;
        result.push({
          datum: item.datum,
          x,
          y: offsetY,
          width: stripWidth,
          height: itemHeight,
        });
        offsetY += itemHeight;
      }
      x += stripWidth;
      w -= stripWidth;
    } else {
      const stripHeight = rowArea / w;
      let offsetX = x;
      for (const item of row) {
        const itemWidth = item.area / stripHeight;
        result.push({
          datum: item.datum,
          x: offsetX,
          y,
          width: itemWidth,
          height: stripHeight,
        });
        offsetX += itemWidth;
      }
      y += stripHeight;
      h -= stripHeight;
    }
  }

  return result;
}
