var HeadlessGit = require('../src/js/git/headless').HeadlessGit;
var splitLayout = require('../src/js/visuals/splitLayout');

function run(headless, cmdStr) {
  var results = [];
  return headless.sendCommand(cmdStr, {
    resolve: function(cmds) {
      results = cmds;
    }
  }).then(function() {
    return results;
  });
}

function lastErrorMsg(cmds) {
  var last = cmds[cmds.length - 1];
  var err = last && last.get('error');
  return err ? (typeof err.get === 'function' ? err.get('msg') : String(err)) : null;
}

function makeConflictEngine() {
  var h = new HeadlessGit();
  h.gitEngine.loadTreeFromString(JSON.stringify({
    branches: {
      main: { target: 'C1', id: 'main', remoteTrackingBranchID: 'o/main' },
      'o/main': { target: 'C1', id: 'o/main', remoteTrackingBranchID: null },
    },
    commits: {
      C0: { parents: [], id: 'C0', rootCommit: true },
      C1: { parents: ['C0'], id: 'C1' },
    },
    HEAD: { target: 'main', id: 'HEAD' },
    archivos: { 'a.txt': 'uno', 'c.txt': 'base' },
    originTree: {
      branches: { main: { target: 'C1', id: 'main', remoteTrackingBranchID: null } },
      commits: {
        C0: { parents: [], id: 'C0', rootCommit: true },
        C1: { parents: ['C0'], id: 'C1' },
      },
      HEAD: { target: 'main', id: 'HEAD' },
      archivos: { 'a.txt': 'uno', 'c.txt': 'base' },
    },
  }));
  return h;
}

