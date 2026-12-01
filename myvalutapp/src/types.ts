export type Category = "phone" | "laptop" | "audio" | "tablet" | "tv" | "wearable" | "gaming" | "monitor" | "other";
export type DocumentKind = "Receipt" | "Warranty" | "Repair record" | "Manual" | "Other";

export type Device = {
  id: string;
  name: string;
  brand: string;
  category: Category;
  model: string;
  purchaseDate: string;
  warrantyEnd: string;
  serial: string;
  price: number;
};

export type VaultDocument = {
  id: string;
  title: string;
  deviceId: string;
  kind: DocumentKind;
  date: string;
  fileName: string;
  fileUri: string;
};

export type Repair = {
  id: string;
  deviceId: string;
  title: string;
  serviceCenter: string;
  date: string;
  cost: number;
  notes: string;
};

export type VaultSnapshot = {
  devices: Device[];
  documents: VaultDocument[];
  repairs: Repair[];
};

export type WarrantyState = {
  key: "active" | "expiring" | "expired" | "unknown";
  label: string;
  days: number | null;
};
