import { useCallback, useEffect, useMemo, useRef, useState, Fragment } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  Check,
  ChevronDown,
  CircleCheck,
  Clock,
  Contact,
  Download,
  Eye,
  FileText,
  FileUp,
  HelpCircle,
  LayoutGrid,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X
} from "lucide-react";
import api from "../api";
import WhatsAppIcon from "../components/WhatsAppIcon";
import IconActionButton from "../components/IconActionButton.jsx";
import BottomSheet from "../components/ui/BottomSheet.jsx";
import { buildWhatsAppSendUrl } from "../utils/whatsapp";
import { resolveInviteCopyDefaults } from "../utils/whatsappInviteCopy";
import { getMissingBitLinkMessage } from "../utils/whatsappInviteTemplates.js";
import { normalizeIsraeliPhone } from "../utils/phoneNormalize";
import {
  formatFailedRowLabel,
  matrixToGuestRows,
  mergeFailedRows,
  normalizeGuestSide,
  parseExcelGuestRows
} from "../utils/guestExcelImport";
import { getAuditLogLastReadAt } from "../utils/auditLogUnread.js";
import { useEventWorkspace } from "../utils/useEventWorkspace.js";
import { buildTelHref } from "../utils/vendors.js";
import {
  MOMOEVENT_SUPPORT_PHONE,
  buildWhatsAppCouponPurchaseUrl
} from "../utils/tableDispatchPurchase.js";
import { isCoupleEventType, isConferenceEventType } from "../utils/eventTypeWording.js";

const SHOW_INTRO_ANIMATION_BUTTON = false;
const INTRO_ANIMATION_WHATSAPP_LINK = `https://wa.me/972585915109?text=${encodeURIComponent(
  "אני רוצה ליצור סרטון אנימציה של ההיכרות שלנו לאישורי ההגעה לאורחים"
)}`;
import { getImpersonationSession } from "../utils/impersonation.js";
import IlInvitationEditor from "../il/components/IlInvitationEditor.jsx";
import IlWhatsAppInviteEditor from "../il/components/IlWhatsAppInviteEditor.jsx";
import IlMobileGuestCard from "../il/components/IlMobileGuestCard.jsx";
import CouponCodeField from "../components/CouponCodeField.jsx";
import ContactImportModal from "../components/ContactImportModal.jsx";
import GuestCategoryField from "../components/GuestCategoryField.jsx";
import GuestDuplicateReplaceModal from "../components/GuestDuplicateReplaceModal.jsx";
import ExcelDuplicateResolveModal from "../components/ExcelDuplicateResolveModal.jsx";
import { mapDeviceContactsToReviewRows, parseVCardFile } from "../utils/contactsImport.js";
import {
  buildEventCategoryOptions,
  CATEGORY_ALL_FILTER,
  CATEGORY_NONE_FILTER,
  getGuestCategory,
  summarizeGuestsByStatus
} from "../utils/guestCategories.js";
import "../us/client-portal.css";
import "../il/il-portal.css";
import "../il/contacts-import.css";
import "../il/manager-event.css";
import "../il/client-mobile-shell.css";

const initialGuest = {
  fullName: "",
  phone: "",
  attendeesCount: 1,
  giftAmount: 0,
  status: "לא ידוע",
  guestGroup: ""
};

const STATUS_OPTIONS = [
  { value: "מגיע", label: "מגיע" },
  { value: "הגיע לאירוע", label: "הגיע לאירוע" },
  { value: "לא מגיע", label: "לא מגיע" },
  { value: "אולי", label: "אולי" },
  { value: "לא ידוע", label: "לא ידוע" }
];

function defaultBroadcastDateTimeLocal() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseDateTimeLocalValue(value) {
  const match = String(value || "")
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
}

function formatBroadcastScheduleStatus(status) {
  switch (String(status || "").toUpperCase()) {
    case "PENDING":
      return "ממתין";
    case "PROCESSING":
      return "בתהליך";
    case "COMPLETED":
      return "הושלם";
    case "CANCELLED":
      return "בוטל";
    case "FAILED":
      return "נכשל";
    default:
      return status || "—";
  }
}

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "הכל" },
  { value: "מגיע", label: "מגיעים" },
  { value: "הגיע לאירוע", label: "הגיעו לאירוע" },
  { value: "לא מגיע", label: "לא מגיע" },
  { value: "אולי", label: "אולי" },
  { value: "לא ידוע", label: "לא ידוע" }
];

const REMINDER_FILTER_OPTIONS = [
  { value: "all", label: "כל סבבי השליחה" },
  { value: "0", label: "טרם נשלחו" },
  { value: "1", label: "סבב 1 בלבד" },
  { value: "2", label: "סבב 2 בלבד" },
  { value: "3", label: "סבב 3 בלבד" },
  { value: "4+", label: "סבב 4 ומעלה" }
];

/** Admin impersonation only — guests linked to scheduled WhatsApp broadcasts. */
const SCHEDULED_GUEST_FILTER_OPTIONS = [
  { value: "all", label: "כל הנמענים" },
  { value: "pending", label: "מתוזמנים ממתינים" },
  { value: "failed", label: "תזמון שנכשל / לא נשלח" },
  { value: "any", label: "היו בתזמון (כולל הושלם)" }
];

function parseAttendeesCount(raw) {
  if (raw == null || raw === "") return 1;
  const asNumber = Number(raw);
  if (!Number.isNaN(asNumber) && asNumber > 0) return asNumber;
  const match = String(raw).match(/\d+/);
  return match ? Number(match[0]) : 1;
}

function getGuestRowClass(status) {
  if (status === "מגיע" || status === "הגיע לאירוע") return "il-row-coming";
  if (status === "לא מגיע") return "il-row-not-coming";
  if (status === "אולי") return "il-row-maybe";
  return "il-row-unknown";
}

function isUnknownGuestStatus(status) {
  const normalized = String(status || "").trim().toLowerCase();
  return !normalized || normalized === "לא ידוע" || normalized === "unknown" || normalized === "pending";
}

function isGuestActuallyArrived(guest) {
  return guest?.status === "הגיע לאירוע" || Boolean(guest?.hostessArrivedAt);
}

function getReminderRound(guest) {
  return Number(guest?.reminderRound) || 0;
}

function ReminderRoundBadge({ round }) {
  if (round <= 0) {
    return (
      <span className="il-reminder-badge il-reminder-badge--pending">
        <Clock size={14} aria-hidden="true" />
        טרם נשלח
      </span>
    );
  }

  const badgeClass =
    round === 1 ? "il-reminder-badge--round1" : "il-reminder-badge--round2";

  return (
    <span className={`il-reminder-badge ${badgeClass}`}>
      סבב {round} נשלח
    </span>
  );
}

function hasPhoneRsvpRecord(guest) {
  return Boolean(guest?.callHistory?.length || guest?.callTimestamp);
}

function getGuestStatusHistory(guest) {
  if (!Array.isArray(guest?.statusHistory) || !guest.statusHistory.length) return [];
  return [...guest.statusHistory].sort((a, b) => {
    const aTime = new Date(a?.updatedAt || 0).getTime();
    const bTime = new Date(b?.updatedAt || 0).getTime();
    return bTime - aTime;
  });
}

function hasGuestRsvpExtras(guest) {
  return Boolean(guest?.needsTransportation) || Boolean(String(guest?.foodSensitivities || "").trim());
}

function hasGuestDetailRecord(guest) {
  return hasPhoneRsvpRecord(guest) || getGuestStatusHistory(guest).length > 0 || hasGuestRsvpExtras(guest);
}

function GuestRsvpExtrasBadges({ guest }) {
  const food = String(guest?.foodSensitivities || "").trim();
  if (!guest?.needsTransportation && !food) return null;
  return (
    <span className="il-guest-extra-badges">
      {guest.needsTransportation ? (
        <span className="il-guest-extra-badge il-guest-extra-badge--transport">מבקש הסעה</span>
      ) : null}
      {food ? (
        <span className="il-guest-extra-badge il-guest-extra-badge--food" title={food}>
          רגישות למזון
        </span>
      ) : null}
    </span>
  );
}

function GuestRsvpExtrasPanel({ guest }) {
  const food = String(guest?.foodSensitivities || "").trim();
  if (!guest?.needsTransportation && !food) return null;
  return (
    <div className="il-guest-extra-panel">
      <p className="il-guest-extra-panel__title">פרטי אישור הגעה נוספים</p>
      {guest.needsTransportation ? <p>הסעה / טרמפ: כן</p> : null}
      {food ? <p>רגישות למזון: {food}</p> : null}
    </div>
  );
}

function formatStatusHistoryDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { dateLabel: "—", timeLabel: "" };
  }
  return {
    dateLabel: date.toLocaleDateString("he-IL", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }),
    timeLabel: date.toLocaleTimeString("he-IL", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    })
  };
}

function statusHistoryBadgeClass(source) {
  if (source === "rep") return "il-audit-log__badge--agent";
  if (source === "public_link" || source === "whatsapp") return "il-audit-log__badge--guest";
  if (source === "couple" || source === "excel" || source === "manual" || source === "admin") {
    return "il-audit-log__badge--client";
  }
  if (source === "hostess") return "il-audit-log__badge--hostess";
  return "il-audit-log__badge--system";
}

function StatusHistoryDescription({ entry }) {
  const status = entry?.status || "—";
  const note = String(entry?.note || "").trim();
  return (
    <>
      סטטוס עודכן ל-
      <strong className="il-audit-log__em">{status}</strong>
      {note ? <span className="il-audit-log__note"> · הערה: &quot;{note}&quot;</span> : null}
    </>
  );
}

function formatCallStatusLabel(callStatus) {
  if (callStatus === "answered") return "ענה";
  if (callStatus === "no_answer") return "לא ענה";
  if (callStatus === "disconnected") return "מנותק";
  return "—";
}

function getPhoneTreatmentBadge(guest, maxPhoneRounds) {
  const attempts = Math.max(0, Number(guest?.phoneAttemptsCount || 0));
  if (attempts === 0) {
    return { label: "טרם טופל טלפונית", tone: "pending" };
  }
  if (guest?.callStatus === "answered") {
    return { label: "✓ ענה טלפונית", tone: "answered" };
  }
  if (attempts >= maxPhoneRounds) {
    return { label: "ללא מענה סופית", tone: "exhausted" };
  }
  return { label: `לא ענה - סבב ${attempts}`, tone: "no-answer" };
}

function getGuestCallHistory(guest) {
  if (Array.isArray(guest?.callHistory) && guest.callHistory.length) {
    return guest.callHistory;
  }
  if (!guest?.callTimestamp) return [];
  return [
    {
      attemptNumber: guest.currentCallRound || guest.phoneAttemptsCount || 1,
      callRound: guest.currentCallRound || 1,
      callStatus: guest.callStatus,
      rsvpStatus: guest.status,
      attendeesCount: guest.attendeesCount,
      agentNotes: guest.agentNotes || ""
    }
  ];
}

function buildStatusDonutGradient(summary) {
  const attending =
    Number(summary.totalComing || 0) + Number(summary.totalArrived || 0);
  const values = [
    { value: attending, color: "#d57e7e" },
    { value: Number(summary.totalNotComing || 0), color: "#9b5a5a" },
    { value: Number(summary.totalMaybe || 0), color: "#d4af37" },
    { value: Number(summary.totalUnknown || 0), color: "#94a3b8" }
  ];
  const total = values.reduce((sum, item) => sum + item.value, 0);
  if (!total) return "conic-gradient(#e5e7eb 0 100%)";

  let cursor = 0;
  const stops = values
    .filter((item) => item.value > 0)
    .map((item) => {
      const start = cursor;
      cursor += (item.value / total) * 100;
      return `${item.color} ${start}% ${cursor}%`;
    });
  return `conic-gradient(${stops.join(", ")})`;
}

function getOwnerGreeting(event) {
  if (!event) return "שלום";
  if (isCoupleEventType(event.eventType)) {
    return `שלום ${event.groomName || ""} ו${event.brideName || ""}`.trim();
  }
  if (event.eventType === "ברית") {
    return `שלום ${event.parentName1 || ""} ו${event.parentName2 || ""}`.trim();
  }
  if (event.eventType === "בר מצווה" || event.eventType === "בת מצווה") {
    return `שלום ${event.parentName1 || ""}`.trim();
  }
  if (isConferenceEventType(event.eventType)) {
    const name = event.organizerName || event.conferenceBrandName || "";
    return name ? `שלום ${name}` : "שלום";
  }
  return "שלום";
}

