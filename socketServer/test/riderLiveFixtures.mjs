export function fixtureCursor() {
  let queue = [];
  let waiter;
  return {
    closed: false,
    async tryNext() {
      if (this.closed) return null;
      if (queue.length) return queue.shift();
      return new Promise((resolve, reject) => { waiter = { resolve, reject }; });
    },
    change(change) {
      if (!waiter) queue.push(change);
      else { const next = waiter; waiter = null; next.resolve(change); }
    },
    fail() { if (waiter) { const next = waiter; waiter = null; next.reject(new Error("Fixture feed lost")); } },
    async close() { this.closed = true; this.change(null); },
  };
}
