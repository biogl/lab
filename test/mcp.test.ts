// The MCP server answers the protocol and its three tools, on a registry held in memory.
import assert from "node:assert/strict";
import { test } from "node:test";
import { handle, search, type Item, type Registry } from "../cli/lib/mcp.ts";

const item: Item = {
  name: "heart-cell",
  title: "Heart cell",
  description: "A heart muscle cell contracts about once a second.",
  files: [
    { path: "illustration/heart-cell.tsx", content: 'import { motion } from "motion/react"\nexport default function HeartCell() {}\n' },
  ],
  meta: {
    gesture: "idle",
    type: "illustration",
    page: "https://example.com/components/heart-cell",
    params: { beat: { value: 1000, min: 600, max: 1500 } },
    keys: {},
  },
};
const registry: Registry = {
  index: async () => [{ ...item, files: [{ path: item.files[0].path }] }],
  item: async (name) => (name === item.name ? item : undefined),
};
const ask = (method: string, params?: unknown) => handle({ jsonrpc: "2.0", id: 1, method, params }, registry, "0.0.0") as Promise<any>;
const tool = async (name: string, args: unknown) => (await ask("tools/call", { name, arguments: args })).result;

test("initialize answers with the version the client asked, or the latest", async () => {
  assert.equal((await ask("initialize", { protocolVersion: "2025-03-26" })).result.protocolVersion, "2025-03-26");
  assert.equal((await ask("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-06-18");
  assert.deepEqual((await ask("initialize", {})).result.capabilities, { tools: {} });
});

test("notifications get no reply, unknown methods an error", async () => {
  assert.equal(await handle({ jsonrpc: "2.0", method: "notifications/initialized" }, registry, "0"), undefined);
  assert.equal((await ask("resources/list")).error.code, -32601);
});

test("three read-only tools", async () => {
  const { tools } = (await ask("tools/list")).result;
  assert.deepEqual(
    tools.map((t: any) => t.name),
    ["list_components", "search_components", "get_component"],
  );
  assert.ok(tools.every((t: any) => t.annotations.readOnlyHint));
});

test("list and search give one line per component", async () => {
  assert.match((await tool("list_components", {})).content[0].text, /^heart-cell: Heart cell\. A heart muscle/);
  assert.match((await tool("list_components", { type: "illustration" })).content[0].text, /\(Illustrations\)$/);
  assert.equal((await tool("list_components", { type: "button" })).content[0].text, "No component yet.");
  assert.match((await tool("search_components", { query: "heart" })).content[0].text, /^heart-cell/);
  assert.match((await tool("search_components", { query: "heart neuron" })).content[0].text, /^Nothing matches/);
});

test("get_component gives the integration prompt, with the packages and the shadcn command", async () => {
  const text = (await tool("get_component", { name: "heart-cell" })).content[0].text;
  assert.match(text, /Create heart-cell\.tsx there with exactly this code/);
  assert.match(text, /Install what it imports.*: motion\./);
  assert.match(text, /- beat: number, 600 to 1500\. Default 1000\./);
  assert.match(text, /npx shadcn@latest add https:\/\/.+\/r\/heart-cell\.json$/);
  const missing = await tool("get_component", { name: "nope" });
  assert.equal(missing.isError, true);
});

test("search needs every word, and ranks the name over the sentence", () => {
  const other = { ...item, name: "muscle-fiber", title: "Muscle fiber", description: "Fibers slide past each other." };
  assert.deepEqual(
    search([item, other], "muscle").map((i) => i.name),
    ["muscle-fiber", "heart-cell"],
  );
  assert.deepEqual(search([item, other], ""), []);
});
