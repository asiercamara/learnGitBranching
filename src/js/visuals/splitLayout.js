var FILE_CHIP_HEIGHT = 18;
var FILE_CHIP_GAP = 4;
var FILE_CHIP_NODE_GAP = 8;
var FILE_CHIP_CHAR_WIDTH = 7;
var FILE_CHIP_PAD = 7;

function truncateLabel(path, maxChars) {
  if (!path || path.length <= maxChars) {
    return path || '';
  }
  return '\u2026' + path.slice(-(maxChars - 1));
}

function clamp(val, min, max) {
  if (val < min) {
    return min;
  }
  if (val > max) {
    return max;
  }
  return val;
}

function rectOverlapArea(a, b, pad) {
  pad = pad || 0;
  var ox = Math.min(a.x + a.w + pad, b.x + b.w) - Math.max(a.x - pad, b.x);
  var oy = Math.min(a.y + a.h + pad, b.y + b.h) - Math.max(a.y - pad, b.y);
  if (ox <= 0 || oy <= 0) {
    return 0;
  }
  return ox * oy;
}

function circleRectOverlapArea(circle, rect, pad) {
  pad = pad || 0;
  var r = circle.r + pad;
  var nearestX = clamp(circle.cx, rect.x, rect.x + rect.w);
  var nearestY = clamp(circle.cy, rect.y, rect.y + rect.h);
  var dx = circle.cx - nearestX;
  var dy = circle.cy - nearestY;
  var distSq = dx * dx + dy * dy;
  if (distSq >= r * r) {
    return 0;
  }
  // Approximate penetration area (monotone with overlap depth)
  var pen = r - Math.sqrt(distSq);
  return pen * pen + 1;
}

function clampRectToBounds(rect, bounds) {
  var x = rect.x;
  var y = rect.y;
  if (rect.w >= bounds.maxX - bounds.minX) {
    x = bounds.minX;
  } else {
    x = clamp(x, bounds.minX, bounds.maxX - rect.w);
  }
  if (rect.h >= bounds.maxY - bounds.minY) {
    y = bounds.minY;
  } else {
    y = clamp(y, bounds.minY, bounds.maxY - rect.h);
  }
  return { x: x, y: y, w: rect.w, h: rect.h };
}

function computeLaneMap(nodes, bounds) {
  var rows = [];
  var sortedNodes = nodes.slice().sort(function(a, b) {
    return (a.y - b.y) || (a.x - b.x);
  });
  sortedNodes.forEach(function(node) {
    var row = null;
    for (var i = 0; i < rows.length; i++) {
      if (Math.abs(rows[i].y - node.y) <= 14) {
        row = rows[i];
        break;
      }
    }
    if (!row) {
      row = { y: node.y, nodes: [] };
      rows.push(row);
    }
    row.nodes.push(node);
  });

  var paneMidX = (bounds.minX + bounds.maxX) * 0.5;
  var laneMap = {};
  rows.forEach(function(row) {
    row.nodes.sort(function(a, b) { return a.x - b.x; });
    var count = row.nodes.length;
    row.nodes.forEach(function(node, idx) {
      var side;
      if (count === 1) {
        side = (node.x <= paneMidX) ? 'right' : 'left';
      } else if (count === 2) {
        side = (idx === 0) ? 'left' : 'right';
      } else {
        if (idx === 0) {
          side = 'left';
        } else if (idx === count - 1) {
          side = 'right';
        } else {
          side = 'below';
        }
      }
      laneMap[node.id] = {
        idx: idx,
        count: count,
        preferredSide: side,
      };
    });
  });
  return laneMap;
}

