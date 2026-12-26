// Standard gamepad positions, the same for the phone and a local pad.
export function buttons(keys, axes) {
  const on = i => keys[i] > .5;
  return { light: on(0), heavy: on(1), special: on(2), ult: on(3), start: on(9),
    up: on(12) || axes[1] < -.5, block: on(13) || axes[1] > .5, left: on(14) || axes[0] < -.5, right: on(15) || axes[0] > .5 };
}

// Keep the direction *changes* between simulation ticks. Even two very quick taps need a neutral tick in between.
// Attacks and jump are edges, movement and guard are levels. Don't replay a backlog after a stall.
export function controls() {
  const neutral = { left: false, right: false, block: false };
  let held = {}, blocked = {}, last = neutral, queue = [];
  return {
    clear() { blocked = { ...held }; last = neutral; queue = []; },
    flush() { queue = []; }, // keep held directions across a cut-in
    update(next, recovered) {
      const down = {}, press = {};
      for (const key in next) {
        if (!next[key]) delete blocked[key];
        down[key] = next[key] && !blocked[key];
        press[key] = down[key] && !held[key] && !recovered;
      }
      held = next;
      const { left, right, block } = down;
      if (left !== last.left || right !== last.right || block !== last.block || press.up || press.light || press.heavy || press.special || press.ult) {
        if (queue.length >= 6) queue = [];
        last = { left, right, block };
        queue.push({ ...press, ...last });
      }
      return press;
    },
    read() { return queue.shift() || last; },
  };
}
