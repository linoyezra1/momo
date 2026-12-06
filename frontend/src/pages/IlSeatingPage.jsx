import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronDown, CircleHelp, Send } from "lucide-react";
import api from "../api";
import IlSeatingGuestPanel from "../il/seating/IlSeatingGuestPanel.jsx";
import IlSeatingSimpleGrid from "../il/seating/IlSeatingSimpleGrid.jsx";
import IlSeatingCanvas from "../il/seating/IlSeatingCanvas.jsx";
import IlSeatingTableDetail from "../il/seating/IlSeatingTableDetail.jsx";
import IlSeatingTableEditModal from "../il/seating/IlSeatingTableEditModal.jsx";
import { TABLE_SHAPES, VENUE_ELEMENT_TYPES, getVenueElementDefaults } from "../il/seating/seatingConstants.js";
import { buildSeatingExportRows, formatTableDisplayLabel, makeSeatingId } from "../il/seating/ilSeatingUtils.js";
import {
  listHallPresets,
  resolveHallPresetById,
  resolveHallPresetByVenueName
} from "../il/seating/hallPresets/index.js";
import { useSeatingDragAutoScroll } from "../il/seating/useSeatingDragAutoScroll.js";
import { useSeatingTouchDrag } from "../il/seating/useSeatingTouchDrag.js";
import { useEventWorkspace } from "../utils/useEventWorkspace.js";
import { getImpersonationSession } from "../utils/impersonation.js";
import TableDispatchFeatureLockedNotice from "../components/TableDispatchFeatureLockedNotice.jsx";
import CouponCodeField from "../components/CouponCodeField.jsx";
import "../us/client-portal.css";
import "../il/il-portal.css";
import "../il/seating/il-seating.css";
import "../il/manager-event.css";

const initialFilters = { query: "" };