function makeBranchCandidates(node, stack, preferredSide, nodeRadius, bounds) {
  var w = stack.w;
  var h = stack.h;
  var cx = node.x;
  var cy = node.y;
  var gapX = nodeRadius + 14;
  var gapY = nodeRadius + 8;

  var list = [];
  var push = function(rectX, rectY, side, arrowMode, priority) {
    var r = clampRectToBounds({ x: rectX, y: rectY, w: w, h: h }, bounds);
    var dist = Math.hypot((r.x + r.w * 0.5) - cx, (r.y + r.h * 0.5) - cy);
    list.push({
      rect: r,
      side: side,
      arrowMode: arrowMode,
      priority: priority,
      dist: dist,
    });
  };

  var addSide = function(side, basePrio) {
    if (side === 'left') {
      push(cx - gapX - w, cy - h * 0.5, 'left', 'side', basePrio);
      push(cx - gapX - w, cy - gapY - h, 'left', 'none', basePrio + 2);
      push(cx - gapX - w, cy + gapY, 'left', 'none', basePrio + 2.1);
      push(bounds.minX, cy - gapY - h, 'left', 'none', basePrio + 4);
      push(bounds.minX, cy + gapY, 'left', 'none', basePrio + 4.1);
      push(cx - gapX - w, cy - h * 1.5 - gapY, 'left', 'none', basePrio + 6);
      push(cx - gapX - w, cy + h * 0.5 + gapY, 'left', 'none', basePrio + 6.1);
    } else if (side === 'right') {
      push(cx + gapX, cy - h * 0.5, 'right', 'side', basePrio);
      push(cx + gapX, cy - gapY - h, 'right', 'none', basePrio + 2);
      push(cx + gapX, cy + gapY, 'right', 'none', basePrio + 2.1);
      push(bounds.maxX - w, cy - gapY - h, 'right', 'none', basePrio + 4);
      push(bounds.maxX - w, cy + gapY, 'right', 'none', basePrio + 4.1);
      push(cx + gapX, cy - h * 1.5 - gapY, 'right', 'none', basePrio + 6);
      push(cx + gapX, cy + h * 0.5 + gapY, 'right', 'none', basePrio + 6.1);
    } else if (side === 'below') {
      push(cx - w * 0.5, cy + gapY, 'below', 'vertical', basePrio);
      push(cx - w * 0.5, cy + gapY + h + 8, 'below', 'none', basePrio + 5);
    } else if (side === 'above') {
      push(cx - w * 0.5, cy - gapY - h, 'above', 'vertical', basePrio);
      push(cx - w * 0.5, cy - gapY - h * 2 - 8, 'above', 'none', basePrio + 5);
    }
  };

  var sideOrder;
  if (preferredSide === 'left') {
    sideOrder = ['left', 'below', 'above', 'right'];
  } else if (preferredSide === 'right') {
    sideOrder = ['right', 'below', 'above', 'left'];
  } else {
    sideOrder = ['below', 'above', 'left', 'right'];
  }

  sideOrder.forEach(function(side, i) {
    addSide(side, i * 10);
  });

  // Extra vertical scan fallback across the pane width if heavily crowded
  var extraYs = [
    cy - gapY - h,
    cy + gapY,
    cy - gapY - h * 2 - 6,
    cy + gapY + h + 6,
    cy - gapY - h * 3 - 12,
    cy + gapY + h * 2 + 12,
  ];
  extraYs.forEach(function(ey, idx) {
    var preferredX = preferredSide === 'left'
      ? bounds.minX
      : (preferredSide === 'right' ? bounds.maxX - w : cx - w * 0.5);
    push(preferredX, ey, preferredSide, 'none', 50 + idx);
  });

  return list;
}

function scoreBranchCandidate(cand, circleBoxes, placedBranches) {
  var circleOverlap = 0;
  for (var i = 0; i < circleBoxes.length; i++) {
    circleOverlap += circleRectOverlapArea(circleBoxes[i], cand.rect, 4);
  }
  var branchOverlap = 0;
  for (var j = 0; j < placedBranches.length; j++) {
    branchOverlap += rectOverlapArea(placedBranches[j], cand.rect, 3);
  }
  if (circleOverlap === 0 && branchOverlap === 0) {
    return cand.priority * 10 + cand.dist * 0.01;
  }
  return 100000 + branchOverlap * 12 + circleOverlap * 10 + cand.priority * 10 + cand.dist * 0.01;
}