describe('Tercera ronda', function() {
  describe('Apartado 1: layout vertical con copia del equipo', function() {
    it('dos ramas en paralelo ponen sus rótulos hacia fuera sin solaparse ni tapar círculos', function() {
      var bounds = { minX: 4, maxX: 393, minY: 4, maxY: 360 };
      var nodes = [
        { id: 'C0', x: 198, y: 40, changedFiles: [] },
        { id: 'C1', x: 198, y: 120, changedFiles: [] },
        { id: 'C2', x: 138, y: 210, changedFiles: ['cabeza.txt'] },
        { id: 'C3', x: 260, y: 210, changedFiles: ['cabeza.txt'] },
      ];
      var stacks = [
        { commitId: 'C2', w: 66, h: 30, textH: 18, vPad: 5, count: 1 },
        { commitId: 'C3', w: 92, h: 50, textH: 18, vPad: 5, count: 2 },
      ];
      var res = splitLayout.computeSplitLayout({
        nodes: nodes,
        branchStacks: stacks,
        bounds: bounds,
        nodeRadius: 17,
        multiBranchY: 20,
      });

      expect(res.branches.C2.side).toBe('left');
      expect(res.branches.C3.side).toBe('right');
      var r2 = { x: res.branches.C2.rectX, y: res.branches.C2.rectY, w: res.branches.C2.w, h: res.branches.C2.h };
      var r3 = { x: res.branches.C3.rectX, y: res.branches.C3.rectY, w: res.branches.C3.w, h: res.branches.C3.h };
      expect(splitLayout.rectOverlapArea(r2, r3, 0)).toBe(0);
      expect(r2.x).toBeGreaterThanOrEqual(bounds.minX);
      expect(r3.x + r3.w).toBeLessThanOrEqual(bounds.maxX);
      nodes.forEach(function(n) {
        expect(splitLayout.circleRectOverlapArea({ cx: n.x, cy: n.y, r: 17 }, r2, 0)).toBe(0);
        expect(splitLayout.circleRectOverlapArea({ cx: n.x, cy: n.y, r: 17 }, r3, 0)).toBe(0);
      });
      // Visible file chips must not overlap branch boxes, circles, or each other
      var visibleChips = [];
      Object.keys(res.chips).forEach(function(id) {
        res.chips[id].forEach(function(c) {
          if (!c.hidden) {
            var cr = { x: c.x, y: c.y, w: c.width, h: c.height };
            expect(splitLayout.rectOverlapArea(cr, r2, 0)).toBe(0);
            expect(splitLayout.rectOverlapArea(cr, r3, 0)).toBe(0);
            nodes.forEach(function(n) {
              expect(splitLayout.circleRectOverlapArea({ cx: n.x, cy: n.y, r: 17 }, cr, 0)).toBe(0);
            });
            visibleChips.forEach(function(prev) {
              expect(splitLayout.rectOverlapArea(cr, prev, 0)).toBe(0);
            });
            visibleChips.push(cr);
          }
        });
      });
    });

    it('tres ramas en paralelo colocan la central debajo/arriba sin solaparse ni tapar círculos', function() {
      var bounds = { minX: 4, maxX: 393, minY: 4, maxY: 360 };
      var nodes = [
        { id: 'C1', x: 198, y: 60, changedFiles: [] },
        { id: 'C2', x: 118, y: 170, changedFiles: ['entradas.txt'] },
        { id: 'C3', x: 198, y: 170, changedFiles: ['entradas.txt'] },
        { id: 'C4', x: 278, y: 170, changedFiles: ['entradas.txt'] },
      ];
      var stacks = [
        { commitId: 'C2', w: 94, h: 30, textH: 18, vPad: 5, count: 1 },
        { commitId: 'C3', w: 128, h: 30, textH: 18, vPad: 5, count: 1 },
        { commitId: 'C4', w: 58, h: 30, textH: 18, vPad: 5, count: 1 },
      ];
      var res = splitLayout.computeSplitLayout({
        nodes: nodes,
        branchStacks: stacks,
        bounds: bounds,
        nodeRadius: 17,
        multiBranchY: 20,
      });

      var rects = ['C2', 'C3', 'C4'].map(function(id) {
        var b = res.branches[id];
        return { id: id, x: b.rectX, y: b.rectY, w: b.w, h: b.h };
      });
      for (var i = 0; i < rects.length; i++) {
        expect(rects[i].x).toBeGreaterThanOrEqual(bounds.minX);
        expect(rects[i].x + rects[i].w).toBeLessThanOrEqual(bounds.maxX);
        for (var j = i + 1; j < rects.length; j++) {
          expect(splitLayout.rectOverlapArea(rects[i], rects[j], 0)).toBe(0);
        }
        nodes.forEach(function(n) {
          expect(splitLayout.circleRectOverlapArea({ cx: n.x, cy: n.y, r: 17 }, rects[i], 0)).toBe(0);
        });
      }
      expect(res.branches.C3.side).toBe('below');
      // Any visible file chip must never cover C2/C3/C4 or any branch box
      Object.keys(res.chips).forEach(function(id) {
        res.chips[id].forEach(function(c) {
          if (c.hidden) {
            return;
          }
          var cr = { x: c.x, y: c.y, w: c.width, h: c.height };
          nodes.forEach(function(n) {
            expect(splitLayout.circleRectOverlapArea({ cx: n.x, cy: n.y, r: 17 }, cr, 0)).toBe(0);
          });
          rects.forEach(function(br) {
            expect(splitLayout.rectOverlapArea(cr, br, 0)).toBe(0);
          });
        });
      });
    });
  });

  describe('Apartado 3: diferencias con Git', function() {
    it('git merge --abort con otro archivo sucio quita el conflicto y conserva el otro archivo', function() {
      var h = makeConflictEngine();
      return run(h, 'git switch -c x').then(function() {
        h.gitEngine.editFile('c.txt', 'en-x');
        return run(h, 'git add c.txt; git commit -m "x"; git switch main');
      }).then(function() {
        h.gitEngine.editFile('c.txt', 'en-main');
        return run(h, 'git add c.txt; git commit -m "main"');
      }).then(function() {
        h.gitEngine.editFile('a.txt', 'borrador-a');
        return run(h, 'git merge x');
      }).then(function(cmdsMerge) {
        expect(lastErrorMsg(cmdsMerge)).toContain('CONFLICT');
        expect(h.gitEngine.workingChanges['c.txt'].estado).toBe('conflicto');
        expect(h.gitEngine.getWorkingFileValue('a.txt')).toBe('borrador-a');
        return run(h, 'git merge --abort');
      }).then(function(cmdsAbort) {
        expect(lastErrorMsg(cmdsAbort)).toBeNull();
        expect(h.gitEngine.pendingOperation).toBeNull();
        expect(h.gitEngine.workingChanges['c.txt']).toBeUndefined();
        expect(h.gitEngine.getWorkingFileValue('a.txt')).toBe('borrador-a');
      });
    });

    it('git cherry-pick --abort con otro archivo sucio quita el conflicto y conserva el otro archivo', function() {
      var h = makeConflictEngine();
      return run(h, 'git switch -c x').then(function() {
        h.gitEngine.editFile('c.txt', 'en-x');
        return run(h, 'git add c.txt; git commit -m "x"; git switch main');
      }).then(function() {
        h.gitEngine.editFile('c.txt', 'en-main');
        return run(h, 'git add c.txt; git commit -m "main"');
      }).then(function() {
        h.gitEngine.editFile('a.txt', 'borrador-a');
        return run(h, 'git cherry-pick C2');
      }).then(function(cmdsCP) {
        expect(lastErrorMsg(cmdsCP)).toContain('CONFLICT');
        expect(h.gitEngine.workingChanges['c.txt'].estado).toBe('conflicto');
        return run(h, 'git cherry-pick --abort');
      }).then(function(cmdsAbort) {
        expect(lastErrorMsg(cmdsAbort)).toBeNull();
        expect(h.gitEngine.pendingOperation).toBeNull();
        expect(h.gitEngine.workingChanges['c.txt']).toBeUndefined();
        expect(h.gitEngine.getWorkingFileValue('a.txt')).toBe('borrador-a');
      });
    });

    it('git pull --rebase se niega cuando hay cambios sin guardar', function() {
      var h = makeConflictEngine();
      var originMain = h.gitEngine.origin.getCommitFromRef('main');
      var cRemote = h.gitEngine.origin.makeCommit([originMain], 'C2', {
        cambios: { 'c.txt': 'remoto' },
        changedFiles: ['c.txt'],
      });
      h.gitEngine.origin.refs.main.set('target', cRemote);

      h.gitEngine.editFile('a.txt', 'sucio');
      return run(h, 'git pull --rebase').then(function(cmds) {
        expect(lastErrorMsg(cmds)).toContain('cannot pull with rebase: You have unstaged changes.');
        expect(h.gitEngine.getWorkingFileValue('a.txt')).toBe('sucio');
        expect(h.gitEngine.getCommitFromRef('main').get('id')).toBe('C1');
      });
    });
  });
});
