import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  View
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import {
  categories,
  documentKinds,
  initializeVault,
  newId,
  openStoredFile,
  readVault,
  saveDevice,
  saveDocument,
  saveRepair,
  storePickedFile
} from "./src/database";
import type { Category, Device, DocumentKind, Repair, VaultDocument, VaultSnapshot, WarrantyState } from "./src/types";

const C = {
  ink: "#141414", black: "#101010", white: "#FFFFFF", canvas: "#F5F5F3",
  soft: "#EEEEEB", line: "#E6E6E2", muted: "#777772", faint: "#9A9A95",
  darkMuted: "#B8B8B3", blackSoft: "#252523", warningBg: "#F0F0ED"
};

type Page = "home" | "devices" | "documents" | "repairs";
type ModalName = "deviceForm" | "documentForm" | "repairForm" | "deviceDetails" | null;
type DeviceDraft = { name: string; brand: string; category: Category; model: string; purchaseDate: string; warrantyEnd: string; serial: string; price: string };
type DocumentDraft = { title: string; deviceId: string; kind: DocumentKind; date: string };
type RepairDraft = { title: string; deviceId: string; date: string; serviceCenter: string; cost: string; notes: string };

const emptyVault: VaultSnapshot = { devices: [], documents: [], repairs: [] };
const emptyDeviceDraft: DeviceDraft = { name: "", brand: "", category: "phone", model: "", purchaseDate: "", warrantyEnd: "", serial: "", price: "" };
const isoToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const emptyDocumentDraft = (): DocumentDraft => ({ title: "", deviceId: "", kind: "Receipt", date: isoToday() });
const emptyRepairDraft = (): RepairDraft => ({ title: "", deviceId: "", date: isoToday(), serviceCenter: "", cost: "", notes: "" });

function getWarranty(device: Device): WarrantyState {
  if (!device.warrantyEnd) return { key: "unknown", label: "No date", days: null };
  const today = new Date(`${isoToday()}T00:00:00`);
  const end = new Date(`${device.warrantyEnd}T00:00:00`);
  if (Number.isNaN(end.valueOf())) return { key: "unknown", label: "No date", days: null };
  const days = Math.ceil((end.getTime() - today.getTime()) / 86400000);
  if (days < 0) return { key: "expired", label: "Expired", days };
  if (days <= 30) return { key: "expiring", label: days === 0 ? "Expires today" : "Expiring soon", days };
  return { key: "active", label: "Active", days };
}

function dateLabel(value: string): string {
  if (!value) return "Not set";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function amount(value: number): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value || 0);
}

function categoryName(category: Category): string {
  return categories.find((item) => item.id === category)?.title || "Other";
}

function categoryGlyph(category: Category): string {
  return categories.find((item) => item.id === category)?.glyph || "□";
}

function Glyph({ children, size = 19, color = C.ink }: { children: string; size?: number; color?: string }) {
  return <Text style={{ color, fontSize: size, fontWeight: "500", lineHeight: size + 4, textAlign: "center" }}>{children}</Text>;
}

function IconTile({ glyph, inverse = false, size = 46 }: { glyph: string; inverse?: boolean; size?: number }) {
  return <View style={[styles.iconTile, { width: size, height: size, backgroundColor: inverse ? C.white : C.canvas, borderColor: inverse ? "#41413E" : C.line }]}><Glyph size={21} color={inverse ? C.black : C.ink}>{glyph}</Glyph></View>;
}

function PrimaryButton({ title, onPress, glyph = "+", light = false, compact = false }: { title: string; onPress: () => void; glyph?: string; light?: boolean; compact?: boolean }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.button, light ? styles.buttonLight : styles.buttonDark, compact && styles.buttonCompact, pressed && styles.pressed]}><Glyph size={17} color={light ? C.ink : C.white}>{glyph}</Glyph><Text style={[styles.buttonText, { color: light ? C.ink : C.white }]}>{title}</Text></Pressable>;
}

function SectionHeading({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  return <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{title}</Text>{action && <Pressable onPress={onPress}><Text style={styles.linkText}>{action} ›</Text></Pressable>}</View>;
}

function WarrantyPill({ device }: { device: Device }) {
  const status = getWarranty(device);
  return <View style={[styles.statusPill, status.key === "expiring" && styles.statusExpiring, status.key === "expired" && styles.statusExpired]}><View style={[styles.statusDot, status.key === "active" && styles.dotActive, status.key === "unknown" && styles.dotUnknown]} /><Text style={styles.statusText}>{status.label}</Text></View>;
}

function DeviceRow({ device, onPress, compact = false }: { device: Device; onPress: (item: Device) => void; compact?: boolean }) {
  const status = getWarranty(device);
  return <Pressable onPress={() => onPress(device)} style={({ pressed }) => [styles.deviceRow, compact && styles.deviceRowCompact, pressed && styles.rowPressed]}>
    <IconTile glyph={categoryGlyph(device.category)} size={compact ? 40 : 46} />
    <View style={styles.deviceRowCopy}><Text style={styles.deviceTitle} numberOfLines={1}>{device.name}</Text><Text style={styles.deviceMeta} numberOfLines={1}>{device.brand} · {categoryName(device.category)}</Text></View>
    {!compact && <View style={styles.deviceWarranty}><Text style={styles.deviceMeta}>{status.key === "expired" ? "Expired" : "Warranty ends"}</Text><Text style={styles.deviceDate}>{dateLabel(device.warrantyEnd)}</Text></View>}
    <WarrantyPill device={device} /><Glyph size={19} color={C.faint}>›</Glyph>
  </Pressable>;
}

function Field({ label, value, onChangeText, placeholder, keyboardType, autoCapitalize = "sentences", maxLength }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string;
  keyboardType?: "default" | "numeric" | "decimal-pad"; autoCapitalize?: "none" | "sentences" | "words"; maxLength?: number;
}) {
  return <View style={styles.fieldWrap}><Text style={styles.fieldLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.faint} keyboardType={keyboardType || "default"} autoCapitalize={autoCapitalize} maxLength={maxLength} style={styles.fieldInput} /></View>;
}

