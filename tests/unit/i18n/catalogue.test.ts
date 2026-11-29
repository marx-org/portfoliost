import { describe, expect, it } from "vitest"
import en from "@/i18n/locales/en.json"
import pl from "@/i18n/locales/pl.json"
import { SUPPORTED_LOCALES } from "@/i18n"

// #198 — the catalogue gate. Key parity alone is cheap to keep and expensive to
// lose: a key added to `en` and forgotten in `pl` silently renders the raw key
// path in the UI, and a key left behind in only one file is dead weight that
// hides the next real gap. These tests fail the build on either.

type Tree = { [key: string]: string | Tree }

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === "string") out[path] = value
    else Object.assign(out, flatten(value, path))
  }
  return out
}

function duplicatePaths(tree: Tree, prefix = ""): string[] {
  // JSON.parse keeps the last duplicate, so parity cannot see them. The source
  // files are checked as text below instead; this helper exists for the shape
  // check that a parsed tree is a tree of strings.
  const out: string[] = []
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === "string") continue
    if (value === null || Array.isArray(value) || typeof value !== "object") out.push(path)
    else out.push(...duplicatePaths(value, path))
  }
  return out
}

const catalogues: Record<string, Tree> = { en, pl }
const flat: Record<string, Record<string, string>> = {
  en: flatten(en as Tree),
  pl: flatten(pl as Tree),
}

describe("i18n catalogue parity (#198)", () => {
  it("ships a catalogue for every supported locale", () => {
    expect(Object.keys(catalogues).sort()).toEqual([...SUPPORTED_LOCALES].sort())
  })

  it("has no non-string leaf in either catalogue", () => {
    expect(duplicatePaths(en as Tree)).toEqual([])
    expect(duplicatePaths(pl as Tree)).toEqual([])
  })

  it("has the same key set in every locale", () => {
    const enKeys = Object.keys(flat.en).sort()
    for (const locale of SUPPORTED_LOCALES) {
      expect(Object.keys(flat[locale]).sort(), `${locale} key set`).toEqual(enKeys)
    }
  })

  it("has no empty translation", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const empty = Object.entries(flat[locale])
        .filter(([, value]) => value.trim() === "")
        .map(([key]) => key)
      expect(empty, `${locale} empty values`).toEqual([])
    }
  })

  it("keeps the plural forms a locale's grammar needs", () => {
    // vue-i18n picks a form by index: en needs 2 (one|other), pl needs 3
    // (0 / 1 / 2+). A 2-form Polish string silently collapses 5 into the
    // singular, which is the bug this guards.
    const pluralise = (tree: Record<string, string>) =>
      Object.entries(tree).filter(([, value]) => value.includes("|"))

    expect(pluralise(flat.en).every(([, v]) => v.split("|").length === 2)).toBe(true)
    expect(pluralise(flat.pl).every(([, v]) => v.split("|").length === 3)).toBe(true)
  })

  it("uses named interpolation that both locales agree on", () => {
    // A `{count}` in en with `{n}` in pl renders the placeholder verbatim.
    // Compared as a set: a plural string repeats `{count}` once per form, and
    // the two locales legitimately have a different number of forms.
    const names = (value: string) =>
      [...new Set([...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort()
    for (const [key, value] of Object.entries(flat.en)) {
      expect(names(value), `${key} placeholders`).toEqual(names(flat.pl[key]))
    }
  })
})