export default function ClientDashboardPage() {
  const { userId } = useParams();
  const location = useLocation();
  const { isManagerEvent, basePath } = useEventWorkspace();
  const [unreadLogCount, setUnreadLogCount] = useState(0);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [importConflicts, setImportConflicts] = useState([]);
  const [conflictChoices, setConflictChoices] = useState({});
  const [importSubmitting, setImportSubmitting] = useState(false);
  const [importChecking, setImportChecking] = useState(false);
  const [importLoadingStep, setImportLoadingStep] = useState("");
  const [pendingNewGuests, setPendingNewGuests] = useState([]);
  const [pendingImportMeta, setPendingImportMeta] = useState({ totalCount: 0, failedRows: [], warningRows: [] });
  const [importSummary, setImportSummary] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importErrorModal, setImportErrorModal] = useState("");
  const [importSuccessToast, setImportSuccessToast] = useState("");
  const [guests, setGuests] = useState([]);
  const [summary, setSummary] = useState({
    totalInvited: 0,
    totalComing: 0,
    totalArrived: 0,
    totalNotComing: 0,
    totalMaybe: 0,
    totalUnknown: 0
  });
  const [eventInfo, setEventInfo] = useState(null);
  const [canManageVendors, setCanManageVendors] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [manualGuest, setManualGuest] = useState(initialGuest);
  const [editingGuestId, setEditingGuestId] = useState("");
  const [guestSaveToast, setGuestSaveToast] = useState("");
  const [editingValues, setEditingValues] = useState({
    fullName: "",
    phone: "",
    status: "מגיע",
    attendeesCount: 1,
    giftAmount: 0,
    guestGroup: ""
  });
  const [editError, setEditError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [deletingGuests, setDeletingGuests] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showInvitationEditor, setShowInvitationEditor] = useState(false);
  const [refreshingGuests, setRefreshingGuests] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState(CATEGORY_ALL_FILTER);
  const [sideFilter, setSideFilter] = useState("all");
  const [reminderRoundFilter, setReminderRoundFilter] = useState("all");
  const [scheduledGuestFilter, setScheduledGuestFilter] = useState("all");
  const [expandedScheduleIds, setExpandedScheduleIds] = useState(() => new Set());
  const [selectedGuestIds, setSelectedGuestIds] = useState(() => new Set());
  const [bulkStatusValue, setBulkStatusValue] = useState("");
  const [bulkStatusSaving, setBulkStatusSaving] = useState(false);
  const [bulkCategoryValue, setBulkCategoryValue] = useState("");
  const [bulkCategoryPicked, setBulkCategoryPicked] = useState(false);
  const [bulkCategorySaving, setBulkCategorySaving] = useState(false);
  const [expandedGuestDetailIds, setExpandedGuestDetailIds] = useState(() => new Set());
  const actionsMenuRef = useRef(null);
  const [showBulkWhatsApp, setShowBulkWhatsApp] = useState(false);
  const [showContactsImport, setShowContactsImport] = useState(false);
  const [showWhatsAppGuestImportHelp, setShowWhatsAppGuestImportHelp] = useState(false);
  const [contactsImportToast, setContactsImportToast] = useState("");
  const [contactsImportInitialRows, setContactsImportInitialRows] = useState(null);
  const [contactsImportInitialError, setContactsImportInitialError] = useState("");
  const [manualDuplicateModal, setManualDuplicateModal] = useState(null);
  const [manualDuplicateSubmitting, setManualDuplicateSubmitting] = useState(false);
  const [paymentCode, setPaymentCode] = useState("");
  const [inviteCopy, setInviteCopy] = useState({
    welcomeParagraph: "",
    eventDetailsParagraph: "",
    closingParagraph: ""
  });
  const [inviteCopySaveState, setInviteCopySaveState] = useState("");
  const [whatsappQuota, setWhatsappQuota] = useState(null);
  const [whatsappQuotas, setWhatsappQuotas] = useState([]);
  const [bulkWhatsAppSending, setBulkWhatsAppSending] = useState(false);
  const [bulkWhatsAppResult, setBulkWhatsAppResult] = useState("");
  const [bulkWhatsAppError, setBulkWhatsAppError] = useState("");
  const [broadcastSendMode, setBroadcastSendMode] = useState("now");
  const [broadcastScheduledAt, setBroadcastScheduledAt] = useState(defaultBroadcastDateTimeLocal);
  const [scheduledBroadcasts, setScheduledBroadcasts] = useState([]);
  const [scheduledBroadcastsLoading, setScheduledBroadcastsLoading] = useState(false);
  const [cancellingScheduleId, setCancellingScheduleId] = useState("");
  const [bulkSkippedNoPhone, setBulkSkippedNoPhone] = useState([]);
  const [showImmediateSendConfirm, setShowImmediateSendConfirm] = useState(false);
  const fileInputRef = useRef(null);
  const vcfInputRef = useRef(null);
  const inviteCopySaveTimerRef = useRef(null);
  const inviteCopyHydratedRef = useRef(false);

  const publicLink = `${window.location.origin}/event/${userId}`;

  const categoryOptions = useMemo(
    () => buildEventCategoryOptions(eventInfo?.guestCategories || [], guests),
    [eventInfo?.guestCategories, guests]
  );

  const sideOptions = useMemo(() => {
    const seen = new Set();
    const values = [];
    guests.forEach((guest) => {
      const side = normalizeGuestSide(guest.guestSide);
      if (!side) return;
      const key = side.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      values.push(side);
    });
    return values.sort((a, b) => a.localeCompare(b, "he"));
  }, [guests]);

  const activeSideFilter = sideOptions.includes(sideFilter) ? sideFilter : "all";

  const hasUncategorizedGuests = useMemo(
    () => guests.some((guest) => !getGuestCategory(guest)),
    [guests]
  );

  const categoryScopedGuests = useMemo(() => {
    if (categoryFilter === CATEGORY_ALL_FILTER) return guests;
    if (categoryFilter === CATEGORY_NONE_FILTER) {
      return guests.filter((guest) => !getGuestCategory(guest));
    }
    return guests.filter((guest) => getGuestCategory(guest) === categoryFilter);
  }, [guests, categoryFilter]);

  const displaySummary = useMemo(
    () => summarizeGuestsByStatus(categoryScopedGuests),
    [categoryScopedGuests]
  );

  const scheduledRecipientIndex = useMemo(() => {
    const pending = new Set();
    const failed = new Set();
    const any = new Set();
    const guestById = new Map(
      (guests || []).map((guest) => [String(guest._id), guest])
    );
    for (const row of scheduledBroadcasts || []) {
      const status = String(row?.status || "").toUpperCase();
      const ids = Array.isArray(row?.recipientList) ? row.recipientList : [];
      const recipientCount = Number(row?.recipientCount || ids.length || 0);
      const sentCount = Number(row?.sentCount || 0);
      const scheduledAtMs = row?.scheduledAt ? new Date(row.scheduledAt).getTime() : 0;
      for (const rawId of ids) {
        const id = String(rawId || "").trim();
        if (!id) continue;
        if (status !== "CANCELLED") any.add(id);
        if (status === "PENDING" || status === "PROCESSING") {
          pending.add(id);
          continue;
        }
        if (status === "FAILED") {
          failed.add(id);
          continue;
        }
        if (status === "COMPLETED" && sentCount < recipientCount) {
          const guest = guestById.get(id);
          const sentAtMs = guest?.lastWhatsAppSentAt
            ? new Date(guest.lastWhatsAppSentAt).getTime()
            : 0;
          const round = Number(guest?.reminderRound || guest?.whatsappRoundsSentCount || 0);
          // Treat as unsent if never messaged, or last send was before this schedule.
          if (!sentAtMs || (scheduledAtMs && sentAtMs < scheduledAtMs - 60_000) || round <= 0) {
            failed.add(id);
          }
        }
      }
    }
    return { pending, failed, any };
  }, [scheduledBroadcasts, guests]);

  const guestNameById = useMemo(() => {
    const map = new Map();
    for (const guest of guests || []) {
      map.set(String(guest._id), guest.fullName || guest.name || "ללא שם");
    }
    return map;
  }, [guests]);

  const filteredGuests = useMemo(() => {
    let list = categoryScopedGuests;

    if (statusFilter === "לא ידוע") {
      list = list.filter((guest) => isUnknownGuestStatus(guest.status));
    } else if (statusFilter === "מגיע") {
      list = list.filter((guest) => guest.status === "מגיע");
    } else if (statusFilter === "הגיע לאירוע") {
      list = list.filter((guest) => isGuestActuallyArrived(guest));
    } else if (statusFilter !== "all") {
      list = list.filter((guest) => guest.status === statusFilter);
    }

    if (activeSideFilter !== "all") {
      list = list.filter(
        (guest) => normalizeGuestSide(guest.guestSide).toLowerCase() === activeSideFilter.toLowerCase()
      );
    }

    if (reminderRoundFilter.endsWith("+")) {
      const minimumRound = Number(reminderRoundFilter.slice(0, -1));
      list = list.filter((guest) => getReminderRound(guest) >= minimumRound);
    } else if (reminderRoundFilter !== "all") {
      const exactRound = Number(reminderRoundFilter);
      list = list.filter((guest) => getReminderRound(guest) === exactRound);
    }

    if (scheduledGuestFilter === "pending") {
      list = list.filter((guest) => scheduledRecipientIndex.pending.has(String(guest._id)));
    } else if (scheduledGuestFilter === "failed") {
      list = list.filter((guest) => scheduledRecipientIndex.failed.has(String(guest._id)));
    } else if (scheduledGuestFilter === "any") {
      list = list.filter((guest) => scheduledRecipientIndex.any.has(String(guest._id)));
    }

    const query = appliedSearch.trim().toLowerCase();
    if (!query) return list;

    return list.filter((guest) => {
      const fullName = String(guest.fullName || "").toLowerCase();
      const phone = String(guest.phone || "");
      const category = getGuestCategory(guest).toLowerCase();
      return fullName.includes(query) || phone.includes(query) || category.includes(query);
    });
  }, [
    categoryScopedGuests,
    appliedSearch,
    statusFilter,
    reminderRoundFilter,
    activeSideFilter,
    scheduledGuestFilter,
    scheduledRecipientIndex
  ]);

  const loadWhatsappQuota = async () => {
    try {
      const response = await api.get(`/client/${userId}/whatsapp/quota`);
      const quota = response.data?.quota || null;
      const quotas = Array.isArray(response.data?.quotas) ? response.data.quotas : [];
      setWhatsappQuota(quota);
      setWhatsappQuotas(quotas);
      if (quota?.code) {
        setPaymentCode(quota.code);
      }
    } catch {
      setWhatsappQuota(null);
      setWhatsappQuotas([]);
    }
  };

  const loadGuests = async () => {
    const response = await api.get(`/client/${userId}/guests`);
    setSummary(response.data.summary);
    setGuests(response.data.guests);
    setEventInfo(response.data.event || null);
    setCanManageVendors(
      isManagerEvent ? true : Boolean(response.data.canManageVendors)
    );
    await loadWhatsappQuota();
  };

  const refreshGuests = async () => {
    setRefreshingGuests(true);
    try {
      await loadGuests();
    } finally {
      setRefreshingGuests(false);
    }
  };

  useEffect(() => {
    loadGuests();
  }, [userId]);

  useEffect(() => {
    if (location.state?.openInvitationEditor) {
      setShowInvitationEditor(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    let cancelled = false;
    async function loadUnreadCount() {
      if (!userId) return;
      try {
        const since = getAuditLogLastReadAt(userId);
        const { data } = await api.get(`/client/${userId}/audit-logs/unread-count`, {
          params: since ? { since } : {}
        });
        if (!cancelled) setUnreadLogCount(Number(data.count) || 0);
      } catch {
        if (!cancelled) setUnreadLogCount(0);
      }
    }
    loadUnreadCount();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    const stream = new EventSource(`/api/client/${userId}/live-updates`);
    let refreshTimer;

    stream.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === "guest-audit-log-updated") {
          setUnreadLogCount((prev) => prev + 1);
          window.clearTimeout(refreshTimer);
          refreshTimer = window.setTimeout(() => {
            loadGuests();
          }, 120);
          return;
        }
        if (!["guest-phone-rsvp-updated", "guest-whatsapp-rsvp-updated"].includes(payload.type)) return;
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => {
          loadGuests();
        }, 120);
      } catch {
        // Ignore malformed keepalive/event payloads; EventSource reconnects automatically.
      }
    };

    return () => {
      window.clearTimeout(refreshTimer);
      stream.close();
    };
  }, [userId]);

  useEffect(() => {
    if (!actionsMenuOpen) return undefined;
    const onPointerDown = (event) => {
      if (!actionsMenuRef.current?.contains(event.target)) {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [actionsMenuOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const modalOpen =
      showModal ||
      showBulkWhatsApp ||
      Boolean(deleteConfirm) ||
      importChecking ||
      importSubmitting ||
      Boolean(importErrorModal) ||
      Boolean(importSummary) ||
      Boolean(importPreview);
    if (!modalOpen) return undefined;
    document.body.classList.add("momo-modal-open");
    return () => document.body.classList.remove("momo-modal-open");
  }, [showModal, showBulkWhatsApp, deleteConfirm, importChecking, importSubmitting, importErrorModal, importSummary, importPreview]);

  const onManualChange = (event) => {
    const { name, value } = event.target;
    setManualGuest((prev) => ({
      ...prev,
      [name]: name === "attendeesCount" || name === "giftAmount" ? Number(value) : value
    }));
  };

  const setManualStatus = (status) => {
    setManualGuest((prev) => ({ ...prev, status }));
  };

  const submitManualGuest = async (confirmReplace = false) => {
    const payload = {
      ...manualGuest,
      phone: normalizeIsraeliPhone(manualGuest.phone)
    };
    const response = await api.post(`/client/${userId}/guests/manual`, {
      ...payload,
      confirmReplace
    });
    return response;
  };

  const addManualGuest = async (event) => {
    event.preventDefault();
    setImportError("");
    try {
      await submitManualGuest(false);
      setManualGuest(initialGuest);
      setShowModal(false);
      setManualDuplicateModal(null);
      loadGuests();
    } catch (manualErr) {
      const data = manualErr.response?.data;
      if (data?.code === "duplicate_guest" && data?.existing) {
        setManualDuplicateModal({
          existing: data.existing,
          incoming: data.incoming || {
            fullName: manualGuest.fullName,
            attendeesCount: manualGuest.attendeesCount,
            status: manualGuest.status
          }
        });
        return;
      }
      setImportError(data?.message || "הוספת מוזמן נכשלה");
    }
  };

  const confirmManualDuplicateReplace = async () => {
    setManualDuplicateSubmitting(true);
    setImportError("");
    try {
      await submitManualGuest(true);
      setManualGuest(initialGuest);
      setShowModal(false);
      setManualDuplicateModal(null);
      loadGuests();
    } catch (manualErr) {
      setImportError(manualErr.response?.data?.message || "החלפת מוזמן נכשלה");
    } finally {
      setManualDuplicateSubmitting(false);
    }
  };

  const hydrateInviteCopy = useCallback((event) => {
    const next = resolveInviteCopyDefaults(event || {});
    setInviteCopy(next);
    inviteCopyHydratedRef.current = true;
    const previousDetails = String(event?.eventDetailsParagraph ?? "").trim();
    if (previousDetails !== String(next.eventDetailsParagraph || "").trim()) {
      setEventInfo((prev) =>
        prev ? { ...prev, eventDetailsParagraph: next.eventDetailsParagraph } : prev
      );
    }
    return next;
  }, []);

  useEffect(() => {
    if (!eventInfo || inviteCopyHydratedRef.current) return;
    hydrateInviteCopy(eventInfo);
  }, [eventInfo, hydrateInviteCopy]);

  useEffect(() => {
    return () => {
      if (inviteCopySaveTimerRef.current) {
        clearTimeout(inviteCopySaveTimerRef.current);
      }
    };
  }, []);

  const persistInviteCopy = useCallback(
    async (nextCopy) => {
      try {
        setInviteCopySaveState("saving");
        const response = await api.patch(`/client/${userId}/whatsapp-invite-copy`, nextCopy);
        const saved = response.data?.event || nextCopy;
        setEventInfo((prev) =>
          prev
            ? {
                ...prev,
                welcomeParagraph: saved.welcomeParagraph ?? nextCopy.welcomeParagraph,
                eventDetailsParagraph:
                  saved.eventDetailsParagraph ?? nextCopy.eventDetailsParagraph,
                closingParagraph: saved.closingParagraph ?? nextCopy.closingParagraph
              }
            : prev
        );
        setInviteCopySaveState("saved");
      } catch {
        setInviteCopySaveState("error");
      }
    },
    [userId]
  );

  const onInviteCopyChange = useCallback(
    (nextCopy) => {
      setInviteCopy(nextCopy);
      setInviteCopySaveState("");
      if (inviteCopySaveTimerRef.current) {
        clearTimeout(inviteCopySaveTimerRef.current);
      }
      inviteCopySaveTimerRef.current = setTimeout(() => {
        persistInviteCopy(nextCopy);
      }, 700);
    },
    [persistInviteCopy]
  );

  const selectedCount = selectedGuestIds.size;

  const isAdminImpersonating = useMemo(() => {
    const session = getImpersonationSession();
    return Boolean(session && String(session.userId) === String(userId));
  }, [userId, showBulkWhatsApp]);

  const loadScheduledBroadcasts = useCallback(async () => {
    if (!userId || !getImpersonationSession()) return;
    setScheduledBroadcastsLoading(true);
    try {
      const response = await api.get(`/admin/broadcasts/scheduled/${userId}`);
      setScheduledBroadcasts(Array.isArray(response.data?.schedules) ? response.data.schedules : []);
    } catch (loadErr) {
      console.warn(
        "[scheduled-broadcast] list failed:",
        loadErr.response?.data?.message || loadErr.message
      );
    } finally {
      setScheduledBroadcastsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!isAdminImpersonating) {
      setScheduledBroadcasts([]);
      setScheduledGuestFilter("all");
      setExpandedScheduleIds(new Set());
      return;
    }
    loadScheduledBroadcasts();
  }, [isAdminImpersonating, loadScheduledBroadcasts]);

  const focusScheduledRecipients = (row, filterValue = "pending") => {
    const ids = (row?.recipientList || []).map((id) => String(id)).filter(Boolean);
    setScheduledGuestFilter(filterValue);
    setSelectedGuestIds(new Set(ids));
    setExpandedScheduleIds((prev) => {
      const next = new Set(prev);
      next.add(String(row.id));
      return next;
    });
    window.requestAnimationFrame(() => {
      document
        .querySelector(".il-guest-filters")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const maxPhoneRounds = Number(eventInfo?.maxPhoneRounds || 0);
  const phoneServiceEnabled = maxPhoneRounds > 0;
  const guestTableColumnCount = phoneServiceEnabled ? 13 : 12;
  const totalInvited = Number(displaySummary.totalInvited || 0);
  const totalAttending =
    Number(displaySummary.totalComing || 0) + Number(displaySummary.totalArrived || 0);
  const attendingPercentage =
    totalInvited > 0 ? Math.round((totalAttending / totalInvited) * 100) : 0;

  const statusFilterCounts = useMemo(
    () => ({
      all: displaySummary.totalInvited,
      מגיע: displaySummary.totalComing,
      "הגיע לאירוע": displaySummary.totalArrived || 0,
      "לא מגיע": displaySummary.totalNotComing,
      אולי: displaySummary.totalMaybe,
      "לא ידוע": displaySummary.totalUnknown || 0
    }),
    [displaySummary]
  );
  const visibleStatusFilterOptions = useMemo(
    () =>
      STATUS_FILTER_OPTIONS.filter(
        (option) =>
          option.value !== "הגיע לאירוע" || Number(displaySummary.totalArrived || 0) > 0
      ),
    [displaySummary.totalArrived]
  );

  useEffect(() => {
    if (statusFilter === "הגיע לאירוע" && Number(displaySummary.totalArrived || 0) === 0) {
      setStatusFilter("all");
    }
  }, [statusFilter, displaySummary.totalArrived]);

  const allFilteredSelected =
    filteredGuests.length > 0 && filteredGuests.every((guest) => selectedGuestIds.has(guest._id));

  const toggleGuestSelection = (guestId) => {
    setSelectedGuestIds((prev) => {
      const next = new Set(prev);
      if (next.has(guestId)) next.delete(guestId);
      else next.add(guestId);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setSelectedGuestIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredGuests.forEach((guest) => next.delete(guest._id));
      } else {
        filteredGuests.forEach((guest) => next.add(guest._id));
      }
      return next;
    });
  };

  const toggleGuestDetails = (guestId) => {
    setExpandedGuestDetailIds((prev) => {
      const next = new Set(prev);
      if (next.has(guestId)) next.delete(guestId);
      else next.add(guestId);
      return next;
    });
  };

  const onBulkWhatsAppSuccess = async (data) => {
    if (!data?.partial) {
      setSelectedGuestIds(new Set());
    }
    if (typeof data?.remaining === "number") {
      setWhatsappQuota((prev) =>
        prev ? { ...prev, remaining_credits: data.remaining } : prev
      );
    } else {
      await loadWhatsappQuota();
    }
    await loadGuests();
  };

  const openBulkWhatsApp = () => {
    setBulkWhatsAppResult("");
    setBulkWhatsAppError("");
    setBulkSkippedNoPhone([]);
    setShowImmediateSendConfirm(false);
    setBroadcastSendMode("now");
    setBroadcastScheduledAt(defaultBroadcastDateTimeLocal());
    if (eventInfo) {
      const next = hydrateInviteCopy(eventInfo);
      const previousDetails = String(eventInfo.eventDetailsParagraph ?? "").trim();
      if (previousDetails !== String(next?.eventDetailsParagraph || "").trim()) {
        persistInviteCopy(next);
      }
    }
    setShowBulkWhatsApp(true);
    const session = getImpersonationSession();
    if (session && String(session.userId) === String(userId)) {
      loadScheduledBroadcasts();
    } else {
      setScheduledBroadcasts([]);
    }
  };

  const closeBulkWhatsApp = () => {
    setShowImmediateSendConfirm(false);
    setShowBulkWhatsApp(false);
  };

  const openBulkWhatsAppForAll = () => {
    if (!guests.length) return;
    setSelectedGuestIds(new Set(guests.map((guest) => guest._id)));
    openBulkWhatsApp();
  };

  const cancelScheduledBroadcast = async (scheduleId) => {
    const confirmed = window.confirm("לבטל את התזמון? השליחה לא תתבצע.");
    if (!confirmed) return;
    setCancellingScheduleId(String(scheduleId));
    setBulkWhatsAppError("");
    try {
      await api.post(`/admin/broadcasts/schedule/${scheduleId}/cancel`);
      await loadScheduledBroadcasts();
      setBulkWhatsAppResult("התזמון בוטל");
    } catch (cancelErr) {
      setBulkWhatsAppError(cancelErr.response?.data?.message || "ביטול התזמון נכשל");
    } finally {
      setCancellingScheduleId("");
    }
  };

  const executeBulkWhatsAppSend = async () => {
    const scheduleMode = isAdminImpersonating && broadcastSendMode === "schedule";

    const missingBitLink = getMissingBitLinkMessage(eventInfo || {});
    if (missingBitLink) {
      setBulkWhatsAppError(missingBitLink);
      setShowImmediateSendConfirm(false);
      return;
    }

    if (inviteCopySaveTimerRef.current) {
      clearTimeout(inviteCopySaveTimerRef.current);
      inviteCopySaveTimerRef.current = null;
    }
    await persistInviteCopy(inviteCopy);

    if (scheduleMode) {
      const scheduledDate = parseDateTimeLocalValue(broadcastScheduledAt);
      if (!scheduledDate) {
        setBulkWhatsAppError("שעת התזמון אינה תקינה");
        return;
      }
      if (scheduledDate.getTime() <= Date.now() + 30_000) {
        setBulkWhatsAppError("יש לבחור מועד שליחה לפחות 30 שניות מהרגע");
        return;
      }
    }

    setBulkWhatsAppSending(true);
    setBulkWhatsAppResult("");
    setBulkWhatsAppError("");
    setBulkSkippedNoPhone([]);
    setShowImmediateSendConfirm(false);
    try {
      if (scheduleMode) {
        const scheduledDate = parseDateTimeLocalValue(broadcastScheduledAt);
        // Always send full ISO UTC (…Z) so the server stores an unambiguous instant.
        const scheduledAtIso = scheduledDate.toISOString();
        const response = await api.post("/admin/broadcasts/schedule", {
          eventId: userId,
          paymentCode: paymentCode.trim(),
          guestIds: [...selectedGuestIds],
          scheduledAt: scheduledAtIso
        });
        setBulkWhatsAppResult(
          response.data?.message ||
            `התזמון נשמר בהצלחה (${new Date(scheduledAtIso).toLocaleString("he-IL")})`
        );
        await loadScheduledBroadcasts();
        return;
      }

      const response = await api.post(`/client/${userId}/whatsapp/bulk-send`, {
        paymentCode: paymentCode.trim(),
        guestIds: [...selectedGuestIds]
      });

      const skipped = Array.isArray(response.data?.skippedNoPhone)
        ? response.data.skippedNoPhone
            .map((item) => (typeof item === "string" ? item : item?.name))
            .filter(Boolean)
        : [];
      setBulkSkippedNoPhone(skipped);

      if (response.data?.success === false) {
        setBulkWhatsAppResult("");
        setBulkWhatsAppError(response.data?.message || "שליחת ההודעות נכשלה");
        return;
      }

      setBulkWhatsAppError("");
      setBulkWhatsAppResult(response.data?.message || "ההודעות נשלחו בהצלחה");
      await onBulkWhatsAppSuccess(response.data);
    } catch (bulkErr) {
      const skipped = Array.isArray(bulkErr.response?.data?.skippedNoPhone)
        ? bulkErr.response.data.skippedNoPhone
            .map((item) => (typeof item === "string" ? item : item?.name))
            .filter(Boolean)
        : [];
      setBulkSkippedNoPhone(skipped);
      setBulkWhatsAppResult("");
      setBulkWhatsAppError(
        bulkErr.response?.data?.message ||
          (scheduleMode
            ? "שמירת התזמון נכשלה"
            : "שליחת ההודעה נכשלה, נא לוודא שמספר המערכת מוגדר כראוי")
      );
    } finally {
      setBulkWhatsAppSending(false);
    }
  };

  const sendBulkWhatsApp = async (event) => {
    event.preventDefault();
    if (!selectedCount) {
      setBulkWhatsAppError("יש לבחור לפחות מוזמן אחד מהטבלה");
      return;
    }
    const scheduleMode = isAdminImpersonating && broadcastSendMode === "schedule";
    if (!paymentCode.trim()) {
      setBulkWhatsAppError(
        scheduleMode
          ? "חובה לבחור קופון לפני אישור התזמון — בחרו תאריך, שעה וקופון"
          : "יש להזין קוד רכישה / לבחור קופון"
      );
      return;
    }

    const missingBitLink = getMissingBitLinkMessage(eventInfo || {});
    if (missingBitLink) {
      setBulkWhatsAppError(missingBitLink);
      return;
    }

    // Admin impersonation + immediate: require explicit confirm (avoid accidental "now" vs schedule).
    if (isAdminImpersonating && broadcastSendMode === "now") {
      setBulkWhatsAppError("");
      setShowImmediateSendConfirm(true);
      return;
    }

    await executeBulkWhatsAppSend();
  };

  const getWhatsappLink = useCallback(
    (guest) =>
      buildWhatsAppSendUrl({
        phone: guest?.phone,
        guestName: guest?.fullName,
        event: eventInfo,
        eventId: userId,
        origin: window.location.origin
      }),
    [eventInfo, userId]
  );

  const sourceLabel = (source) => {
    if (source === "excel") return "קובץ אקסל";
    if (source === "excel_and_form") return "הועלה מאקסל ואישר עצמית";
    if (source === "form" || source === "public") return "אישור הגעה עצמי";
    if (source === "contacts" || source === "CONTACTS_IMPORT") return "אנשי קשר";
    return "ידני";
  };

  const importContactsFromPicker = async (guestsPayload, options = {}) => {
    const response = await api.post(`/client/${userId}/guests/contacts-import`, {
      guests: guestsPayload,
      replacePhones: options.replacePhones || []
    });
    await loadGuests();
    return {
      insertedCount: Number(response.data?.insertedCount || 0),
      replacedCount: Number(response.data?.replacedCount || 0),
      skippedCount: Number(response.data?.skippedCount || 0),
      failedCount: Number(response.data?.failedCount || 0)
    };
  };

  const closeContactsImport = () => {
    setShowContactsImport(false);
    setContactsImportInitialRows(null);
    setContactsImportInitialError("");
  };

  const openContactsImport = () => {
    setContactsImportInitialRows(null);
    setContactsImportInitialError("");
    setShowContactsImport(true);
  };

  const openVcfPicker = () => {
    setContactsImportInitialRows(null);
    setContactsImportInitialError("");
    vcfInputRef.current?.click();
  };

  const onVcfFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const contacts = await parseVCardFile(file);
      const mapped = mapDeviceContactsToReviewRows(contacts, guests);
      if (!mapped.length) {
        setContactsImportInitialRows([]);
        setContactsImportInitialError("לא נמצאו אנשי קשר עם שם או טלפון בקובץ");
      } else {
        setContactsImportInitialRows(mapped);
        setContactsImportInitialError("");
      }
      setShowContactsImport(true);
    } catch (vcfError) {
      setContactsImportInitialRows([]);
      setContactsImportInitialError(
        vcfError?.code === "EMPTY"
          ? "לא נמצאו אנשי קשר בקובץ ה־vCard"
          : "לא ניתן לקרוא את קובץ ה־vCard. נסו לייצא שוב מאנשי הקשר."
      );
      setShowContactsImport(true);
    }
  };

  const finalizeImport = async (newGuests, resolutions, meta = {}) => {
    setImportLoadingStep("יוצר רשומות...");
    const response = await api.post(`/client/${userId}/guests/import`, {
      newGuests,
      resolutions,
      totalCount: meta.totalCount,
      failedRows: meta.failedRows || [],
      warningRows: meta.warningRows || []
    });
    await loadGuests();
    const data = response.data || {};
    const uploadedCount = Number(data.uploadedCount || 0);
    const insertedCount = Number(data.insertedCount || 0);
    const updatedCount = Number(data.updatedCount || 0);
    const addedCount = insertedCount || uploadedCount;
    setImportSummary({
      uploadedCount,
      insertedCount,
      updatedCount,
      totalCount: Number(data.totalCount || meta.totalCount || 0),
      failedRows: mergeFailedRows(meta.failedRows || [], data.failedRows || []),
      warningRows: mergeFailedRows(meta.warningRows || [], data.warningRows || []),
      previewRows: meta.previewRows || [],
      format: meta.format || ""
    });
    setImportSuccessToast(
      addedCount > 0
        ? `הקובץ נטען בהצלחה! התווספו ${addedCount} מוזמנים.`
        : uploadedCount > 0
          ? `הקובץ נטען בהצלחה! עודכנו ${uploadedCount} מוזמנים.`
          : "הקובץ נטען בהצלחה!"
    );
    window.setTimeout(() => setImportSuccessToast(""), 4200);
    return data;
  };

  const onImportFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImportError("");
    setImportErrorModal("");
    setImportSummary(null);
    setImportSuccessToast("");
    setImportChecking(true);
    setImportLoadingStep("קורא את הקובץ...");
    try {
      const XLSX = await import("xlsx");
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      if (!workbook.SheetNames?.length) {
        setImportErrorModal("אירעה שגיאה בעיבוד הקובץ. אנא ודא שהמבנה תקין ונסה שוב.");
        return;
      }

      setImportLoadingStep("בודק את הנתונים...");
      const firstSheetName = workbook.SheetNames[0];
      const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName], {
        header: 1,
        defval: "",
        raw: false
      });
      const { rows } = matrixToGuestRows(matrix);
      const parsed = parseExcelGuestRows(rows);
      const { format, totalCount, validGuests, failedRows, warningRows, previewRows } = parsed;

      if (!totalCount) {
        setImportErrorModal(
          format === "meorasim"
            ? "לא נמצאו מוזמנים עם שם ונייד בקובץ של מאורסים מאורסות."
            : "לא נמצאו שורות תקינות. ודאו שיש עמודות: שם מלא, טלפון (אופציונלי), קטגוריה (אופציונלי), וכמות."
        );
        return;
      }

      if (!validGuests.length) {
        setImportSummary({
          uploadedCount: 0,
          totalCount,
          failedRows,
          warningRows,
          previewRows: [],
          format
        });
        return;
      }

      const payload = { format, totalCount, validGuests, failedRows, warningRows, previewRows };
      if (format === "meorasim") {
        setImportPreview(payload);
        return;
      }

      await continueGuestImport(payload);
    } catch (importErr) {
      const serverMessage = importErr.response?.data?.message || importErr.response?.data?.error;
      setImportErrorModal(
        serverMessage || "אירעה שגיאה בעיבוד הקובץ. אנא ודא שהמבנה תקין ונסה שוב."
      );
      setImportError(serverMessage || "העלאת קובץ האקסל נכשלה. בדקו את הפורמט ונסו שוב.");
    } finally {
      setImportChecking(false);
      setImportLoadingStep("");
      event.target.value = "";
    }
  };

  const continueGuestImport = async (payload) => {
    const { validGuests, totalCount, failedRows, warningRows, previewRows, format } = payload || {};
    setImportChecking(true);
    setImportLoadingStep("מעבד את הקובץ ובודק את הנתונים, אנא המתן...");
    try {
      const precheck = await api.post(`/client/${userId}/guests/import/precheck`, { guests: validGuests });
      const conflicts = precheck.data?.conflicts || [];
      const newGuests = precheck.data?.newGuests || [];
      const importMeta = {
        totalCount: Number(precheck.data?.totalCount || totalCount),
        failedRows: mergeFailedRows(failedRows, precheck.data?.failedRows || []),
        warningRows: mergeFailedRows(warningRows, precheck.data?.warningRows || []),
        previewRows: previewRows || [],
        format: format || ""
      };
      setPendingNewGuests(newGuests);
      setPendingImportMeta(importMeta);

      if (conflicts.length > 0) {
        const defaults = {};
        conflicts.forEach((item) => {
          defaults[item.phone] = "keep_existing";
        });
        setImportConflicts(conflicts);
        setConflictChoices(defaults);
        setShowConflictModal(true);
        return;
      }

      await finalizeImport(newGuests, [], importMeta);
    } catch (importErr) {
      const serverMessage = importErr.response?.data?.message || importErr.response?.data?.error;
      setImportErrorModal(
        serverMessage || "אירעה שגיאה בעיבוד הקובץ. אנא ודא שהמבנה תקין ונסה שוב."
      );
      setImportError(serverMessage || "העלאת קובץ האקסל נכשלה. בדקו את הפורמט ונסו שוב.");
    } finally {
      setImportChecking(false);
      setImportLoadingStep("");
    }
  };

  const confirmMeorasimImport = async () => {
    const payload = importPreview;
    setImportPreview(null);
    if (!payload?.validGuests?.length) return;
    await continueGuestImport(payload);
  };

  const exportGuests = () => {
    import("xlsx").then((XLSX) => {
      const rows = guests.map((guest) => ({
        "שם מלא": guest.fullName,
        טלפון: guest.phone,
        קטגוריה: getGuestCategory(guest),
        "סטטוס הגעה": guest.status,
        "כמות מגיעים": guest.attendeesCount,
        "סכום מתנה": guest.giftAmount || 0,
        "רגישות למזון": String(guest.foodSensitivities || "").trim(),
        "סבב שליחה": getReminderRound(guest),
        מקור: sourceLabel(guest.source)
      }));
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Guests");
      XLSX.writeFile(workbook, "guests.xlsx");
    });
  };

  const exportSelectedGuests = () => {
    const selected = guests.filter((guest) => selectedGuestIds.has(guest._id));
    if (!selected.length) return;

    import("xlsx").then((XLSX) => {
      const rows = selected.map((guest) => {
        const arrived = isGuestActuallyArrived(guest);
        const actualCount = Number(guest.actualArrivedCount);
        return {
          "שם מלא": guest.fullName || "",
          טלפון: guest.phone || "",
          קטגוריה: getGuestCategory(guest),
          "סטטוס אישור הגעה": guest.status || "",
          "כמות מגיעים": guest.attendeesCount ?? "",
          "הגיע לאירוע בפועל": arrived ? "כן" : "לא",
          "כמות שהגיעה בפועל":
            arrived && Number.isFinite(actualCount) && actualCount > 0
              ? actualCount
              : arrived
                ? guest.attendeesCount ?? ""
                : "",
          "רגישות למזון": String(guest.foodSensitivities || "").trim(),
          הערות: String(guest.agentNotes || "").trim()
        };
      });
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "מוזמנים");
      const stamp = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(workbook, `מוזמנים-נבחרים-${stamp}.xlsx`);
    });
  };

  const downloadTemplate = () => {
    import("xlsx").then((XLSX) => {
      const rows = [
        {
          "שם מלא": "ישראל ישראלי",
          טלפון: "0501234567",
          קטגוריה: "צד חתן",
          "כמות אנשים": 2
        }
      ];
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Template");
      XLSX.writeFile(workbook, "guests-template.xlsx");
    });
  };

  const startEdit = (guest) => {
    setEditError("");
    setEditingGuestId(guest._id);
    setEditingValues({
      fullName: guest.fullName || "",
      phone: guest.phone || "",
      status: guest.status,
      attendeesCount: guest.attendeesCount,
      giftAmount: guest.giftAmount || 0,
      guestGroup: getGuestCategory(guest)
    });
  };

  const cancelEdit = () => {
    setEditingGuestId("");
    setEditError("");
  };

  const saveEdit = async (guestId) => {
    setEditError("");
    try {
      await api.patch(`/client/${userId}/guests/${guestId}`, {
        ...editingValues,
        phone: normalizeIsraeliPhone(editingValues.phone)
      });
      setEditingGuestId("");
      setGuestSaveToast("השינוי נשמר בהצלחה");
      window.setTimeout(() => setGuestSaveToast(""), 3200);
      await loadGuests();
    } catch (saveErr) {
      setEditError(saveErr.response?.data?.message || "שמירת העריכה נכשלה");
    }
  };

  const requestDeleteGuest = (guest) => {
    setDeleteConfirm({
      mode: "single",
      guestIds: [guest._id],
      label: guest.fullName || "המוזמן"
    });
  };

  const requestBulkDelete = () => {
    if (!selectedCount) return;
    setDeleteConfirm({
      mode: "bulk",
      guestIds: [...selectedGuestIds],
      label: `${selectedCount} מוזמנים`
    });
  };

  const applyBulkCategory = async () => {
    if (!selectedCount || !bulkCategoryPicked) return;
    const categoryLabel = String(bulkCategoryValue || "").trim() || "ללא קטגוריה";
    const confirmed = window.confirm(
      `להעביר ${selectedCount} מוזמנים מסומנים לקטגוריה «${categoryLabel}»?`
    );
    if (!confirmed) return;

    setBulkCategorySaving(true);
    try {
      const response = await api.post(`/client/${userId}/guests/bulk-category`, {
        guestIds: [...selectedGuestIds],
        guestGroup: String(bulkCategoryValue || "").trim()
      });
      setGuestSaveToast(
        response.data?.message || `עודכנה קטגוריה ל-${selectedCount} מוזמנים`
      );
      window.setTimeout(() => setGuestSaveToast(""), 3200);
      setBulkCategoryValue("");
      setBulkCategoryPicked(false);
      await loadGuests();
    } catch (bulkCategoryErr) {
      setImportError(bulkCategoryErr.response?.data?.message || "עדכון קטגוריה גורף נכשל");
    } finally {
      setBulkCategorySaving(false);
    }
  };

  const applyBulkStatus = async () => {
    if (!isAdminImpersonating || !selectedCount || !bulkStatusValue) return;
    const statusLabel =
      STATUS_OPTIONS.find((option) => option.value === bulkStatusValue)?.label || bulkStatusValue;
    const confirmed = window.confirm(
      `לעדכן את סטטוס ההגעה ל«${statusLabel}» עבור ${selectedCount} מוזמנים מסומנים?`
    );
    if (!confirmed) return;

    setBulkStatusSaving(true);
    try {
      const response = await api.post(`/client/${userId}/guests/bulk-status`, {
        guestIds: [...selectedGuestIds],
        status: bulkStatusValue
      });
      setGuestSaveToast(response.data?.message || `עודכן סטטוס ל-${selectedCount} מוזמנים`);
      window.setTimeout(() => setGuestSaveToast(""), 3200);
      setBulkStatusValue("");
      await loadGuests();
    } catch (bulkStatusErr) {
      setImportError(bulkStatusErr.response?.data?.message || "עדכון סטטוס גורף נכשל");
    } finally {
      setBulkStatusSaving(false);
    }
  };

  const closeDeleteConfirm = () => {
    if (deletingGuests) return;
    setDeleteConfirm(null);
  };

  const confirmDeleteGuests = async () => {
    if (!deleteConfirm?.guestIds?.length) return;
    setDeletingGuests(true);
    try {
      if (deleteConfirm.mode === "single") {
        await api.delete(`/client/${userId}/guests/${deleteConfirm.guestIds[0]}`);
      } else {
        await api.post(`/client/${userId}/guests/bulk-delete`, {
          guestIds: deleteConfirm.guestIds
        });
      }
      setSelectedGuestIds((prev) => {
        const next = new Set(prev);
        deleteConfirm.guestIds.forEach((id) => next.delete(id));
        return next;
      });
      if (editingGuestId && deleteConfirm.guestIds.includes(editingGuestId)) {
        setEditingGuestId("");
      }
      setDeleteConfirm(null);
      await loadGuests();
    } catch (deleteErr) {
      setImportError(deleteErr.response?.data?.message || "מחיקת המוזמנים נכשלה");
      setDeleteConfirm(null);
    } finally {
      setDeletingGuests(false);
    }
  };

  const setConflictChoice = (phone, choice) => {
    setConflictChoices((prev) => ({ ...prev, [phone]: choice }));
  };

  const closeConflictModal = () => {
    setShowConflictModal(false);
    setImportConflicts([]);
    setConflictChoices({});
    setPendingNewGuests([]);
    setPendingImportMeta({ totalCount: 0, failedRows: [], warningRows: [] });
  };

  const applyConflictResolutions = async () => {
    setImportSubmitting(true);
    setImportLoadingStep("יוצר רשומות...");
    setImportError("");
    setImportErrorModal("");
    try {
      const resolutions = importConflicts.map((item) => ({
        phone: item.phone,
        choice: conflictChoices[item.phone] || "keep_existing",
        rowNumber: item.rowNumber,
        excel: item.excel
      }));
      await finalizeImport(pendingNewGuests, resolutions, pendingImportMeta);
      closeConflictModal();
    } catch (resolveErr) {
      const message = resolveErr.response?.data?.message || "שמירת הייבוא נכשלה";
      setImportError(message);
      setImportErrorModal(message);
    } finally {
      setImportSubmitting(false);
      setImportLoadingStep("");
    }
  };

  const copyPublicLink = async () => {
    await navigator.clipboard.writeText(publicLink);
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 1600);
  };

  const renderGuestDetailPanels = (guest) => {
    const showPhoneDetails = hasPhoneRsvpRecord(guest);
    const statusHistory = getGuestStatusHistory(guest);
    if (!statusHistory.length && !showPhoneDetails) return null;

    return (
      <div className="il-guest-detail-panels">
        <GuestRsvpExtrasPanel guest={guest} />
        {statusHistory.length ? (
          <div
            className="il-audit-log il-status-history-log"
            dir="rtl"
            lang="he"
            aria-label="היסטוריית סטטוס הגעה"
          >
            <div className="il-audit-log__header">
              <h2>היסטוריית סטטוס הגעה</h2>
            </div>
            <div className="il-audit-log__table-wrap">
              <table className="il-audit-log__table">
                <thead>
                  <tr>
                    <th scope="col">תאריך ושעה</th>
                    <th scope="col">העדכון</th>
                    <th scope="col">בוצע על ידי</th>
                  </tr>
                </thead>
                <tbody>
                  {statusHistory.map((entry, index) => {
                    const { dateLabel, timeLabel } = formatStatusHistoryDateTime(entry.updatedAt);
                    return (
                      <tr key={`${entry.updatedAt || index}-${entry.status}-${index}`}>
                        <td className="il-audit-log__datetime">
                          <span className="il-audit-log__date">{dateLabel}</span>
                          <span className="il-audit-log__time">{timeLabel}</span>
                        </td>
                        <td className="il-audit-log__description">
                          <StatusHistoryDescription entry={entry} />
                        </td>
                        <td className="il-audit-log__performer">
                          <span className={`il-audit-log__badge ${statusHistoryBadgeClass(entry.source)}`}>
                            {entry.updatedBy || "מערכת"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="il-status-history-mobile-list">
              {statusHistory.map((entry, index) => {
                const { dateLabel, timeLabel } = formatStatusHistoryDateTime(entry.updatedAt);
                return (
                  <li key={`mobile-hist-${entry.updatedAt || index}-${entry.status}-${index}`}>
                    <div className="il-status-history-mobile-list__top">
                      <span className={`il-audit-log__badge ${statusHistoryBadgeClass(entry.source)}`}>
                        {entry.updatedBy || "מערכת"}
                      </span>
                      <span className="il-status-history-mobile-list__time">
                        {dateLabel}
                        {timeLabel ? ` · ${timeLabel}` : ""}
                      </span>
                    </div>
                    <p className="il-status-history-mobile-list__desc">
                      <StatusHistoryDescription entry={entry} />
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {showPhoneDetails ? (
          <div className="il-call-history">
            <div className="il-call-history__header">
              <strong>היסטוריית שיחות טלפוניות (נציג)</strong>
              <span>{getGuestCallHistory(guest).length} ניסיונות</span>
            </div>
            <div className="il-call-history__timeline">
              {getGuestCallHistory(guest).map((entry, index) => (
                <article className="il-call-history__item" key={`${entry.attemptNumber || index}-${index}`}>
                  <span className="il-call-history__marker" aria-hidden="true">
                    {entry.attemptNumber || index + 1}
                  </span>
                  <div className="il-call-history__grid">
                    <div>
                      <span>סבב חיוג</span>
                      <strong>{entry.callRound || entry.attemptNumber || index + 1}</strong>
                    </div>
                    <div>
                      <span>סטטוס שיחה</span>
                      <strong>{formatCallStatusLabel(entry.callStatus)}</strong>
                    </div>
                    <div>
                      <span>תשובת נציג בשיחה</span>
                      <strong>{entry.rsvpStatus || "—"}</strong>
                    </div>
                    <div>
                      <span>כמות אורחים</span>
                      <strong>{entry.attendeesCount ?? "—"}</strong>
                    </div>
                    <div className="il-call-history__notes">
                      <span>הערות נציג</span>
                      <strong>{entry.agentNotes?.trim() || "—"}</strong>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div
      className={
        isManagerEvent
          ? "il-manager-dashboard-embed"
          : "us-client-portal il-client-portal us-dashboard-shell"
      }
      dir="rtl"
      lang="he"
    >
      <div className={isManagerEvent ? undefined : "us-dashboard-content"}>
        <header className="il-dash-header">
          <div className="il-dash-header__main">
            <div className="il-dash-header__intro">
              <h1>{getOwnerGreeting(eventInfo)}</h1>
              <p>ניהול אורחים ואישורי הגעה לאירוע</p>
              <div className="il-dash-header__actions">
                <a
                  className="il-dash-link-btn"
                  href={publicLink}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Eye size={15} aria-hidden="true" />
                  צפייה בהזמנה הדיגיטלית
                </a>
                <Link
                  className="il-dash-link-btn il-dash-link-btn--muted il-audit-log-nav-btn"
                  to={`${basePath}/audit-log`}
                  onClick={() => setUnreadLogCount(0)}
                >
                  לוג עדכונים
                  {unreadLogCount > 0 ? (
                    <span className="il-unread-badge" aria-label={`${unreadLogCount} עדכונים שלא נקראו`}>
                      {unreadLogCount > 99 ? "99+" : unreadLogCount}
                    </span>
                  ) : null}
                </Link>
              </div>
            </div>

            <div className="il-dash-link-card">
              <span className="il-dash-link-card__label">קישור ציבורי</span>
              <div className="il-dash-link-card__row">
                <a className="il-dash-link-card__url" href={publicLink} target="_blank" rel="noreferrer" title={publicLink}>
                  {publicLink}
                </a>
                <button
                  className={`il-dash-copy-btn${linkCopied ? " is-copied" : ""}`}
                  type="button"
                  onClick={copyPublicLink}
                  aria-label={linkCopied ? "הקישור הועתק" : "העתק קישור"}
                >
                  {linkCopied ? "הועתק!" : "העתק קישור"}
                  {linkCopied ? <span className="il-dash-copy-tooltip" role="status">הועתק!</span> : null}
                </button>
              </div>
            </div>
          </div>
        </header>

        <section className="il-analytics" aria-label="סקירת נתוני הגעה">
          <div className="il-analytics__stats">
            <button
              className={`il-metric-card${statusFilter === "all" ? " is-active" : ""}`}
              type="button"
              onClick={() => setStatusFilter("all")}
              aria-pressed={statusFilter === "all"}
            >
              <span className="il-metric-card__label">
                <Users size={15} aria-hidden="true" />
                סה״כ
              </span>
              <strong>
                {displaySummary.totalInvited}
              </strong>
            </button>
            <button
              className={`il-metric-card il-metric-card--coming${statusFilter === "מגיע" ? " is-active" : ""}`}
              type="button"
              onClick={() => setStatusFilter("מגיע")}
              aria-pressed={statusFilter === "מגיע"}
            >
              <span className="il-metric-card__label">
                <Check size={15} aria-hidden="true" />
                מגיעים
              </span>
              <strong>{displaySummary.totalComing}</strong>
            </button>
            {Number(displaySummary.totalArrived || 0) > 0 ? (
              <button
                className={`il-metric-card il-metric-card--arrived${
                  statusFilter === "הגיע לאירוע" ? " is-active" : ""
                }`}
                type="button"
                onClick={() => setStatusFilter("הגיע לאירוע")}
                aria-pressed={statusFilter === "הגיע לאירוע"}
              >
                <span className="il-metric-card__label">
                  <CircleCheck size={15} aria-hidden="true" />
                  הגיעו לאירוע
                </span>
                <strong>{displaySummary.totalArrived}</strong>
              </button>
            ) : null}
            <button
              className={`il-metric-card il-metric-card--not-coming${statusFilter === "לא מגיע" ? " is-active" : ""}`}
              type="button"
              onClick={() => setStatusFilter("לא מגיע")}
              aria-pressed={statusFilter === "לא מגיע"}
            >
              <span className="il-metric-card__label">
                <X size={15} aria-hidden="true" />
                לא מגיעים
              </span>
              <strong>{displaySummary.totalNotComing}</strong>
            </button>
            <button
              className={`il-metric-card il-metric-card--maybe${statusFilter === "אולי" ? " is-active" : ""}`}
              type="button"
              onClick={() => setStatusFilter("אולי")}
              aria-pressed={statusFilter === "אולי"}
            >
              <span className="il-metric-card__label">
                <HelpCircle size={15} aria-hidden="true" />
                אולי
              </span>
              <strong>{displaySummary.totalMaybe}</strong>
            </button>
            <button
              className={`il-metric-card il-metric-card--unknown${statusFilter === "לא ידוע" ? " is-active" : ""}`}
              type="button"
              onClick={() => setStatusFilter("לא ידוע")}
              aria-pressed={statusFilter === "לא ידוע"}
            >
              <span className="il-metric-card__label">
                <Clock size={15} aria-hidden="true" />
                לא ידוע
              </span>
              <strong>{displaySummary.totalUnknown || 0}</strong>
            </button>
          </div>

          <div className="il-analytics__donut" aria-label="אחוז אישורי הגעה">
            <div
              className="il-status-donut"
              style={{ background: buildStatusDonutGradient(displaySummary) }}
              aria-hidden="true"
            >
              <div className="il-status-donut__center">
                <strong>{attendingPercentage}%</strong>
                <span>אישרו הגעה</span>
              </div>
            </div>
          </div>
        </section>

        <div className="il-table-chrome il-mobile-guests-toolbar">
          <div className="il-table-toolbar">
            <div className="il-table-toolbar__primary">
              <button className="us-btn us-btn--primary il-add-guest-btn" type="button" onClick={() => setShowModal(true)}>
                <Plus size={18} aria-hidden="true" />
                <span>הוספת מוזמן</span>
              </button>

              <button
                className="us-btn il-mobile-actions-trigger"
                type="button"
                onClick={() => setMobileActionsOpen(true)}
              >
                <LayoutGrid size={16} aria-hidden="true" />
                פעולות נוספות
              </button>

              <button
                className="us-btn il-contacts-import-btn"
                type="button"
                onClick={openContactsImport}
              >
                <Contact size={16} aria-hidden="true" />
                ייבוא מאנשי קשר
              </button>

              <button
                className="us-btn il-wa-guest-import-btn"
                type="button"
                onClick={() => setShowWhatsAppGuestImportHelp(true)}
              >
                <WhatsAppIcon size={16} />
                העלאת מוזמנים מהוואטסאפ
              </button>

              {SHOW_INTRO_ANIMATION_BUTTON ? (
                <a
                  className="us-btn il-intro-animation-btn"
                  href={INTRO_ANIMATION_WHATSAPP_LINK}
                  target="_blank"
                  rel="noreferrer"
                >
                  <WhatsAppIcon size={16} />
                  צור אנימציית היכרות ואישור הגעה
                </a>
              ) : null}

              <button
                className="us-btn il-broadcast-cta"
                type="button"
                onClick={() =>
                  document.getElementById("il-guest-broadcast-panel")?.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                  })
                }
                disabled={!guests.length}
                title={!guests.length ? "אין מוזמנים לשליחה" : undefined}
              >
                שליחת הודעות
              </button>

              <div className="il-actions-menu" ref={actionsMenuRef}>
                <button
                  className="us-btn il-actions-menu__trigger"
                  type="button"
                  onClick={() => setActionsMenuOpen((open) => !open)}
                  aria-expanded={actionsMenuOpen}
                  aria-haspopup="menu"
                >
                  פעולות נוספות
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
                {actionsMenuOpen ? (
                  <div className="il-actions-menu__panel" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        setShowInvitationEditor(true);
                      }}
                    >
                      עריכת הזמנה ותצוגה חיה
                    </button>
                    <Link
                      role="menuitem"
                      to={`${basePath}/seating`}
                      onClick={() => setActionsMenuOpen(false)}
                    >
                      מערכת הושבה
                    </Link>
                    {isManagerEvent || canManageVendors ? (
                      <Link
                        role="menuitem"
                        to={`${basePath}/vendors`}
                        onClick={() => setActionsMenuOpen(false)}
                      >
                        {isManagerEvent ? "ספקי אירוע" : "ניהול ספקים"}
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      disabled={importChecking || importSubmitting}
                    >
                      {importChecking || importSubmitting ? "מעבד קובץ…" : "העלאת מוזמנים מאקסל"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        openVcfPicker();
                      }}
                    >
                      העלאה מ-.vcf
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        exportGuests();
                      }}
                    >
                      ייצוא לאקסל
                    </button>
                    {selectedCount > 0 ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          exportSelectedGuests();
                        }}
                      >
                        ייצוא נבחרים לאקסל ({selectedCount})
                      </button>
                    ) : null}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        downloadTemplate();
                      }}
                    >
                      הורדת קובץ אקסל לדוגמה
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        refreshGuests();
                      }}
                      disabled={refreshingGuests}
                    >
                      {refreshingGuests ? "מרענן…" : "רענון רשימה"}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            <label className="il-search-field">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                placeholder="חיפוש שם או טלפון…"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                aria-label="חיפוש מוזמנים"
              />
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden-file-input"
              onChange={onImportFile}
            />
            <input
              ref={vcfInputRef}
              type="file"
              accept=".vcf,.vcard,text/vcard,text/x-vcard"
              className="hidden-file-input"
              onChange={onVcfFile}
            />
          </div>

          {importError ? <p className="us-error-message us-error-message--left">{importError}</p> : null}
          {contactsImportToast ? (
            <p className="il-contacts-toast" role="status">
              {contactsImportToast}
            </p>
          ) : null}

          <div className="il-guest-filters il-guest-filters--strip">
            <div className="il-guest-filter-group" role="group" aria-label="סינון לפי סטטוס הגעה">
              <div className="il-status-filter-tabs">
                {visibleStatusFilterOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`il-status-filter-tab${statusFilter === option.value ? " is-active" : ""}`}
                    onClick={() => setStatusFilter(option.value)}
                    aria-pressed={statusFilter === option.value}
                  >
                    <span>{option.label}</span>
                    {option.value !== "all" ? (
                      <span className="il-status-filter-tab__count">
                        {statusFilterCounts[option.value] ?? 0}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>

            <div className="il-guest-filter-group il-guest-filter-group--select">
              <label className="il-guest-filter-label" htmlFor="category-filter">
                קטגוריה
              </label>
              <select
                id="category-filter"
                className={`us-field-input il-category-filter-select${
                  categoryFilter !== CATEGORY_ALL_FILTER ? " is-active" : ""
                }`}
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value={CATEGORY_ALL_FILTER}>כל הקטגוריות</option>
                {categoryOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
                {hasUncategorizedGuests ? (
                  <option value={CATEGORY_NONE_FILTER}>ללא קטגוריה</option>
                ) : null}
              </select>
            </div>

            {sideOptions.length ? (
              <div className="il-guest-filter-group il-guest-filter-group--select">
                <label className="il-guest-filter-label" htmlFor="side-filter">
                  מהצד של
                </label>
                <select
                  id="side-filter"
                  className={`us-field-input il-category-filter-select${
                    activeSideFilter !== "all" ? " is-active" : ""
                  }`}
                  value={activeSideFilter}
                  onChange={(event) => setSideFilter(event.target.value)}
                >
                  <option value="all">הכל</option>
                  {sideOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="il-guest-filter-group il-guest-filter-group--select">
              <label className="il-guest-filter-label" htmlFor="reminder-round-filter">
                סבב שליחה
              </label>
              <select
                id="reminder-round-filter"
                className="us-field-input il-reminder-filter-select"
                value={reminderRoundFilter}
                onChange={(event) => setReminderRoundFilter(event.target.value)}
              >
                {REMINDER_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {isAdminImpersonating ? (
              <div className="il-guest-filter-group il-guest-filter-group--select">
                <label className="il-guest-filter-label" htmlFor="scheduled-guest-filter">
                  נמענים מתוזמנים
                </label>
                <select
                  id="scheduled-guest-filter"
                  className={`us-field-input il-category-filter-select${
                    scheduledGuestFilter !== "all" ? " is-active" : ""
                  }`}
                  value={scheduledGuestFilter}
                  onChange={(event) => setScheduledGuestFilter(event.target.value)}
                >
                  {SCHEDULED_GUEST_FILTER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <p className="il-guest-filter-summary">
              מוצגים <strong>{filteredGuests.length}</strong> מתוך {guests.length}
              {isAdminImpersonating && scheduledGuestFilter !== "all" ? (
                <>
                  {" "}
                  ·{" "}
                  {scheduledGuestFilter === "pending"
                    ? `${scheduledRecipientIndex.pending.size} מתוזמנים ממתינים`
                    : scheduledGuestFilter === "failed"
                      ? `${scheduledRecipientIndex.failed.size} בתזמון שנכשל/חלקי`
                      : `${scheduledRecipientIndex.any.size} בתזמון`}
                </>
              ) : null}
            </p>

            <label className="il-mobile-select-all">
              <input
                type="checkbox"
                aria-label="בחירת כל המוזמנים המוצגים"
                checked={allFilteredSelected}
                onChange={toggleSelectAllFiltered}
                disabled={!filteredGuests.length}
              />
              <span>בחר הכל ({filteredGuests.length})</span>
            </label>
          </div>
        </div>

        <div className="il-guest-action-panels" dir="rtl">
          <section
            id="il-guest-broadcast-panel"
            className="il-guest-action-card il-guest-action-card--send"
            aria-labelledby="il-guest-broadcast-title"
          >
            <div className="il-guest-action-card__head">
              <h2 id="il-guest-broadcast-title">שליחת הודעות</h2>
              <p>שליחה לכל המוזמנים, או רק למי שמסומן בטבלה.</p>
            </div>
            <div className="il-guest-action-card__actions">
              <button
                className="us-btn il-broadcast-cta"
                type="button"
                onClick={openBulkWhatsAppForAll}
                disabled={!guests.length}
              >
                שלח הודעה לכולם
                {guests.length ? ` (${guests.length})` : ""}
              </button>
              <button
                className="us-btn il-broadcast-cta il-broadcast-cta--secondary"
                type="button"
                onClick={openBulkWhatsApp}
                disabled={!selectedCount}
                title={!selectedCount ? "יש לסמן מוזמנים בטבלה" : undefined}
              >
                {selectedCount
                  ? `שלח למסומנים (${selectedCount})`
                  : "שלח למסומנים"}
              </button>
            </div>
          </section>

          <section
            className="il-guest-action-card il-guest-action-card--category"
            aria-labelledby="il-guest-category-title"
          >
            <div className="il-guest-action-card__head">
              <h2 id="il-guest-category-title">קיבוץ וקטגוריות</h2>
              <p>
                {selectedCount
                  ? `שיוך קטגוריה ל-${selectedCount} מוזמנים מסומנים — קיימת או חדשה.`
                  : "סמנו מוזמנים בטבלה כדי לשייך אותם לקטגוריה."}
              </p>
            </div>
            <div className="il-guest-action-card__category">
              <GuestCategoryField
                id="bulk-guest-category"
                label="קטגוריה"
                value={bulkCategoryValue}
                options={categoryOptions}
                selectClassName="us-field-input"
                inputClassName="us-field-input"
                onChange={(next) => {
                  setBulkCategoryValue(next);
                  setBulkCategoryPicked(true);
                }}
              />
              <button
                className="us-btn us-btn--primary"
                type="button"
                onClick={applyBulkCategory}
                disabled={!selectedCount || bulkCategorySaving || !bulkCategoryPicked}
              >
                {bulkCategorySaving
                  ? "מעדכן…"
                  : selectedCount
                    ? `העבר קטגוריה ל-${selectedCount} מסומנים`
                    : "העבר קטגוריה"}
              </button>
            </div>
          </section>
        </div>

        <div className="us-table-wrap">
          <table className="us-guest-table">
            <thead>
              <tr>
                <th className="il-col-check">
                  <input
                    type="checkbox"
                    aria-label="בחירת כל המוזמנים המוצגים"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    disabled={!filteredGuests.length}
                  />
                </th>
                <th className="il-col-expand" aria-label="פרטים" />
                <th>שם מלא</th>
                <th>טלפון</th>
                <th>קטגוריה</th>
                <th>כמה מגיעים</th>
                <th>סכום מתנה</th>
                <th>סטטוס</th>
                {phoneServiceEnabled ? <th>טיפול טלפוני</th> : null}
                <th>סבב שליחה</th>
                <th>מקור</th>
                <th>וואטסאפ</th>
                <th>פעולות</th>
              </tr>
            </thead>
            <tbody>
              {filteredGuests.length === 0 ? (
                <tr>
                  <td colSpan={guestTableColumnCount} className="us-table-empty">
                    {appliedSearch ||
                    statusFilter !== "all" ||
                    reminderRoundFilter !== "all" ||
                    scheduledGuestFilter !== "all" ||
                    categoryFilter !== CATEGORY_ALL_FILTER ||
                    activeSideFilter !== "all"
                      ? "לא נמצאו תוצאות לסינון הנוכחי"
                      : "אין אורחים עדיין"}
                  </td>
                </tr>
              ) : (
                filteredGuests.map((guest) => {
                  const isDetailExpanded = expandedGuestDetailIds.has(guest._id);
                  const showDetailExpand = hasGuestDetailRecord(guest);
                  const phoneTreatment = phoneServiceEnabled
                    ? getPhoneTreatmentBadge(guest, maxPhoneRounds)
                    : null;
                  return (
                    <Fragment key={guest._id}>
                      <tr className={getGuestRowClass(guest.status)}>
                        <td data-label="בחירה" className="il-col-check">
                          <input
                            type="checkbox"
                            aria-label={`בחירת ${guest.fullName}`}
                            checked={selectedGuestIds.has(guest._id)}
                            onChange={() => toggleGuestSelection(guest._id)}
                          />
                        </td>
                        <td data-label="פרטים" className="il-col-expand">
                          {showDetailExpand ? (
                            <button
                              type="button"
                              className={`il-row-expand-btn${isDetailExpanded ? " is-open" : ""}`}
                              onClick={() => toggleGuestDetails(guest._id)}
                              aria-expanded={isDetailExpanded}
                              aria-label={`היסטוריית סטטוס ופרטי שיחות עבור ${guest.fullName}`}
                            >
                              <ChevronDown size={16} aria-hidden="true" />
                            </button>
                          ) : null}
                        </td>
                    <td data-label="שם מלא">
                      {editingGuestId === guest._id ? (
                        <input
                          className="us-inline-input"
                          type="text"
                          value={editingValues.fullName}
                          onChange={(event) =>
                            setEditingValues((prev) => ({ ...prev, fullName: event.target.value }))
                          }
                          required
                        />
                      ) : (
                        <span className="il-guest-name-cell">
                          <span>{guest.fullName}</span>
                          <GuestRsvpExtrasBadges guest={guest} />
                          {!String(guest.phone || "").trim() ? (
                            <span className="il-missing-phone-badge">חסר מספר טלפון</span>
                          ) : null}
                        </span>
                      )}
                    </td>
                    <td data-label="טלפון">
                      {editingGuestId === guest._id ? (
                        <input
                          className="us-inline-input"
                          dir="ltr"
                          value={editingValues.phone}
                          onChange={(event) =>
                            setEditingValues((prev) => ({ ...prev, phone: event.target.value }))
                          }
                        />
                      ) : String(guest.phone || "").trim() ? (
                        <span dir="ltr">{guest.phone}</span>
                      ) : (
                        <span className="il-muted-empty">—</span>
                      )}
                    </td>
                    <td data-label="קטגוריה">
                      {editingGuestId === guest._id ? (
                        <GuestCategoryField
                          id={`edit-category-${guest._id}`}
                          label=""
                          value={editingValues.guestGroup}
                          options={categoryOptions}
                          selectClassName="us-inline-input"
                          inputClassName="us-inline-input"
                          onChange={(next) =>
                            setEditingValues((prev) => ({ ...prev, guestGroup: next }))
                          }
                        />
                      ) : getGuestCategory(guest) ? (
                        <span className="il-guest-category-badge">{getGuestCategory(guest)}</span>
                      ) : (
                        <span className="il-muted-empty">—</span>
                      )}
                    </td>
                    <td data-label="כמה מגיעים">
                      {editingGuestId === guest._id ? (
                        <input
                          className="us-inline-input"
                          type="number"
                          min="0"
                          value={editingValues.attendeesCount}
                          onChange={(event) =>
                            setEditingValues((prev) => ({ ...prev, attendeesCount: Number(event.target.value) }))
                          }
                        />
                      ) : (
                        guest.attendeesCount
                      )}
                    </td>
                    <td data-label="סכום מתנה">
                      {editingGuestId === guest._id ? (
                        <input
                          className="us-inline-input"
                          type="number"
                          min="0"
                          value={editingValues.giftAmount || 0}
                          onChange={(event) =>
                            setEditingValues((prev) => ({ ...prev, giftAmount: Number(event.target.value) }))
                          }
                        />
                      ) : (
                        guest.giftAmount || 0
                      )}
                    </td>
                    <td data-label="סטטוס">
                      {editingGuestId === guest._id ? (
                        <select
                          className="us-inline-input"
                          value={editingValues.status}
                          onChange={(event) => setEditingValues((prev) => ({ ...prev, status: event.target.value }))}
                        >
                          {STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        guest.status
                      )}
                    </td>
                    {phoneTreatment ? (
                      <td data-label="טיפול טלפוני">
                        <span className={`il-phone-treatment-badge is-${phoneTreatment.tone}`}>
                          {phoneTreatment.label}
                        </span>
                      </td>
                    ) : null}
                    <td data-label="סבב שליחה">
                      <ReminderRoundBadge round={getReminderRound(guest)} />
                    </td>
                    <td data-label="מקור">
                      <span>{sourceLabel(guest.source)}</span>
                    </td>
                    <td data-label="וואטסאפ">
                      <div className="il-guest-actions">
                        <IconActionButton
                          as="a"
                          className="il-icon-action--whatsapp"
                          href={getWhatsappLink(guest)}
                          target="_blank"
                          rel="noreferrer"
                          tooltip="וואטסאפ"
                        >
                          <WhatsAppIcon size={18} />
                        </IconActionButton>
                        {buildTelHref(guest.phone) ? (
                          <IconActionButton
                            as="a"
                            className="il-icon-action--phone"
                            href={buildTelHref(guest.phone)}
                            tooltip="חיוג"
                          >
                            <Phone size={16} />
                          </IconActionButton>
                        ) : (
                          <IconActionButton
                            className="il-icon-action--phone is-disabled"
                            tooltip="אין מספר טלפון"
                            disabled
                          >
                            <Phone size={16} />
                          </IconActionButton>
                        )}
                      </div>
                    </td>
                    <td data-label="פעולות">
                      <div className="il-guest-actions">
                        {editingGuestId === guest._id ? (
                          <>
                            <button
                              className="us-btn us-btn--primary"
                              type="button"
                              onClick={() => saveEdit(guest._id)}
                            >
                              שמירה
                            </button>
                            <button className="us-btn" type="button" onClick={cancelEdit}>
                              ביטול
                            </button>
                          </>
                        ) : (
                          <>
                            <IconActionButton tooltip="עריכה" onClick={() => startEdit(guest)}>
                              <Pencil size={16} aria-hidden="true" />
                            </IconActionButton>
                            <IconActionButton
                              className="il-icon-action--danger"
                              tooltip="מחיקה"
                              onClick={() => requestDeleteGuest(guest)}
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </IconActionButton>
                          </>
                        )}
                      </div>
                      {editingGuestId === guest._id && editError ? (
                        <p className="il-inline-edit-error">{editError}</p>
                      ) : null}
                    </td>
                      </tr>
                      {showDetailExpand && isDetailExpanded ? (
                        <tr className="il-guest-detail-row">
                          <td colSpan={guestTableColumnCount}>{renderGuestDetailPanels(guest)}</td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="il-guest-cards" aria-label="רשימת מוזמנים">
          {!filteredGuests.length ? (
            <p className="us-table-empty">
              {appliedSearch ||
              statusFilter !== "all" ||
              reminderRoundFilter !== "all" ||
              scheduledGuestFilter !== "all" ||
              categoryFilter !== CATEGORY_ALL_FILTER ||
              activeSideFilter !== "all"
                ? "לא נמצאו תוצאות לסינון הנוכחי"
                : "אין אורחים עדיין"}
            </p>
          ) : (
            filteredGuests.map((guest) => {
              const isDetailExpanded = expandedGuestDetailIds.has(guest._id);
              return (
                <IlMobileGuestCard
                  key={`mobile-${guest._id}`}
                  guest={guest}
                  selected={selectedGuestIds.has(guest._id)}
                  onToggleSelect={() => toggleGuestSelection(guest._id)}
                  expanded={isDetailExpanded || editingGuestId === guest._id}
                  onToggleExpand={() => {
                    if (editingGuestId === guest._id) return;
                    toggleGuestDetails(guest._id);
                  }}
                  whatsappHref={getWhatsappLink(guest)}
                  telHref={buildTelHref(guest.phone)}
                  sourceText={sourceLabel(guest.source)}
                  onEdit={() => {
                    startEdit(guest);
                    setExpandedGuestDetailIds((prev) => new Set(prev).add(guest._id));
                  }}
                  onDelete={() => requestDeleteGuest(guest)}
                  isEditing={editingGuestId === guest._id}
                  editError={editingGuestId === guest._id ? editError : ""}
                  editFields={
                    editingGuestId === guest._id ? (
                      <div className="il-guest-card__meta-grid">
                        <label className="il-guest-card__meta-item">
                          <span>שם מלא</span>
                          <input
                            className="us-inline-input"
                            type="text"
                            value={editingValues.fullName}
                            onChange={(event) =>
                              setEditingValues((prev) => ({ ...prev, fullName: event.target.value }))
                            }
                          />
                        </label>
                        <label className="il-guest-card__meta-item">
                          <span>טלפון</span>
                          <input
                            className="us-inline-input"
                            dir="ltr"
                            value={editingValues.phone}
                            onChange={(event) =>
                              setEditingValues((prev) => ({ ...prev, phone: event.target.value }))
                            }
                          />
                        </label>
                        <div className="il-guest-card__meta-item il-guest-card__meta-item--category">
                          <GuestCategoryField
                            id={`mobile-edit-category-${guest._id}`}
                            label="קטגוריה"
                            value={editingValues.guestGroup}
                            options={categoryOptions}
                            selectClassName="us-inline-input"
                            inputClassName="us-inline-input"
                            onChange={(next) =>
                              setEditingValues((prev) => ({ ...prev, guestGroup: next }))
                            }
                          />
                        </div>
                        <label className="il-guest-card__meta-item">
                          <span>כמה מגיעים</span>
                          <input
                            className="us-inline-input"
                            type="number"
                            min="0"
                            value={editingValues.attendeesCount}
                            onChange={(event) =>
                              setEditingValues((prev) => ({
                                ...prev,
                                attendeesCount: Number(event.target.value)
                              }))
                            }
                          />
                        </label>
                        <label className="il-guest-card__meta-item">
                          <span>סכום מתנה</span>
                          <input
                            className="us-inline-input"
                            type="number"
                            min="0"
                            value={editingValues.giftAmount || 0}
                            onChange={(event) =>
                              setEditingValues((prev) => ({
                                ...prev,
                                giftAmount: Number(event.target.value)
                              }))
                            }
                          />
                        </label>
                        <label className="il-guest-card__meta-item">
                          <span>סטטוס</span>
                          <select
                            className="us-inline-input"
                            value={editingValues.status}
                            onChange={(event) =>
                              setEditingValues((prev) => ({ ...prev, status: event.target.value }))
                            }
                          >
                            {STATUS_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    ) : null
                  }
                  editActions={
                    editingGuestId === guest._id ? (
                      <div className="il-guest-card__actions">
                        <button className="us-btn us-btn--primary" type="button" onClick={() => saveEdit(guest._id)}>
                          שמירה
                        </button>
                        <button className="us-btn" type="button" onClick={cancelEdit}>
                          ביטול
                        </button>
                      </div>
                    ) : null
                  }
                  detailPanels={renderGuestDetailPanels(guest)}
                  extraTags={<GuestRsvpExtrasBadges guest={guest} />}
                />
              );
            })
          )}
        </div>

        <BottomSheet
          open={mobileActionsOpen}
          onClose={() => setMobileActionsOpen(false)}
          title="פעולות נוספות"
        >
          <div className="il-mobile-actions-list">
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                openBulkWhatsAppForAll();
              }}
              disabled={!guests.length}
            >
              <Users size={16} aria-hidden="true" />
              שלח הודעה לכולם
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                openBulkWhatsApp();
              }}
              disabled={!selectedCount}
            >
              <Users size={16} aria-hidden="true" />
              שלח למסומנים
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                openContactsImport();
              }}
            >
              <Contact size={16} aria-hidden="true" />
              העלאה מאנשי הקשר
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                setShowWhatsAppGuestImportHelp(true);
              }}
            >
              <WhatsAppIcon size={16} />
              העלאת מוזמנים מהוואטסאפ
            </button>
            {SHOW_INTRO_ANIMATION_BUTTON ? (
              <a
                href={INTRO_ANIMATION_WHATSAPP_LINK}
                target="_blank"
                rel="noreferrer"
                onClick={() => setMobileActionsOpen(false)}
              >
                <WhatsAppIcon size={16} />
                צור אנימציית היכרות ואישור הגעה
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                openVcfPicker();
              }}
            >
              <FileText size={16} aria-hidden="true" />
              העלאה מ-.vcf
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                fileInputRef.current?.click();
              }}
              disabled={importChecking || importSubmitting}
            >
              <FileUp size={16} aria-hidden="true" />
              {importChecking || importSubmitting ? "מעבד קובץ…" : "העלאת מוזמנים מאקסל"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                exportGuests();
              }}
            >
              <Download size={16} aria-hidden="true" />
              ייצוא לאקסל
            </button>
            {selectedCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setMobileActionsOpen(false);
                  exportSelectedGuests();
                }}
              >
                <Download size={16} aria-hidden="true" />
                ייצוא נבחרים לאקסל ({selectedCount})
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                downloadTemplate();
              }}
            >
              <Download size={16} aria-hidden="true" />
              הורדת קובץ אקסל לדוגמה
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                refreshGuests();
              }}
              disabled={refreshingGuests}
            >
              <RefreshCw size={16} aria-hidden="true" />
              {refreshingGuests ? "מרענן…" : "רענון רשימה"}
            </button>
            {isManagerEvent ? (
              <>
                <Link to={`${basePath}/seating`} onClick={() => setMobileActionsOpen(false)}>
                  מערכת הושבה
                </Link>
                <Link to={`${basePath}/vendors`} onClick={() => setMobileActionsOpen(false)}>
                  ספקי אירוע
                </Link>
              </>
            ) : null}
          </div>
        </BottomSheet>

        {showConflictModal ? (
          <ExcelDuplicateResolveModal
            conflicts={importConflicts}
            choices={conflictChoices}
            onChoiceChange={setConflictChoice}
            onConfirm={applyConflictResolutions}
            onCancel={closeConflictModal}
            submitting={importSubmitting}
            pendingNewCount={pendingNewGuests.length}
            sourceLabel={sourceLabel}
          />
        ) : null}

        {importChecking || importSubmitting ? (
          <div className="us-modal-backdrop il-import-loading-backdrop" role="alertdialog" aria-modal="true" aria-busy="true">
            <div className="il-import-loading-card">
              <div className="il-import-spinner" aria-hidden="true" />
              <p className="il-import-loading-title">מעבד את הקובץ</p>
              <p className="il-import-loading-step">
                {importLoadingStep || "מעבד את הקובץ ובודק את הנתונים, אנא המתן..."}
              </p>
            </div>
          </div>
        ) : null}

        {importErrorModal ? (
          <div className="us-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="import-error-title">
            <div className="us-modal-card il-import-error-card">
              <h2 className="us-modal-title" id="import-error-title">
                שגיאה בעיבוד הקובץ
              </h2>
              <p className="il-import-error-text">{importErrorModal}</p>
              <div className="us-toolbar mt-4">
                <button
                  className="us-btn us-btn--primary"
                  type="button"
                  onClick={() => setImportErrorModal("")}
                >
                  סגור
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {importSuccessToast ? (
          <div className="il-import-success-toast" role="status" aria-live="polite">
            {importSuccessToast}
          </div>
        ) : null}

        {guestSaveToast ? (
          <div className="il-guest-save-toast" role="status" aria-live="polite">
            <Check size={18} aria-hidden="true" />
            <span>{guestSaveToast}</span>
          </div>
        ) : null}

        {importPreview ? (
          <div className="us-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="meorasim-preview-title">
            <div className="us-modal-card us-import-summary-card">
              <h2 className="us-modal-title" id="meorasim-preview-title">
                ייבוא מאורסים מאורסות
              </h2>
              <p className="us-import-summary-text">
                זוהו {importPreview.validGuests?.length || 0} מוזמנים. כך ימופו השורות הראשונות:
              </p>
              <ul className="us-import-preview__list">
                {(importPreview.previewRows || []).map((row) => (
                  <li key={`preview-${row.rowNumber}-${row.phone}`}>
                    {row.fullName} · {row.phone} · {row.attendeesCount} מגיעים
                    {row.guestGroup ? ` · ${row.guestGroup}` : ""}
                    {row.guestSide ? ` · ${row.guestSide}` : ""}
                    {` · ${row.status}`}
                  </li>
                ))}
              </ul>
              <div className="us-toolbar mt-4">
                <button className="us-btn us-btn--primary" type="button" onClick={confirmMeorasimImport}>
                  ייבוא
                </button>
                <button className="us-btn" type="button" onClick={() => setImportPreview(null)}>
                  ביטול
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {importSummary ? (
          <div className="us-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="import-summary-title">
            <div className="us-modal-card us-import-summary-card">
              <h2 className="us-modal-title" id="import-summary-title">
                הקובץ נטען בהצלחה!
              </h2>
              <p className="us-import-summary-text">
                {Number(importSummary.insertedCount || 0) > 0
                  ? `התווספו ${importSummary.insertedCount} מוזמנים.`
                  : null}
                {Number(importSummary.insertedCount || 0) > 0 && Number(importSummary.uploadedCount || 0) > 0
                  ? " "
                  : null}
                סך הכל הועלו בהצלחה:{" "}
                <strong>
                  {importSummary.uploadedCount} מתוך {importSummary.totalCount}
                </strong>{" "}
                מוזמנים.
              </p>
              {importSummary.format === "meorasim" && importSummary.previewRows?.length ? (
                <ul className="us-import-preview__list">
                  {importSummary.previewRows.map((row) => (
                    <li key={`saved-preview-${row.rowNumber}-${row.phone}`}>
                      {row.fullName} · {row.phone} · {row.attendeesCount} מגיעים
                      {row.guestGroup ? ` · ${row.guestGroup}` : ""}
                      {row.guestSide ? ` · ${row.guestSide}` : ""}
                      {` · ${row.status}`}
                    </li>
                  ))}
                </ul>
              ) : null}
              {importSummary.failedRows?.length ? (
                <div className="us-import-failed">
                  <p className="us-import-failed__title">השורות הבאות לא עלו למערכת:</p>
                  <ul className="us-import-failed__list">
                    {importSummary.failedRows.map((item, index) => (
                      <li key={`fail-${item.rowNumber}-${item.reason}-${index}`}>{formatFailedRowLabel(item)}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="us-import-summary-ok">כל השורות התקינות נשמרו בהצלחה.</p>
              )}
              {importSummary.warningRows?.length ? (
                <div className="us-import-warnings">
                  <p className="us-import-warnings__title">שימו לב — השורות הבאות עלו, אך כדאי לוודא את המספר:</p>
                  <ul className="us-import-warnings__list">
                    {importSummary.warningRows.map((item, index) => (
                      <li key={`warn-${item.rowNumber}-${item.reason}-${index}`}>{formatFailedRowLabel(item)}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="us-toolbar mt-4">
                <button className="us-btn us-btn--primary" type="button" onClick={() => setImportSummary(null)}>
                  סגור
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {showModal ? (
          <div className="us-modal-backdrop" role="presentation">
            <form className="us-modal-card" onSubmit={addManualGuest}>
              <h2 className="us-modal-title">הוספת רשומה ידנית</h2>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="us-field-label" htmlFor="manual-fullName">
                    שם מלא
                  </label>
                  <input
                    id="manual-fullName"
                    className="us-field-input"
                    name="fullName"
                    value={manualGuest.fullName}
                    onChange={onManualChange}
                    required
                  />
                </div>
                <div>
                  <label className="us-field-label" htmlFor="manual-phone">
                    טלפון
                  </label>
                  <input
                    id="manual-phone"
                    className="us-field-input"
                    name="phone"
                    type="tel"
                    dir="ltr"
                    value={manualGuest.phone}
                    onChange={onManualChange}
                    required
                  />
                </div>
                <GuestCategoryField
                  id="manual-guestGroup"
                  label="קטגוריה"
                  value={manualGuest.guestGroup}
                  options={categoryOptions}
                  onChange={(next) => setManualGuest((prev) => ({ ...prev, guestGroup: next }))}
                />
                <div>
                  <label className="us-field-label" htmlFor="manual-attendeesCount">
                    כמות מגיעים
                  </label>
                  <input
                    id="manual-attendeesCount"
                    className="us-field-input"
                    name="attendeesCount"
                    type="number"
                    min="0"
                    value={manualGuest.attendeesCount}
                    onChange={onManualChange}
                    required
                  />
                </div>
                <div>
                  <label className="us-field-label" htmlFor="manual-giftAmount">
                    סכום מתנה (₪)
                  </label>
                  <input
                    id="manual-giftAmount"
                    className="us-field-input"
                    name="giftAmount"
                    type="number"
                    min="0"
                    value={manualGuest.giftAmount}
                    onChange={onManualChange}
                  />
                </div>
                <div>
                  <span className="us-field-label">סטטוס</span>
                  <div className="il-status-group mt-2" role="group" aria-label="סטטוס">
                    {STATUS_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={`il-status-btn ${manualGuest.status === option.value ? "is-selected" : ""}`}
                        onClick={() => setManualStatus(option.value)}
                        aria-pressed={manualGuest.status === option.value}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="us-toolbar mt-4">
                <button className="us-btn us-btn--primary" type="submit">
                  שמירה
                </button>
                <button className="us-btn" type="button" onClick={() => setShowModal(false)}>
                  ביטול
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {showWhatsAppGuestImportHelp ? (
          <div className="us-modal-backdrop" role="presentation">
            <div
              className="us-modal-card il-bulk-whatsapp-modal il-wa-guest-import-modal"
              role="dialog"
              aria-labelledby="wa-guest-import-title"
            >
              <h2 id="wa-guest-import-title" className="us-modal-title">
                לעלות מוזמנים גם מהוואטסאפ!!
              </h2>
              <div className="il-wa-guest-import-copy">
                <p>כן כן, פשוט וקל.</p>
                <p>שלחו הודעה למספר:</p>
                <a
                  className="il-wa-guest-import-phone"
                  href="https://wa.me/972585915109"
                  target="_blank"
                  rel="noreferrer"
                  dir="ltr"
                >
                  0585915109
                </a>
                <p>
                  הבוט ישאל אתכם לאיזה מספר טלפון לקשר את האירוע — וזהו. מתחילים לשלוח את אנשי
                  הקשר לבוט של מומו בוואטסאפ, והוא כבר יעלה לכם את המוזמנים למערכת.
                </p>
                <p>
                  <strong>בהצלחה!</strong>
                </p>
                <p>
                  כל שאלה ניתן לפנות למנהל המערכת בוואטסאפ{" "}
                  <a
                    href="https://wa.me/972553193433"
                    target="_blank"
                    rel="noreferrer"
                    dir="ltr"
                  >
                    0553193433
                  </a>
                </p>
              </div>
              <div className="us-toolbar mt-4">
                <a
                  className="us-btn us-btn--primary"
                  href="https://wa.me/972585915109"
                  target="_blank"
                  rel="noreferrer"
                >
                  פתיחת וואטסאפ
                </a>
                <button
                  className="us-btn"
                  type="button"
                  onClick={() => setShowWhatsAppGuestImportHelp(false)}
                >
                  סגירה
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {showBulkWhatsApp ? (
          <div className="us-modal-backdrop" role="presentation">
            <form className="us-modal-card il-bulk-whatsapp-modal" onSubmit={sendBulkWhatsApp}>
              <h2 className="us-modal-title">תפוצה רחבה — WhatsApp</h2>
              <p className="il-bulk-whatsapp-intro">
                על מנת לשלוח הודעות אישורי הגעה בתפוצה רחבה יש לרכוש קופון. פנו למנהל המערכת או בטלפון{" "}
                <a
                  href={buildWhatsAppCouponPurchaseUrl({
                    event: eventInfo,
                    eventId: userId
                  })}
                  target="_blank"
                  rel="noreferrer"
                  dir="ltr"
                >
                  {MOMOEVENT_SUPPORT_PHONE}
                </a>
                {" · "}
                <a
                  href={buildWhatsAppCouponPurchaseUrl({
                    event: eventInfo,
                    eventId: userId
                  })}
                  target="_blank"
                  rel="noreferrer"
                >
                  לחצו כאן
                </a>
                .
                <br />
                <strong>שימו לב:</strong> המספר נשלח מחברת momoEVENT.
                <br />
                המספר נשלח מחברת מומו. ניתן לשלוח את ההזמנות באופן חינמי מהווצאפ האישי שלכם על ידי לחיצה על האייקון ווצאפ.
              </p>
              {whatsappQuotas.length || whatsappQuota ? (
                <div className="il-bulk-whatsapp-quota">
                  <p style={{ margin: 0 }}>ניתן לבחור קופון מההצעות למטה או להזין קוד ידנית.</p>
                </div>
              ) : null}
              <div className="mt-4 space-y-4">
                {!(isAdminImpersonating && broadcastSendMode === "schedule") ? (
                  <CouponCodeField
                    userId={userId}
                    value={paymentCode}
                    onChange={setPaymentCode}
                    coupons={whatsappQuotas}
                    label="קוד רכישה / קופון"
                    hint="הזינו את הקוד שקיבלתם מהמנהל או בחרו מקופון פעיל"
                    placeholder="הזינו את הקוד שקיבלתם מהמנהל"
                    id="bulk-payment-code"
                    required
                    autoSelectFirst
                  />
                ) : null}
                <div>
                  <div className="il-bulk-whatsapp-editor-head">
                    <label className="us-field-label" htmlFor="wa-welcome-paragraph">
                      {isConferenceEventType(eventInfo?.eventType)
                        ? "תצוגת הודעת ההזמנה"
                        : "עריכת הודעת ההזמנה"}
                    </label>
                    {inviteCopySaveState === "saving" ? (
                      <span className="il-bulk-whatsapp-save-hint">שומר…</span>
                    ) : null}
                    {inviteCopySaveState === "saved" ? (
                      <span className="il-bulk-whatsapp-save-hint is-saved">נשמר</span>
                    ) : null}
                    {inviteCopySaveState === "error" ? (
                      <span className="il-bulk-whatsapp-save-hint is-error">שמירה נכשלה</span>
                    ) : null}
                  </div>
                  <IlWhatsAppInviteEditor
                    eventId={userId}
                    origin={window.location.origin}
                    value={inviteCopy}
                    onChange={onInviteCopyChange}
                    event={eventInfo || {}}
                    templateId={eventInfo?.whatsappInviteTemplate || ""}
                    conferenceMode={isConferenceEventType(eventInfo?.eventType)}
                  />
                </div>
                <p className="il-bulk-whatsapp-selected">
                  נבחרו לשליחה: <strong>{selectedCount}</strong>{" "}
                  {isConferenceEventType(eventInfo?.eventType) ? "משתתפים" : "מוזמנים"}
                </p>

                {isAdminImpersonating ? (
                  <div className="il-bulk-schedule-panel" role="group" aria-label="תזמון שליחה (מצב אדמין)">
                    <p className="il-bulk-schedule-panel__title">תזמון שליחה (זמין במצב אדמין בלבד)</p>
                    <div className="il-bulk-schedule-mode">
                      <label className="il-bulk-schedule-mode__option">
                        <input
                          type="radio"
                          name="broadcast-send-mode"
                          value="now"
                          checked={broadcastSendMode === "now"}
                          onChange={() => setBroadcastSendMode("now")}
                        />
                        שליחה מיידית
                      </label>
                      <label className="il-bulk-schedule-mode__option">
                        <input
                          type="radio"
                          name="broadcast-send-mode"
                          value="schedule"
                          checked={broadcastSendMode === "schedule"}
                          onChange={() => setBroadcastSendMode("schedule")}
                        />
                        תזמון שליחה לתאריך ושעה
                      </label>
                    </div>
                    {broadcastSendMode === "schedule" ? (
                      <div className="il-bulk-schedule-fields">
                        <div className="il-bulk-schedule-when">
                          <label className="us-field-label" htmlFor="bulk-broadcast-scheduled-at">
                            מועד השליחה (תאריך ושעה)
                          </label>
                          <input
                            id="bulk-broadcast-scheduled-at"
                            className="us-admin-field-input"
                            type="datetime-local"
                            value={broadcastScheduledAt}
                            onChange={(changeEvent) => setBroadcastScheduledAt(changeEvent.target.value)}
                            required
                          />
                        </div>
                        <div className="il-bulk-schedule-coupon">
                          <p className="il-bulk-schedule-coupon__notice" role="note">
                            חובה לבחור קופון לפני אישור התזמון. הקופון יחויב מיד באישור התזמון
                            (לא רק בשעת השליחה).
                          </p>
                          <CouponCodeField
                            userId={userId}
                            value={paymentCode}
                            onChange={setPaymentCode}
                            coupons={whatsappQuotas}
                            label="קופון לתזמון"
                            hint="בחרו קופון פעיל עם יתרה מספקת למספר המוזמנים שנבחרו"
                            placeholder="בחרו או הזינו קוד קופון"
                            id="bulk-schedule-payment-code"
                            required
                            autoSelectFirst
                          />
                          {!String(paymentCode || "").trim() ? (
                            <p className="il-bulk-schedule-coupon__missing" role="status">
                              לא נבחר קופון — לא ניתן לאשר תזמון בלי קופון.
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    <div className="il-bulk-schedule-list">
                      <div className="il-bulk-schedule-list__head">
                        <h3>תזמונים ממתינים לאירוע זה</h3>
                        <button
                          type="button"
                          className="us-btn us-btn--ghost"
                          onClick={loadScheduledBroadcasts}
                          disabled={scheduledBroadcastsLoading}
                        >
                          {scheduledBroadcastsLoading ? "מרענן…" : "רענון"}
                        </button>
                      </div>
                      {scheduledBroadcastsLoading && !scheduledBroadcasts.length ? (
                        <p className="il-bulk-schedule-empty">טוען תזמונים…</p>
                      ) : null}
                      {!scheduledBroadcastsLoading && !scheduledBroadcasts.length ? (
                        <p className="il-bulk-schedule-empty">אין תזמונים שמורים לאירוע זה</p>
                      ) : null}
                      {scheduledBroadcasts.length ? (
                        <div className="il-bulk-schedule-table-wrap">
                          <table className="il-bulk-schedule-table">
                            <thead>
                              <tr>
                                <th>מועד</th>
                                <th>נמענים</th>
                                <th>נשלח</th>
                                <th>תבנית</th>
                                <th>סטטוס</th>
                                <th>פעולה</th>
                              </tr>
                            </thead>
                            <tbody>
                              {scheduledBroadcasts.map((row) => {
                                const rowId = String(row.id);
                                const expanded = expandedScheduleIds.has(rowId);
                                const recipientIds = Array.isArray(row.recipientList)
                                  ? row.recipientList.map((id) => String(id))
                                  : [];
                                const recipientCount =
                                  row.recipientCount ?? recipientIds.length ?? 0;
                                const sentCount = Number(row.sentCount || 0);
                                const statusUpper = String(row.status || "").toUpperCase();
                                const focusFilter =
                                  statusUpper === "FAILED" ||
                                  (statusUpper === "COMPLETED" && sentCount < recipientCount)
                                    ? "failed"
                                    : statusUpper === "PENDING" || statusUpper === "PROCESSING"
                                      ? "pending"
                                      : "any";
                                return (
                                  <Fragment key={rowId}>
                                    <tr>
                                      <td>
                                        {row.scheduledAt
                                          ? new Date(row.scheduledAt).toLocaleString("he-IL")
                                          : "—"}
                                      </td>
                                      <td>{recipientCount}</td>
                                      <td>
                                        {statusUpper === "COMPLETED" || statusUpper === "FAILED"
                                          ? `${sentCount}/${recipientCount}`
                                          : "—"}
                                      </td>
                                      <td>
                                        <code className="il-bulk-schedule-template">
                                          {row.templateId || "standard"}
                                        </code>
                                      </td>
                                      <td>
                                        <span
                                          className={`il-bulk-schedule-status il-bulk-schedule-status--${String(
                                            row.status || ""
                                          ).toLowerCase()}`}
                                        >
                                          {formatBroadcastScheduleStatus(row.status)}
                                        </span>
                                        {row.lastError ? (
                                          <div className="il-bulk-schedule-error" title={row.lastError}>
                                            {row.lastError}
                                          </div>
                                        ) : null}
                                      </td>
                                      <td>
                                        <div className="il-bulk-schedule-actions">
                                          <button
                                            type="button"
                                            className="us-btn us-btn--ghost"
                                            onClick={() =>
                                              setExpandedScheduleIds((prev) => {
                                                const next = new Set(prev);
                                                if (next.has(rowId)) next.delete(rowId);
                                                else next.add(rowId);
                                                return next;
                                              })
                                            }
                                          >
                                            {expanded ? "הסתר נמענים" : "הצג נמענים"}
                                          </button>
                                          <button
                                            type="button"
                                            className="us-btn us-btn--ghost"
                                            onClick={() => focusScheduledRecipients(row, focusFilter)}
                                          >
                                            סנן ברשימה
                                          </button>
                                          {row.status === "PENDING" ? (
                                            <button
                                              type="button"
                                              className="us-btn us-btn--ghost il-bulk-schedule-cancel"
                                              disabled={cancellingScheduleId === row.id}
                                              onClick={() => cancelScheduledBroadcast(row.id)}
                                            >
                                              {cancellingScheduleId === row.id
                                                ? "מבטל…"
                                                : "ביטול תזמון"}
                                            </button>
                                          ) : null}
                                        </div>
                                      </td>
                                    </tr>
                                    {expanded ? (
                                      <tr className="il-bulk-schedule-recipients-row">
                                        <td colSpan={6}>
                                          <div className="il-bulk-schedule-recipients">
                                            <p>
                                              נמענים בתזמון זה ({recipientIds.length}):
                                            </p>
                                            <ul>
                                              {recipientIds.map((guestId) => (
                                                <li key={guestId}>
                                                  {guestNameById.get(guestId) || guestId}
                                                </li>
                                              ))}
                                            </ul>
                                          </div>
                                        </td>
                                      </tr>
                                    ) : null}
                                  </Fragment>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {!bulkWhatsAppError && getMissingBitLinkMessage(eventInfo || {}) ? (
                  <div className="il-bulk-whatsapp-alert" role="alert">
                    <strong>לא נשמר קישור לביט</strong>
                    <p>{getMissingBitLinkMessage(eventInfo || {})}</p>
                  </div>
                ) : null}
                {bulkWhatsAppError ? (
                  <div className="il-bulk-whatsapp-alert" role="alert">
                    <strong>
                      {isAdminImpersonating && broadcastSendMode === "schedule"
                        ? "תזמון נכשל"
                        : getMissingBitLinkMessage(eventInfo || {})
                          ? "לא נשמר קישור לביט"
                          : "שליחה נכשלה"}
                    </strong>
                    <p>{bulkWhatsAppError}</p>
                  </div>
                ) : null}
                {bulkWhatsAppResult ? (
                  <div className="il-bulk-whatsapp-success-box" role="status">
                    <p>{bulkWhatsAppResult}</p>
                  </div>
                ) : null}
                {bulkSkippedNoPhone.length > 0 ? (
                  <div className="il-bulk-whatsapp-skipped" role="status">
                    <p>לא נשלחו הודעות לאורחים הבאים מכיוון שחסר מספר טלפון:</p>
                    <ul>
                      {bulkSkippedNoPhone.map((name) => (
                        <li key={name}>{name}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
              <div className="us-toolbar mt-4">
                <button
                  className="us-btn il-bulk-send-btn"
                  type="submit"
                  disabled={
                    bulkWhatsAppSending ||
                    !selectedCount ||
                    (isAdminImpersonating &&
                      broadcastSendMode === "schedule" &&
                      !String(paymentCode || "").trim())
                  }
                  title={
                    isAdminImpersonating &&
                    broadcastSendMode === "schedule" &&
                    !String(paymentCode || "").trim()
                      ? "יש לבחור קופון לפני אישור התזמון"
                      : undefined
                  }
                >
                  {bulkWhatsAppSending
                    ? isAdminImpersonating && broadcastSendMode === "schedule"
                      ? "מתזמן…"
                      : "שולח…"
                    : isAdminImpersonating && broadcastSendMode === "schedule"
                      ? `אישור תזמון ל-${selectedCount} מוזמנים (עם קופון)`
                      : `שליחה ל-${selectedCount} מוזמנים`}
                </button>
                <button className="us-btn" type="button" onClick={closeBulkWhatsApp}>
                  סגירה
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {showImmediateSendConfirm ? (
          <div className="us-modal-backdrop il-immediate-send-confirm-backdrop" role="presentation">
            <div
              className="us-modal-card il-immediate-send-confirm"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="immediate-send-confirm-title"
              aria-describedby="immediate-send-confirm-desc"
            >
              <h2 id="immediate-send-confirm-title" className="us-modal-title">
                אזהרה — שליחה מיידית
              </h2>
              <p id="immediate-send-confirm-desc" className="il-immediate-send-confirm__text">
                האם אתה בטוח שברצונך לשלוח ל־
                <strong>{selectedCount}</strong> רשומות{" "}
                <strong className="il-immediate-send-confirm__now">מיידית</strong>?
              </p>
              <p className="il-immediate-send-confirm__hint">
                אם התכוונת לתזמון — לחץ ביטול ובחר «תזמון שליחה לתאריך ושעה».
              </p>
              <div className="us-toolbar mt-4">
                <button
                  className="us-btn il-bulk-send-btn"
                  type="button"
                  disabled={bulkWhatsAppSending}
                  onClick={executeBulkWhatsAppSend}
                >
                  {bulkWhatsAppSending ? "שולח…" : "שלח מיידית"}
                </button>
                <button
                  className="us-btn"
                  type="button"
                  disabled={bulkWhatsAppSending}
                  onClick={() => setShowImmediateSendConfirm(false)}
                >
                  ביטול
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {selectedCount > 0 ? (
          <div className="il-bulk-action-bar" role="region" aria-label="פעולות קבוצתיות">
            <p className="il-bulk-action-bar-text">
              נבחרו <strong>{selectedCount}</strong> מוזמנים
            </p>
            <div className="il-bulk-action-bar-actions">
              {isAdminImpersonating ? (
                <div className="il-bulk-status-change" role="group" aria-label="שינוי סטטוס גורף">
                  <label className="il-bulk-status-change__label" htmlFor="bulk-guest-status">
                    שינוי סטטוס הגעה
                  </label>
                  <select
                    id="bulk-guest-status"
                    className="il-bulk-status-change__select"
                    value={bulkStatusValue}
                    onChange={(event) => setBulkStatusValue(event.target.value)}
                    disabled={bulkStatusSaving}
                  >
                    <option value="">בחרו סטטוס…</option>
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <button
                    className="us-btn il-bulk-send-btn"
                    type="button"
                    onClick={applyBulkStatus}
                    disabled={bulkStatusSaving || !bulkStatusValue}
                  >
                    {bulkStatusSaving
                      ? "מעדכן…"
                      : `עדכן סטטוס ל-${selectedCount} מסומנים`}
                  </button>
                </div>
              ) : null}
              <button
                className="us-btn il-btn-danger"
                type="button"
                onClick={requestBulkDelete}
              >
                מחק {selectedCount} מוזמנים
              </button>
              <button
                className="us-btn"
                type="button"
                onClick={() => {
                  setSelectedGuestIds(new Set());
                  setBulkCategoryValue("");
                  setBulkCategoryPicked(false);
                }}
              >
                ביטול בחירה
              </button>
            </div>
          </div>
        ) : null}

        {deleteConfirm ? (
          <div className="us-modal-backdrop" role="presentation">
            <div className="us-modal-card" role="alertdialog" aria-modal="true" aria-labelledby="delete-guests-title">
              <h2 id="delete-guests-title" className="us-modal-title">
                אישור מחיקה
              </h2>
              <p className="us-login-subtitle us-login-subtitle--left">
                {deleteConfirm.mode === "single"
                  ? `למחוק את המוזמן "${deleteConfirm.label}"? לא ניתן לבטל פעולה זו.`
                  : `למחוק ${deleteConfirm.label} שנבחרו? לא ניתן לבטל פעולה זו.`}
              </p>
              <div className="us-toolbar mt-4">
                <button
                  className="us-btn il-btn-danger"
                  type="button"
                  disabled={deletingGuests}
                  onClick={confirmDeleteGuests}
                >
                  {deletingGuests ? "מוחק…" : "מחיקה"}
                </button>
                <button
                  className="us-btn"
                  type="button"
                  disabled={deletingGuests}
                  onClick={closeDeleteConfirm}
                >
                  ביטול
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {manualDuplicateModal ? (
          <GuestDuplicateReplaceModal
            phone={normalizeIsraeliPhone(manualGuest.phone)}
            existing={manualDuplicateModal.existing}
            incoming={manualDuplicateModal.incoming}
            submitting={manualDuplicateSubmitting}
            onConfirm={confirmManualDuplicateReplace}
            onCancel={() => setManualDuplicateModal(null)}
          />
        ) : null}

        {showContactsImport ? (
          <ContactImportModal
            userId={userId}
            existingGuests={guests}
            initialRows={contactsImportInitialRows}
            initialError={contactsImportInitialError}
            onClose={closeContactsImport}
            onRequestExcelImport={() => fileInputRef.current?.click()}
            importContacts={importContactsFromPicker}
            onImported={(result) => {
              const inserted = Number(result.insertedCount || 0);
              const replaced = Number(result.replacedCount || 0);
              const parts = [];
              if (inserted > 0) parts.push(`יובאו ${inserted}`);
              if (replaced > 0) parts.push(`הוחלפו ${replaced}`);
              setContactsImportToast(
                parts.length ? `${parts.join(", ")} מוזמנים מאנשי קשר` : "ייבוא אנשי קשר הושלם"
              );
              window.setTimeout(() => setContactsImportToast(""), 2800);
            }}
          />
        ) : null}

        {showInvitationEditor && eventInfo ? (
          <IlInvitationEditor
            userId={userId}
            eventInfo={eventInfo}
            onClose={() => setShowInvitationEditor(false)}
            onSaved={(updatedEvent) => {
              setEventInfo(updatedEvent);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