function ChoiceChips<T extends string>({ values, value, onChange, labelFor }: { values: readonly T[]; value: T; onChange: (value: T) => void; labelFor: (value: T) => string }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroller}>{values.map((choice) => {
    const selected = choice === value;
    return <Pressable key={choice} onPress={() => onChange(choice)} style={[styles.choiceChip, selected && styles.choiceChipSelected]}><Text style={[styles.choiceChipText, selected && styles.choiceChipTextSelected]}>{labelFor(choice)}</Text></Pressable>;
  })}</ScrollView>;
}

function App() {
  const [page, setPage] = useState<Page>("home");
  const [vault, setVault] = useState<VaultSnapshot>(emptyVault);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [modal, setModal] = useState<ModalName>(null);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "covered" | "expiring" | "expired">("all");
  const [deviceDraft, setDeviceDraft] = useState<DeviceDraft>(emptyDeviceDraft);
  const [documentDraft, setDocumentDraft] = useState<DocumentDraft>(emptyDocumentDraft());
  const [repairDraft, setRepairDraft] = useState<RepairDraft>(emptyRepairDraft());
  const [pickedFile, setPickedFile] = useState<{ uri: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() { setVault(await readVault()); }
  useEffect(() => {
    initializeVault().then(readVault).then(setVault).catch((error: unknown) => {
      setLoadError(error instanceof Error ? error.message : "Could not open the local database.");
    }).finally(() => setLoading(false));
  }, []);

  const expiringDevices = useMemo(() => vault.devices.filter((device) => getWarranty(device).key === "expiring").sort((a, b) => a.warrantyEnd.localeCompare(b.warrantyEnd)), [vault.devices]);
  const coveredCount = vault.devices.filter((device) => ["active", "expiring"].includes(getWarranty(device).key)).length;
  const expiredCount = vault.devices.filter((device) => getWarranty(device).key === "expired").length;
  const recentActivity = useMemo(() => [
    ...vault.documents.map((document) => ({ date: document.date, title: document.title, caption: "Document added", glyph: "▤" })),
    ...vault.repairs.map((repair) => ({ date: repair.date, title: repair.title, caption: `Repair · ${vault.devices.find((device) => device.id === repair.deviceId)?.name || "Device"}`, glyph: "⌁" }))
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3), [vault.documents, vault.repairs, vault.devices]);

  function openDeviceForm() { setDeviceDraft(emptyDeviceDraft); setModal("deviceForm"); }
  function openDocumentForm(deviceId = "") { setDocumentDraft({ ...emptyDocumentDraft(), deviceId }); setPickedFile(null); setModal("documentForm"); }
  function openRepairForm(deviceId = "") { setRepairDraft({ ...emptyRepairDraft(), deviceId }); setModal("repairForm"); }
  function viewDevice(device: Device) { setSelectedDevice(device); setModal("deviceDetails"); }
  function closeModal() { setModal(null); setPickedFile(null); }

  async function persistAndRefresh(action: () => Promise<void>, message: string) {
    try {
      setBusy(true);
      await action();
      await refresh();
      setModal(null);
      setPickedFile(null);
    } catch (error) {
      Alert.alert("Could not save", error instanceof Error ? error.message : "Please try again.");
    } finally { setBusy(false); }
  }

  function dateIsValid(value: string): boolean { return !value || /^\d{4}-\d{2}-\d{2}$/.test(value); }
  async function submitDevice() {
    if (!deviceDraft.name.trim() || !deviceDraft.brand.trim()) { Alert.alert("Add the basics", "Enter the device name and brand."); return; }
    if (!dateIsValid(deviceDraft.purchaseDate) || !dateIsValid(deviceDraft.warrantyEnd)) { Alert.alert("Check the dates", "Use YYYY-MM-DD for purchase and warranty dates."); return; }
    const item: Device = { id: newId("dev"), name: deviceDraft.name.trim(), brand: deviceDraft.brand.trim(), category: deviceDraft.category, model: deviceDraft.model.trim(), purchaseDate: deviceDraft.purchaseDate, warrantyEnd: deviceDraft.warrantyEnd, serial: deviceDraft.serial.trim(), price: Number(deviceDraft.price) || 0 };
    await persistAndRefresh(() => saveDevice(item), "Device saved.");
  }
  async function submitDocument() {
    if (!documentDraft.title.trim() || !documentDraft.deviceId) { Alert.alert("Complete the document", "Add a title and choose a device."); return; }
    if (!dateIsValid(documentDraft.date)) { Alert.alert("Check the date", "Use YYYY-MM-DD for the document date."); return; }
    const item: VaultDocument = { id: newId("doc"), title: documentDraft.title.trim(), deviceId: documentDraft.deviceId, kind: documentDraft.kind, date: documentDraft.date, fileName: pickedFile?.name || "", fileUri: pickedFile?.uri || "" };
    await persistAndRefresh(() => saveDocument(item), "Document saved.");
  }
  async function submitRepair() {
    if (!repairDraft.title.trim() || !repairDraft.deviceId) { Alert.alert("Complete the repair", "Add a repair description and choose a device."); return; }
    if (!dateIsValid(repairDraft.date)) { Alert.alert("Check the date", "Use YYYY-MM-DD for the service date."); return; }
    const item: Repair = { id: newId("rep"), deviceId: repairDraft.deviceId, title: repairDraft.title.trim(), date: repairDraft.date, serviceCenter: repairDraft.serviceCenter.trim(), cost: Number(repairDraft.cost) || 0, notes: repairDraft.notes.trim() };
    await persistAndRefresh(() => saveRepair(item), "Repair record saved.");
  }
  async function pickDocumentFile() {
    try {
      const selection = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/*"], copyToCacheDirectory: true, multiple: false });
      if (selection.canceled) return;
      const asset = selection.assets[0];
      if (asset.size && asset.size > 15 * 1024 * 1024) { Alert.alert("File is too large", "Choose a PDF or image smaller than 15 MB."); return; }
      const stored = await storePickedFile(asset.uri, asset.name);
      setPickedFile(stored);
    } catch (error) { Alert.alert("Could not attach the file", error instanceof Error ? error.message : "Please try another file."); }
  }

  const matchingDevices = useMemo(() => {
    const query = search.trim().toLowerCase();
    return vault.devices.filter((device) => {
      const status = getWarranty(device).key;
      const queryMatch = !query || [device.name, device.brand, device.model, device.serial, categoryName(device.category)].some((value) => value.toLowerCase().includes(query));
      const statusMatch = filter === "all" || (filter === "covered" ? ["active", "expiring"].includes(status) : filter === status);
      return queryMatch && statusMatch;
    });
  }, [vault.devices, search, filter]);
  const matchingDocuments = useMemo(() => vault.documents.filter((document) => {
    const device = vault.devices.find((item) => item.id === document.deviceId);
    const query = search.trim().toLowerCase();
    return !query || [document.title, document.kind, document.fileName, device?.name || "", device?.brand || ""].some((value) => value.toLowerCase().includes(query));
  }), [vault.documents, vault.devices, search]);

  const pageTitle: Record<Page, string> = { home: "Overview", devices: "My devices", documents: "Documents", repairs: "Repairs" };

  if (loading) return <SafeAreaView style={styles.centerScreen}><StatusBar barStyle="dark-content" /><ActivityIndicator color={C.ink} /><Text style={styles.loadingText}>Preparing your vault…</Text></SafeAreaView>;
  if (loadError) return <SafeAreaView style={styles.centerScreen}><StatusBar barStyle="dark-content" /><Text style={styles.brandName}>DeviceVault</Text><Text style={styles.pageSubtitle}>{loadError}</Text></SafeAreaView>;

  return <SafeAreaView style={styles.app}>
    <StatusBar barStyle="dark-content" />
    <View style={styles.topbar}>
      <View style={styles.brandLockup}><View style={styles.logoMark}><Text style={styles.logoText}>D.</Text></View><View><Text style={styles.brandName}>DeviceVault</Text><Text style={styles.brandCaption}>PERSONAL DEVICE MANAGER</Text></View></View>
      <Pressable onPress={openDeviceForm} style={({ pressed }) => [styles.topAdd, pressed && styles.pressed]} accessibilityLabel="Add a device"><Glyph size={21} color={C.white}>＋</Glyph></Pressable>
    </View>
    <ScrollView style={styles.scroller} contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {page === "home" && <>
        <Text style={styles.eyebrow}>YOUR PERSONAL VAULT</Text>
        <Text style={styles.heroTitle}>Your tech,{"\n"}in one place.</Text>
        <Text style={styles.heroCopy}>Device details, warranty dates, receipts and repairs—together at last.</Text>
        <View style={styles.heroAction}><PrimaryButton title="Add a device" onPress={openDeviceForm} /></View>
        <View style={styles.statsGrid}>
          <StatCard label="Devices" value={vault.devices.length} caption="in your collection" glyph="▯" />
          <StatCard label="Covered" value={coveredCount} caption={`${expiredCount} warranties expired`} glyph="◉" />
          <StatCard label="Documents" value={vault.documents.length} caption="saved to your vault" glyph="▤" />
          <StatCard label="Repairs" value={vault.repairs.length} caption="service records" glyph="⌁" />
        </View>
        <View style={styles.warrantyBanner}>
          <View style={styles.bannerTop}><Text style={styles.bannerEyebrow}>WARRANTY WATCH</Text><Glyph size={19} color={C.white}>◷</Glyph></View>
          <Text style={styles.bannerTitle}>{expiringDevices.length} {expiringDevices.length === 1 ? "warranty" : "warranties"} ending soon</Text>
          <Text style={styles.bannerCopy}>{expiringDevices.length ? "A quick reminder to check your coverage." : "No devices expire in the next 30 days."}</Text>
          {expiringDevices.slice(0, 2).map((device) => <Pressable key={device.id} onPress={() => viewDevice(device)} style={styles.expiringItem}><View style={styles.expiringDay}><Text style={styles.expiringDayNumber}>{new Date(`${device.warrantyEnd}T00:00:00`).getDate()}</Text><Text style={styles.expiringDayMonth}>{new Date(`${device.warrantyEnd}T00:00:00`).toLocaleDateString(undefined, { month: "short" }).toUpperCase()}</Text></View><View style={styles.flexOne}><Text style={styles.expiringName}>{device.name}</Text><Text style={styles.expiringMeta}>{device.brand} · {getWarranty(device).days === 0 ? "today" : `${getWarranty(device).days} days left`}</Text></View><Glyph size={20} color={C.darkMuted}>›</Glyph></Pressable>)}
        </View>
        <SectionHeading title="Your devices" action="See all" onPress={() => setPage("devices")} />
        <View style={styles.card}>{vault.devices.slice(0, 4).map((device, index) => <DeviceRow key={device.id} device={device} onPress={viewDevice} compact={index > 0} />)}{vault.devices.length === 0 && <EmptyState title="Your vault is ready" copy="Add a device to start keeping everything together." />}</View>
        <SectionHeading title="Recent activity" action="View records" onPress={() => setPage("documents")} />
        <View style={styles.card}>{recentActivity.length ? recentActivity.map((item, index) => <View key={`${item.date}-${item.title}`} style={[styles.activityRow, index === 0 && styles.firstRow]}><View style={styles.activityIcon}><Glyph size={17}>{item.glyph}</Glyph></View><View style={styles.flexOne}><Text style={styles.activityTitle} numberOfLines={1}>{item.title}</Text><Text style={styles.activityCaption}>{item.caption}</Text></View><Text style={styles.activityDate}>{dateLabel(item.date)}</Text></View>) : <EmptyState title="No activity yet" copy="New documents and repairs will show up here." />}</View>
      </>}

      {page === "devices" && <>
        <PageHeading eyebrow="YOUR INVENTORY" title="My devices" subtitle="Every device detail, with the important dates close by." onAdd={openDeviceForm} />
        <SearchBox value={search} onChange={setSearch} placeholder="Search devices" />
        <ChoiceChips values={["all", "covered", "expiring", "expired"] as const} value={filter} onChange={setFilter} labelFor={(value) => ({ all: "All", covered: "Covered", expiring: "Expiring", expired: "Expired" })[value]} />
        <View style={styles.card}>{matchingDevices.length ? matchingDevices.map((device) => <DeviceRow key={device.id} device={device} onPress={viewDevice} />) : <EmptyState title="No matching devices" copy="Try another search or add a device." />}</View>
        <View style={styles.localNote}><Glyph size={15}>◉</Glyph><Text style={styles.localNoteText}>Your records are stored on this phone.</Text></View>
      </>}

      {page === "documents" && <>
        <PageHeading eyebrow="RECEIPTS & RECORDS" title="Documents" subtitle="Receipts, warranty papers and service records." onAdd={() => openDocumentForm()} button="Add document" />
        <SearchBox value={search} onChange={setSearch} placeholder="Search documents" />
        <View style={styles.card}>{matchingDocuments.length ? matchingDocuments.map((document, index) => <DocumentRow key={document.id} document={document} device={vault.devices.find((item) => item.id === document.deviceId)} onOpen={async () => {
          if (!document.fileUri) { Alert.alert("Sample record", "Attach your own PDF or image to open it from the app."); return; }
          try { await openStoredFile(document.fileUri); } catch (error) { Alert.alert("Could not open the file", error instanceof Error ? error.message : "The file may have been moved."); }
        }} first={index === 0} />) : <EmptyState title="No documents found" copy="Add a receipt, warranty or service record." />}</View>
        <View style={styles.localNote}><Glyph size={15}>▤</Glyph><Text style={styles.localNoteText}>Attachments are kept in this app’s private storage.</Text></View>
      </>}

      {page === "repairs" && <>
        <PageHeading eyebrow="SERVICE HISTORY" title="Repairs" subtitle="Keep a clear record of service visits and costs." onAdd={() => openRepairForm()} button="Log repair" />
        <View style={styles.repairSummary}><Text style={styles.bannerEyebrow}>TOTAL RECORDED SPEND</Text><Text style={styles.repairTotal}>{amount(vault.repairs.reduce((sum, repair) => sum + repair.cost, 0))}</Text><Text style={styles.repairCount}>{vault.repairs.length} service {vault.repairs.length === 1 ? "record" : "records"}</Text></View>
        <View style={styles.repairList}>{vault.repairs.length ? [...vault.repairs].sort((a, b) => b.date.localeCompare(a.date)).map((repair) => <RepairCard key={repair.id} repair={repair} device={vault.devices.find((item) => item.id === repair.deviceId)} />) : <View style={styles.card}><EmptyState title="No repair records yet" copy="Log a service visit to start the timeline." /></View>}</View>
      </>}
    </ScrollView>
    <BottomTabs page={page} onSelect={setPage} />
    <Modal visible={modal !== null} transparent animationType="slide" onRequestClose={closeModal} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.modalShade} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.modalDismissArea} onPress={closeModal} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          {modal === "deviceForm" && <>
            <SheetHeader title="Add a device" subtitle="Save the details you’ll want to find later." onClose={closeModal} />
            <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
              <Field label="Device name *" value={deviceDraft.name} onChangeText={(name) => setDeviceDraft((draft) => ({ ...draft, name }))} placeholder="e.g. iPhone 16 Pro" />
              <Field label="Brand *" value={deviceDraft.brand} onChangeText={(brand) => setDeviceDraft((draft) => ({ ...draft, brand }))} placeholder="e.g. Apple" />
              <Text style={styles.fieldLabel}>Category</Text><View style={styles.categoryGrid}>{categories.map((category) => <Pressable key={category.id} onPress={() => setDeviceDraft((draft) => ({ ...draft, category: category.id }))} style={[styles.categoryChoice, deviceDraft.category === category.id && styles.categoryChoiceSelected]}><Glyph size={17}>{category.glyph}</Glyph><Text style={[styles.categoryText, deviceDraft.category === category.id && styles.categoryTextSelected]}>{category.title}</Text></Pressable>)}</View>
              <Field label="Model" value={deviceDraft.model} onChangeText={(model) => setDeviceDraft((draft) => ({ ...draft, model }))} placeholder="Model or configuration" />
              <View style={styles.formTwoCol}><View style={styles.flexOne}><Field label="Purchase date" value={deviceDraft.purchaseDate} onChangeText={(purchaseDate) => setDeviceDraft((draft) => ({ ...draft, purchaseDate }))} placeholder="YYYY-MM-DD" maxLength={10} /></View><View style={styles.flexOne}><Field label="Warranty ends" value={deviceDraft.warrantyEnd} onChangeText={(warrantyEnd) => setDeviceDraft((draft) => ({ ...draft, warrantyEnd }))} placeholder="YYYY-MM-DD" maxLength={10} /></View></View>
              <Field label="Serial number" value={deviceDraft.serial} onChangeText={(serial) => setDeviceDraft((draft) => ({ ...draft, serial }))} placeholder="Optional" autoCapitalize="none" />
              <Field label="Purchase price (USD)" value={deviceDraft.price} onChangeText={(price) => setDeviceDraft((draft) => ({ ...draft, price }))} placeholder="Optional" keyboardType="decimal-pad" />
              <PrimaryButton title={busy ? "Saving…" : "Save device"} onPress={submitDevice} glyph="✓" />
            </ScrollView>
          </>}
          {modal === "documentForm" && <>
            <SheetHeader title="Add a document" subtitle="Attach a receipt, warranty or service record." onClose={closeModal} />
            <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
              <Field label="Document title *" value={documentDraft.title} onChangeText={(title) => setDocumentDraft((draft) => ({ ...draft, title }))} placeholder="e.g. Purchase receipt" />
              <Text style={styles.fieldLabel}>Choose a device *</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroller}>{vault.devices.map((device) => <Pressable key={device.id} onPress={() => setDocumentDraft((draft) => ({ ...draft, deviceId: device.id }))} style={[styles.choiceChip, documentDraft.deviceId === device.id && styles.choiceChipSelected]}><Text style={[styles.choiceChipText, documentDraft.deviceId === device.id && styles.choiceChipTextSelected]}>{device.name}</Text></Pressable>)}</ScrollView>
              <Text style={styles.fieldLabel}>Document type</Text><ChoiceChips values={documentKinds} value={documentDraft.kind} onChange={(kind) => setDocumentDraft((draft) => ({ ...draft, kind }))} labelFor={(kind) => kind} />
              <Field label="Document date" value={documentDraft.date} onChangeText={(date) => setDocumentDraft((draft) => ({ ...draft, date }))} placeholder="YYYY-MM-DD" maxLength={10} />
              <Pressable onPress={pickDocumentFile} style={styles.filePicker}><View style={styles.filePickerIcon}><Glyph size={19}>▤</Glyph></View><View style={styles.flexOne}><Text style={styles.filePickerTitle}>{pickedFile?.name || "Choose a PDF or image"}</Text><Text style={styles.filePickerCaption}>{pickedFile ? "Saved to this phone" : "Stored privately on this phone · up to 15 MB"}</Text></View><Glyph size={18} color={C.muted}>＋</Glyph></Pressable>
              <PrimaryButton title={busy ? "Saving…" : "Save document"} onPress={submitDocument} glyph="✓" />
            </ScrollView>
          </>}
          {modal === "repairForm" && <>
            <SheetHeader title="Log a repair" subtitle="Keep the service details with the device." onClose={closeModal} />
            <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
              <Field label="What was done? *" value={repairDraft.title} onChangeText={(title) => setRepairDraft((draft) => ({ ...draft, title }))} placeholder="e.g. Screen replacement" />
              <Text style={styles.fieldLabel}>Choose a device *</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroller}>{vault.devices.map((device) => <Pressable key={device.id} onPress={() => setRepairDraft((draft) => ({ ...draft, deviceId: device.id }))} style={[styles.choiceChip, repairDraft.deviceId === device.id && styles.choiceChipSelected]}><Text style={[styles.choiceChipText, repairDraft.deviceId === device.id && styles.choiceChipTextSelected]}>{device.name}</Text></Pressable>)}</ScrollView>
              <Field label="Service date" value={repairDraft.date} onChangeText={(date) => setRepairDraft((draft) => ({ ...draft, date }))} placeholder="YYYY-MM-DD" maxLength={10} />
              <Field label="Service center" value={repairDraft.serviceCenter} onChangeText={(serviceCenter) => setRepairDraft((draft) => ({ ...draft, serviceCenter }))} placeholder="Optional" />
              <Field label="Cost (USD)" value={repairDraft.cost} onChangeText={(cost) => setRepairDraft((draft) => ({ ...draft, cost }))} placeholder="0" keyboardType="decimal-pad" />
              <Field label="Notes" value={repairDraft.notes} onChangeText={(notes) => setRepairDraft((draft) => ({ ...draft, notes }))} placeholder="Parts, outcome or follow-up details" />
              <PrimaryButton title={busy ? "Saving…" : "Save repair"} onPress={submitRepair} glyph="✓" />
            </ScrollView>
          </>}
          {modal === "deviceDetails" && selectedDevice && <>
            <SheetHeader title={selectedDevice.name} subtitle={`${selectedDevice.brand} · ${categoryName(selectedDevice.category)}`} onClose={closeModal} />
            <ScrollView contentContainerStyle={styles.formContent}>
              <View style={styles.detailHero}>{<IconTile glyph={categoryGlyph(selectedDevice.category)} size={56} />}<View style={styles.flexOne}><Text style={styles.detailDeviceName}>{selectedDevice.name}</Text><Text style={styles.deviceMeta}>{selectedDevice.brand} · {categoryName(selectedDevice.category)}</Text></View><WarrantyPill device={selectedDevice} /></View>
              <View style={styles.detailGrid}><DetailCell label="Purchased" value={dateLabel(selectedDevice.purchaseDate)} /><DetailCell label="Warranty ends" value={dateLabel(selectedDevice.warrantyEnd)} /><DetailCell label="Serial number" value={selectedDevice.serial || "Not added"} /><DetailCell label="Purchase price" value={selectedDevice.price ? amount(selectedDevice.price) : "Not added"} /></View>
              <SectionHeading title={`Documents · ${vault.documents.filter((item) => item.deviceId === selectedDevice.id).length}`} />
              {vault.documents.filter((item) => item.deviceId === selectedDevice.id).map((document) => <View key={document.id} style={styles.detailListRow}><View style={styles.activityIcon}><Glyph size={16}>▤</Glyph></View><View style={styles.flexOne}><Text style={styles.activityTitle}>{document.title}</Text><Text style={styles.activityCaption}>{document.kind} · {document.fileName || "Sample record"}</Text></View></View>)}
              {vault.documents.filter((item) => item.deviceId === selectedDevice.id).length === 0 && <Text style={styles.emptyInline}>No documents linked to this device yet.</Text>}
              <SectionHeading title={`Repairs · ${vault.repairs.filter((item) => item.deviceId === selectedDevice.id).length}`} />
              {vault.repairs.filter((item) => item.deviceId === selectedDevice.id).map((repair) => <View key={repair.id} style={styles.detailListRow}><View style={styles.activityIcon}><Glyph size={16}>⌁</Glyph></View><View style={styles.flexOne}><Text style={styles.activityTitle}>{repair.title}</Text><Text style={styles.activityCaption}>{dateLabel(repair.date)} · {repair.cost ? amount(repair.cost) : "Covered"}</Text></View></View>)}
              {vault.repairs.filter((item) => item.deviceId === selectedDevice.id).length === 0 && <Text style={styles.emptyInline}>No repair records for this device.</Text>}
              <View style={styles.formTwoCol}><View style={styles.flexOne}><PrimaryButton title="Add document" glyph="▤" light onPress={() => openDocumentForm(selectedDevice.id)} /></View><View style={styles.flexOne}><PrimaryButton title="Log repair" glyph="＋" onPress={() => openRepairForm(selectedDevice.id)} /></View></View>
            </ScrollView>
          </>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </SafeAreaView>;
}

function StatCard({ label, value, caption, glyph }: { label: string; value: number; caption: string; glyph: string }) {
  return <View style={styles.statCard}><View style={styles.statTop}><Text style={styles.statLabel}>{label}</Text><View style={styles.statGlyph}><Glyph size={16}>{glyph}</Glyph></View></View><Text style={styles.statValue}>{String(value).padStart(2, "0")}</Text><Text style={styles.statCaption}>{caption}</Text></View>;
}

function PageHeading({ eyebrow, title, subtitle, onAdd, button = "Add device" }: { eyebrow: string; title: string; subtitle: string; onAdd: () => void; button?: string }) {
  return <><Text style={styles.eyebrow}>{eyebrow}</Text><Text style={styles.pageTitle}>{title}</Text><Text style={styles.pageSubtitle}>{subtitle}</Text><View style={styles.pageAction}><PrimaryButton title={button} onPress={onAdd} compact /></View></>;
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <View style={styles.searchBox}><Glyph size={17} color={C.muted}>⌕</Glyph><TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.faint} style={styles.searchInput} autoCapitalize="none" clearButtonMode="while-editing" /></View>;
}

function EmptyState({ title, copy }: { title: string; copy: string }) {
  return <View style={styles.emptyState}><View style={styles.emptyGlyph}><Glyph size={22}>▯</Glyph></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyCopy}>{copy}</Text></View>;
}

function DocumentRow({ document, device, onOpen, first }: { document: VaultDocument; device?: Device; onOpen: () => void; first?: boolean }) {
  return <View style={[styles.documentRow, first && styles.firstRow]}><View style={styles.docGlyph}><Glyph size={17}>▤</Glyph></View><View style={styles.documentCopy}><Text style={styles.deviceTitle} numberOfLines={1}>{document.title}</Text><Text style={styles.deviceMeta} numberOfLines={1}>{device?.name || "Unlinked device"} · {document.kind}</Text><Text style={styles.documentDate}>{dateLabel(document.date)}{document.fileName ? ` · ${document.fileName}` : " · Sample record"}</Text></View>{document.fileUri ? <Pressable onPress={onOpen} style={styles.openFileButton}><Glyph size={16}>↗</Glyph></Pressable> : <View style={styles.sampleTag}><Text style={styles.sampleTagText}>SAMPLE</Text></View>}</View>;
}

function RepairCard({ repair, device }: { repair: Repair; device?: Device }) {
  return <View style={styles.cardRepair}><View style={styles.activityIcon}><Glyph size={17}>⌁</Glyph></View><View style={styles.flexOne}><Text style={styles.repairTitle}>{repair.title}</Text><Text style={styles.deviceMeta}>{device?.name || "Unlinked device"} · {dateLabel(repair.date)}</Text><Text style={styles.repairNote}>{repair.notes || repair.serviceCenter || "Service record saved."}</Text></View><Text style={styles.repairCost}>{repair.cost ? amount(repair.cost) : "Covered"}</Text></View>;
}

function BottomTabs({ page, onSelect }: { page: Page; onSelect: (page: Page) => void }) {
  const items: { id: Page; label: string; glyph: string }[] = [
    { id: "home", label: "Home", glyph: "⌂" }, { id: "devices", label: "Devices", glyph: "▯" },
    { id: "documents", label: "Docs", glyph: "▤" }, { id: "repairs", label: "Repairs", glyph: "⌁" }
  ];
  return <View style={styles.bottomTabs}>{items.map((item) => <Pressable key={item.id} onPress={() => onSelect(item.id)} style={styles.tabButton} accessibilityRole="tab" accessibilityState={{ selected: page === item.id }}><View style={[styles.tabIconWrap, page === item.id && styles.tabIconActive]}><Glyph size={19} color={page === item.id ? C.white : C.muted}>{item.glyph}</Glyph></View><Text style={[styles.tabLabel, page === item.id && styles.tabLabelActive]}>{item.label}</Text></Pressable>)}</View>;
}

function SheetHeader({ title, subtitle, onClose }: { title: string; subtitle: string; onClose: () => void }) {
  return <View style={styles.sheetHeader}><View style={styles.flexOne}><Text style={styles.sheetTitle} numberOfLines={1}>{title}</Text><Text style={styles.sheetSubtitle}>{subtitle}</Text></View><Pressable onPress={onClose} style={styles.closeButton}><Glyph size={18}>×</Glyph></Pressable></View>;
}

function DetailCell({ label, value }: { label: string; value: string }) {
  return <View style={styles.detailCell}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue} numberOfLines={2}>{value}</Text></View>;
}

const styles = {
  app: { flex: 1, backgroundColor: C.canvas },
  centerScreen: { flex: 1, backgroundColor: C.canvas, alignItems: "center" as const, justifyContent: "center" as const, padding: 24, gap: 12 },
  loadingText: { color: C.muted, fontSize: 12, marginTop: 6 },
  topbar: { height: 68, paddingHorizontal: 20, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const, borderBottomWidth: 1, borderBottomColor: C.line },
  brandLockup: { flexDirection: "row" as const, alignItems: "center" as const, gap: 10 },
  logoMark: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.black, alignItems: "center" as const, justifyContent: "center" as const },
  logoText: { color: C.white, fontSize: 16, fontWeight: "800" as const, letterSpacing: -1 },
  brandName: { color: C.ink, fontSize: 15, fontWeight: "700" as const, letterSpacing: -0.4 },
  brandCaption: { color: C.faint, fontSize: 8, fontWeight: "700" as const, letterSpacing: 1, marginTop: 3 },
  topAdd: { width: 36, height: 36, borderRadius: 11, backgroundColor: C.black, alignItems: "center" as const, justifyContent: "center" as const },
  scroller: { flex: 1 },
  pageContent: { paddingHorizontal: 18, paddingTop: 24, paddingBottom: 25 },
  eyebrow: { color: C.muted, fontSize: 9, fontWeight: "700" as const, letterSpacing: 1.5, marginBottom: 10 },
  heroTitle: { color: C.ink, fontSize: 34, lineHeight: 38, fontWeight: "700" as const, letterSpacing: -1.7 },
  heroCopy: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 10, maxWidth: 280 },
  heroAction: { marginTop: 16, marginBottom: 20, alignSelf: "flex-start" as const },
  button: { minHeight: 43, borderRadius: 10, paddingHorizontal: 15, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "center" as const, gap: 8 },
  buttonDark: { backgroundColor: C.black }, buttonLight: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  buttonCompact: { minHeight: 38, borderRadius: 9, paddingHorizontal: 12 },
  buttonText: { fontSize: 11, fontWeight: "700" as const },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  statsGrid: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 9, marginBottom: 17 },
  statCard: { width: "48.5%" as `${number}%`, minHeight: 102, padding: 13, backgroundColor: C.white, borderRadius: 13, borderWidth: 1, borderColor: C.line },
  statTop: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const },
  statLabel: { color: C.muted, fontSize: 10, fontWeight: "500" as const },
  statGlyph: { width: 26, height: 26, borderRadius: 8, backgroundColor: C.canvas, alignItems: "center" as const, justifyContent: "center" as const },
  statValue: { color: C.ink, fontSize: 25, fontWeight: "700" as const, letterSpacing: -0.9, marginTop: 7 },
  statCaption: { color: C.faint, fontSize: 9, marginTop: 2 },
  warrantyBanner: { backgroundColor: C.black, borderRadius: 15, padding: 17, marginBottom: 22, overflow: "hidden" as const },
  bannerTop: { flexDirection: "row" as const, justifyContent: "space-between" as const, alignItems: "center" as const },
  bannerEyebrow: { color: C.darkMuted, fontSize: 9, fontWeight: "700" as const, letterSpacing: 1.2 },
  bannerTitle: { color: C.white, fontSize: 20, fontWeight: "700" as const, letterSpacing: -0.6, marginTop: 11 },
  bannerCopy: { color: C.darkMuted, fontSize: 10, lineHeight: 15, marginTop: 4, marginBottom: 9 },
  expiringItem: { flexDirection: "row" as const, alignItems: "center" as const, gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: "#30302E" },
  expiringDay: { width: 38, height: 41, borderRadius: 9, borderWidth: 1, borderColor: "#4A4A47", alignItems: "center" as const, justifyContent: "center" as const },
  expiringDayNumber: { color: C.white, fontSize: 14, lineHeight: 17, fontWeight: "700" as const },
  expiringDayMonth: { color: C.darkMuted, fontSize: 7, fontWeight: "700" as const },
  expiringName: { color: C.white, fontSize: 10, fontWeight: "600" as const },
  expiringMeta: { color: C.darkMuted, fontSize: 9, marginTop: 4 },
  sectionHeading: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const, marginBottom: 10, marginTop: 5 },
  sectionTitle: { color: C.ink, fontSize: 13, fontWeight: "700" as const, letterSpacing: -0.2 },
  linkText: { color: C.muted, fontSize: 10, fontWeight: "600" as const },
  card: { backgroundColor: C.white, borderRadius: 13, borderWidth: 1, borderColor: C.line, paddingHorizontal: 13, paddingVertical: 2, marginBottom: 19 },
  deviceRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 9, paddingVertical: 11, borderTopWidth: 1, borderTopColor: C.line },
  deviceRowCompact: { paddingVertical: 9 },
  rowPressed: { opacity: 0.73 },
  deviceRowCopy: { flex: 1, minWidth: 0 },
  deviceTitle: { color: C.ink, fontSize: 10, fontWeight: "700" as const },
  deviceMeta: { color: C.muted, fontSize: 9, marginTop: 4 },
  deviceWarranty: { width: 76 },
  deviceDate: { color: C.ink, fontSize: 9, fontWeight: "600" as const, marginTop: 4 },
  iconTile: { borderRadius: 11, borderWidth: 1, alignItems: "center" as const, justifyContent: "center" as const },
  statusPill: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 7, paddingVertical: 5, borderRadius: 20, flexDirection: "row" as const, alignItems: "center" as const, gap: 5 },
  statusExpiring: { backgroundColor: C.warningBg, borderColor: "#D9D9D4" }, statusExpired: { backgroundColor: C.soft },
  statusDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.black }, statusDotActive: { backgroundColor: "#92928D" }, dotActive: { backgroundColor: "#92928D" }, dotUnknown: { backgroundColor: "#BABAB5" },
  statusText: { color: C.ink, fontSize: 8, fontWeight: "700" as const },
  activityRow: { minHeight: 52, borderTopWidth: 1, borderTopColor: C.line, flexDirection: "row" as const, alignItems: "center" as const, gap: 9, paddingVertical: 8 },
  firstRow: { borderTopWidth: 0 },
  activityIcon: { width: 31, height: 31, borderRadius: 9, backgroundColor: C.canvas, alignItems: "center" as const, justifyContent: "center" as const },
  activityTitle: { color: C.ink, fontSize: 10, fontWeight: "700" as const },
  activityCaption: { color: C.muted, fontSize: 9, marginTop: 3 },
  activityDate: { color: C.faint, fontSize: 8 },
  flexOne: { flex: 1, minWidth: 0 },
  bottomTabs: { height: 62, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white, flexDirection: "row" as const, justifyContent: "space-around" as const, alignItems: "center" as const, paddingHorizontal: 8 },
  tabButton: { minWidth: 62, alignItems: "center" as const, justifyContent: "center" as const, gap: 2 },
  tabIconWrap: { width: 27, height: 25, borderRadius: 8, alignItems: "center" as const, justifyContent: "center" as const },
  tabIconActive: { backgroundColor: C.black },
  tabLabel: { color: C.muted, fontSize: 8, fontWeight: "500" as const },
  tabLabelActive: { color: C.ink, fontWeight: "700" as const },
  pageTitle: { color: C.ink, fontSize: 27, fontWeight: "700" as const, letterSpacing: -1 },
  pageSubtitle: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 5, maxWidth: 290 },
  pageAction: { alignSelf: "flex-start" as const, marginTop: 12, marginBottom: 13 },
  searchBox: { height: 40, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 11, flexDirection: "row" as const, alignItems: "center" as const, gap: 7, marginTop: 10, marginBottom: 10 },
  searchInput: { flex: 1, color: C.ink, fontSize: 11, paddingVertical: 0 },
  chipScroller: { flexDirection: "row" as const, gap: 7, paddingBottom: 12 },
  choiceChip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  choiceChipSelected: { backgroundColor: C.black, borderColor: C.black },
  choiceChipText: { color: C.muted, fontSize: 9, fontWeight: "600" as const },
  choiceChipTextSelected: { color: C.white },
  localNote: { flexDirection: "row" as const, alignItems: "center" as const, gap: 7, marginTop: -6, marginBottom: 18 },
  localNoteText: { color: C.muted, fontSize: 9 },
  pageActionDummy: {},
  documentRow: { minHeight: 70, borderTopWidth: 1, borderTopColor: C.line, paddingVertical: 10, flexDirection: "row" as const, alignItems: "center" as const, gap: 10 },
  docGlyph: { width: 37, height: 40, borderRadius: 9, backgroundColor: C.canvas, borderWidth: 1, borderColor: C.line, alignItems: "center" as const, justifyContent: "center" as const },
  documentCopy: { flex: 1, minWidth: 0 },
  documentDate: { color: C.faint, fontSize: 8, marginTop: 4 },
  openFileButton: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: C.line, alignItems: "center" as const, justifyContent: "center" as const },
  sampleTag: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 5, backgroundColor: C.canvas },
  sampleTagText: { color: C.faint, fontSize: 7, fontWeight: "700" as const, letterSpacing: 0.4 },
  emptyState: { paddingVertical: 27, paddingHorizontal: 17, alignItems: "center" as const },
  emptyGlyph: { width: 43, height: 43, borderRadius: 13, backgroundColor: C.canvas, borderWidth: 1, borderColor: C.line, alignItems: "center" as const, justifyContent: "center" as const, marginBottom: 10 },
  emptyTitle: { color: C.ink, fontSize: 12, fontWeight: "700" as const },
  emptyCopy: { color: C.muted, fontSize: 10, textAlign: "center" as const, lineHeight: 15, maxWidth: 230, marginTop: 5 },
  repairSummary: { backgroundColor: C.black, borderRadius: 14, padding: 17, marginTop: 16, marginBottom: 17 },
  repairTotal: { color: C.white, fontSize: 28, fontWeight: "700" as const, letterSpacing: -1, marginTop: 8 },
  repairCount: { color: C.darkMuted, fontSize: 9, marginTop: 4 },
  repairList: { gap: 9 },
  cardRepair: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 13, padding: 13, flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 9 },
  repairTitle: { color: C.ink, fontSize: 10, fontWeight: "700" as const },
  repairNote: { color: C.muted, fontSize: 9, lineHeight: 14, marginTop: 5 },
  repairCost: { color: C.ink, fontSize: 10, fontWeight: "700" as const },
  modalShade: { flex: 1, backgroundColor: "rgba(0,0,0,0.42)", justifyContent: "flex-end" as const },
  modalDismissArea: { flex: 1 },
  sheet: { maxHeight: "91%" as `${number}%`, backgroundColor: C.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: Platform.OS === "ios" ? 26 : 13 },
  sheetHandle: { alignSelf: "center" as const, width: 37, height: 4, borderRadius: 3, backgroundColor: "#D8D8D3", marginTop: 8, marginBottom: 2 },
  sheetHeader: { flexDirection: "row" as const, alignItems: "center" as const, gap: 10, paddingHorizontal: 20, paddingTop: 13, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: C.line },
  sheetTitle: { color: C.ink, fontSize: 16, fontWeight: "700" as const, letterSpacing: -0.3 },
  sheetSubtitle: { color: C.muted, fontSize: 9, marginTop: 4 },
  closeButton: { width: 31, height: 31, backgroundColor: C.canvas, borderRadius: 9, alignItems: "center" as const, justifyContent: "center" as const },
  formContent: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 24, gap: 13 },
  fieldWrap: { gap: 6 },
  fieldLabel: { color: "#4E4E4A", fontSize: 9, fontWeight: "700" as const, marginBottom: 6 },
  fieldInput: { height: 41, borderWidth: 1, borderColor: C.line, borderRadius: 9, paddingHorizontal: 11, backgroundColor: C.white, color: C.ink, fontSize: 11 },
  formTwoCol: { flexDirection: "row" as const, gap: 9 },
  categoryGrid: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 7, marginTop: -6 },
  categoryChoice: { minWidth: "30%" as `${number}%`, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 9, borderWidth: 1, borderColor: C.line, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "center" as const, gap: 5 },
  categoryChoiceSelected: { borderColor: C.black, backgroundColor: C.canvas },
  categoryText: { color: C.muted, fontSize: 8, fontWeight: "600" as const },
  categoryTextSelected: { color: C.ink, fontWeight: "700" as const },
  filePicker: { minHeight: 58, padding: 10, borderRadius: 10, borderWidth: 1, borderStyle: "dashed" as const, borderColor: "#CFCFC9", flexDirection: "row" as const, alignItems: "center" as const, gap: 9 },
  filePickerIcon: { width: 33, height: 33, backgroundColor: C.canvas, borderRadius: 9, alignItems: "center" as const, justifyContent: "center" as const },
  filePickerTitle: { color: C.ink, fontSize: 9, fontWeight: "700" as const },
  filePickerCaption: { color: C.muted, fontSize: 8, marginTop: 3 },
  detailHero: { flexDirection: "row" as const, alignItems: "center" as const, gap: 10, marginBottom: 2 },
  detailDeviceName: { color: C.ink, fontSize: 12, fontWeight: "700" as const },
  detailGrid: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8, marginBottom: 5 },
  detailCell: { width: "48%" as `${number}%`, minHeight: 58, padding: 10, borderWidth: 1, borderColor: C.line, borderRadius: 10 },
  detailLabel: { color: C.muted, fontSize: 8, marginBottom: 6 },
  detailValue: { color: C.ink, fontSize: 9, fontWeight: "600" as const },
  detailListRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8, paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.line },
  emptyInline: { color: C.muted, fontSize: 9, marginBottom: 5 },
};

export default App;
