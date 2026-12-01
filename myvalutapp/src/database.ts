import * as SQLite from "expo-sqlite";
import { Directory, File, Paths } from "expo-file-system";
import type { Category, Device, DocumentKind, Repair, VaultDocument, VaultSnapshot } from "./types";

let database: SQLite.SQLiteDatabase | undefined;

const sampleDevices: Device[] = [
  { id: "dev-iphone", name: "iPhone 16 Pro", brand: "Apple", category: "phone", model: "A3294 · 256 GB", purchaseDate: "2025-12-05", warrantyEnd: "2026-12-05", serial: "F2LQ8K7N0D", price: 1199 },
  { id: "dev-macbook", name: "MacBook Air 13”", brand: "Apple", category: "laptop", model: "M3 · 16 GB · 512 GB", purchaseDate: "2025-08-21", warrantyEnd: "2026-08-21", serial: "C02ZK1X9JH", price: 1299 },
  { id: "dev-sony", name: "WH-1000XM5", brand: "Sony", category: "audio", model: "Wireless noise cancelling", purchaseDate: "2026-02-10", warrantyEnd: "2027-02-10", serial: "S01-492013", price: 349 },
  { id: "dev-ipad", name: "iPad Air 11”", brand: "Apple", category: "tablet", model: "M2 · 128 GB", purchaseDate: "2024-11-14", warrantyEnd: "2025-11-14", serial: "DMPX7L2QW1", price: 599 },
  { id: "dev-tv", name: "OLED C4 55”", brand: "LG", category: "tv", model: "4K Smart OLED", purchaseDate: "2025-12-15", warrantyEnd: "2027-12-15", serial: "LG5C4-719302", price: 1599 },
  { id: "dev-monitor", name: "UltraSharp 27”", brand: "Dell", category: "monitor", model: "U2724D · QHD", purchaseDate: "2025-12-12", warrantyEnd: "2026-12-12", serial: "CN0U2724D-6412", price: 499 }
];

const sampleDocuments: VaultDocument[] = [
  { id: "doc-1", title: "iPhone 16 Pro · purchase receipt", deviceId: "dev-iphone", kind: "Receipt", date: "2025-12-05", fileName: "iphone-receipt.pdf", fileUri: "" },
  { id: "doc-2", title: "MacBook Air · warranty plan", deviceId: "dev-macbook", kind: "Warranty", date: "2025-08-21", fileName: "", fileUri: "" },
  { id: "doc-3", title: "Sony headphones · invoice", deviceId: "dev-sony", kind: "Receipt", date: "2026-02-10", fileName: "sony-invoice.pdf", fileUri: "" },
  { id: "doc-4", title: "LG OLED · extended warranty", deviceId: "dev-tv", kind: "Warranty", date: "2025-12-15", fileName: "", fileUri: "" },
  { id: "doc-5", title: "iPad Air · service report", deviceId: "dev-ipad", kind: "Repair record", date: "2025-09-08", fileName: "ipad-service-report.pdf", fileUri: "" }
];

const sampleRepairs: Repair[] = [
  { id: "rep-1", deviceId: "dev-ipad", title: "Display inspection and repair", serviceCenter: "Apple Store · Central", date: "2025-09-08", cost: 89, notes: "Display connector reseated; device tested." },
  { id: "rep-2", deviceId: "dev-macbook", title: "Keyboard service", serviceCenter: "Apple Authorized Service", date: "2025-04-17", cost: 0, notes: "Covered under limited warranty." },
  { id: "rep-3", deviceId: "dev-tv", title: "Panel calibration", serviceCenter: "LG Service Center", date: "2026-01-23", cost: 45, notes: "Picture settings calibrated after installation." }
];

