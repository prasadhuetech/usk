// Provides the units storage application service.
import { units as defaultUnits } from "../constants/itemsData.js";
import { unitsDb } from "./databaseRepository.js";
import { isDatabaseMode } from "./dataStorageConfig.js";
import { getScopedStorageKey } from "../config/businessConfig.js";

const CUSTOM_UNITS_KEY = "ledgerly:customUnits.v1";
const UNIT_CONVERSIONS_KEY = "ledgerly:unitConversions.v1";

const getCustomUnitsKey = () => getScopedStorageKey(CUSTOM_UNITS_KEY);
const getUnitConversionsKey = () => getScopedStorageKey(UNIT_CONVERSIONS_KEY);

// Reads list.
function readList(key) {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

// Gets units.
export function getUnits() {
  return [...new Set([...defaultUnits, ...readList(getCustomUnitsKey()).map((unit) => String(unit).trim()).filter(Boolean)])];
}

// This helper handles custom unit logic.
export function addCustomUnit(value) {
  const name = String(value || "").trim().toUpperCase();
  if (!name) return getUnits();
  const current = readList(getCustomUnitsKey());
  if (!getUnits().some((unit) => unit.toLowerCase() === name.toLowerCase())) {
    window.localStorage.setItem(getCustomUnitsKey(), JSON.stringify([...current, name]));
    if (isDatabaseMode()) {
      unitsDb.save({ name, shortName: name }).catch((err) => console.warn("[MySQL] Units background sync:", err.message));
    }
  }
  return getUnits();
}

export async function loadAuthoritativeUnits() {
  if (isDatabaseMode()) {
    const remote = await unitsDb.listAll();
    if (Array.isArray(remote)) {
      const names = remote
        .map((u) => String(u?.shortName || u?.name || u || "").trim().toUpperCase())
        .filter(Boolean);
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(getCustomUnitsKey(), JSON.stringify([...new Set(names)]));
      }
    }
  }
  return getUnits();
}

export async function addCustomUnitAuthoritative(value) {
  const name = String(value || "").trim().toUpperCase();
  if (!name) return getUnits();
  if (getUnits().some((unit) => unit.toLowerCase() === name.toLowerCase())) {
    throw new Error(`Unit "${name}" already exists.`);
  }
  if (isDatabaseMode()) {
    await unitsDb.save({ name, shortName: name });
  }
  const current = readList(getCustomUnitsKey());
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(getCustomUnitsKey(), JSON.stringify([...current, name]));
  }
  return getUnits();
}

// Gets unit conversions.
export function getUnitConversions(unit) {
  const conversions = readList(getUnitConversionsKey());
  return conversions.filter((conversion) => conversion.unit === unit);
}

// Live fetch unit conversions directly from MySQL backend
export async function fetchUnitConversionsFromDb(unit) {
  if (isDatabaseMode()) {
    try {
      const remote = await unitsDb.listConversions(unit);
      if (Array.isArray(remote)) {
        window.localStorage.setItem(getUnitConversionsKey(), JSON.stringify(remote));
        return remote;
      }
    } catch (err) {
      console.warn("[Units] Failed to fetch conversions from MySQL:", err.message);
    }
  }
  return getUnitConversions(unit);
}

// This helper handles unit conversion logic.
export async function addUnitConversion(unit, conversion) {
  const entry = { id: crypto.randomUUID(), unit, ...conversion, createdAt: new Date().toISOString() };
  if (isDatabaseMode()) {
    try {
      await unitsDb.saveConversion(entry);
    } catch (err) {
      console.warn("[Units] Failed to persist conversion to MySQL:", err.message);
      throw err;
    }
  }
  const conversions = readList(getUnitConversionsKey());
  window.localStorage.setItem(getUnitConversionsKey(), JSON.stringify([...conversions, entry]));
  return entry;
}

/**
 * Converts a unit price when switching a line-item unit using saved unit conversions.
 * Returns null if no matching conversion exists or price is empty/non-positive.
 */
export function convertPriceForUnitChange(fromUnit, toUnit, price) {
  const from = String(fromUnit || "").trim().toUpperCase();
  const to = String(toUnit || "").trim().toUpperCase();
  const numericPrice = Number(price);
  if (!from || !to || from === to || !Number.isFinite(numericPrice) || numericPrice <= 0) {
    return null;
  }

  const conversions = readList(getUnitConversionsKey());
  for (const conv of conversions) {
    const base = String(conv.unit || "").trim().toUpperCase();
    const target = String(conv.toUnit || conv.to_unit || "").trim().toUpperCase();
    const factor = Number(conv.factor);
    if (!Number.isFinite(factor) || factor <= 0) continue;

    if (base === from && target === to) {
      return numericPrice / factor;
    }
    if (base === to && target === from) {
      return numericPrice * factor;
    }
  }
  return null;
}
