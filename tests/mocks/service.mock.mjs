// In-memory stand-in for the Supabase service client. Shape per test is set on globalThis.__mock.
// Only the query chains used by src/lib/razorpay-settle.ts are supported.
function builder(table, st) {
  const b = {
    op: "select",
    filters: [],
    updateVals: null,
    limitN: null,
    single: false,
    maybe: false,
    cols: "",
  };
  const finish = (opts) => {
    if (
      st.lookupError &&
      table === "invoices" &&
      b.op === "select" &&
      b.limitN
    ) {
      return { data: null, error: { message: st.lookupError } };
    }
    if (table !== "invoices") return { data: null, error: null };
    if (b.op === "update") {
      st.updates.push({ vals: b.updateVals, filters: b.filters });
      const first = st.updateResult ? (st.updateResult[0] ?? null) : null;
      return { data: first, error: null };
    }
    if (b.single) return { data: st.fullRow, error: null };
    if (b.limitN) return { data: st.invoiceRows, error: null };
    return { data: st.nowRow, error: null };
  };
  const chain = {
    select(cols) {
      b.cols = cols;
      return chain;
    },
    update(vals) {
      b.op = "update";
      b.updateVals = vals;
      return chain;
    },
    eq(col, val) {
      b.filters.push([col, val]);
      return chain;
    },
    not(col, op, val) {
      b.filters.push(["not", col, op, val]);
      return chain;
    },
    limit(n) {
      b.limitN = n;
      return chain;
    },
    maybeSingle() {
      b.maybe = true;
      return Promise.resolve(finish());
    },
    single() {
      b.single = true;
      return Promise.resolve(finish());
    },
    then(res, rej) {
      return Promise.resolve(finish()).then(res, rej);
    },
  };
  return chain;
}

export function createServiceClient() {
  const st = globalThis.__mock;
  return { from: (table) => builder(table, st) };
}
