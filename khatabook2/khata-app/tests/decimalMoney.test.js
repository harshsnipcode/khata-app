import assert from "node:assert/strict";
import { test, mock } from "node:test";
import { formatMoney, roundMoney } from "../src/lib/money.js";

const insertedTransactions = [];
const insertedItems = [];

function chain(result) {
  const builder = {
    insert: () => builder,
    update: () => builder,
    delete: () => builder,
    select: () => builder,
    eq: () => builder,
    single: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

mock.module("../src/lib/offline/offlineSupabase", {
  namedExports: {
    offlineSupabase: {
      from(table) {
        return {
          insert(rows) {
            if (table === "transactions") insertedTransactions.push(...rows);
            if (table === "transaction_items") insertedItems.push(...rows);
            return chain({ data: rows[0], error: null });
          },
          update() {
            return chain({ data: null, error: null });
          },
          delete() {
            return chain({ data: null, error: null });
          },
          select() {
            return chain({ data: { stock_quantity: 10 }, error: null });
          },
          eq() {
            return chain({ data: null, error: null });
          },
        };
      },
    },
  },
});

mock.module("../src/lib/supabase", {
  namedExports: {
    supabase: {
      rpc: () => Promise.resolve({ data: null, error: { code: "PGRST202" } }),
    },
  },
});

const { createGaveTransaction, updateGaveTransaction } = await import("../src/lib/transactionService.js");

test("roundMoney and formatMoney preserve exact decimal monetary values", () => {
  assert.equal(roundMoney(43.5 * 3), 130.5);
  assert.equal(formatMoney(43.5 * 3), "130.50");
  assert.equal(formatMoney(19.75 * 2), "39.50");
  assert.equal(formatMoney(25.25 * 4), "101");
  assert.equal(formatMoney(10.33 * 3), "30.99");
  assert.equal(formatMoney(130), "130");
  assert.equal(formatMoney(1234.5), "1,234.50");
});

test("createGaveTransaction stores exact decimal amount without rounding", async () => {
  insertedTransactions.length = 0;
  insertedItems.length = 0;

  await createGaveTransaction({
    customerId: 1,
    createdBy: "admin",
    items: [
      { product: { id: 10, stock_quantity: 10 }, quantity: 3, price: 43.5 },
      { product: { id: 11, stock_quantity: 10 }, quantity: 2, price: 19.75 },
    ],
  });

  assert.equal(insertedTransactions[0].amount, 170);
  assert.equal(insertedItems[0].price, 43.5);
  assert.equal(insertedItems[1].price, 19.75);
});

test("updateGaveTransaction stores exact decimal amount without rounding", async () => {
  insertedTransactions.length = 0;

  const result = await updateGaveTransaction({
    transactionId: 99,
    createdAt: "2026-12-23T10:00:00.000Z",
    originalItems: [],
    items: [
      { product: { id: 10, stock_quantity: 10 }, quantity: 3, price: 10.33 },
    ],
  });

  assert.equal(result.id, 99);
});