function computeSplitLayout(params) {
  var nodes = params.nodes || [];
  var branchStacks = params.branchStacks || [];
  var bounds = params.bounds;
  var nodeRadius = params.nodeRadius || 17;
  var multiBranchY = params.multiBranchY || 20;

  var nodesById = {};
  var circleBoxes = nodes.map(function(n) {
    nodesById[n.id] = n;
    return { cx: n.x, cy: n.y, r: nodeRadius };
  });

  var laneMap = computeLaneMap(nodes, bounds);

  // Order stacks: top-to-bottom, outer lanes before middle lanes so outer
  // labels always grab their outward margin first.
  var sideRank = { left: 0, right: 1, below: 2, above: 3 };
  var orderedStacks = branchStacks.slice().sort(function(a, b) {
    var na = nodesById[a.commitId];
    var nb = nodesById[b.commitId];
    if (!na || !nb) {
      return 0;
    }
    if (Math.abs(na.y - nb.y) > 14) {
      return na.y - nb.y;
    }
    var sa = (laneMap[a.commitId] && laneMap[a.commitId].preferredSide) || 'right';
    var sb = (laneMap[b.commitId] && laneMap[b.commitId].preferredSide) || 'right';
    return (sideRank[sa] - sideRank[sb]) || (na.x - nb.x);
  });

  var branchOverrides = {};
  var placedBranches = [];

  orderedStacks.forEach(function(stack) {
    var node = nodesById[stack.commitId];
    if (!node) {
      return;
    }
    var lane = laneMap[stack.commitId] || { preferredSide: 'right' };
    var candidates = makeBranchCandidates(node, stack, lane.preferredSide, nodeRadius, bounds);
    var best = null;
    var bestScore = Infinity;
    for (var i = 0; i < candidates.length; i++) {
      var sc = scoreBranchCandidate(candidates[i], circleBoxes, placedBranches);
      if (sc < bestScore) {
        bestScore = sc;
        best = candidates[i];
      }
    }
    if (best) {
      placedBranches.push(best.rect);
      var firstTextY = best.rect.y + stack.vPad + stack.textH * 0.5;
      if (stack.count > 1) {
        // Center stack vertically within rect matching VisBranch's step
        var span = (stack.count - 1) * multiBranchY;
        firstTextY = best.rect.y + (best.rect.h - span) * 0.5;
      }
      branchOverrides[stack.commitId] = {
        x: best.rect.x + best.rect.w * 0.5,
        y: firstTextY,
        rectX: best.rect.x,
        rectY: best.rect.y,
        w: best.rect.w,
        h: best.rect.h,
        side: best.side,
        arrowMode: best.arrowMode,
        stepY: multiBranchY,
      };
    }
  });

  // Now lay out changed-file chips with strict lower priority than branches
  // and commit circles. If a chip cannot fit cleanly even truncated, hide it.
  var chipOverrides = {};
  var placedChips = [];

  var nodesForChips = nodes.slice().sort(function(a, b) {
    return (a.y - b.y) || (a.x - b.x);
  });

  var arrowBoxes = [];
  Object.keys(branchOverrides).forEach(function(commitId) {
    var ov = branchOverrides[commitId];
    var node = nodesById[commitId];
    if (!node || ov.arrowMode !== 'side') {
      return;
    }
    if (ov.side === 'left') {
      arrowBoxes.push({ x: node.x - nodeRadius - 22, y: node.y - 14, w: nodeRadius + 22, h: 28 });
    } else if (ov.side === 'right') {
      arrowBoxes.push({ x: node.x, y: node.y - 14, w: nodeRadius + 22, h: 28 });
    }
  });

  var isClean = function(rect) {
    for (var i = 0; i < circleBoxes.length; i++) {
      if (circleRectOverlapArea(circleBoxes[i], rect, 3) > 0) {
        return false;
      }
    }
    for (var j = 0; j < placedBranches.length; j++) {
      if (rectOverlapArea(placedBranches[j], rect, 2) > 0) {
        return false;
      }
    }
    for (var a = 0; a < arrowBoxes.length; a++) {
      if (rectOverlapArea(arrowBoxes[a], rect, 1) > 0) {
        return false;
      }
    }
    for (var k = 0; k < placedChips.length; k++) {
      if (rectOverlapArea(placedChips[k], rect, 2) > 0) {
        return false;
      }
    }
    return true;
  };

  nodesForChips.forEach(function(node) {
    var paths = (node.changedFiles || []).slice().sort();
    if (!paths.length) {
      return;
    }
    var lane = laneMap[node.id] || { preferredSide: 'left', count: 1 };
    var branchOv = branchOverrides[node.id];
    var preferredSide = lane.preferredSide;
    if (lane.count === 1 && branchOv) {
      preferredSide = (branchOv.side === 'left') ? 'right' : 'left';
    }
    var oppSide = (preferredSide === 'left') ? 'right' : 'left';
    var totalH = paths.length * FILE_CHIP_HEIGHT + Math.max(0, paths.length - 1) * FILE_CHIP_GAP;

    var results = [];
    paths.forEach(function(path, index) {
      var placed = null;
      var maxLengths = [18, 12, 8];
      for (var li = 0; li < maxLengths.length && !placed; li++) {
        var label = truncateLabel(path, maxLengths[li]);
        var w = label.length * FILE_CHIP_CHAR_WIDTH + FILE_CHIP_PAD * 2;
        var h = FILE_CHIP_HEIGHT;
        var baseY = node.y - totalH * 0.5 + index * (FILE_CHIP_HEIGHT + FILE_CHIP_GAP);
        var xFor = function(side) {
          if (side === 'left') {
            return node.x - nodeRadius - FILE_CHIP_NODE_GAP - w;
          }
          if (side === 'right') {
            return node.x + nodeRadius + FILE_CHIP_NODE_GAP;
          }
          return node.x - w * 0.5;
        };
        var candidates = [
          { x: xFor(preferredSide), y: baseY },
          { x: xFor(preferredSide), y: node.y + nodeRadius + 6 + index * (h + FILE_CHIP_GAP) },
          { x: xFor(preferredSide), y: node.y - nodeRadius - h - 6 - index * (h + FILE_CHIP_GAP) },
          { x: xFor(oppSide), y: baseY },
          { x: xFor(oppSide), y: node.y + nodeRadius + 6 + index * (h + FILE_CHIP_GAP) },
          { x: xFor(oppSide), y: node.y - nodeRadius - h - 6 - index * (h + FILE_CHIP_GAP) },
          { x: xFor('center'), y: node.y + nodeRadius + 6 + index * (h + FILE_CHIP_GAP) },
          { x: xFor('center'), y: node.y - nodeRadius - h - 6 - index * (h + FILE_CHIP_GAP) },
        ];
        if (branchOv) {
          candidates.push({
            x: branchOv.rectX + (preferredSide === 'right' ? 0 : Math.max(0, branchOv.w - w)),
            y: branchOv.rectY + branchOv.h + 5 + index * (h + FILE_CHIP_GAP),
          });
          candidates.push({
            x: branchOv.rectX + (preferredSide === 'right' ? 0 : Math.max(0, branchOv.w - w)),
            y: branchOv.rectY - h - 5 - index * (h + FILE_CHIP_GAP),
          });
        }
        for (var ci = 0; ci < candidates.length; ci++) {
          var cand = candidates[ci];
          // Must stay strictly inside bounds without forcing onto the circle
          if (cand.x < bounds.minX || cand.x + w > bounds.maxX ||
              cand.y < bounds.minY || cand.y + h > bounds.maxY) {
            continue;
          }
          var rect = { x: cand.x, y: cand.y, w: w, h: h };
          if (isClean(rect)) {
            placedChips.push(rect);
            placed = {
              path: path,
              label: label,
              x: rect.x,
              y: rect.y,
              width: w,
              height: h,
              hidden: false,
            };
            break;
          }
        }
      }
      if (!placed) {
        results.push({
          path: path,
          label: truncateLabel(path, 18),
          x: node.x,
          y: node.y,
          width: 0,
          height: FILE_CHIP_HEIGHT,
          hidden: true,
        });
      } else {
        results.push(placed);
      }
    });
    chipOverrides[node.id] = results;
  });

  return {
    branches: branchOverrides,
    chips: chipOverrides,
  };
}

exports.computeSplitLayout = computeSplitLayout;
exports.computeLaneMap = computeLaneMap;
exports.rectOverlapArea = rectOverlapArea;
exports.circleRectOverlapArea = circleRectOverlapArea;
