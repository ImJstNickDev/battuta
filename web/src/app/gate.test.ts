import { expect, test } from "vitest";
import type { Role } from "../api/generated/Role";
import { admitted } from "./gate";

const signed = (role: Role) => ({
  setup: false,
  guests: false,
  me: { id: 1, name: "Ada", role, passkeys: 0, duels: 0 },
});
const nobody = { setup: false, guests: false, me: null };

test("before the owner exists there is only the first page", () => {
  for (const path of ["/", "/login", "/privacy", "/setup"])
    expect(admitted(path, { ...nobody, setup: true })).toBe("/setup");
});

test("whoever has not signed in is asked to, and then gets the page they wanted", () => {
  for (const path of ["/", "/duel/abc", "/admin/users"]) {
    expect(admitted(path, nobody)).toBe("/login");
    expect(admitted(path, signed("owner"))).toBe(path);
  }
  for (const path of ["/join", "/reset", "/sources", "/privacy", "/settings/data"])
    expect(admitted(path, nobody)).toBe(path);
  expect(admitted("/login", signed("user"))).toBe("/");
});

test("guests go everywhere but to the administration", () => {
  const guest = { ...nobody, guests: true };
  expect(admitted("/shop", guest)).toBe("/shop");
  expect(admitted("/login", guest)).toBe("/login");
  expect(admitted("/admin", guest)).toBe("/login");
  expect(admitted("/admin/users", signed("user"))).toBeUndefined();
  expect(admitted("/admin/users", signed("admin"))).toBe("/admin/users");
});

test("whoever the server has signed out finds only the way in", () => {
  for (const path of ["/", "/me", "/settings/data", "/admin"])
    expect(admitted(path, { ...signed("owner"), guests: true }, false, true)).toBe("/login");
});

test("without an answer of the server nothing is locked", () => {
  expect(admitted("/me", undefined)).toBe("/me");
});

test("whoever has never typed here meets the questions first, once they may come in", () => {
  expect(admitted("/", signed("user"), true)).toBe("/start");
  expect(admitted("/", nobody, true)).toBe("/login");
  expect(admitted("/shop", signed("user"), true)).toBe("/shop");
  expect(admitted("/", undefined, true)).toBe("/start");
});