function defaultDispatchDateTimeLocal() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Parse datetime-local value as local wall-clock (avoid UTC mis-parse). */
function parseDateTimeLocalValue(value) {
  const match = String(value || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const date = new Date(year, month, day, hour, minute, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toLocalDateTimeValue(iso) {
  if (!iso) return defaultDispatchDateTimeLocal();
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return defaultDispatchDateTimeLocal();
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function IlSeatingPage() {
  const { userId } = useParams();
  const { isManagerEvent, backPath, backLabel, basePath } = useEventWorkspace();
  const canvasRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tables, setTables] = useState([]);
  const [venueElements, setVenueElements] = useState([]);
  const [backgroundImageUrl, setBackgroundImageUrl] = useState("");
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [canvasHeight, setCanvasHeight] = useState(0);
  const [hallPresetId, setHallPresetId] = useState("");
  const [guests, setGuests] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [filters, setFilters] = useState(initialFilters);
  const [activeTableId, setActiveTableId] = useState("");
  const [dragOverTableId, setDragOverTableId] = useState("");
  const [editingTableId, setEditingTableId] = useState("");
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [dispatchSaving, setDispatchSaving] = useState(false);
  const [dispatchError, setDispatchError] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [scheduledAt, setScheduledAt] = useState(defaultDispatchDateTimeLocal);
  const [canSendTableWhatsApp, setCanSendTableWhatsApp] = useState(false);
  const [tableDispatch, setTableDispatch] = useState(null);
  const [eventInfo, setEventInfo] = useState(null);
  const [viewMode, setViewMode] = useState("simple");
  const { startDragAutoScroll } = useSeatingDragAutoScroll();
  const assignGuestsRef = useRef(null);

  const resolveTouchGuestIds = useCallback((guestId) => [guestId], []);

  const { touchDrag, onGuestPointerDown } = useSeatingTouchDrag({
    resolveGuestIds: resolveTouchGuestIds,
    onDropGuestsOnTable: (tableId, guestIds) => assignGuestsRef.current?.(guestIds, tableId)
  });

  const tableLabelById = useMemo(
    () =>
      new Map(
        tables.map((table) => [
          table.tableId,
          formatTableDisplayLabel(table)
        ])
      ),
    [tables]
  );

  const guestsWithLabels = useMemo(
    () =>
      guests.map((guest) => ({
        ...guest,
        tableLabel: guest.seatingTableId ? tableLabelById.get(guest.seatingTableId) || "?" : ""
      })),
    [guests, tableLabelById]
  );

  const eligibleGuests = useMemo(
    () => guestsWithLabels.filter((guest) => guest.isEligible || guest.isDeclinedWhileSeated),
    [guestsWithLabels]
  );

  const editingTable = useMemo(
    () => tables.find((table) => table.tableId === editingTableId) || null,
    [tables, editingTableId]
  );

  const kpi = useMemo(() => {
    const invited = Number(analytics?.totalInvitedSeats ?? guestsWithLabels.filter((g) => g.isEligible).length);
    const seated = Number(analytics?.seatedSeats ?? guestsWithLabels.filter((g) => g.isSeated && g.isEligible).length);
    return {
      forSeating: invited,
      seated,
      waiting: Math.max(0, invited - seated),
      activeTables: Number(analytics?.tableCount ?? tables.length)
    };
  }, [analytics, guestsWithLabels, tables.length]);

  const isAdminImpersonating = useMemo(() => {
    const session = getImpersonationSession();
    return Boolean(session && String(session.userId) === String(userId));
  }, [userId]);

  const hallPresetOptions = useMemo(() => listHallPresets(), []);

  const matchedHallPreset = useMemo(
    () => resolveHallPresetByVenueName(eventInfo?.venueName),
    [eventInfo?.venueName]
  );
  const activeHallPreset = useMemo(
    () => resolveHallPresetById(hallPresetId) || matchedHallPreset,
    [hallPresetId, matchedHallPreset]
  );
  const isHallSimulation = Boolean(String(backgroundImageUrl || "").trim());
  const hallSketchFileRef = useRef(null);
  const [hallSketchUploading, setHallSketchUploading] = useState(false);

  const loadSeating = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get(`/client/${userId}/seating`);
      const event = response.data.event || null;
      const venuePreset = resolveHallPresetByVenueName(event?.venueName);
      const loadedPresetId = response.data.layout?.hallPresetId || response.data.hallPresetId || "";
      const loadedBackground =
        response.data.layout?.backgroundImageUrl || response.data.backgroundImageUrl || "";
      const savedPreset = resolveHallPresetById(loadedPresetId);
      const hasSavedHallSketch = Boolean(loadedBackground && loadedPresetId);
      const needsPresetMigration =
        Boolean(savedPreset) && loadedPresetId && savedPreset.id !== loadedPresetId;

      setGuests(response.data.guests || []);
      setAnalytics(response.data.analytics || null);
      setWarnings((response.data.warnings || []).filter((item) => item.type === "overfill"));
      setCanSendTableWhatsApp(Boolean(response.data.features?.canSendTableWhatsApp));
      setTableDispatch(response.data.tableDispatch || null);
      setEventInfo(event);

      // Migrate legacy hall preset ids (e.g. gaia-v2 → gaia-v3) without clearing seating.
      if (needsPresetMigration) {
        setViewMode("canvas");
        const layout = savedPreset.buildLayout();
        const oldTables = response.data.layout?.tables || response.data.tables || [];
        const oldById = new Map(oldTables.map((table) => [table.tableId, table]));
        const newByLabel = new Map(
          (layout.tables || []).map((table) => [String(table.label || "").trim(), table])
        );
        const remaps = (response.data.guests || [])
          .filter((guest) => guest.seatingTableId)
          .map((guest) => {
            const oldTable = oldById.get(guest.seatingTableId);
            const label = String(oldTable?.label || "").trim();
            const nextTable = label ? newByLabel.get(label) : null;
            if (!nextTable || nextTable.tableId === guest.seatingTableId) return null;
            return { guestId: guest._id, tableId: nextTable.tableId };
          })
          .filter(Boolean);

        setTables(layout.tables);
        setVenueElements(layout.venueElements);
        setBackgroundImageUrl(layout.backgroundImageUrl);
        setCanvasWidth(layout.canvasWidth);
        setCanvasHeight(layout.canvasHeight);
        setHallPresetId(layout.hallPresetId);
        await api.put(`/client/${userId}/seating/layout`, layout);
        if (remaps.length) {
          const remapped = await api.patch(`/client/${userId}/seating/assign`, {
            assignments: remaps
          });
          setGuests(remapped.data.guests || response.data.guests || []);
          setAnalytics(remapped.data.analytics || response.data.analytics || null);
          setWarnings(
            (remapped.data.warnings || response.data.warnings || []).filter(
              (item) => item.type === "overfill"
            )
          );
        }
      } else if (hasSavedHallSketch || (savedPreset && loadedBackground)) {
        // Prefer saved hall layout (preset or custom uploaded sketch) over venue auto-match.
        setViewMode("canvas");
        setTables(response.data.layout?.tables || response.data.tables || []);
        setVenueElements(response.data.layout?.venueElements || response.data.venueElements || []);
        setBackgroundImageUrl(loadedBackground);
        setCanvasWidth(Number(response.data.layout?.canvasWidth || response.data.canvasWidth || 0));
        setCanvasHeight(Number(response.data.layout?.canvasHeight || response.data.canvasHeight || 0));
        setHallPresetId(loadedPresetId);
      } else if (venuePreset) {
        setViewMode("canvas");
        const layout = venuePreset.buildLayout();
        setTables(layout.tables);
        setVenueElements(layout.venueElements);
        setBackgroundImageUrl(layout.backgroundImageUrl);
        setCanvasWidth(layout.canvasWidth);
        setCanvasHeight(layout.canvasHeight);
        setHallPresetId(layout.hallPresetId);
        await api.put(`/client/${userId}/seating/layout`, layout);
      } else {
        setTables(response.data.layout?.tables || response.data.tables || []);
        setVenueElements(response.data.layout?.venueElements || response.data.venueElements || []);
        setBackgroundImageUrl("");
        setCanvasWidth(0);
        setCanvasHeight(0);
        setHallPresetId("");
      }
    } catch (loadError) {
      setError(loadError.response?.data?.message || "טעינת מערכת ההושבה נכשלה");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadSeating();
  }, [loadSeating]);

  useEffect(() => {
    if (!isHallSimulation) return;
    if (viewMode !== "canvas") setViewMode("canvas");
  }, [isHallSimulation, viewMode]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const clearDragOver = () => setDragOverTableId("");
    window.addEventListener("dragend", clearDragOver);
    window.addEventListener("drop", clearDragOver);
    return () => {
      window.removeEventListener("dragend", clearDragOver);
      window.removeEventListener("drop", clearDragOver);
    };
  }, []);

  const saveLayout = useCallback(
    async (patch) => {
      const nextTables = patch.tables ?? tables;
      const nextVenueElements = patch.venueElements ?? venueElements;
      const nextHallPresetId =
        patch.hallPresetId !== undefined
          ? String(patch.hallPresetId || "")
          : isHallSimulation
            ? hallPresetId
            : "";
      const hallActive = Boolean(nextHallPresetId);
      const nextBackgroundImageUrl =
        patch.backgroundImageUrl !== undefined
          ? String(patch.backgroundImageUrl || "")
          : hallActive
            ? backgroundImageUrl
            : "";
      const nextCanvasWidth =
        patch.canvasWidth !== undefined
          ? Number(patch.canvasWidth) || 0
          : hallActive
            ? canvasWidth
            : 0;
      const nextCanvasHeight =
        patch.canvasHeight !== undefined
          ? Number(patch.canvasHeight) || 0
          : hallActive
            ? canvasHeight
            : 0;
      setTables(nextTables);
      setVenueElements(nextVenueElements);
      setBackgroundImageUrl(nextBackgroundImageUrl);
      setCanvasWidth(nextCanvasWidth);
      setCanvasHeight(nextCanvasHeight);
      setHallPresetId(nextHallPresetId);
      setSaving(true);
      try {
        const response = await api.put(`/client/${userId}/seating/layout`, {
          tables: nextTables,
          venueElements: nextVenueElements,
          backgroundImageUrl: nextBackgroundImageUrl,
          canvasWidth: nextCanvasWidth,
          canvasHeight: nextCanvasHeight,
          hallPresetId: nextHallPresetId
        });
        setWarnings((response.data.warnings || []).filter((item) => item.type === "overfill"));
      } catch (saveError) {
        setToast(saveError.response?.data?.message || "שמירת פריסה נכשלה");
        throw saveError;
      } finally {
        setSaving(false);
      }
    },
    [
      backgroundImageUrl,
      canvasHeight,
      canvasWidth,
      hallPresetId,
      isHallSimulation,
      tables,
      userId,
      venueElements
    ]
  );

  async function repairSeatingAssignmentsAsAdmin() {
    if (!isAdminImpersonating) return;
    const ok = window.confirm(
      "לנסות לשחזר שיבוצים שנותקו מהשולחנות אחרי החלפת סקיצה? השיבוצים במסד הנתונים לא יימחקו — רק יחוברו מחדש לפי מספר שולחן."
    );
    if (!ok) return;
    setSaving(true);
    try {
      const response = await api.post(`/client/${userId}/seating/repair-assignments`);
      setGuests(response.data.guests || guests);
      setWarnings((response.data.warnings || []).filter((item) => item.type === "overfill"));
      if (response.data.analytics) setAnalytics(response.data.analytics);
      const repaired = Number(response.data.repaired || 0);
      const unresolved = Array.isArray(response.data.unresolved) ? response.data.unresolved.length : 0;
      const seatedTotal = Number(response.data.seatedTotal || 0);
      if (!seatedTotal) {
        setToast("במסד אין שיבוצי שולחן שמורים — אין מה לשחזר אוטומטית");
      } else if (repaired) {
        setToast(
          unresolved
            ? `שוחזרו ${repaired} שיבוצים · ${unresolved} לא תאמו למספר שולחן בסקיצה`
            : `שוחזרו ${repaired} שיבוצים בהצלחה`
        );
      } else {
        setToast(response.data.message || "לא נמצאו שיבוצים יתומים");
      }
    } catch (repairError) {
      setToast(repairError.response?.data?.message || "שחזור השיבוצים נכשל");
    } finally {
      setSaving(false);
    }
  }

  async function uploadHallSketchAsAdmin(file) {
    if (!isAdminImpersonating || !file) return;
    setHallSketchUploading(true);
    setSaving(true);
    try {
      const body = new FormData();
      body.append("sketch", file);
      const response = await api.post(`/client/${userId}/seating/hall-sketch`, body);
      const layout = response.data?.layout || response.data || {};
      setViewMode("canvas");
      setTables(layout.tables || tables);
      setVenueElements(layout.venueElements || venueElements);
      setBackgroundImageUrl(layout.backgroundImageUrl || "");
      setCanvasWidth(Number(layout.canvasWidth) || 0);
      setCanvasHeight(Number(layout.canvasHeight) || 0);
      setHallPresetId(layout.hallPresetId || hallPresetId || "custom");
      setWarnings((response.data.warnings || []).filter((item) => item.type === "overfill"));
      if (response.data.analytics) setAnalytics(response.data.analytics);
      setToast("סקיצת האולם עודכנה · השיבוצים נשמרו");
    } catch (uploadError) {
      setToast(uploadError.response?.data?.message || "העלאת סקיצת האולם נכשלה");
    } finally {
      setHallSketchUploading(false);
      setSaving(false);
      if (hallSketchFileRef.current) hallSketchFileRef.current.value = "";
    }
  }

  async function applyHallPresetAsAdmin(presetId) {
    if (!isAdminImpersonating) return;
    const nextId = String(presetId || "").trim();

    if (!nextId) {
      const ok = window.confirm(
        "להסיר את סקיצת האולם ולחזור לפריסה חופשית? השיבוצים לשולחנות יישמרו."
      );
      if (!ok) return;
      try {
        // Keep current tables/IDs so existing seatingTableId links stay valid.
        await saveLayout({
          tables,
          venueElements,
          backgroundImageUrl: "",
          canvasWidth: 0,
          canvasHeight: 0,
          hallPresetId: ""
        });
        setToast("סקיצת האולם הוסרה · השיבוצים נשמרו");
      } catch {
        /* toast already set */
      }
      return;
    }

    const preset = resolveHallPresetById(nextId);
    if (!preset) {
      setToast("סקיצת האולם לא נמצאה");
      return;
    }
    if (nextId === hallPresetId && backgroundImageUrl) {
      setToast(`סקיצת ${preset.name} כבר פעילה`);
      return;
    }

    const ok = window.confirm(
      `להחליף לסקיצת אולם "${preset.name}"? השיבוצים יישמרו לפי מספרי השולחנות (אפשר להזיז אחר כך).`
    );
    if (!ok) return;

    try {
      setSaving(true);
      const layout = preset.buildLayout();
      const oldById = new Map(tables.map((table) => [table.tableId, table]));
      const newByLabel = new Map(
        (layout.tables || []).map((table) => [String(table.label || "").trim(), table])
      );

      // Remap seated guests to the new sketch by matching table numbers/labels.
      const remaps = guests
        .filter((guest) => guest.seatingTableId)
        .map((guest) => {
          const oldTable = oldById.get(guest.seatingTableId);
          const label = String(oldTable?.label || "").trim();
          const nextTable = label ? newByLabel.get(label) : null;
          if (!nextTable || nextTable.tableId === guest.seatingTableId) return null;
          return { guestId: guest._id, tableId: nextTable.tableId };
        })
        .filter(Boolean);

      setViewMode("canvas");
      setActiveTableId("");
      await saveLayout(layout);

      if (remaps.length) {
        const response = await api.patch(`/client/${userId}/seating/assign`, {
          assignments: remaps
        });
        setGuests(response.data.guests || []);
        setWarnings((response.data.warnings || []).filter((item) => item.type === "overfill"));
        setAnalytics(response.data.analytics || null);
      }

      setToast(`הוחלפה סקיצת אולם: ${preset.name} · השיבוצים נשמרו`);
    } catch (applyError) {
      setToast(applyError.response?.data?.message || "החלפת סקיצת האולם נכשלה");
    } finally {
      setSaving(false);
    }
  }

  async function assignGuests(guestIds, tableId) {
    if (!guestIds.length || !tableId) return;
    const table = tables.find((item) => item.tableId === tableId);
    const tableLabel = table ? formatTableDisplayLabel(table) : "?";
    const assignedGuests = guestsWithLabels.filter((guest) => guestIds.includes(guest._id));
    try {
      const response = await api.patch(`/client/${userId}/seating/assign`, {
        assignments: guestIds.map((guestId) => ({ guestId, tableId }))
      });
      setGuests(response.data.guests || []);
      setWarnings((response.data.warnings || []).filter((item) => item.type === "overfill"));
      setAnalytics(response.data.analytics || null);
      setActiveTableId(tableId);
      setDragOverTableId("");
      if (assignedGuests.length === 1) {
        setToast(`האורח ${assignedGuests[0].fullName} שובץ לשולחן ${tableLabel}`);
      } else if (assignedGuests.length > 1) {
        const names = assignedGuests.map((guest) => guest.fullName).filter(Boolean);
        const shown = names.slice(0, 2).join(" ו");
        const more = names.length > 2 ? ` ועוד ${names.length - 2}` : "";
        setToast(`האורחים ${shown}${more} שובצו לשולחן ${tableLabel}`);
      } else {
        setToast(`שובץ לשולחן ${tableLabel}`);
      }
    } catch (assignError) {
      setToast(assignError.response?.data?.message || "שיבוץ נכשל");
    }
  }
  assignGuestsRef.current = assignGuests;

  const focusedTable = useMemo(
    () => tables.find((table) => table.tableId === activeTableId) || null,
    [activeTableId, tables]
  );

  async function unassignGuestIds(guestIds) {
    if (!guestIds.length) return;
    const removedGuests = guestsWithLabels.filter((guest) => guestIds.includes(guest._id));
    const tableLabel =
      removedGuests.find((guest) => guest.tableLabel)?.tableLabel ||
      (focusedTable ? formatTableDisplayLabel(focusedTable) : "");
    try {
      const response = await api.patch(`/client/${userId}/seating/assign`, {
        unassignGuestIds: guestIds
      });
      setGuests(response.data.guests || []);
      setWarnings((response.data.warnings || []).filter((item) => item.type === "overfill"));
      setAnalytics(response.data.analytics || null);
      if (removedGuests.length === 1) {
        const guestName = removedGuests[0].fullName || "האורח";
        setToast(
          tableLabel
            ? `האורח ${guestName} הוסר משולחן ${tableLabel}`
            : `האורח ${guestName} הוסר מהשולחן`
        );
      } else if (removedGuests.length > 1) {
        const names = removedGuests.map((guest) => guest.fullName).filter(Boolean);
        const shown = names.slice(0, 2).join(" ו");
        const more = names.length > 2 ? ` ועוד ${names.length - 2}` : "";
        setToast(
          tableLabel
            ? `האורחים ${shown}${more} הוסרו משולחן ${tableLabel}`
            : `האורחים ${shown}${more} הוסרו מהשולחן`
        );
      } else {
        setToast(tableLabel ? `האורח הוסר משולחן ${tableLabel}` : "האורח הוסר מהשולחן");
      }
    } catch (unassignError) {
      setToast(unassignError.response?.data?.message || "הסרת שיבוץ נכשלה");
    }
  }

  function addTable(shape = "round") {
    const label = String(tables.length + 1);
    const newTable = {
      tableId: makeSeatingId("tbl"),
      label,
      name: "",
      shape,
      capacity: 10,
      x: 60 + tables.length * 24,
      y: 120 + tables.length * 16,
      width: 120,
      height: 120
    };
    saveLayout({ tables: [...tables, newTable] });
  }

  function addVenueElement(type) {
    const defaults = getVenueElementDefaults(type);
    const offset = venueElements.length * 18;
    const newElement = {
      elementId: makeSeatingId("venue"),
      type,
      label: defaults.label,
      x: 80 + offset,
      y: 60 + offset,
      width: defaults.width,
      height: defaults.height,
      rotation: 0
    };
    saveLayout({ venueElements: [...venueElements, newElement] });
  }

  function onDragStart(event, guestId) {
    event.dataTransfer.setData("application/json", JSON.stringify({ guestIds: [guestId] }));
    event.dataTransfer.effectAllowed = "move";
    startDragAutoScroll(event);
  }

  async function exportSeatingExcel() {
    setActionsOpen(false);
    const { perTable, alphabetical } = buildSeatingExportRows(
      guestsWithLabels.filter((guest) => guest.isEligible || guest.isSeated),
      tables
    );
    const XLSX = await import("xlsx");
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(perTable), "לפי שולחן");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(alphabetical), "אלפביתי");
    XLSX.writeFile(workbook, "seating-export.xlsx");
  }

  function saveEditedTable({ label, name, capacity }) {
    if (!editingTable) return;
    saveLayout({
      tables: tables.map((item) =>
        item.tableId === editingTable.tableId ? { ...item, label, name, capacity } : item
      )
    });
    setEditingTableId("");
    setToast("פרטי השולחן עודכנו");
  }

  function deleteEditedTable() {
    if (!editingTable) return;
    const hasGuests = guestsWithLabels.some((guest) => guest.seatingTableId === editingTable.tableId);
    if (hasGuests) {
      setToast("לא ניתן למחוק שולחן שיש בו מוזמנים");
      return;
    }
    saveLayout({
      tables: tables.filter((item) => item.tableId !== editingTable.tableId)
    });
    setActiveTableId((prev) => (prev === editingTable.tableId ? "" : prev));
    setEditingTableId("");
    setToast("השולחן נמחק");
  }

  function openDispatchModal({ preserveSchedule = false } = {}) {
    setDispatchError("");
    setCouponCode("");
    if (preserveSchedule && tableDispatch?.status === "scheduled") {
      setScheduledAt(toLocalDateTimeValue(tableDispatch.scheduledAt));
    } else {
      setScheduledAt(defaultDispatchDateTimeLocal());
    }
    setDispatchOpen(true);
    setActionsOpen(false);
  }

  async function submitTableDispatch(event) {
    event.preventDefault();
    setDispatchSaving(true);
    setDispatchError("");
    try {
      if (!canSendTableWhatsApp) {
        setDispatchError("");
        setDispatchSaving(false);
        return;
      }
      if (!couponCode.trim()) {
        setDispatchError("יש להזין קוד קופון לרכישה זו");
        setDispatchSaving(false);
        return;
      }
      const scheduledDate = parseDateTimeLocalValue(scheduledAt);
      if (!scheduledDate) {
        setDispatchError("שעת השליחה אינה תקינה");
        setDispatchSaving(false);
        return;
      }
      const sendNow = scheduledDate.getTime() <= Date.now();
      const { data } = await api.post(`/client/${userId}/seating/send-table-messages`, {
        paymentCode: couponCode.trim(),
        couponCode: couponCode.trim(),
        scheduledAt: sendNow ? undefined : scheduledDate.toISOString(),
        sendNow
      });
      setTableDispatch(data.tableDispatch || null);
      setDispatchOpen(false);
      setToast(data.message || (data.scheduled ? "השליחה תוזמנה" : "השליחה בוצעה"));
    } catch (dispatchErr) {
      setDispatchError(dispatchErr.response?.data?.message || "שליחת מספרי שולחן נכשלה");
    } finally {
      setDispatchSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="il-seat-page il-seat-page--state il-seat-page--white" dir="rtl" lang="he">
        <p>טוען מערכת הושבה…</p>
      </div>
    );
  }

  return (
    <div
      className={`il-seat-page il-client-portal il-seat-page--white${viewMode === "simple" ? " is-simple-view" : " is-canvas-view"}`}
      dir="rtl"
      lang="he"
    >
      <header className="il-seat-header">
        <div>
          <h1>מערכת הושבה — momoEVENT</h1>
          <p>
            {eventInfo?.venueName ? `מתחם: ${eventInfo.venueName} · ` : ""}
            גררו אורחים לשולחנות · ניהול הושבה לאירוע
          </p>
        </div>
        <div className="il-seat-header__actions">
          <div className="il-seat-view-toggle" role="group" aria-label="בחירת תצוגה">
            <button
              type="button"
              className={viewMode === "simple" ? "is-active" : ""}
              onClick={() => setViewMode("simple")}
            >
              תצוגת שולחנות
            </button>
            <button
              type="button"
              className={viewMode === "canvas" ? "is-active" : ""}
              onClick={() => setViewMode("canvas")}
            >
              תצוגת קאנבס האולם
            </button>
          </div>
          <button
            type="button"
            className="il-seat-help-btn"
            onClick={() => setHelpOpen(true)}
            aria-label="עזרה לדיילת דיגיטלית"
            title="עזרה"
          >
            <CircleHelp size={18} aria-hidden="true" />
            ?
          </button>
          <Link className="us-btn" to={`/hostess/${userId}`} target="_blank" rel="noreferrer">
            דיילת דיגיטלית
          </Link>
          {!isManagerEvent ? (
            <Link className="us-btn" to={backPath}>
              {backLabel}
            </Link>
          ) : (
            <Link className="us-btn" to={basePath}>
              חזרה למוזמנים
            </Link>
          )}
        </div>
      </header>

      {error ? <p className="us-error-message">{error}</p> : null}
      {toast ? <p className="il-seat-toast">{toast}</p> : null}
      {saving ? <p className="il-seat-saving">שומר פריסה…</p> : null}
      {tableDispatch?.status === "scheduled" && tableDispatch.scheduledAt ? (
        <p className="il-seat-schedule-note" role="status">
          שליחת מספרי שולחן מתוזמנת ל-
          {new Date(tableDispatch.scheduledAt).toLocaleString("he-IL")}
          {" · "}
          <button
            type="button"
            className="il-seat-schedule-note__edit"
            onClick={() => openDispatchModal({ preserveSchedule: true })}
          >
            עדכון זמן שליחה
          </button>
        </p>
      ) : null}

      <div className="il-seat-kpi-bar" aria-label="מדדי הושבה">
        <div>
          <span>אורחים לשיבוץ</span>
          <strong>{kpi.forSeating}</strong>
        </div>
        <div>
          <span>אורחים משובצים</span>
          <strong>{kpi.seated}</strong>
        </div>
        <div>
          <span>ממתינים לשיבוץ</span>
          <strong>{kpi.waiting}</strong>
        </div>
        <div>
          <span>שולחנות פעילים</span>
          <strong>{kpi.activeTables}</strong>
        </div>
      </div>

      {warnings.length ? (
        <ul className="il-seat-warnings">
          {warnings.map((warning) => (
            <li key={`${warning.tableId}-${warning.type}`} className="il-seat-warnings__item--overfill">
              {warning.message}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="il-seat-command-bar">
        <div className="il-seat-toolbox" aria-label="הוספת שולחנות ואלמנטים">
          {isHallSimulation ? (
            <div className="il-seat-toolbox__group">
              <span>
                הדמיית אולם{" "}
                {activeHallPreset?.name ||
                  matchedHallPreset?.name ||
                  (hallPresetId === "custom" ? "מותאמת" : "פעילה")}
              </span>
            </div>
          ) : (
            <>
              <div className="il-seat-toolbox__group">
                <span>שולחנות</span>
                {viewMode === "canvas" ? (
                  TABLE_SHAPES.filter((shape) => shape.value !== "head").map((shape) => (
                    <button key={shape.value} type="button" onClick={() => addTable(shape.value)}>
                      {shape.label}
                    </button>
                  ))
                ) : (
                  <button type="button" onClick={() => addTable("round")}>
                    הוסף שולחן
                  </button>
                )}
              </div>
              {viewMode === "canvas" ? (
                <div className="il-seat-toolbox__group">
                  <span>אלמנטי אולם</span>
                  {VENUE_ELEMENT_TYPES.map((element) => (
                    <button key={element.value} type="button" onClick={() => addVenueElement(element.value)}>
                      {element.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}
          {isAdminImpersonating ? (
            <div className="il-seat-toolbox__group il-seat-toolbox__group--admin-hall">
              <span>סקיצת אולם (אדמין)</span>
              <select
                className="il-seat-hall-select"
                aria-label="החלפת סקיצת אולם"
                value={
                  hallPresetOptions.some((preset) => preset.id === hallPresetId)
                    ? hallPresetId
                    : hallPresetId
                      ? "__custom__"
                      : ""
                }
                disabled={saving || hallSketchUploading}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "__custom__") return;
                  applyHallPresetAsAdmin(value);
                }}
              >
                <option value="">בלי סקיצה · פריסה חופשית</option>
                {hallPresetOptions.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
                {hallPresetId && !hallPresetOptions.some((preset) => preset.id === hallPresetId) ? (
                  <option value="__custom__">סקיצה שהועלתה</option>
                ) : null}
              </select>
              <input
                ref={hallSketchFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) uploadHallSketchAsAdmin(file);
                }}
              />
              <button
                type="button"
                disabled={saving || hallSketchUploading}
                onClick={() => hallSketchFileRef.current?.click()}
              >
                {hallSketchUploading ? "מעלה סקיצה…" : "העלאת סקיצה מעודכנת"}
              </button>
              <button
                type="button"
                disabled={saving || hallSketchUploading}
                onClick={() => repairSeatingAssignmentsAsAdmin()}
              >
                שחזור שיבוצים
              </button>
            </div>
          ) : null}
          <button type="button" className="il-seat-toolbox__primary" onClick={() => openDispatchModal()}>
            <Send size={15} aria-hidden="true" />
            שלח למוזמן מס׳ שולחן
          </button>
        </div>

        <div className="il-seat-actions-menu">
          <button
            type="button"
            className="il-seat-actions-menu__trigger"
            aria-expanded={actionsOpen}
            onClick={() => setActionsOpen((open) => !open)}
          >
            פעולות
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          {actionsOpen ? (
            <div className="il-seat-actions-menu__panel">
              <button type="button" onClick={exportSeatingExcel}>
                ייצוא Excel
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="il-seat-layout">
        <IlSeatingGuestPanel
          guests={guestsWithLabels}
          filters={filters}
          onFiltersChange={setFilters}
          onDragStart={onDragStart}
          onGuestPointerDown={onGuestPointerDown}
          compact
        />

        {viewMode === "simple" ? (
          <IlSeatingSimpleGrid
            tables={tables}
            guests={eligibleGuests}
            activeTableId={activeTableId}
            onSelectTable={setActiveTableId}
            onEditTable={setEditingTableId}
            onDropGuestsOnTable={(tableId, guestIds) => assignGuests(guestIds, tableId)}
            onUnassignGuest={(guestId) => unassignGuestIds([guestId])}
            touchOverTableId={touchDrag?.overTableId || ""}
          />
        ) : (
          <div className="il-seat-canvas-stage">
            <IlSeatingCanvas
              tables={tables}
              venueElements={venueElements}
              guests={eligibleGuests}
              warnings={warnings}
              activeTableId={activeTableId}
              highlightTableId={dragOverTableId || touchDrag?.overTableId || ""}
              onLayoutChange={saveLayout}
              onSelectTable={setActiveTableId}
              onDragOverTable={setDragOverTableId}
              onEditTable={setEditingTableId}
              onDropGuestsOnTable={(tableId, guestIds) => assignGuests(guestIds, tableId)}
              canvasRef={canvasRef}
              readOnly={false}
              touchOverTableId={touchDrag?.overTableId || ""}
              backgroundImageUrl={isHallSimulation ? backgroundImageUrl : ""}
              canvasWidth={isHallSimulation ? canvasWidth : 0}
              canvasHeight={isHallSimulation ? canvasHeight : 0}
              hallPresetId={isHallSimulation ? hallPresetId : ""}
            />
            {focusedTable ? (
              <IlSeatingTableDetail
                table={focusedTable}
                guests={eligibleGuests}
                onClose={() => setActiveTableId("")}
                onUnassignGuest={(guestId) => unassignGuestIds([guestId])}
                onEditTable={setEditingTableId}
              />
            ) : null}
          </div>
        )}
      </div>

      {touchDrag ? (
        <div
          className="il-seat-touch-ghost"
          style={{ left: touchDrag.x, top: touchDrag.y }}
          aria-hidden="true"
        >
          גרירה · {touchDrag.guestIds.length}
        </div>
      ) : null}

      {editingTable ? (
        <IlSeatingTableEditModal
          table={editingTable}
          guests={eligibleGuests}
          onClose={() => setEditingTableId("")}
          onSave={saveEditedTable}
          onDelete={deleteEditedTable}
        />
      ) : null}

      {helpOpen ? (
        <div className="us-modal-backdrop" role="presentation" onClick={() => setHelpOpen(false)}>
          <div
            className="us-modal-card"
            role="dialog"
            aria-modal="true"
            dir="rtl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="us-modal-title">דיילת דיגיטלית</h2>
            <p>
              שימו מישהו מטעמכם על העמדה והוא מחפש את המוזמן ויודע איפה הוא יושב.
            </p>
            <p>
              הדיילת מחפשת את המוזמן ← לוחצת הגיע ← קופצת הודעה איפה יושב ← המוזמן מוכוון לשולחן.
            </p>
            <button className="us-btn us-btn--primary" type="button" onClick={() => setHelpOpen(false)}>
              סגור
            </button>
          </div>
        </div>
      ) : null}

      {dispatchOpen ? (
        <div className="us-modal-backdrop" role="presentation" onClick={() => setDispatchOpen(false)}>
          <form
            className="us-modal-card il-table-dispatch-modal"
            dir="rtl"
            onClick={(event) => event.stopPropagation()}
            onSubmit={submitTableDispatch}
          >
            <h2 className="us-modal-title">
              {tableDispatch?.status === "scheduled" ? "עדכון שליחת מס׳ שולחן" : "שלח למוזמן מס׳ שולחן"}
            </h2>
            <p className="il-coupon-modal-intro">
              דיילת דיגיטלית — נשלח למוזמנים בשעה שתבחרו את מספר השולחן שלהם ב-WhatsApp, כדי
              להכווין אותם במהירות ביום האירוע.
              {tableDispatch?.status === "scheduled"
                ? " בעדכון לוח הזמנים יש להזין מחדש קוד קופון תקף."
                : ""}
            </p>
            {!canSendTableWhatsApp ? (
              <TableDispatchFeatureLockedNotice event={eventInfo} eventId={userId} />
            ) : (
              <div className="il-coupon-modal-fields">
                <label className="us-admin-field-label" htmlFor="table-dispatch-scheduled-at">
                  שעת שליחה
                  <input
                    id="table-dispatch-scheduled-at"
                    className="us-admin-field-input"
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(event) => setScheduledAt(event.target.value)}
                    required
                  />
                </label>
                <CouponCodeField
                  userId={userId}
                  value={couponCode}
                  onChange={setCouponCode}
                  label="קוד קופון"
                  placeholder="לדוגמה: MOMO123"
                  id="table-dispatch-coupon"
                  required
                />
              </div>
            )}
            {dispatchError ? <p className="us-error-message">{dispatchError}</p> : null}
            <div className="us-modal-actions">
              {canSendTableWhatsApp ? (
                <button className="us-btn us-btn--primary" type="submit" disabled={dispatchSaving}>
                  {dispatchSaving ? "שולח…" : "אישור ושליחה"}
                </button>
              ) : null}
              <button className="us-btn" type="button" onClick={() => setDispatchOpen(false)}>
                {canSendTableWhatsApp ? "ביטול" : "סגור"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