async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!database) {
    database = await SQLite.openDatabaseAsync("devicevault.db");
    await database.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, brand TEXT NOT NULL,
        category TEXT NOT NULL, model TEXT NOT NULL DEFAULT '', purchaseDate TEXT NOT NULL DEFAULT '',
        warrantyEnd TEXT NOT NULL DEFAULT '', serial TEXT NOT NULL DEFAULT '', price REAL NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, deviceId TEXT NOT NULL,
        kind TEXT NOT NULL, date TEXT NOT NULL DEFAULT '', fileName TEXT NOT NULL DEFAULT '', fileUri TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS repairs (
        id TEXT PRIMARY KEY NOT NULL, deviceId TEXT NOT NULL, title TEXT NOT NULL,
        serviceCenter TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '', cost REAL NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT ''
      );
    `);
    await seedIfEmpty(database);
  }
  return database;
}

async function seedIfEmpty(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ total: number }>("SELECT COUNT(*) AS total FROM devices");
  if ((row?.total ?? 0) > 0) return;
  for (const item of sampleDevices) await insertDevice(db, item);
  for (const item of sampleDocuments) await insertDocument(db, item);
  for (const item of sampleRepairs) await insertRepair(db, item);
}

async function insertDevice(db: SQLite.SQLiteDatabase, item: Device): Promise<void> {
  await db.runAsync(
    "INSERT OR IGNORE INTO devices (id,name,brand,category,model,purchaseDate,warrantyEnd,serial,price) VALUES (?,?,?,?,?,?,?,?,?)",
    item.id, item.name, item.brand, item.category, item.model, item.purchaseDate, item.warrantyEnd, item.serial, item.price
  );
}
async function insertDocument(db: SQLite.SQLiteDatabase, item: VaultDocument): Promise<void> {
  await db.runAsync(
    "INSERT OR IGNORE INTO documents (id,title,deviceId,kind,date,fileName,fileUri) VALUES (?,?,?,?,?,?,?)",
    item.id, item.title, item.deviceId, item.kind, item.date, item.fileName, item.fileUri
  );
}
async function insertRepair(db: SQLite.SQLiteDatabase, item: Repair): Promise<void> {
  await db.runAsync(
    "INSERT OR IGNORE INTO repairs (id,deviceId,title,serviceCenter,date,cost,notes) VALUES (?,?,?,?,?,?,?)",
    item.id, item.deviceId, item.title, item.serviceCenter, item.date, item.cost, item.notes
  );
}

export async function initializeVault(): Promise<void> { await getDatabase(); }

export async function readVault(): Promise<VaultSnapshot> {
  const db = await getDatabase();
  const [devices, documents, repairs] = await Promise.all([
    db.getAllAsync<Device>("SELECT * FROM devices ORDER BY purchaseDate DESC, name ASC"),
    db.getAllAsync<VaultDocument>("SELECT * FROM documents ORDER BY date DESC, title ASC"),
    db.getAllAsync<Repair>("SELECT * FROM repairs ORDER BY date DESC, title ASC")
  ]);
  return { devices, documents, repairs };
}

export async function saveDevice(item: Device): Promise<void> { await insertDevice(await getDatabase(), item); }
export async function saveDocument(item: VaultDocument): Promise<void> { await insertDocument(await getDatabase(), item); }
export async function saveRepair(item: Repair): Promise<void> { await insertRepair(await getDatabase(), item); }

export async function storePickedFile(sourceUri: string, originalName: string): Promise<{ uri: string; name: string }> {
  const directory = new Directory(Paths.document, "devicevault-documents");
  directory.create({ idempotent: true, intermediates: true });
  const safeOriginalName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_") || "document";
  const name = `${Date.now()}_${safeOriginalName}`;
  const destination = new File(directory, name);
  await new File(sourceUri).copy(destination);
  return { uri: destination.uri, name };
}

export async function openStoredFile(uri: string): Promise<void> {
  await new File(uri).preview();
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const categories: { id: Category; title: string; glyph: string }[] = [
  { id: "phone", title: "Phone", glyph: "▯" },
  { id: "laptop", title: "Laptop", glyph: "▱" },
  { id: "audio", title: "Audio", glyph: "◖" },
  { id: "tablet", title: "Tablet", glyph: "▯" },
  { id: "tv", title: "TV & home", glyph: "▭" },
  { id: "wearable", title: "Wearable", glyph: "◷" },
  { id: "gaming", title: "Gaming", glyph: "⌘" },
  { id: "monitor", title: "Monitor", glyph: "▭" },
  { id: "other", title: "Other", glyph: "□" }
];

export const documentKinds: DocumentKind[] = ["Receipt", "Warranty", "Repair record", "Manual", "Other"];
