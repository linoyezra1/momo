import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Ban, Check, Copy, LogIn, Pencil, StickyNote, Trash2, Undo2, X } from "lucide-react";
import api from "../api";
import AdminWhatsAppFailures from "../components/AdminWhatsAppFailures.jsx";
import AdminWhatsAppBilling from "../components/AdminWhatsAppBilling.jsx";
import AdminGlobalFailuresReport from "../components/AdminGlobalFailuresReport.jsx";
import AdminProfitReport from "../components/AdminProfitReport.jsx";
import VenueAutocomplete from "../components/VenueAutocomplete.jsx";
import { clearAdminToken } from "../utils/adminAuth";
import { setImpersonationSession } from "../utils/impersonation";
import { buildClientOnboardingMessage } from "../utils/clientOnboardingMessage";
import { formatIsraeliDate, parseIsoDateParts } from "../utils/dateFormat";
import { getCeremonyLabel, isCoupleEventType, isConferenceEventType } from "../utils/eventTypeWording";
import { getEventCoverSrc, uploadEventCover } from "../utils/eventCover.js";
import {
  deriveWhatsAppFlagsFromTemplate,
  resolveWhatsAppInviteTemplateFromFlags,
  WHATSAPP_INVITE_TEMPLATE_OPTIONS
} from "../utils/whatsappInviteTemplates.js";
import "../us/admin-portal.css";

const ADMIN_NAV_ITEMS = [
  { id: "clients", label: "לקוחות" },
  { id: "archive", label: "ארכיון" },
  { id: "notRelevant", label: "לא רלוונטים" },
  { id: "agents", label: "סוכנים" },
  { id: "managers", label: "מנהלי אירוע" },
  { id: "failures", label: "דוחות כשלים" },
  { id: "profit", label: "דוחות רווח" }
];

function isClientNotRelevant(client) {
  return client?.notRelevant === true;
}

const PACKAGE_TYPE_OPTIONS = [
  { value: "custom", label: "התאמה אישית" },
  { value: "digital", label: "דיגיטל" },
  { value: "vip_2_rounds", label: "VIP — 2 סבבים" },
  { value: "vip_4_rounds", label: "VIP — 4 סבבים" }
];

const DEAL_PAYMENT_METHOD_OPTIONS = [
  { value: "bit", label: "ביט" },
  { value: "paybox", label: "פייבוקס" },
  { value: "bank_transfer", label: "העברה בנקאית" },
  { value: "cash", label: "מזומן" },
  { value: "other", label: "אחר" }
];

const FEATURE_CHECKBOXES = [
  { key: "whatsappRound1", label: "וואטסאפ — סבב 1" },
  { key: "whatsappRound2", label: "וואטסאפ — סבב 2" },
  { key: "phoneCallsRound1", label: "שיחות טלפון — סבב 1" },
  { key: "phoneCallsRound2", label: "שיחות טלפון — סבב 2" },
  { key: "phoneCallsRound3", label: "שיחות טלפון — סבב 3" },
  { key: "phoneCallsRound4", label: "שיחות טלפון — סבב 4" },
  { key: "eventDayReminder", label: "תזכורת ביום האירוע" },
  { key: "eventDayTableNumber", label: "שליחת מספר שולחן ביום האירוע (WhatsApp / דיילת)" },
  { key: "thankYouMessage", label: "הודעת תודה" }
];

function defaultDealDraft() {
  return {
    packageType: "custom",
    includedFeatures: {
      whatsappRound1: true,
      whatsappRound2: false,
      isPremiumWhatsappButtonsEnabled: false,
      isPremiumWhatsappCardEnabled: false,
      whatsappInviteTemplate: "standard",
      phoneCallsRound1: false,
      phoneCallsRound2: false,
      phoneCallsRound3: false,
      phoneCallsRound4: false,
      eventDayReminder: true,
      eventDayTableNumber: false,
      canSendTableWhatsApp: false,
      thankYouMessage: true
    },
    marketingSource: "",
    paymentAmount: "",
    paymentMethod: "other",
    adminNotes: "",
    packageDescription: "",
    packagePrice: "",
    couponCode: "",
    agentNotes: ""
  };
}

function dealDraftFromClient(client) {
  const deal = client?.deal || {};
  const features = { ...defaultDealDraft().includedFeatures, ...(deal.includedFeatures || {}) };
  // Prefer deal template (what admin edits in this panel), then event.
  const templateId = resolveWhatsAppInviteTemplateFromFlags({
    whatsappInviteTemplate: features.whatsappInviteTemplate,
    dealWhatsappInviteTemplate: client?.event?.whatsappInviteTemplate,
    isPremiumWhatsappCardEnabled:
      features.isPremiumWhatsappCardEnabled === true ||
      client?.event?.isPremiumWhatsappCardEnabled === true,
    isPremiumWhatsappButtonsEnabled:
      features.isPremiumWhatsappButtonsEnabled === true ||
      client?.event?.isPremiumWhatsappButtonsEnabled === true
  });
  Object.assign(features, deriveWhatsAppFlagsFromTemplate(templateId));
  const amount =
    deal.paymentAmount != null && deal.paymentAmount !== ""
      ? deal.paymentAmount
      : client?.payment?.amountPaid;
  return {
    packageType: deal.packageType || "custom",
    includedFeatures: features,
    marketingSource: deal.marketingSource || "",
    paymentAmount: amount === 0 || amount == null ? "" : String(amount),
    paymentMethod: deal.paymentMethod || "other",
    adminNotes: deal.adminNotes || "",
    packageDescription: deal.packageDescription || "",
    packagePrice:
      deal.packagePrice === 0 || deal.packagePrice == null ? "" : String(deal.packagePrice),
    couponCode: deal.couponCode || "",
    agentNotes: deal.agentNotes || ""
  };
}

const initialForm = {
  username: "",
  password: "",
  contactPhone: "",
  eventType: "חתונה",
  groomName: "",
  brideName: "",
  batMitzvahName: "",
  parentName1: "",
  parentName2: "",
  organizerName: "",
  conferenceBrandName: "",
  socialHandle: "",
  locationAddress: "",
  parkingDetails: "",
  websiteUrl: "",
  venueName: "",
  city: "",
  streetAndNumber: "",
  eventDate: "",
  eventDateHebrew: "",
  eventTime: "",
  receptionTime: "",
  maxPhoneRounds: 0,
  whatsappInviteTemplate: "standard",
  isPremiumWhatsappButtonsEnabled: false,
  isPremiumWhatsappCardEnabled: false,
  transportationEnabled: false,
  transportationWhatsAppLink: "",
  showWazeButton: false,
  bitLinkBride: "",
  bitLinkGroom: "",
  bitLinkUnisex: "",
  payboxLink: "",
  foodSensitivitiesEnabled: false,
  guestFirstNameOnly: false,
  cover: null,
  coverPreviewUrl: "",
  pendingCoverFile: null,
  clearCover: false,
  imageDataUrl: ""
};

function toAppUrl(linkOrPath) {
  if (!linkOrPath) return "";
  try {
    const currentOrigin = window.location.origin;
    const parsed = new URL(linkOrPath, currentOrigin);
    return `${currentOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return linkOrPath;
  }
}

function buildEventDisplayText(event) {
  if (!event) return "";
  if (event.hostNames) return event.hostNames.trim();
  if (isCoupleEventType(event.eventType)) {
    return `${event.groomName} & ${event.brideName}`.trim();
  }
  if (event.eventType === "ברית") {
    return `${event.parentName1} ו${event.parentName2}`.trim();
  }
  if (event.eventType === "בר מצווה" || event.eventType === "בת מצווה") {
    return `${event.batMitzvahName || ""}`.trim();
  }
  if (isConferenceEventType(event.eventType)) {
    return String(event.conferenceBrandName || event.eventNames || event.organizerName || "").trim();
  }
  return event.eventNames || "";
}

function isUsClient(client) {
  return client?.market === "us" || Boolean(client?.etsyOrderId || client?.event?.hostNames);
}

function buildClientLabel(client) {
  return (
    buildEventDisplayText(client?.event) ||
    client?.contactEmail ||
    client?.username ||
    "לקוח ללא שם"
  );
}

function buildClientSubline(client) {
  const eventDate = client?.event?.eventDate;
  if (eventDate) return formatIsraeliDate(eventDate);
  return "ללא תאריך אירוע";
}

function clientMatchesSearch(client, rawQuery) {
  const query = String(rawQuery || "").trim().toLowerCase();
  if (!query) return true;
  const haystack = [
    buildClientLabel(client),
    client?.username,
    client?.contactPhone,
    client?.contactEmail,
    client?.event?.eventType,
    client?.event?.groomName,
    client?.event?.brideName,
    client?.event?.venueName,
    client?.event?.city,
    client?.event?.eventDate,
    client?.event?.eventDate ? formatIsraeliDate(client.event.eventDate) : "",
    client?.createdByAgentName,
    client?.createdByAgentId,
    client?.deal?.adminNotes
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function getClientAdminNote(client) {
  return String(client?.deal?.adminNotes || "").trim();
}

function todayIsoLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Event date strictly before today → archive. No date stays in active clients. */
function isClientArchived(client, todayIso = todayIsoLocal()) {
  const parts = parseIsoDateParts(client?.event?.eventDate);
  if (!parts) return false;
  const iso = `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
  return iso < todayIso;
}

function clientMatchesEventDateRange(client, dateFrom, dateTo) {
  const from = String(dateFrom || "").trim();
  const to = String(dateTo || "").trim();
  if (!from && !to) return true;
  const parts = parseIsoDateParts(client?.event?.eventDate);
  if (!parts) return false;
  const iso = `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

function formatCreatedAt(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("he-IL", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function formatIls(value) {
  const amount = Number(value) || 0;
  return `₪${amount.toLocaleString("he-IL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

/** Twilio message costs are USD (e.g. $0.0353). */
function formatUsd(value) {
  const amount = Number(value) || 0;
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4
  })}`;
}

export default function AdminPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [clients, setClients] = useState([]);
  const [clientSearch, setClientSearch] = useState("");
  const [clientEventDateFrom, setClientEventDateFrom] = useState("");
  const [clientEventDateTo, setClientEventDateTo] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [noteEditorClient, setNoteEditorClient] = useState(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [relevanceUpdatingUserId, setRelevanceUpdatingUserId] = useState("");
  const [showCreateWizard, setShowCreateWizard] = useState(false);
  const [wizardMode, setWizardMode] = useState("create");
  const [editingClientId, setEditingClientId] = useState("");
  const [result, setResult] = useState(null);
  const [createdEvent, setCreatedEvent] = useState(null);
  const [copyDone, setCopyDone] = useState(false);
  const [clientMessageCopied, setClientMessageCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingClients, setLoadingClients] = useState(false);
  const [error, setError] = useState("");
  const [clientsError, setClientsError] = useState("");
  const [impersonatingUserId, setImpersonatingUserId] = useState("");
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [messageSupplierCostTotal, setMessageSupplierCostTotal] = useState(0);
  const [messageSupplierCostIlsTotal, setMessageSupplierCostIlsTotal] = useState(null);
  const [dolarRate, setDolarRate] = useState(null);
  const [billingSyncing, setBillingSyncing] = useState(false);
  const [billingSyncNote, setBillingSyncNote] = useState("");
  const [agentsSummary, setAgentsSummary] = useState([]);
  const [dealDraft, setDealDraft] = useState(defaultDealDraft);
  const [dealSaving, setDealSaving] = useState(false);
  const [dealSaved, setDealSaved] = useState(false);
  const [dealSaveToast, setDealSaveToast] = useState("");
  const [copiedField, setCopiedField] = useState("");
  const [clientQuota, setClientQuota] = useState(null);
  const [clientQuotas, setClientQuotas] = useState([]);
  const [clientQuotaLoading, setClientQuotaLoading] = useState(false);
  const [clientQuotaError, setClientQuotaError] = useState("");
  const [clientQuotaSaved, setClientQuotaSaved] = useState(false);
  const [clientQuotaDraft, setClientQuotaDraft] = useState({ code: "", total_credits: "" });
  const [clientQuotaMessage, setClientQuotaMessage] = useState("");
  const [couponEdits, setCouponEdits] = useState({});
  const [couponSavingId, setCouponSavingId] = useState("");
  const [welcomeNotice, setWelcomeNotice] = useState("");
  const [credentialsSending, setCredentialsSending] = useState(false);
  const [credentialsNotice, setCredentialsNotice] = useState("");
  const [clientDetailsTab, setClientDetailsTab] = useState("access");
  const [leads, setLeads] = useState([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsError, setLeadsError] = useState("");
  const [leadsNewCount, setLeadsNewCount] = useState(0);
  const [eventManagers, setEventManagers] = useState([]);
  const [eventManagersEnv, setEventManagersEnv] = useState(null);
  const [eventManagersLoading, setEventManagersLoading] = useState(false);
  const [eventManagersError, setEventManagersError] = useState("");
  const [eventManagersNotice, setEventManagersNotice] = useState("");
  const [eventManagerForm, setEventManagerForm] = useState({
    username: "",
    password: "",
    displayName: ""
  });
  const [eventManagerSaving, setEventManagerSaving] = useState(false);
  const [eventManagerPasswordEdits, setEventManagerPasswordEdits] = useState({});
  const [adminSection, setAdminSection] = useState("clients");
  const [agentDirectory, setAgentDirectory] = useState({});
  const [paymentEntryDraft, setPaymentEntryDraft] = useState({
    quoteText: "",
    amount: "",
    isPaid: false,
    paymentMethod: "bit",
    paidAt: ""
  });
  const [paymentEntrySaving, setPaymentEntrySaving] = useState(false);
  const [paymentEntryError, setPaymentEntryError] = useState("");
  const [showPaymentEntryForm, setShowPaymentEntryForm] = useState(false);
  const publicEventUrl = toAppUrl(result?.publicEventLink);
  const clientDashboardUrl = toAppUrl(result?.clientDashboardLink);
  const eventDisplayText = buildEventDisplayText(createdEvent);
  const selectedClient = useMemo(
    () => clients.find((client) => String(client.userId) === String(selectedClientId)) || null,
    [clients, selectedClientId]
  );
  const todayIso = useMemo(() => todayIsoLocal(), []);

  const notRelevantClients = useMemo(
    () => clients.filter((client) => isClientNotRelevant(client)),
    [clients]
  );

  const closedDealClients = useMemo(
    () => clients.filter((client) => !isClientNotRelevant(client)),
    [clients]
  );

  const activeClients = useMemo(
    () =>
      clients.filter(
        (client) => !isClientNotRelevant(client) && !isClientArchived(client, todayIso)
      ),
    [clients, todayIso]
  );

  const archivedClients = useMemo(
    () =>
      clients.filter(
        (client) => !isClientNotRelevant(client) && isClientArchived(client, todayIso)
      ),
    [clients, todayIso]
  );

  const salesSuccessRate = useMemo(() => {
    const total = clients.length;
    if (!total) return null;
    return Math.round((closedDealClients.length / total) * 1000) / 10;
  }, [clients.length, closedDealClients.length]);

  const filteredClients = useMemo(
    () =>
      activeClients.filter(
        (client) =>
          clientMatchesSearch(client, clientSearch) &&
          clientMatchesEventDateRange(client, clientEventDateFrom, clientEventDateTo)
      ),
    [activeClients, clientSearch, clientEventDateFrom, clientEventDateTo]
  );

  const filteredArchiveClients = useMemo(
    () => archivedClients.filter((client) => clientMatchesSearch(client, clientSearch)),
    [archivedClients, clientSearch]
  );

  const filteredNotRelevantClients = useMemo(
    () => notRelevantClients.filter((client) => clientMatchesSearch(client, clientSearch)),
    [notRelevantClients, clientSearch]
  );

  const clientsTableRows =
    adminSection === "archive"
      ? filteredArchiveClients
      : adminSection === "notRelevant"
        ? filteredNotRelevantClients
        : filteredClients;
  const clientsTableSourceCount =
    adminSection === "archive"
      ? archivedClients.length
      : adminSection === "notRelevant"
        ? notRelevantClients.length
        : activeClients.length;
  const shareTimeLine = createdEvent
    ? isCoupleEventType(createdEvent.eventType)
      ? [
          createdEvent.receptionTime ? `קבלת פנים: ${createdEvent.receptionTime}` : "",
          createdEvent.eventTime
            ? `${getCeremonyLabel(createdEvent.eventType)}: ${createdEvent.eventTime}`
            : ""
        ]
          .filter(Boolean)
          .join(" | ") || "שעה: —"
      : `שעה: ${createdEvent.eventTime || "—"}`
    : "";
  const shareMessage = createdEvent
    ? `הזמנה לאירוע ${createdEvent.eventType} של ${eventDisplayText}
תאריך: ${formatIsraeliDate(createdEvent.eventDate)} | ${shareTimeLine}
מיקום: ${createdEvent.venueName}, ${createdEvent.city}, ${createdEvent.streetAndNumber}

נא אשרו הגעה בקישור:
${publicEventUrl}`
    : "";
  const passwordForSelected = useMemo(() => {
    if (!selectedClient) return "";
    if (selectedClient.loginPassword) return selectedClient.loginPassword;
    if (result?.credentials?.password && String(result.userId) === String(selectedClient.userId)) {
      return result.credentials.password;
    }
    return "";
  }, [result, selectedClient]);

  const totalRevenueFromClients = useMemo(
    () =>
      clients.reduce((sum, client) => {
        const entries = Array.isArray(client.deal?.paymentEntries) ? client.deal.paymentEntries : [];
        if (entries.length) {
          return (
            sum +
            entries
              .filter((entry) => entry.isPaid)
              .reduce((inner, entry) => inner + (Number(entry.amount) || 0), 0)
          );
        }
        const fromDeal = Number(client.deal?.paymentAmount);
        const fromPayment = Number(client.payment?.amountPaid) || 0;
        return sum + (Number.isFinite(fromDeal) && fromDeal > 0 ? fromDeal : fromPayment);
      }, 0),
    [clients]
  );

  const selectedPaymentEntries = useMemo(() => {
    const entries = Array.isArray(selectedClient?.deal?.paymentEntries)
      ? selectedClient.deal.paymentEntries
      : [];
    return entries;
  }, [selectedClient]);

  const selectedPaidTotal = useMemo(
    () =>
      selectedPaymentEntries
        .filter((entry) => entry.isPaid)
        .reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0),
    [selectedPaymentEntries]
  );

  const selectedDealTotal = useMemo(() => {
    if (selectedPaymentEntries.length) {
      return selectedPaymentEntries.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
    }
    const fromDeal = Number(selectedClient?.deal?.paymentAmount);
    const fromPayment = Number(selectedClient?.payment?.amountPaid) || 0;
    return Number.isFinite(fromDeal) && fromDeal > 0 ? fromDeal : fromPayment;
  }, [selectedPaymentEntries, selectedClient]);

  const selectedExpensesIls = useMemo(() => {
    if (selectedClient?.messageSupplierCostIls != null) {
      return Number(selectedClient.messageSupplierCostIls) || 0;
    }
    const usd = Number(selectedClient?.messageSupplierCost) || 0;
    const rate = Number(selectedClient?.dolarRate);
    if (usd > 0 && Number.isFinite(rate) && rate > 0) {
      return Math.round(usd * rate);
    }
    return 0;
  }, [selectedClient]);

  const selectedNetProfitIls = useMemo(
    () => selectedDealTotal - selectedExpensesIls,
    [selectedDealTotal, selectedExpensesIls]
  );

  const clientMessageForSelected = useMemo(() => {
    if (!selectedClient) return "";
    return buildClientOnboardingMessage({
      username: selectedClient.username,
      password: passwordForSelected,
      publicEventUrl: toAppUrl(selectedClient.publicEventLink),
      clientDashboardUrl: toAppUrl(selectedClient.clientDashboardLink)
    });
  }, [selectedClient, passwordForSelected]);

  const finalClientMessage =
    result && createdEvent
      ? buildClientOnboardingMessage({
          username: result.credentials?.username || form.username,
          password: result.credentials?.password || "",
          publicEventUrl,
          clientDashboardUrl
        })
      : "";

  const loadClients = async () => {
    setLoadingClients(true);
    setClientsError("");
    try {
      const response = await api.get("/admin/clients");
      setClients(response.data.clients || []);
      setTotalRevenue(Number(response.data.totalRevenue) || 0);
      setMessageSupplierCostTotal(Number(response.data.messageSupplierCostTotal) || 0);
      setMessageSupplierCostIlsTotal(
        response.data.messageSupplierCostIlsTotal == null
          ? null
          : Number(response.data.messageSupplierCostIlsTotal)
      );
      setDolarRate(
        response.data.dolarRate == null || response.data.dolarRate === ""
          ? null
          : Number(response.data.dolarRate)
      );
      setAgentsSummary(Array.isArray(response.data.agentsSummary) ? response.data.agentsSummary : []);
      setAgentDirectory(
        response.data.agentDirectory && typeof response.data.agentDirectory === "object"
          ? response.data.agentDirectory
          : {}
      );
    } catch (loadError) {
      setClientsError(loadError.response?.data?.message || "טעינת לקוחות נכשלה");
    } finally {
      setLoadingClients(false);
    }
  };

  const syncTwilioBilling = async () => {
    setBillingSyncing(true);
    setBillingSyncNote("");
    try {
      const response = await api.post("/admin/whatsapp-billing-sync", { force: true, days: 120 });
      const sync = response.data?.sync || {};
      setBillingSyncNote(
        sync.skipped
          ? response.data?.message || "הסנכרון דולג"
          : `עודכנו ${sync.updated || 0} · נוצרו ${sync.created || 0} · הותאמו ${sync.matched || 0} מתוך ${sync.whatsappScanned || sync.scanned || 0}`
      );
      await loadClients();
    } catch (syncError) {
      setBillingSyncNote(syncError.response?.data?.message || "סנכרון עלויות Twilio נכשל");
    } finally {
      setBillingSyncing(false);
    }
  };

  const loadLeads = async () => {
    setLeadsLoading(true);
    setLeadsError("");
    try {
      const response = await api.get("/admin/leads");
      setLeads(response.data?.leads || []);
      setLeadsNewCount(Number(response.data?.newCount) || 0);
    } catch (loadError) {
      setLeadsError(loadError.response?.data?.message || "טעינת פניות נכשלה");
    } finally {
      setLeadsLoading(false);
    }
  };

  const loadEventManagers = async () => {
    setEventManagersLoading(true);
    setEventManagersError("");
    try {
      const response = await api.get("/admin/event-managers");
      setEventManagers(Array.isArray(response.data?.eventManagers) ? response.data.eventManagers : []);
      setEventManagersEnv(response.data?.envBootstrap || null);
    } catch (loadError) {
      setEventManagersError(loadError.response?.data?.message || "טעינת מנהלי אירוע נכשלה");
    } finally {
      setEventManagersLoading(false);
    }
  };

  const createEventManager = async (event) => {
    event.preventDefault();
    setEventManagerSaving(true);
    setEventManagersError("");
    setEventManagersNotice("");
    try {
      await api.post("/admin/event-managers", {
        username: eventManagerForm.username,
        password: eventManagerForm.password,
        displayName: eventManagerForm.displayName
      });
      setEventManagerForm({ username: "", password: "", displayName: "" });
      setEventManagersNotice("מנהל אירוע נוצר בהצלחה");
      await loadEventManagers();
    } catch (createError) {
      setEventManagersError(createError.response?.data?.message || "יצירת מנהל אירוע נכשלה");
    } finally {
      setEventManagerSaving(false);
    }
  };

  const updateEventManager = async (id, patch) => {
    setEventManagersError("");
    setEventManagersNotice("");
    try {
      const response = await api.patch(`/admin/event-managers/${id}`, patch);
      const updated = response.data?.eventManager;
      if (updated) {
        setEventManagers((prev) =>
          prev.map((row) => (String(row.id) === String(updated.id) ? { ...row, ...updated } : row))
        );
      }
      if (patch.password) {
        setEventManagerPasswordEdits((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
      setEventManagersNotice("עודכן בהצלחה");
    } catch (updateError) {
      setEventManagersError(updateError.response?.data?.message || "עדכון מנהל אירוע נכשל");
    }
  };

  const updateLeadStatus = async (leadId, status) => {
    try {
      const response = await api.patch(`/admin/leads/${leadId}`, { status });
      const updated = response.data?.lead;
      if (!updated) return;
      setLeads((prev) => {
        const next = prev.map((lead) =>
          String(lead.id) === String(updated.id) ? { ...lead, ...updated } : lead
        );
        setLeadsNewCount(next.filter((lead) => lead.status === "new").length);
        return next;
      });
    } catch (updateError) {
      setLeadsError(updateError.response?.data?.message || "עדכון סטטוס נכשל");
    }
  };

  const syncCouponEdits = (quotas = []) => {
    const next = {};
    for (const item of quotas) {
      const id = String(item.codeId || item._id || item.code || "");
      if (!id) continue;
      next[id] = {
        total_credits: String(item.total_credits ?? ""),
        remaining_credits: String(item.remaining_credits ?? "")
      };
    }
    setCouponEdits(next);
  };

  const loadClientQuota = async (userId) => {
    if (!userId) {
      setClientQuota(null);
      setClientQuotas([]);
      setCouponEdits({});
      return;
    }
    setClientQuotaLoading(true);
    setClientQuotaError("");
    try {
      const response = await api.get(`/admin/clients/${userId}/whatsapp-quota`);
      const quota = response.data?.quota || null;
      const quotas = response.data?.quotas || response.data?.history || [];
      const list = Array.isArray(quotas) ? quotas : [];
      setClientQuota(quota);
      setClientQuotas(list);
      syncCouponEdits(list);
      setClientQuotaDraft({
        code: "",
        total_credits: ""
      });
    } catch (loadError) {
      setClientQuota(null);
      setClientQuotas([]);
      setCouponEdits({});
      setClientQuotaError(loadError.response?.data?.message || "טעינת מכסת וואטסאפ נכשלה");
    } finally {
      setClientQuotaLoading(false);
    }
  };

  const assignClientQuota = async (event) => {
    event.preventDefault();
    if (!selectedClientId) return;
    setClientQuotaLoading(true);
    setClientQuotaError("");
    setClientQuotaSaved(false);
    setClientQuotaMessage("");
    try {
      const response = await api.post(`/admin/clients/${selectedClientId}/whatsapp-quota`, {
        code: clientQuotaDraft.code.trim(),
        total_credits: Number(clientQuotaDraft.total_credits)
      });
      const quota = response.data?.quota || null;
      const quotas = response.data?.quotas || response.data?.history || [];
      const list = Array.isArray(quotas) ? quotas : [];
      setClientQuota(quota);
      setClientQuotas(list);
      syncCouponEdits(list);
      setClientQuotaDraft({
        code: "",
        total_credits: ""
      });
      setClientQuotaMessage(response.data?.message || "קופון חדש נוצר");
      setClientQuotaSaved(true);
      window.setTimeout(() => {
        setClientQuotaSaved(false);
        setClientQuotaMessage("");
      }, 3500);
    } catch (assignError) {
      setClientQuotaError(assignError.response?.data?.message || "הקצאת מכסה נכשלה");
    } finally {
      setClientQuotaLoading(false);
    }
  };

  const updateExistingCouponQuota = async (item) => {
    const codeId = String(item?.codeId || item?._id || "");
    if (!codeId) return;
    const draft = couponEdits[codeId] || {};
    const totalCredits = Number(draft.total_credits);
    const remainingCredits = Number(draft.remaining_credits);
    if (!Number.isFinite(totalCredits) || totalCredits < 1) {
      setClientQuotaError("מכסת הודעות חייבת להיות מספר חיובי");
      return;
    }
    if (!Number.isFinite(remainingCredits) || remainingCredits < 0) {
      setClientQuotaError("יתרת הודעות חייבת להיות מספר לא־שלילי");
      return;
    }
    setCouponSavingId(codeId);
    setClientQuotaError("");
    setClientQuotaMessage("");
    try {
      const response = await api.patch(`/admin/activation-codes/${codeId}`, {
        total_credits: totalCredits,
        remaining_credits: remainingCredits
      });
      const updated = response.data?.code;
      setClientQuotas((prev) => {
        const next = prev.map((entry) =>
          String(entry.codeId || entry._id) === codeId
            ? {
                ...entry,
                total_credits: updated?.total_credits ?? totalCredits,
                remaining_credits: updated?.remaining_credits ?? remainingCredits,
                isActive: updated?.isActive ?? entry.isActive
              }
            : entry
        );
        syncCouponEdits(next);
        return next;
      });
      if (String(clientQuota?.codeId || clientQuota?._id || "") === codeId && updated) {
        setClientQuota((prev) => ({ ...prev, ...updated }));
      }
      setClientQuotaMessage(response.data?.message || `מכסת ${item.code} עודכנה`);
      window.setTimeout(() => setClientQuotaMessage(""), 3500);
    } catch (updateError) {
      setClientQuotaError(updateError.response?.data?.message || "עדכון מכסת הקופון נכשל");
    } finally {
      setCouponSavingId("");
    }
  };

  useEffect(() => {
    loadClients();
    loadLeads();
    loadEventManagers();
  }, []);

  useEffect(() => {
    loadClientQuota(selectedClientId);
    setClientDetailsTab("access");
    setCredentialsNotice("");
  }, [selectedClientId]);

  useEffect(() => {
    if (!selectedClient) {
      setDealDraft(defaultDealDraft());
      setShowPaymentEntryForm(false);
      setPaymentEntryError("");
      return;
    }
    setDealDraft(dealDraftFromClient(selectedClient));
    setDealSaved(false);
    setCredentialsNotice("");
    setPaymentEntryError("");
  }, [selectedClient]);

  const applyPaymentEntriesResponse = (responseData) => {
    const nextDeal = responseData?.deal;
    const nextPayment = responseData?.payment;
    setClients((prev) =>
      prev.map((client) =>
        String(client.userId) === String(selectedClientId)
          ? {
              ...client,
              deal: nextDeal || {
                ...client.deal,
                paymentEntries: responseData?.paymentEntries || client.deal?.paymentEntries,
                paymentAmount:
                  responseData?.paidTotal != null
                    ? responseData.paidTotal
                    : client.deal?.paymentAmount
              },
              payment: nextPayment || client.payment
            }
          : client
      )
    );
    if (responseData?.totalRevenue != null) {
      setTotalRevenue(Number(responseData.totalRevenue) || 0);
    }
  };

  const resetPaymentEntryDraft = () => {
    setPaymentEntryDraft({
      quoteText: "",
      amount: "",
      isPaid: false,
      paymentMethod: "bit",
      paidAt: ""
    });
  };

  const addPaymentEntry = async (event) => {
    event.preventDefault();
    if (!selectedClientId) return;
    setPaymentEntrySaving(true);
    setPaymentEntryError("");
    try {
      const response = await api.post(`/admin/clients/${selectedClientId}/payment-entries`, {
        quoteText: paymentEntryDraft.quoteText.trim(),
        amount:
          paymentEntryDraft.amount === "" ? 0 : Math.max(0, Number(paymentEntryDraft.amount) || 0),
        isPaid: paymentEntryDraft.isPaid === true,
        paymentMethod: paymentEntryDraft.paymentMethod || "other",
        paidAt: paymentEntryDraft.isPaid && paymentEntryDraft.paidAt ? paymentEntryDraft.paidAt : undefined
      });
      applyPaymentEntriesResponse(response.data);
      resetPaymentEntryDraft();
      setShowPaymentEntryForm(false);
      await loadClients();
    } catch (saveErr) {
      setPaymentEntryError(saveErr.response?.data?.message || "הוספת תשלום נכשלה");
    } finally {
      setPaymentEntrySaving(false);
    }
  };

  const togglePaymentEntryPaid = async (entry) => {
    if (!selectedClientId || !entry?.id) return;
    setPaymentEntrySaving(true);
    setPaymentEntryError("");
    try {
      const nextPaid = !entry.isPaid;
      const response = await api.patch(
        `/admin/clients/${selectedClientId}/payment-entries/${entry.id}`,
        {
          quoteText: entry.quoteText,
          amount: entry.amount,
          isPaid: nextPaid,
          paymentMethod: entry.paymentMethod || "other",
          paidAt: nextPaid ? entry.paidAt || new Date().toISOString() : null
        }
      );
      applyPaymentEntriesResponse(response.data);
      await loadClients();
    } catch (saveErr) {
      setPaymentEntryError(saveErr.response?.data?.message || "עדכון תשלום נכשל");
    } finally {
      setPaymentEntrySaving(false);
    }
  };

  const deletePaymentEntry = async (entry) => {
    if (!selectedClientId || !entry?.id) return;
    if (!window.confirm("למחוק את שורת התשלום?")) return;
    setPaymentEntrySaving(true);
    setPaymentEntryError("");
    try {
      const response = await api.delete(
        `/admin/clients/${selectedClientId}/payment-entries/${entry.id}`
      );
      applyPaymentEntriesResponse(response.data);
      await loadClients();
    } catch (saveErr) {
      setPaymentEntryError(saveErr.response?.data?.message || "מחיקת תשלום נכשלה");
    } finally {
      setPaymentEntrySaving(false);
    }
  };

  const onDealFieldChange = (event) => {
    const { name, value } = event.target;
    setDealDraft((prev) => ({ ...prev, [name]: value }));
    setDealSaved(false);
  };

  const onDealFeatureToggle = (key) => {
    setDealDraft((prev) => {
      const nextValue = !prev.includedFeatures?.[key];
      const includedFeatures = {
        ...prev.includedFeatures,
        [key]: nextValue
      };
      if (key === "eventDayTableNumber" || key === "canSendTableWhatsApp") {
        includedFeatures.eventDayTableNumber = nextValue;
        includedFeatures.canSendTableWhatsApp = nextValue;
      }
      return { ...prev, includedFeatures };
    });
    setDealSaved(false);
  };

  const openClientNoteEditor = (client) => {
    setNoteEditorClient(client);
    setNoteDraft(getClientAdminNote(client));
    setError("");
  };

  const closeClientNoteEditor = () => {
    if (noteSaving) return;
    setNoteEditorClient(null);
    setNoteDraft("");
  };

  const saveClientAdminNote = async () => {
    if (!noteEditorClient?.userId) return;
    setNoteSaving(true);
    setError("");
    try {
      // Preserve current WhatsApp template when patching notes only.
      const templateFlags = deriveWhatsAppFlagsFromTemplate(
        noteEditorClient?.deal?.includedFeatures?.whatsappInviteTemplate ||
          noteEditorClient?.event?.whatsappInviteTemplate ||
          "standard"
      );
      const response = await api.patch(`/admin/clients/${noteEditorClient.userId}/deal`, {
        adminNotes: String(noteDraft || "").trim(),
        includedFeatures: {
          ...(noteEditorClient?.deal?.includedFeatures || {}),
          ...templateFlags
        }
      });
      const savedDeal = response.data?.deal;
      setClients((prev) =>
        prev.map((client) =>
          String(client.userId) === String(noteEditorClient.userId)
            ? { ...client, deal: savedDeal || { ...(client.deal || {}), adminNotes: String(noteDraft || "").trim() } }
            : client
        )
      );
      if (String(selectedClientId) === String(noteEditorClient.userId) && savedDeal) {
        setDealDraft((prev) => ({
          ...prev,
          adminNotes: String(savedDeal.adminNotes || "").trim()
        }));
      }
      setNoteEditorClient(null);
      setNoteDraft("");
    } catch (saveError) {
      setError(saveError.response?.data?.message || "שמירת ההערה נכשלה");
    } finally {
      setNoteSaving(false);
    }
  };

  const saveDeal = async () => {
    if (!selectedClientId) return;
    setDealSaving(true);
    setDealSaveToast("");
    setError("");
    try {
      const templateFlags = deriveWhatsAppFlagsFromTemplate(
        dealDraft.includedFeatures?.whatsappInviteTemplate || "standard"
      );
      const payload = {
        packageType: dealDraft.packageType || "custom",
        includedFeatures: {
          ...dealDraft.includedFeatures,
          ...templateFlags
        },
        marketingSource: dealDraft.marketingSource.trim(),
        paymentAmount:
          dealDraft.paymentAmount === "" || dealDraft.paymentAmount == null
            ? 0
            : Math.max(0, Number(dealDraft.paymentAmount)),
        paymentMethod: dealDraft.paymentMethod || "other",
        adminNotes: dealDraft.adminNotes.trim()
      };
      const response = await api.patch(`/admin/clients/${selectedClientId}/deal`, payload);
      const savedClientPatch = {
        deal: response.data?.deal,
        payment: response.data?.payment,
        event: response.data?.event
      };
      // Update local clients list immediately so refresh/useEffect keep the saved template.
      setClients((prev) =>
        prev.map((client) =>
          String(client.userId) === String(selectedClientId)
            ? {
                ...client,
                deal: savedClientPatch.deal || client.deal,
                payment: savedClientPatch.payment || client.payment,
                event: savedClientPatch.event || client.event
              }
            : client
        )
      );
      setDealDraft(dealDraftFromClient({ ...selectedClient, ...savedClientPatch }));
      setDealSaved(true);
      setDealSaveToast("פרטי העסקה נשמרו בהצלחה");
      window.setTimeout(() => setDealSaved(false), 2000);
      window.setTimeout(() => setDealSaveToast(""), 3500);
      // Refresh list in background (don't let it wipe draft before patch is applied).
      loadClients();
    } catch (dealErr) {
      setError(dealErr.response?.data?.message || "שמירת פרטי העסקה נכשלה");
    } finally {
      setDealSaving(false);
    }
  };

  const toggleGuestFirstNameOnly = async (checked) => {
    if (!selectedClientId) return;
    setError("");
    setClients((prev) =>
      prev.map((client) =>
        String(client.userId) === String(selectedClientId)
          ? { ...client, event: { ...(client.event || {}), guestFirstNameOnly: checked } }
          : client
      )
    );
    try {
      await api.patch(`/admin/clients/${selectedClientId}`, { guestFirstNameOnly: checked });
    } catch (toggleError) {
      setClients((prev) =>
        prev.map((client) =>
          String(client.userId) === String(selectedClientId)
            ? { ...client, event: { ...(client.event || {}), guestFirstNameOnly: !checked } }
            : client
        )
      );
      setError(toggleError.response?.data?.message || "שמירת ההגדרה נכשלה");
    }
  };

  const sendCredentialsWhatsApp = async () => {
    if (!selectedClientId || !selectedClient) return;
    if (!String(selectedClient.contactPhone || "").trim()) {
      setCredentialsNotice("");
      setError("ללקוח אין מספר טלפון שמור — עדכנו טלפון איש קשר לפני שליחה");
      return;
    }
    setCredentialsSending(true);
    setCredentialsNotice("");
    setError("");
    try {
      const response = await api.post(`/admin/clients/${selectedClientId}/send-credentials`);
      setCredentialsNotice(response.data?.message || "הודעת Welcome נשלחה בוואטסאפ");
      window.setTimeout(() => setCredentialsNotice(""), 4000);
    } catch (sendErr) {
      setError(sendErr.response?.data?.message || "שליחת הרשאות נכשלה");
    } finally {
      setCredentialsSending(false);
    }
  };

  const onChange = (event) => {
    const { checked, name, type, value } = event.target;
    setForm((prev) => {
      const next = { ...prev, [name]: type === "checkbox" ? checked : value };
      if (name === "transportationEnabled" && !checked) {
        next.transportationWhatsAppLink = "";
      }
      return next;
    });
  };

  const onImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/")) {
      setError("יש לבחור קובץ תמונה בלבד");
      event.target.value = "";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("התמונה גדולה מדי. העלו תמונה עד 8MB");
      event.target.value = "";
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setForm((prev) => {
      if (prev.coverPreviewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(prev.coverPreviewUrl);
      }
      return {
        ...prev,
        pendingCoverFile: file,
        coverPreviewUrl: previewUrl,
        clearCover: false,
        imageDataUrl: ""
      };
    });
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setResult(null);
    setCreatedEvent(null);
    setCopyDone(false);

    if (!form.username.trim()) {
      setError("יש למלא שם משתמש");
      return;
    }
    if (wizardMode === "create" && !form.password.trim()) {
      setError("יש למלא סיסמה");
      return;
    }
    if (isCoupleEventType(form.eventType) && (!form.groomName.trim() || !form.brideName.trim())) {
      setError("יש למלא שם חתן ושם כלה");
      return;
    }
    if (
      isConferenceEventType(form.eventType) &&
      (!form.organizerName.trim() || !form.conferenceBrandName.trim())
    ) {
      setError("יש למלא שם מארגן הכנס ושם הבמה / המותג");
      return;
    }
    if (wizardMode === "create" && !form.contactPhone.trim()) {
      setError(
        isConferenceEventType(form.eventType)
          ? "יש להזין מספר טלפון של איש קשר"
          : "יש להזין מספר טלפון של הכלה (איש קשר)"
      );
      return;
    }

    setLoading(true);

    try {
      const payload = {
        username: form.username,
        contactPhone: form.contactPhone,
        event: {
          eventType: form.eventType,
          groomName: isCoupleEventType(form.eventType) ? form.groomName : "",
          brideName: isCoupleEventType(form.eventType) ? form.brideName : "",
          batMitzvahName:
            form.eventType === "בר מצווה" || form.eventType === "בת מצווה" ? form.batMitzvahName : "",
          parentName1:
            form.eventType === "ברית" || form.eventType === "בר מצווה" || form.eventType === "בת מצווה"
              ? form.parentName1
              : "",
          parentName2:
            form.eventType === "ברית" || form.eventType === "בר מצווה" || form.eventType === "בת מצווה"
              ? form.parentName2
              : "",
          organizerName: isConferenceEventType(form.eventType) ? form.organizerName : "",
          conferenceBrandName: isConferenceEventType(form.eventType) ? form.conferenceBrandName : "",
          socialHandle: isConferenceEventType(form.eventType) ? form.socialHandle : "",
          locationAddress: isConferenceEventType(form.eventType) ? form.locationAddress : "",
          parkingDetails: isConferenceEventType(form.eventType) ? form.parkingDetails : "",
          websiteUrl: isConferenceEventType(form.eventType) ? form.websiteUrl : "",
          venueName: form.venueName,
          city: form.city,
          streetAndNumber: form.streetAndNumber,
          eventDate: form.eventDate,
          eventDateHebrew: form.eventType === "ברית" ? form.eventDateHebrew : "",
          eventTime: form.eventTime,
          receptionTime: isCoupleEventType(form.eventType) ? form.receptionTime : "",
          maxPhoneRounds: Number(form.maxPhoneRounds) || 0,
          whatsappInviteTemplate: form.whatsappInviteTemplate || "standard",
          isPremiumWhatsappButtonsEnabled: Boolean(form.isPremiumWhatsappButtonsEnabled),
          isPremiumWhatsappCardEnabled: Boolean(form.isPremiumWhatsappCardEnabled),
          transportationEnabled: Boolean(form.transportationEnabled),
          transportationWhatsAppLink: form.transportationEnabled ? form.transportationWhatsAppLink.trim() : "",
          showWazeButton: Boolean(form.showWazeButton),
          bitLinkBride: String(form.bitLinkBride || "").trim(),
          bitLinkGroom: String(form.bitLinkGroom || "").trim(),
          bitLinkUnisex: String(form.bitLinkUnisex || "").trim(),
          payboxLink: String(form.payboxLink || "").trim(),
          foodSensitivitiesEnabled: Boolean(form.foodSensitivitiesEnabled),
          guestFirstNameOnly: Boolean(form.guestFirstNameOnly),
          clearCover: form.clearCover === true && !form.pendingCoverFile
        }
      };
      if (wizardMode === "create" || form.password.trim()) {
        payload.password = form.password;
      }
      const response =
        wizardMode === "edit"
          ? await api.patch(`/admin/clients/${editingClientId}`, payload)
          : await api.post("/admin/create-client", payload);

      const savedUserId = response.data?.userId || editingClientId;
      if (savedUserId && form.pendingCoverFile) {
        await uploadEventCover({
          api,
          endpoint: `/admin/clients/${savedUserId}/event/cover`,
          file: form.pendingCoverFile
        });
      } else if (savedUserId && form.clearCover) {
        await api.delete(`/admin/clients/${savedUserId}/event/cover`);
      }
      if (savedUserId) {
        setSelectedClientId(savedUserId);
      }

      if (wizardMode === "create") {
        setResult(response.data);
        setCreatedEvent(payload.event);
        if (response.data?.welcomeWhatsApp?.sent) {
          setWelcomeNotice("הודעת וואטסאפ עם פרטי הגישה נשלחה לכלה");
        } else if (response.data?.welcomeWhatsApp?.reason === "skipped_conference") {
          setWelcomeNotice("חשבון כנס נוצר — לא נשלחה הודעת ברוכים הבאים / פרטי גישה בוואטסאפ");
        } else if (response.data?.welcomeWhatsApp?.reason === "twilio_not_configured") {
          setWelcomeNotice("החשבון נוצר, אך Twilio לא מוגדר — הודעת הוואטסאפ לא נשלחה");
        } else if (response.data?.welcomeWhatsApp?.reason === "invalid_phone") {
          setWelcomeNotice("החשבון נוצר, אך מספר הטלפון לא תקין לשליחת וואטסאפ");
        } else {
          setWelcomeNotice("החשבון נוצר, אך שליחת הודעת הוואטסאפ נכשלה");
        }
      } else {
        // Edit PATCH has no credentials — do not mount the create success card (white screen).
        setResult(null);
        setCreatedEvent(null);
        setWelcomeNotice("השינויים נשמרו בהצלחה");
      }

      setForm(initialForm);
      setShowCreateWizard(false);
      setWizardMode("create");
      setEditingClientId("");
      await loadClients();
    } catch (submitError) {
      setError(submitError.response?.data?.message || "שמירה נכשלה");
    } finally {
      setLoading(false);
    }
  };

  const closeWizard = () => {
    setShowCreateWizard(false);
    setWizardMode("create");
    setEditingClientId("");
    setForm(initialForm);
  };

  const openCreateWizard = () => {
    setForm(initialForm);
    setWizardMode("create");
    setEditingClientId("");
    setShowCreateWizard(true);
  };

  const loginAsClient = async (client) => {
    setError("");
    setImpersonatingUserId(client.userId);
    try {
      const response = await api.post("/admin/impersonate", { targetUserId: client.userId });
      const token = response.data?.token;
      const userId = response.data?.userId || client.userId;
      const clientName = response.data?.clientName || buildClientLabel(client);
      const redirectUrl = response.data?.redirectUrl || `/client/dashboard/${userId}`;
      if (!token) {
        throw new Error("missing token");
      }
      setImpersonationSession({ token, userId, clientName });
      const hash = `impersonate=${encodeURIComponent(token)}&name=${encodeURIComponent(clientName)}`;
      const url = `${window.location.origin}${redirectUrl}#${hash}`;
      const opened = window.open(url, "_blank");
      if (!opened) {
        window.location.assign(url);
      }
    } catch (loginError) {
      setError(loginError.response?.data?.message || "הכניסה כלקוח נכשלה");
    } finally {
      setImpersonatingUserId("");
    }
  };

  const deleteClient = async (client, clickEvent) => {
    clickEvent.stopPropagation();
    const confirmed = window.confirm("האם אתה בטוח שברצונך למחוק את הלקוח ואת כל נתוני האירוע?");
    if (!confirmed) return;

    setError("");
    try {
      await api.delete(`/admin/clients/${client.userId}`);
      if (String(selectedClientId) === String(client.userId)) {
        setSelectedClientId("");
      }
      await loadClients();
    } catch (deleteError) {
      setError(deleteError.response?.data?.message || "מחיקת לקוח נכשלה");
    }
  };

  const setClientRelevance = async (client, notRelevant, clickEvent) => {
    clickEvent?.stopPropagation?.();
    if (!client?.userId) return;
    const label = buildClientLabel(client);
    const confirmed = window.confirm(
      notRelevant
        ? `להעביר את «${label}» לרשימת לא רלוונטים?`
        : `להחזיר את «${label}» לרשימת הלקוחות?`
    );
    if (!confirmed) return;

    setRelevanceUpdatingUserId(String(client.userId));
    setError("");
    try {
      const response = await api.patch(`/admin/clients/${client.userId}/relevance`, {
        notRelevant: Boolean(notRelevant)
      });
      const nextNotRelevant = response.data?.notRelevant === true;
      const nextNotRelevantAt = response.data?.notRelevantAt || null;
      setClients((prev) =>
        prev.map((row) =>
          String(row.userId) === String(client.userId)
            ? { ...row, notRelevant: nextNotRelevant, notRelevantAt: nextNotRelevantAt }
            : row
        )
      );
      if (nextNotRelevant && String(selectedClientId) === String(client.userId)) {
        setSelectedClientId("");
      }
    } catch (relevanceError) {
      setError(relevanceError.response?.data?.message || "עדכון סטטוס הלקוח נכשל");
    } finally {
      setRelevanceUpdatingUserId("");
    }
  };

  const openEditWizard = (client) => {
    setWizardMode("edit");
    setEditingClientId(client.userId);
    setForm({
      username: client.username || "",
      password: "",
      contactPhone: client.contactPhone || "",
      eventType: client.event?.eventType || "חתונה",
      groomName: client.event?.groomName || "",
      brideName: client.event?.brideName || "",
      batMitzvahName: client.event?.batMitzvahName || "",
      parentName1: client.event?.parentName1 || "",
      parentName2: client.event?.parentName2 || "",
      organizerName: client.event?.organizerName || "",
      conferenceBrandName: client.event?.conferenceBrandName || "",
      socialHandle: client.event?.socialHandle || "",
      locationAddress: client.event?.locationAddress || "",
      parkingDetails: client.event?.parkingDetails || "",
      websiteUrl: client.event?.websiteUrl || "",
      venueName: client.event?.venueName || "",
      city: client.event?.city || "",
      streetAndNumber: client.event?.streetAndNumber || "",
      eventDate: client.event?.eventDate || "",
      eventDateHebrew: client.event?.eventDateHebrew || "",
      eventTime: client.event?.eventTime || "",
      receptionTime: client.event?.receptionTime || "",
      maxPhoneRounds: Number(client.event?.maxPhoneRounds) || 0,
      ...deriveWhatsAppFlagsFromTemplate(
        resolveWhatsAppInviteTemplateFromFlags({
          whatsappInviteTemplate: client.event?.whatsappInviteTemplate,
          dealWhatsappInviteTemplate: client.deal?.includedFeatures?.whatsappInviteTemplate,
          isPremiumWhatsappCardEnabled:
            client.event?.isPremiumWhatsappCardEnabled === true ||
            client.deal?.includedFeatures?.isPremiumWhatsappCardEnabled === true,
          isPremiumWhatsappButtonsEnabled:
            client.event?.isPremiumWhatsappButtonsEnabled === true ||
            client.deal?.includedFeatures?.isPremiumWhatsappButtonsEnabled === true
        })
      ),
      transportationEnabled: Boolean(client.event?.transportationEnabled),
      transportationWhatsAppLink: client.event?.transportationWhatsAppLink || "",
      showWazeButton: Boolean(client.event?.showWazeButton),
      bitLinkBride: client.event?.bitLinkBride || "",
      bitLinkGroom: client.event?.bitLinkGroom || "",
      bitLinkUnisex: client.event?.bitLinkUnisex || "",
      payboxLink: client.event?.payboxLink || "",
      foodSensitivitiesEnabled: Boolean(client.event?.foodSensitivitiesEnabled),
      guestFirstNameOnly: Boolean(client.event?.guestFirstNameOnly),
      cover: client.event?.cover || null,
      coverPreviewUrl: getEventCoverSrc(client.event),
      pendingCoverFile: null,
      clearCover: false,
      imageDataUrl: ""
    });
    setShowCreateWizard(true);
  };

  const copyShareMessage = async () => {
    if (!shareMessage) return;
    try {
      await navigator.clipboard.writeText(shareMessage);
      setCopyDone(true);
      window.setTimeout(() => setCopyDone(false), 1800);
    } catch {
      setError("לא הצלחנו להעתיק את הודעת השיתוף");
    }
  };

  const copyClientMessage = async (message) => {
    if (!message) return;
    await navigator.clipboard.writeText(message);
    setClientMessageCopied(true);
    window.setTimeout(() => setClientMessageCopied(false), 2000);
  };

  const copyFieldValue = async (fieldKey, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      window.setTimeout(() => setCopiedField(""), 1800);
    } catch {
      setError("לא הצלחנו להעתיק");
    }
  };

  const selectedPublicUrl = selectedClient ? toAppUrl(selectedClient.publicEventLink) : "";
  const selectedDashboardUrl = selectedClient ? toAppUrl(selectedClient.clientDashboardLink) : "";

  const logoutAdmin = () => {
    clearAdminToken();
    navigate("/admin/login", { replace: true });
  };

  const applyVenueAutofill = (venue) => {
    if (!venue) return;
    setForm((prev) => ({
      ...prev,
      venueName: venue.name || prev.venueName,
      city: venue.city || prev.city,
      streetAndNumber: venue.streetAndNumber || prev.streetAndNumber
    }));
  };

  return (
    <div className="us-admin-portal us-admin-shell" dir="rtl">
      <div className="us-admin-app">
        <aside className="us-admin-sidenav" aria-label="תפריט ניהול">
          <div className="us-admin-sidenav__brand">
            <strong>momoEVENT</strong>
            <span>מרכז ניהול</span>
          </div>
          <nav className="us-admin-sidenav__nav">
            {ADMIN_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`us-admin-sidenav__link${adminSection === item.id ? " is-active" : ""}`}
                aria-current={adminSection === item.id ? "page" : undefined}
                onClick={() => {
                  setAdminSection(item.id);
                  if (item.id === "archive" || item.id === "clients" || item.id === "notRelevant") {
                    setSelectedClientId("");
                    setClientSearch("");
                    setClientEventDateFrom("");
                    setClientEventDateTo("");
                  }
                }}
              >
                {item.label}
                {item.id === "archive" && archivedClients.length
                  ? ` (${archivedClients.length})`
                  : ""}
                {item.id === "notRelevant" && notRelevantClients.length
                  ? ` (${notRelevantClients.length})`
                  : ""}
              </button>
            ))}
          </nav>
          <button className="us-admin-btn us-admin-sidenav__logout" type="button" onClick={logoutAdmin}>
            התנתקות
          </button>
        </aside>

        <div className="us-admin-main">
      <div className="us-admin-container">
        <header className="us-admin-header">
          <h1>
            {ADMIN_NAV_ITEMS.find((item) => item.id === adminSection)?.label || "מרכז ניהול אירועים"}
          </h1>
          <p>
            {adminSection === "clients"
              ? "דשבורד ראשי · ניהול לקוחות פעילים, הזמנות וקישורים"
              : adminSection === "archive"
                ? "לקוחות שתאריך האירוע שלהם כבר עבר"
                : adminSection === "notRelevant"
                  ? "לקוחות שסומנו כלא רלוונטיים — לא נסגרו מולנו"
                  : adminSection === "agents"
                    ? "סיכום לקוחות לפי סוכן וחשבונות סוכנים"
                    : adminSection === "managers"
                      ? "פתיחה וניהול חשבונות מנהלי אירוע (/manager)"
                      : adminSection === "failures"
                        ? "כל כשלי הוואטסאפ במערכת, עם סינון לפי לקוח"
                        : "רווח מול הפסד ומקורות שיווק"}
          </p>
        </header>

        <div className="us-admin-toolbar">
          {adminSection === "clients" ? (
            <button className="us-admin-btn us-admin-btn--primary" type="button" onClick={openCreateWizard}>
              לקוח חדש
            </button>
          ) : null}
        </div>

        {error ? <p className="us-admin-message us-admin-message--error">{error}</p> : null}
        {!result && welcomeNotice ? <p className="us-admin-message">{welcomeNotice}</p> : null}

        {dealSaveToast ? (
          <div className="us-admin-toast-popup us-admin-toast-popup--success" role="status" aria-live="polite">
            <Check size={18} aria-hidden="true" />
            <span>{dealSaveToast}</span>
            <button
              type="button"
              className="us-admin-toast-popup__close"
              aria-label="סגירה"
              onClick={() => setDealSaveToast("")}
            >
              <X size={16} />
            </button>
          </div>
        ) : null}

        {adminSection === "clients" ? (
          <>
        <div className="us-admin-stats">
          <div className="us-admin-stat-card">
            <h3>סה״כ הכנסות</h3>
            <p>₪{(totalRevenue || totalRevenueFromClients).toLocaleString("he-IL")}</p>
          </div>
          <div className="us-admin-stat-card">
            <h3>לקוחות פעילים</h3>
            <p>{activeClients.length}</p>
            {archivedClients.length ? (
              <span className="us-admin-stat-note">{archivedClients.length} בארכיון</span>
            ) : null}
          </div>
          <div className="us-admin-stat-card">
            <h3>אחוז הצלחה</h3>
            <p>{salesSuccessRate == null ? "—" : `${salesSuccessRate}%`}</p>
            <span className="us-admin-stat-note">
              {closedDealClients.length} סגרו · {notRelevantClients.length} לא רלוונטים ·{" "}
              {clients.length} סה״כ אירועים
            </span>
          </div>
          <div className="us-admin-stat-card">
            <h3>פניות חדשות</h3>
            <p>{leadsNewCount}</p>
          </div>
          <div className="us-admin-stat-card">
            <h3>עלות הודעות Twilio</h3>
            <p>{formatUsd(messageSupplierCostTotal)}</p>
            <span className="us-admin-stat-note">
              {messageSupplierCostIlsTotal != null
                ? `${formatIls(messageSupplierCostIlsTotal)} · DOLAR=${dolarRate}`
                : "הגדירו DOLAR בשרת להצגה ב־₪"}
            </span>
            <button
              className="us-admin-btn us-admin-btn--xs"
              type="button"
              style={{ marginTop: "0.65rem" }}
              disabled={billingSyncing}
              onClick={syncTwilioBilling}
            >
              {billingSyncing ? "מסנכרן מ־Twilio…" : "סנכרון עלויות מהיסטוריית Twilio"}
            </button>
            {billingSyncNote ? (
              <span className="us-admin-stat-note" style={{ display: "block", marginTop: "0.35rem" }}>
                {billingSyncNote}
              </span>
            ) : null}
          </div>
        </div>

        <section className="us-admin-card" style={{ marginBottom: "1.25rem" }}>
          <div className="us-admin-toolbar" style={{ marginBottom: "0.75rem" }}>
            <h2 className="us-admin-card-title" style={{ margin: 0 }}>
              פניות מדף הנחיתה
            </h2>
            <button className="us-admin-btn" type="button" onClick={loadLeads} disabled={leadsLoading}>
              {leadsLoading ? "מרענן…" : "רענון"}
            </button>
          </div>
          <div className="us-admin-card-body">
            {leadsError ? <p className="us-admin-message us-admin-message--error">{leadsError}</p> : null}
            {leadsLoading && !leads.length ? <p className="us-admin-empty">טוען פניות…</p> : null}
            {!leadsLoading && !leads.length ? <p className="us-admin-empty">אין פניות עדיין</p> : null}
            {leads.length ? (
              <div className="us-admin-leads-list">
                {leads.map((lead) => (
                  <article key={lead.id} className="us-admin-lead-card">
                    <div className="us-admin-lead-head">
                      <strong>{lead.fullName}</strong>
                      <span dir="ltr">{lead.phone}</span>
                    </div>
                    <div className="us-admin-lead-meta">
                      <span>
                        התקבל:{" "}
                        {lead.createdAt
                          ? new Date(lead.createdAt).toLocaleString("he-IL")
                          : "—"}
                      </span>
                      <span>תאריך אירוע: {lead.eventDate || "לא צוין"}</span>
                    </div>
                    {lead.message ? <p className="us-admin-lead-message">{lead.message}</p> : null}
                    <div className="us-admin-lead-actions">
                      <label>
                        סטטוס
                        <select
                          value={lead.status || "new"}
                          onChange={(event) => updateLeadStatus(lead.id, event.target.value)}
                        >
                          <option value="new">חדש</option>
                          <option value="contacted">טופל</option>
                          <option value="closed">נסגר</option>
                        </select>
                      </label>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
          </div>
        </section>
          </>
        ) : null}

        {adminSection === "clients" ||
        adminSection === "archive" ||
        adminSection === "notRelevant" ? (
          <>
        <section className="us-admin-clients-stack">
          <div className="us-admin-card">
            <h2 className="us-admin-card-title">
              {adminSection === "archive"
                ? "ארכיון לקוחות"
                : adminSection === "notRelevant"
                  ? "לא רלוונטים"
                  : "לקוחות"}
            </h2>
            <div className="us-admin-card-body">
              <div className="us-admin-client-filters">
                <label className="us-admin-client-search">
                  <span className="us-admin-sr-only">חיפוש לקוחות</span>
                  <input
                    type="search"
                    className="us-admin-field-input"
                    placeholder="חיפוש מהיר: שם, תאריך, טלפון, משתמש…"
                    value={clientSearch}
                    onChange={(event) => setClientSearch(event.target.value)}
                    aria-label="חיפוש לקוחות"
                  />
                </label>
                {adminSection === "clients" ? (
                  <div className="us-admin-client-date-filters" role="group" aria-label="סינון לפי תאריך חתונה">
                    <label className="us-admin-field">
                      מתאריך
                      <input
                        className="us-admin-field-input"
                        type="date"
                        value={clientEventDateFrom}
                        onChange={(event) => setClientEventDateFrom(event.target.value)}
                      />
                    </label>
                    <label className="us-admin-field">
                      עד תאריך
                      <input
                        className="us-admin-field-input"
                        type="date"
                        value={clientEventDateTo}
                        onChange={(event) => setClientEventDateTo(event.target.value)}
                      />
                    </label>
                    {clientEventDateFrom || clientEventDateTo ? (
                      <button
                        className="us-admin-btn us-admin-btn--xs"
                        type="button"
                        onClick={() => {
                          setClientEventDateFrom("");
                          setClientEventDateTo("");
                        }}
                      >
                        נקה תאריכים
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {loadingClients ? <p className="us-admin-empty">טוען רשימה…</p> : null}
              {clientsError ? <p className="us-admin-message us-admin-message--error">{clientsError}</p> : null}
              {!loadingClients && !clientsTableSourceCount ? (
                <p className="us-admin-empty">
                  {adminSection === "archive"
                    ? "אין לקוחות בארכיון"
                    : adminSection === "notRelevant"
                      ? "אין לקוחות לא רלוונטיים"
                      : "אין לקוחות להצגה"}
                </p>
              ) : null}
              {!loadingClients && clientsTableSourceCount && !clientsTableRows.length ? (
                <p className="us-admin-empty">לא נמצאו לקוחות התואמים לסינון</p>
              ) : null}
              {clientsTableRows.length ? (
                <div className="us-admin-table-wrap">
                  <table className="us-admin-clients-table">
                    <thead>
                      <tr>
                        <th>לקוח</th>
                        <th>תאריך אירוע</th>
                        <th>טלפון</th>
                        <th>הודעות שחויבו</th>
                        <th>Twilio ($)</th>
                        <th>בשקלים (₪)</th>
                        <th>פעולות</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientsTableRows.map((client) => (
                        <tr
                          key={client.userId}
                          className={
                            String(selectedClientId) === String(client.userId) ? "is-active" : ""
                          }
                        >
                          <td>
                            <strong>{buildClientLabel(client)}</strong>
                            <span className="us-admin-table-sub">{client.username}</span>
                            {getClientAdminNote(client) ? (
                              <span className="us-admin-client-note" title={getClientAdminNote(client)}>
                                <StickyNote size={13} aria-hidden="true" />
                                <span>{getClientAdminNote(client)}</span>
                              </span>
                            ) : null}
                          </td>
                          <td>{buildClientSubline(client)}</td>
                          <td dir="ltr">{client.contactPhone || "—"}</td>
                          <td>{Number(client.successfulMessages) || 0}</td>
                          <td dir="ltr">{formatUsd(client.messageSupplierCost)}</td>
                          <td dir="ltr">
                            {client.messageSupplierCostIls != null
                              ? formatIls(client.messageSupplierCostIls)
                              : "—"}
                          </td>
                          <td>
                            <div className="us-admin-table-actions">
                              <button
                                className="us-admin-btn us-admin-btn--xs"
                                type="button"
                                disabled={String(impersonatingUserId) === String(client.userId)}
                                onClick={() => loginAsClient(client)}
                                aria-label={`כניסה כלקוח ${buildClientLabel(client)}`}
                              >
                                <LogIn size={14} />
                                כניסה כלקוח
                              </button>
                              <button
                                className="us-admin-btn us-admin-btn--xs us-admin-btn--primary"
                                type="button"
                                onClick={() => {
                                  setSelectedClientId(client.userId);
                                  window.requestAnimationFrame(() => {
                                    document
                                      .getElementById("admin-client-details")
                                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                                  });
                                }}
                              >
                                צפייה
                              </button>
                              <button
                                className={`us-admin-btn us-admin-btn--xs${
                                  getClientAdminNote(client) ? " us-admin-btn--note-active" : ""
                                }`}
                                type="button"
                                onClick={() => openClientNoteEditor(client)}
                                aria-label={
                                  getClientAdminNote(client)
                                    ? `עריכת הערה ל${buildClientLabel(client)}`
                                    : `הוספת הערה ל${buildClientLabel(client)}`
                                }
                                title={getClientAdminNote(client) || "הוספת הערה"}
                              >
                                <StickyNote size={14} />
                              </button>
                              {!isUsClient(client) ? (
                                <button
                                  className="us-admin-btn us-admin-btn--xs"
                                  type="button"
                                  onClick={() => openEditWizard(client)}
                                  aria-label="עריכת לקוח"
                                >
                                  <Pencil size={14} />
                                </button>
                              ) : null}
                              {adminSection === "notRelevant" ? (
                                <button
                                  className="us-admin-btn us-admin-btn--xs"
                                  type="button"
                                  disabled={String(relevanceUpdatingUserId) === String(client.userId)}
                                  onClick={(event) => setClientRelevance(client, false, event)}
                                  aria-label={`החזרת ${buildClientLabel(client)} לרשימת הלקוחות`}
                                  title="החזרה לרשימת לקוחות"
                                >
                                  <Undo2 size={14} />
                                </button>
                              ) : (
                                <button
                                  className="us-admin-btn us-admin-btn--xs us-admin-btn--ban"
                                  type="button"
                                  disabled={String(relevanceUpdatingUserId) === String(client.userId)}
                                  onClick={(event) => setClientRelevance(client, true, event)}
                                  aria-label={`סימון ${buildClientLabel(client)} כלא רלוונטי`}
                                  title="העברה ללא רלוונטים"
                                >
                                  <Ban size={14} />
                                </button>
                              )}
                              <button
                                className="us-admin-btn us-admin-btn--xs us-admin-btn--danger"
                                type="button"
                                onClick={(event) => deleteClient(client, event)}
                                aria-label="מחיקת לקוח"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          </div>

          {selectedClient ? (
          <div className="us-admin-card us-admin-client-details" id="admin-client-details">
            <div className="us-admin-client-details__header">
              <div className="us-admin-client-details__header-top">
                <div className="us-admin-client-details__title-wrap">
                  <h2 className="us-admin-card-title" style={{ margin: 0 }}>
                    {buildEventDisplayText(selectedClient.event) || selectedClient.username || "פרטי לקוח"}
                  </h2>
                  <p className="us-admin-client-details__meta">
                    {selectedClient.event?.eventDate ? (
                      <span>
                        <strong>תאריך:</strong> {formatIsraeliDate(selectedClient.event.eventDate)}
                      </span>
                    ) : null}
                    {selectedClient.event?.venueName ? (
                      <span>
                        <strong>מיקום:</strong> {selectedClient.event.venueName}
                      </span>
                    ) : null}
                  </p>
                </div>
                <button
                  className="us-admin-btn us-admin-btn--xs us-admin-client-details__close"
                  type="button"
                  onClick={() => setSelectedClientId("")}
                  aria-label="סגירת כרטיסיית לקוח"
                >
                  סגירה
                </button>
              </div>
              <div className="us-admin-client-details__stats">
                <div className="us-admin-client-overview" aria-label="סקירת עסקה">
                  <div className="us-admin-stat-card us-admin-stat-card--profit">
                    <h3>רווח נקי</h3>
                    <p>{formatIls(selectedNetProfitIls)}</p>
                    <span className="us-admin-stat-note">סה״כ עסקה − הוצאות Twilio/Meta</span>
                  </div>
                  <div className="us-admin-stat-card">
                    <h3>סה״כ העסקה</h3>
                    <p>{formatIls(selectedDealTotal)}</p>
                    <span className="us-admin-stat-note">
                      שולם {formatIls(selectedPaidTotal)}
                      {selectedDealTotal > selectedPaidTotal
                        ? ` · יתרה ${formatIls(selectedDealTotal - selectedPaidTotal)}`
                        : ""}
                    </span>
                  </div>
                  <div className="us-admin-stat-card">
                    <h3>סה״כ הוצאות</h3>
                    <p>{formatIls(selectedExpensesIls)}</p>
                    <span className="us-admin-stat-note">
                      Twilio + Meta/Facebook
                      {selectedClient.messageSupplierCost
                        ? ` · ${formatUsd(selectedClient.messageSupplierCost)}`
                        : ""}
                      {Number(selectedClient.successfulMessages) > 0
                        ? ` · ${selectedClient.successfulMessages} הודעות`
                        : ""}
                    </span>
                  </div>
                </div>
                <p className="us-admin-field-hint" style={{ margin: "0.55rem 0 0" }}>
                  הוצאות מתעדכנות מלוגי Twilio (כולל Meta). פירוט — בטאב «עלויות».
                </p>
              </div>
            </div>

            <div className="us-admin-client-tabs" role="tablist" aria-label="ניווט כרטיסיית לקוח">
              {[
                { id: "access", label: "פרטי לקוח וגישה" },
                { id: "deal", label: "חבילה ועסקה" },
                { id: "quota", label: "מכסות וקופונים" },
                { id: "costs", label: "עלויות" },
                { id: "failures", label: "דוח כשלים והודעות" }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`client-tab-${tab.id}`}
                  aria-selected={clientDetailsTab === tab.id}
                  aria-controls={`client-tab-panel-${tab.id}`}
                  className={`us-admin-client-tab${clientDetailsTab === tab.id ? " is-active" : ""}`}
                  onClick={() => setClientDetailsTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="us-admin-card-body us-admin-client-details__body">
              {clientDetailsTab === "access" ? (
                <div
                  className="us-admin-client-tab-panel"
                  role="tabpanel"
                  id="client-tab-panel-access"
                  aria-labelledby="client-tab-access"
                >
                  <h3 className="us-admin-client-tab-panel__title">הגדרות הודעות לאירוע הזה</h3>
                  <label className="us-admin-checkbox">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedClient.event?.guestFirstNameOnly)}
                      onChange={(changeEvent) => toggleGuestFirstNameOnly(changeEvent.target.checked)}
                    />
                    <span>קח את המילה הראשונה בלבד עד הרווח</span>
                  </label>
                  <p className="us-admin-field-hint">
                    לדוגמה, מוזמן בשם «אבי השכן מקומה 5» יקבל «שלום אבי». השם המלא נשאר ברשימת המוזמנים.
                  </p>

                  <h3 className="us-admin-client-tab-panel__title">פרטי התקשרות</h3>
                  <div className="us-admin-detail-grid">
                    <div className="us-admin-detail-item">
                      <span className="us-admin-detail-label">נפתח ע״י סוכן</span>
                      <span className="us-admin-detail-value">
                        {selectedClient.createdByAgentName ||
                          selectedClient.createdByAgentId ||
                          "—"}
                      </span>
                    </div>

                    <div className="us-admin-detail-item">
                      <span className="us-admin-detail-label">מספר הזמנה באטסי</span>
                      <div className="us-admin-link-row">
                        <span className="us-admin-detail-value us-admin-detail-value--mono">
                          {selectedClient.etsyOrderId || "—"}
                        </span>
                        {selectedClient.etsyOrderId ? (
                          <button
                            className="us-admin-btn us-admin-btn--xs"
                            type="button"
                            onClick={() => copyFieldValue("etsy", selectedClient.etsyOrderId)}
                            aria-label="העתקת מספר הזמנה"
                          >
                            <Copy size={14} />
                            {copiedField === "etsy" ? "הועתק" : ""}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="us-admin-detail-item">
                      <span className="us-admin-detail-label">כתובת מייל</span>
                      <div className="us-admin-link-row">
                        <span className="us-admin-detail-value">{selectedClient.contactEmail || "—"}</span>
                        {selectedClient.contactEmail ? (
                          <button
                            className="us-admin-btn us-admin-btn--xs"
                            type="button"
                            onClick={() => copyFieldValue("email", selectedClient.contactEmail)}
                            aria-label="העתקת מייל"
                          >
                            <Copy size={14} />
                            {copiedField === "email" ? "הועתק" : ""}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="us-admin-detail-item">
                      <span className="us-admin-detail-label">תאריך יצירה</span>
                      <span className="us-admin-detail-value">{formatCreatedAt(selectedClient.createdAt)}</span>
                    </div>

                    <div className="us-admin-detail-item">
                      <span className="us-admin-detail-label">טלפון איש קשר</span>
                      <div className="us-admin-link-row">
                        <span className="us-admin-detail-value us-admin-detail-value--mono" dir="ltr">
                          {selectedClient.contactPhone || "—"}
                        </span>
                        {selectedClient.contactPhone ? (
                          <button
                            className="us-admin-btn us-admin-btn--xs"
                            type="button"
                            onClick={() => copyFieldValue("phone", selectedClient.contactPhone)}
                            aria-label="העתקת טלפון"
                          >
                            <Copy size={14} />
                            {copiedField === "phone" ? "הועתק" : ""}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <h3 className="us-admin-client-tab-panel__title">פרטי כניסה ואימות</h3>
                  <div className="us-admin-detail-grid">
                    <div className="us-admin-detail-item">
                      <span className="us-admin-detail-label">שם משתמש</span>
                      <div className="us-admin-link-row">
                        <span className="us-admin-detail-value us-admin-detail-value--mono">{selectedClient.username}</span>
                        <button
                          className="us-admin-btn us-admin-btn--xs"
                          type="button"
                          onClick={() => copyFieldValue("username", selectedClient.username)}
                          aria-label="העתקת שם משתמש"
                        >
                          <Copy size={14} />
                          {copiedField === "username" ? "הועתק" : ""}
                        </button>
                      </div>
                    </div>

                    <div className="us-admin-detail-item">
                      <span className="us-admin-detail-label">סיסמה</span>
                      <div className="us-admin-link-row">
                        <span className="us-admin-detail-value us-admin-detail-value--mono">
                          {passwordForSelected || "—"}
                        </span>
                        {passwordForSelected ? (
                          <button
                            className="us-admin-btn us-admin-btn--xs"
                            type="button"
                            onClick={() => copyFieldValue("password", passwordForSelected)}
                            aria-label="העתקת סיסמה"
                          >
                            <Copy size={14} />
                            {copiedField === "password" ? "הועתק" : ""}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <h3 className="us-admin-client-tab-panel__title">קישורים ישירים</h3>
                  <div className="us-admin-detail-grid">
                    <div className="us-admin-detail-item us-admin-detail-item--wide">
                      <span className="us-admin-detail-label">קישור הזמנה</span>
                      <div className="us-admin-link-row">
                        <a href={selectedPublicUrl} target="_blank" rel="noreferrer">
                          {selectedPublicUrl}
                        </a>
                        <button
                          className="us-admin-btn us-admin-btn--xs"
                          type="button"
                          onClick={() => copyFieldValue("public", selectedPublicUrl)}
                          aria-label="העתקת קישור הזמנה"
                        >
                          <Copy size={14} />
                          {copiedField === "public" ? "הועתק" : ""}
                        </button>
                      </div>
                    </div>

                    <div className="us-admin-detail-item us-admin-detail-item--wide">
                      <span className="us-admin-detail-label">קישור דשבורד</span>
                      <div className="us-admin-link-row">
                        <a href={selectedDashboardUrl} target="_blank" rel="noreferrer">
                          {selectedDashboardUrl}
                        </a>
                        <button
                          className="us-admin-btn us-admin-btn--xs"
                          type="button"
                          onClick={() => copyFieldValue("dashboard", selectedDashboardUrl)}
                          aria-label="העתקת קישור דשבורד"
                        >
                          <Copy size={14} />
                          {copiedField === "dashboard" ? "הועתק" : ""}
                        </button>
                      </div>
                    </div>
                  </div>

                  {!isUsClient(selectedClient) && getEventCoverSrc(selectedClient.event) ? (
                    <img
                      className="us-admin-event-image"
                      src={getEventCoverSrc(selectedClient.event)}
                      alt="תמונת קאבר"
                    />
                  ) : null}

                  <div className="us-admin-share-block">
                    <p className="us-admin-share-title">שליחת הרשאות בוואטסאפ</p>
                    <p className="us-admin-field-hint">
                      שולח ללקוח את תבנית Welcome (`momo_welcome_onboarding_v2`) — שם + קישור
                      לדשבורד וכפתור &quot;להכניס מוזמנים&quot;. כדקה לאחר מכן נשלחת גם תבנית לקבלת פרטי גישה.
                    </p>
                    {credentialsNotice ? <p className="us-admin-message">{credentialsNotice}</p> : null}
                    <button
                      className="us-admin-btn us-admin-btn--primary"
                      type="button"
                      disabled={credentialsSending || !selectedClient.contactPhone}
                      onClick={sendCredentialsWhatsApp}
                      title={
                        selectedClient.contactPhone
                          ? "שליחת הודעת Welcome בוואטסאפ"
                          : "חסר מספר טלפון ללקוח"
                      }
                    >
                      {credentialsSending ? "שולח…" : "שלח הרשאות"}
                    </button>
                  </div>

                  <div className="us-admin-share-block">
                    <p className="us-admin-share-title">הודעה מוכנה ללקוח (להעתקה לוואטסאפ):</p>
                    <textarea className="us-admin-share-textarea" value={clientMessageForSelected} readOnly />
                    <button
                      className="us-admin-btn us-admin-btn--primary"
                      type="button"
                      onClick={() => copyClientMessage(clientMessageForSelected)}
                    >
                      {clientMessageCopied ? "הודעה הועתקה" : "העתק הודעה ללקוח"}
                    </button>
                  </div>
                </div>
              ) : null}

              {clientDetailsTab === "deal" ? (
                <div
                  className="us-admin-client-tab-panel"
                  role="tabpanel"
                  id="client-tab-panel-deal"
                  aria-labelledby="client-tab-deal"
                >
                  <div className="us-admin-payment-block us-admin-deal-block">
                    <h3>פרטי עסקה ושיווק</h3>
                    <p className="us-admin-field-hint">
                      כמעט תמיד מותאמת אישית — ברירת המחדל היא &quot;התאמה אישית&quot;. סמנו בדיוק אילו סבבים
                      ופיצ׳רים כלולים בעסקה.
                    </p>

                    <div className="us-admin-field">
                      <label className="us-admin-field-label" htmlFor="deal-package-type">
                        סוג חבילה
                      </label>
                      <select
                        id="deal-package-type"
                        className="us-admin-field-input"
                        name="packageType"
                        value={dealDraft.packageType}
                        onChange={onDealFieldChange}
                      >
                        {PACKAGE_TYPE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <fieldset className="us-admin-deal-features">
                      <legend>פיצ׳רים וסבבים כלולים (SYSTEM_ADMIN בלבד)</legend>
                      <div className="us-admin-whatsapp-templates" role="radiogroup" aria-label="תבנית וואטסאפ בחבילה">
                        {WHATSAPP_INVITE_TEMPLATE_OPTIONS.map((option) => {
                          const checked =
                            (dealDraft.includedFeatures?.whatsappInviteTemplate || "standard") ===
                            option.id;
                          return (
                            <label
                              key={option.id}
                              className={`us-admin-whatsapp-template${checked ? " is-selected" : ""}`}
                            >
                              <input
                                type="radio"
                                name="deal-whatsappInviteTemplate"
                                value={option.id}
                                checked={checked}
                                onChange={() => {
                                  const flags = deriveWhatsAppFlagsFromTemplate(option.id);
                                  setDealDraft((prev) => ({
                                    ...prev,
                                    includedFeatures: {
                                      ...prev.includedFeatures,
                                      ...flags
                                    }
                                  }));
                                }}
                              />
                              <span className="us-admin-whatsapp-template__body">
                                <span className="us-admin-whatsapp-template__title-row">
                                  <strong>{option.label}</strong>
                                  {option.badge ? (
                                    <span className="us-admin-whatsapp-template__badge">
                                      {option.badge}
                                    </span>
                                  ) : null}
                                </span>
                                <span className="us-admin-field-hint">{option.adminHint}</span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      <div className="us-admin-deal-features__grid">
                        {FEATURE_CHECKBOXES.map((feature) => (
                          <label key={feature.key} className="us-admin-deal-check">
                            <input
                              type="checkbox"
                              checked={Boolean(dealDraft.includedFeatures?.[feature.key])}
                              onChange={() => onDealFeatureToggle(feature.key)}
                            />
                            <span>{feature.label}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>

                    <div className="us-admin-field">
                      <label className="us-admin-field-label" htmlFor="deal-marketing-source">
                        מקור הגעה / שיווק
                      </label>
                      <input
                        id="deal-marketing-source"
                        className="us-admin-field-input"
                        name="marketingSource"
                        value={dealDraft.marketingSource}
                        onChange={onDealFieldChange}
                        placeholder='לדוגמה: Facebook - Linoy Lead'
                      />
                    </div>

                    <div className="us-admin-payment-entries">
                      <div className="us-admin-toolbar" style={{ marginBottom: "0.65rem" }}>
                        <h3 className="us-admin-share-title" style={{ margin: 0, flex: 1 }}>
                          תשלומים / הצעות מחיר
                        </h3>
                        <button
                          className="us-admin-btn us-admin-btn--primary us-admin-btn--xs"
                          type="button"
                          onClick={() => {
                            setShowPaymentEntryForm((prev) => !prev);
                            setPaymentEntryError("");
                          }}
                        >
                          {showPaymentEntryForm ? "ביטול" : "הוספת תשלום"}
                        </button>
                      </div>
                      <p className="us-admin-field-hint" style={{ marginTop: 0 }}>
                        כל שורה = הצעת מחיר (מלל חופשי). אם סומן כשולם — הסכום נכנס לקוביית ההכנסות
                        ולדוח לפי חודש.
                      </p>
                      <p className="us-admin-event-summary" style={{ margin: "0 0 0.75rem" }}>
                        <strong>סה״כ ששולם:</strong> ₪{selectedPaidTotal.toLocaleString("he-IL")}
                      </p>
                      {paymentEntryError ? (
                        <p className="us-admin-message us-admin-message--error">{paymentEntryError}</p>
                      ) : null}

                      {showPaymentEntryForm ? (
                        <form className="us-admin-payment-entry-form" onSubmit={addPaymentEntry}>
                          <div className="us-admin-field">
                            <label className="us-admin-field-label" htmlFor="payment-entry-quote">
                              הצעת מחיר (מלל חופשי)
                            </label>
                            <textarea
                              id="payment-entry-quote"
                              className="us-admin-field-input us-admin-deal-notes"
                              rows={2}
                              value={paymentEntryDraft.quoteText}
                              onChange={(e) =>
                                setPaymentEntryDraft((prev) => ({
                                  ...prev,
                                  quoteText: e.target.value
                                }))
                              }
                              placeholder="לדוגמה: סבב וואטסאפ נוסף / תוספת דיילת / יתרת חבילה VIP"
                              required
                            />
                          </div>
                          <div className="us-admin-payment-fields">
                            <div className="us-admin-field">
                              <label className="us-admin-field-label" htmlFor="payment-entry-amount">
                                סכום (₪)
                              </label>
                              <input
                                id="payment-entry-amount"
                                className="us-admin-field-input"
                                type="number"
                                min="0"
                                step="1"
                                value={paymentEntryDraft.amount}
                                onChange={(e) =>
                                  setPaymentEntryDraft((prev) => ({
                                    ...prev,
                                    amount: e.target.value
                                  }))
                                }
                                required
                              />
                            </div>
                            <div className="us-admin-field">
                              <label className="us-admin-field-label">
                                <input
                                  type="checkbox"
                                  checked={paymentEntryDraft.isPaid}
                                  onChange={(e) =>
                                    setPaymentEntryDraft((prev) => ({
                                      ...prev,
                                      isPaid: e.target.checked
                                    }))
                                  }
                                />{" "}
                                שולם
                              </label>
                            </div>
                          </div>
                          {paymentEntryDraft.isPaid ? (
                            <div className="us-admin-payment-fields">
                              <div className="us-admin-field">
                                <label className="us-admin-field-label" htmlFor="payment-entry-method">
                                  איך שולם?
                                </label>
                                <select
                                  id="payment-entry-method"
                                  className="us-admin-field-input"
                                  value={paymentEntryDraft.paymentMethod}
                                  onChange={(e) =>
                                    setPaymentEntryDraft((prev) => ({
                                      ...prev,
                                      paymentMethod: e.target.value
                                    }))
                                  }
                                >
                                  {DEAL_PAYMENT_METHOD_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="us-admin-field">
                                <label className="us-admin-field-label" htmlFor="payment-entry-paid-at">
                                  תאריך תשלום
                                </label>
                                <input
                                  id="payment-entry-paid-at"
                                  className="us-admin-field-input"
                                  type="date"
                                  value={paymentEntryDraft.paidAt}
                                  onChange={(e) =>
                                    setPaymentEntryDraft((prev) => ({
                                      ...prev,
                                      paidAt: e.target.value
                                    }))
                                  }
                                />
                              </div>
                            </div>
                          ) : null}
                          <button
                            className="us-admin-btn us-admin-btn--primary"
                            type="submit"
                            disabled={paymentEntrySaving}
                          >
                            {paymentEntrySaving ? "שומר…" : "שמירת תשלום"}
                          </button>
                        </form>
                      ) : null}

                      {selectedPaymentEntries.length ? (
                        <div className="us-admin-table-wrap" style={{ marginTop: "0.85rem" }}>
                          <table className="us-admin-clients-table">
                            <thead>
                              <tr>
                                <th>הצעת מחיר</th>
                                <th>סכום</th>
                                <th>סטטוס</th>
                                <th>אמצעי</th>
                                <th>תאריך</th>
                                <th>פעולות</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedPaymentEntries.map((entry) => (
                                <tr key={entry.id}>
                                  <td>{entry.quoteText || "—"}</td>
                                  <td>₪{Number(entry.amount || 0).toLocaleString("he-IL")}</td>
                                  <td>{entry.isPaid ? "שולם" : "ממתין"}</td>
                                  <td>
                                    {entry.isPaid
                                      ? entry.paymentMethodLabel ||
                                        DEAL_PAYMENT_METHOD_OPTIONS.find(
                                          (opt) => opt.value === entry.paymentMethod
                                        )?.label ||
                                        entry.paymentMethod ||
                                        "—"
                                      : "—"}
                                  </td>
                                  <td>
                                    {entry.isPaid && entry.paidAt
                                      ? formatIsraeliDate(String(entry.paidAt).slice(0, 10))
                                      : "—"}
                                  </td>
                                  <td>
                                    <div className="us-admin-table-actions">
                                      <button
                                        className="us-admin-btn us-admin-btn--xs"
                                        type="button"
                                        disabled={paymentEntrySaving}
                                        onClick={() => togglePaymentEntryPaid(entry)}
                                      >
                                        {entry.isPaid ? "סמן לא שולם" : "סמן שולם"}
                                      </button>
                                      <button
                                        className="us-admin-btn us-admin-btn--xs us-admin-btn--danger"
                                        type="button"
                                        disabled={paymentEntrySaving}
                                        onClick={() => deletePaymentEntry(entry)}
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="us-admin-empty">עדיין אין תשלומים ללקוח — לחצו «הוספת תשלום»</p>
                      )}
                    </div>

                    <div className="us-admin-field">
                      <label className="us-admin-field-label" htmlFor="deal-admin-notes">
                        הערות מנהל
                      </label>
                      <textarea
                        id="deal-admin-notes"
                        className="us-admin-field-input us-admin-deal-notes"
                        name="adminNotes"
                        rows={4}
                        value={dealDraft.adminNotes}
                        onChange={onDealFieldChange}
                        placeholder="חישוב מחיר מותאם, הנחות, מגבלות מיוחדות…"
                      />
                    </div>

                    <button
                      className="us-admin-btn us-admin-btn--primary"
                      type="button"
                      disabled={dealSaving}
                      onClick={saveDeal}
                    >
                      {dealSaving ? "שומר…" : dealSaved ? "נשמר" : "שמירת פרטי עסקה"}
                    </button>
                  </div>
                </div>
              ) : null}

              {clientDetailsTab === "quota" ? (
                <div
                  className="us-admin-client-tab-panel"
                  role="tabpanel"
                  id="client-tab-panel-quota"
                  aria-labelledby="client-tab-quota"
                >
                  <div className="us-admin-payment-block us-admin-whatsapp-quota-block">
                    <h3>מכסת וואטסאפ ללקוח (Twilio)</h3>
                    <p className="us-admin-field-hint">
                      אפשר להקצות ללקוח כמה קופונים שונים במקביל (למשל קוד X עם 100 הודעות וקוד Y עם 50).
                      כל הקצאה יוצרת קופון חדש — בלי לדרוס קופונים קיימים. ניתן גם לערוך מכסה ויתרה של קופון קיים.
                    </p>
                    {clientQuotaLoading ? <p className="us-admin-empty">טוען מכסה…</p> : null}
                    {clientQuotas.length ? (
                      <ul className="us-admin-coupon-list">
                        {clientQuotas.map((item) => {
                          const codeId = String(item.codeId || item._id || item.code || "");
                          const edit = couponEdits[codeId] || {
                            total_credits: String(item.total_credits ?? ""),
                            remaining_credits: String(item.remaining_credits ?? "")
                          };
                          const saving = couponSavingId === codeId;
                          const dirty =
                            Number(edit.total_credits) !== Number(item.total_credits) ||
                            Number(edit.remaining_credits) !== Number(item.remaining_credits);
                          return (
                            <li
                              key={codeId}
                              className={`us-admin-coupon-row${!item.isActive ? " is-inactive" : ""}`}
                            >
                              <div className="us-admin-coupon-row__meta">
                                <strong>{item.code}</strong>
                                <span>
                                  {!item.isActive
                                    ? "לא פעיל"
                                    : Number(item.remaining_credits) <= 0
                                      ? "מוצה"
                                      : "פעיל"}
                                </span>
                              </div>
                              <div className="us-admin-coupon-row__fields">
                                <label className="us-admin-coupon-row__field">
                                  <span>יתרה</span>
                                  <input
                                    className="us-admin-field-input"
                                    type="number"
                                    min="0"
                                    value={edit.remaining_credits}
                                    onChange={(event) =>
                                      setCouponEdits((prev) => ({
                                        ...prev,
                                        [codeId]: {
                                          ...edit,
                                          remaining_credits: event.target.value
                                        }
                                      }))
                                    }
                                    disabled={saving || clientQuotaLoading}
                                  />
                                </label>
                                <label className="us-admin-coupon-row__field">
                                  <span>מכסה</span>
                                  <input
                                    className="us-admin-field-input"
                                    type="number"
                                    min="1"
                                    value={edit.total_credits}
                                    onChange={(event) =>
                                      setCouponEdits((prev) => ({
                                        ...prev,
                                        [codeId]: {
                                          ...edit,
                                          total_credits: event.target.value
                                        }
                                      }))
                                    }
                                    disabled={saving || clientQuotaLoading}
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="us-admin-btn us-admin-btn--secondary"
                                  disabled={saving || clientQuotaLoading || !dirty}
                                  onClick={() => updateExistingCouponQuota(item)}
                                >
                                  {saving ? "שומר…" : "שמירת מכסה"}
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="us-admin-field-hint">ללקוח זה עדיין אין קופונים.</p>
                    )}
                    {clientQuotaMessage ? <p className="us-admin-message">{clientQuotaMessage}</p> : null}
                    {clientQuotaError ? (
                      <p className="us-admin-message us-admin-message--error">{clientQuotaError}</p>
                    ) : null}
                    <form className="us-admin-payment-fields" onSubmit={assignClientQuota}>
                      <div className="us-admin-field">
                        <label className="us-admin-field-label" htmlFor="client-quota-code">
                          שם קוד חדש (חובה שיהיה שונה מקופונים קיימים)
                        </label>
                        <input
                          id="client-quota-code"
                          className="us-admin-field-input"
                          value={clientQuotaDraft.code}
                          onChange={(event) =>
                            setClientQuotaDraft((prev) => ({ ...prev, code: event.target.value.toUpperCase() }))
                          }
                          placeholder="למשל: MOMO-Y50"
                        />
                      </div>
                      <div className="us-admin-field">
                        <label className="us-admin-field-label" htmlFor="client-quota-credits">
                          מכסת הודעות לקופון החדש
                        </label>
                        <input
                          id="client-quota-credits"
                          className="us-admin-field-input"
                          type="number"
                          min="1"
                          value={clientQuotaDraft.total_credits}
                          onChange={(event) =>
                            setClientQuotaDraft((prev) => ({ ...prev, total_credits: event.target.value }))
                          }
                          placeholder="למשל: 50"
                          required
                        />
                      </div>
                      <button className="us-admin-btn us-admin-btn--primary" type="submit" disabled={clientQuotaLoading}>
                        {clientQuotaLoading ? "שומר…" : clientQuotaSaved ? "קופון חדש נוסף" : "הוספת קופון נוסף ללקוח"}
                      </button>
                    </form>
                  </div>
                </div>
              ) : null}

              {clientDetailsTab === "costs" ? (
                <div
                  className="us-admin-client-tab-panel"
                  role="tabpanel"
                  id="client-tab-panel-costs"
                  aria-labelledby="client-tab-costs"
                >
                  <AdminWhatsAppBilling userId={selectedClient.userId} />
                </div>
              ) : null}

              {clientDetailsTab === "failures" ? (
                <div
                  className="us-admin-client-tab-panel"
                  role="tabpanel"
                  id="client-tab-panel-failures"
                  aria-labelledby="client-tab-failures"
                >
                  <AdminWhatsAppFailures userId={selectedClient.userId} />
                </div>
              ) : null}
            </div>
          </div>
          ) : null}
        </section>
          </>
        ) : null}

        {adminSection === "agents" ? (
          <section className="us-admin-card" style={{ marginBottom: "1.25rem" }}>
            <h2 className="us-admin-card-title">סוכנים</h2>
            <div className="us-admin-card-body">
              <p className="us-admin-field-hint" style={{ marginTop: 0 }}>
                חשבונות סוכנים מוגדרים בשרת (AGENTS_JSON). כאן מוצג סיכום לקוחות לפי סוכן.
              </p>
              {Object.keys(agentDirectory).length ? (
                <div className="us-admin-stats" style={{ marginBottom: "1rem" }}>
                  {Object.entries(agentDirectory).map(([id, name]) => (
                    <div key={id} className="us-admin-stat-card">
                      <h3>{name || id}</h3>
                      <p className="us-admin-stat-note" dir="ltr">
                        {id}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="us-admin-empty">לא הוגדרו סוכנים בשרת</p>
              )}
              {agentsSummary.length ? (
                <>
                  <h3 className="us-admin-share-title">לקוחות לפי סוכן</h3>
                  <div className="us-admin-stats" style={{ margin: 0 }}>
                    {agentsSummary.map((row) => (
                      <div key={row.agentId || "none"} className="us-admin-stat-card">
                        <h3>{row.agentName || row.agentId || "ללא סוכן"}</h3>
                        <p>{row.clientCount}</p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="us-admin-empty">אין עדיין לקוחות המשויכים לסוכנים</p>
              )}
            </div>
          </section>
        ) : null}

        {adminSection === "managers" ? (
          <section className="us-admin-card" style={{ marginBottom: "1.25rem" }}>
            <div className="us-admin-toolbar" style={{ marginBottom: "0.75rem" }}>
              <h2 className="us-admin-card-title" style={{ margin: 0 }}>
                מנהלי אירוע
              </h2>
              <button
                className="us-admin-btn"
                type="button"
                onClick={loadEventManagers}
                disabled={eventManagersLoading}
              >
                {eventManagersLoading ? "מרענן…" : "רענון"}
              </button>
            </div>
            <div className="us-admin-card-body">
              {eventManagersError ? (
                <p className="us-admin-message us-admin-message--error">{eventManagersError}</p>
              ) : null}
              {eventManagersNotice ? <p className="us-admin-message">{eventManagersNotice}</p> : null}
              {eventManagersEnv?.configured ? (
                <p className="us-admin-empty" style={{ marginBottom: "0.75rem" }}>
                  חשבון bootstrap מהשרת (env):{" "}
                  <strong dir="ltr">{eventManagersEnv.username}</strong>
                  {eventManagersEnv.displayName ? ` · ${eventManagersEnv.displayName}` : ""} — הסיסמה
                  נשמרת רק ב־EVENT_MANAGER_PASSWORD
                </p>
              ) : null}

              <form
                onSubmit={createEventManager}
                className="us-admin-toolbar"
                style={{ flexWrap: "wrap", gap: "0.5rem", marginBottom: "1rem", alignItems: "flex-end" }}
              >
                <label className="us-admin-field">
                  שם לתצוגה
                  <input
                    className="us-admin-field-input"
                    value={eventManagerForm.displayName}
                    onChange={(e) =>
                      setEventManagerForm((prev) => ({ ...prev, displayName: e.target.value }))
                    }
                    placeholder="הפקות אדיה"
                  />
                </label>
                <label className="us-admin-field">
                  שם משתמש
                  <input
                    className="us-admin-field-input"
                    dir="ltr"
                    value={eventManagerForm.username}
                    onChange={(e) =>
                      setEventManagerForm((prev) => ({ ...prev, username: e.target.value }))
                    }
                    placeholder="manager2"
                    required
                    autoComplete="off"
                  />
                </label>
                <label className="us-admin-field">
                  סיסמה
                  <input
                    className="us-admin-field-input"
                    dir="ltr"
                    type="text"
                    value={eventManagerForm.password}
                    onChange={(e) =>
                      setEventManagerForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                    placeholder="סיסמה להתחברות"
                    required
                    autoComplete="off"
                  />
                </label>
                <button
                  className="us-admin-btn us-admin-btn--primary"
                  type="submit"
                  disabled={eventManagerSaving}
                >
                  {eventManagerSaving ? "יוצר…" : "פתיחת מנהל אירוע"}
                </button>
              </form>

              {eventManagersLoading && !eventManagers.length ? (
                <p className="us-admin-empty">טוען מנהלי אירוע…</p>
              ) : null}
              {!eventManagersLoading && !eventManagers.length ? (
                <p className="us-admin-empty">אין עדיין מנהלי אירוע במערכת — אפשר לפתוח כאן</p>
              ) : null}
              {eventManagers.length ? (
                <div className="us-admin-leads-list">
                  {eventManagers.map((manager) => (
                    <article key={manager.id} className="us-admin-lead-card">
                      <div className="us-admin-lead-head">
                        <strong>{manager.displayName || manager.username}</strong>
                        <span dir="ltr">{manager.username}</span>
                      </div>
                      <div className="us-admin-lead-meta">
                        <span>סטטוס: {manager.active ? "פעיל" : "מושבת"}</span>
                        <span dir="ltr">סיסמה נוכחית: {manager.loginPassword || "—"}</span>
                      </div>
                      <div className="us-admin-lead-actions" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
                        <label>
                          סיסמה חדשה
                          <input
                            className="us-admin-field-input"
                            dir="ltr"
                            type="text"
                            value={eventManagerPasswordEdits[manager.id] || ""}
                            onChange={(e) =>
                              setEventManagerPasswordEdits((prev) => ({
                                ...prev,
                                [manager.id]: e.target.value
                              }))
                            }
                            placeholder="השאר ריק אם לא משנים"
                            autoComplete="off"
                          />
                        </label>
                        <button
                          className="us-admin-btn us-admin-btn--xs"
                          type="button"
                          onClick={() => {
                            const password = String(eventManagerPasswordEdits[manager.id] || "").trim();
                            if (!password) {
                              setEventManagersError("יש להזין סיסמה חדשה לפני שמירה");
                              return;
                            }
                            updateEventManager(manager.id, { password });
                          }}
                        >
                          עדכון סיסמה
                        </button>
                        <button
                          className="us-admin-btn us-admin-btn--xs"
                          type="button"
                          onClick={() => updateEventManager(manager.id, { active: !manager.active })}
                        >
                          {manager.active ? "השבתה" : "הפעלה"}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {adminSection === "failures" ? <AdminGlobalFailuresReport clients={clients} /> : null}

        {adminSection === "profit" ? <AdminProfitReport /> : null}

        {noteEditorClient ? (
          <div className="us-admin-modal-backdrop" role="presentation" onClick={closeClientNoteEditor}>
            <div
              className="us-admin-modal us-admin-note-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="admin-client-note-title"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="us-admin-modal-header">
                <h2 id="admin-client-note-title">
                  הערה — {buildClientLabel(noteEditorClient)}
                </h2>
                <button
                  className="us-admin-modal-close"
                  type="button"
                  onClick={closeClientNoteEditor}
                  aria-label="סגירה"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="us-admin-modal-body">
                <label className="us-admin-field-label" htmlFor="admin-client-note-input">
                  הערה שתוצג ברשימת הלקוחות
                </label>
                <textarea
                  id="admin-client-note-input"
                  className="us-admin-field-input us-admin-deal-notes"
                  rows={4}
                  value={noteDraft}
                  onChange={(event) => setNoteDraft(event.target.value)}
                  placeholder="לדוגמה: לשלוח תזכורת מחר, ממתין לתשלום…"
                  autoFocus
                />
                {error ? <p className="us-admin-message us-admin-message--error">{error}</p> : null}
              </div>
              <div className="us-admin-modal-footer">
                <button
                  className="us-admin-btn"
                  type="button"
                  disabled={noteSaving}
                  onClick={closeClientNoteEditor}
                >
                  ביטול
                </button>
                <button
                  className="us-admin-btn us-admin-btn--primary"
                  type="button"
                  disabled={noteSaving}
                  onClick={saveClientAdminNote}
                >
                  {noteSaving ? "שומר…" : "שמירת הערה"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {showCreateWizard ? (
          <div className="us-admin-modal-backdrop" role="presentation">
            <form className="us-admin-modal" onSubmit={onSubmit}>
              <div className="us-admin-modal-header">
                <h2 className="us-admin-card-title" style={{ border: "none", padding: 0, background: "transparent" }}>
                  {wizardMode === "edit" ? "עריכת לקוח" : "אשף יצירת לקוח חדש"}
                </h2>
                <button className="us-admin-modal-close" type="button" onClick={closeWizard} aria-label="סגירה">
                  <X size={18} />
                </button>
              </div>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="username">
                  שם משתמש <span className="us-admin-required">*</span>
                </label>
                <input
                  id="username"
                  className="us-admin-field-input"
                  name="username"
                  value={form.username}
                  onChange={onChange}
                  required
                />
              </div>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="password">
                  סיסמה {wizardMode === "create" ? <span className="us-admin-required">*</span> : null}{" "}
                  {wizardMode === "edit" ? "(השאירו ריק לשמירת הסיסמה הקיימת)" : ""}
                </label>
                <input
                  id="password"
                  className="us-admin-field-input"
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={onChange}
                  required={wizardMode === "create"}
                />
              </div>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="contactPhone">
                  טלפון הכלה (איש קשר) {wizardMode === "create" ? <span className="us-admin-required">*</span> : null}
                </label>
                <input
                  id="contactPhone"
                  className="us-admin-field-input"
                  name="contactPhone"
                  type="tel"
                  value={form.contactPhone}
                  onChange={onChange}
                  placeholder="05XXXXXXXX"
                  required={wizardMode === "create"}
                />
              </div>

              <hr className="us-admin-divider" />

              <h2 className="us-admin-card-title" style={{ border: "none", padding: "0 0 0.5rem", background: "transparent" }}>
                פרטי האירוע
              </h2>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="eventType">
                  סוג אירוע
                </label>
                <select id="eventType" className="us-admin-field-input" name="eventType" value={form.eventType} onChange={onChange}>
                  <option value="חתונה">חתונה</option>
                  <option value="חינה">חינה</option>
                  <option value="אירוסין">אירוסין</option>
                  <option value="ברית">ברית</option>
                  <option value="בר מצווה">בר מצווה</option>
                  <option value="בת מצווה">בת מצווה</option>
                  <option value="כנס">כנס</option>
                </select>
              </div>
              {isCoupleEventType(form.eventType) ? (
                <>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="groomName">
                      שם החתן <span className="us-admin-required">*</span>
                    </label>
                    <input
                      id="groomName"
                      className="us-admin-field-input"
                      name="groomName"
                      value={form.groomName}
                      onChange={onChange}
                      required
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="brideName">
                      שם הכלה <span className="us-admin-required">*</span>
                    </label>
                    <input
                      id="brideName"
                      className="us-admin-field-input"
                      name="brideName"
                      value={form.brideName}
                      onChange={onChange}
                      required
                    />
                  </div>
                </>
              ) : form.eventType === "ברית" ? (
                <>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="parentName1">
                      שם הורה 1
                    </label>
                    <input
                      id="parentName1"
                      className="us-admin-field-input"
                      name="parentName1"
                      value={form.parentName1}
                      onChange={onChange}
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="parentName2">
                      שם הורה 2
                    </label>
                    <input
                      id="parentName2"
                      className="us-admin-field-input"
                      name="parentName2"
                      value={form.parentName2}
                      onChange={onChange}
                    />
                  </div>
                </>
              ) : isConferenceEventType(form.eventType) ? (
                <>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="organizerName">
                      מארגן הכנס <span className="us-admin-required">*</span>
                    </label>
                    <input
                      id="organizerName"
                      className="us-admin-field-input"
                      name="organizerName"
                      value={form.organizerName}
                      onChange={onChange}
                      required
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="conferenceBrandName">
                      שם הבמה / מותג <span className="us-admin-required">*</span>
                    </label>
                    <input
                      id="conferenceBrandName"
                      className="us-admin-field-input"
                      name="conferenceBrandName"
                      value={form.conferenceBrandName}
                      onChange={onChange}
                      required
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="socialHandle">
                      הנדל בסושיאל
                    </label>
                    <input
                      id="socialHandle"
                      className="us-admin-field-input"
                      name="socialHandle"
                      value={form.socialHandle}
                      onChange={onChange}
                      dir="ltr"
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="locationAddress">
                      כתובת מלאה
                    </label>
                    <input
                      id="locationAddress"
                      className="us-admin-field-input"
                      name="locationAddress"
                      value={form.locationAddress}
                      onChange={onChange}
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="parkingDetails">
                      פרטי חניה
                    </label>
                    <input
                      id="parkingDetails"
                      className="us-admin-field-input"
                      name="parkingDetails"
                      value={form.parkingDetails}
                      onChange={onChange}
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="websiteUrl">
                      קישור לאתר
                    </label>
                    <input
                      id="websiteUrl"
                      className="us-admin-field-input"
                      name="websiteUrl"
                      value={form.websiteUrl}
                      onChange={onChange}
                      dir="ltr"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="batMitzvahName">
                      שם כלת המצווה
                    </label>
                    <input
                      id="batMitzvahName"
                      className="us-admin-field-input"
                      name="batMitzvahName"
                      value={form.batMitzvahName}
                      onChange={onChange}
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="parentName1">
                      שם הורה 1
                    </label>
                    <input
                      id="parentName1"
                      className="us-admin-field-input"
                      name="parentName1"
                      value={form.parentName1}
                      onChange={onChange}
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="parentName2">
                      שם הורה 2 (אופציונלי)
                    </label>
                    <input
                      id="parentName2"
                      className="us-admin-field-input"
                      name="parentName2"
                      value={form.parentName2}
                      onChange={onChange}
                      placeholder="אופציונלי"
                    />
                  </div>
                </>
              )}
              {!isConferenceEventType(form.eventType) ? (
                <>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="venueName">
                  שם המתחם
                </label>
                <VenueAutocomplete
                  id="venueName"
                  className="us-admin-field-input"
                  name="venueName"
                  value={form.venueName}
                  onChange={onChange}
                  onVenueSelect={applyVenueAutofill}
                  searchPath="/admin/venues"
                  placeholder="הקלידו שם אולם…"
                />
              </div>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="city">
                  עיר
                </label>
                <input id="city" className="us-admin-field-input" name="city" value={form.city} onChange={onChange} />
              </div>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="streetAndNumber">
                  רחוב ומספר
                </label>
                <input
                  id="streetAndNumber"
                  className="us-admin-field-input"
                  name="streetAndNumber"
                  value={form.streetAndNumber}
                  onChange={onChange}
                />
              </div>
                </>
              ) : null}
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="eventDate">
                  תאריך
                </label>
                <input
                  id="eventDate"
                  className="us-admin-field-input"
                  type="date"
                  name="eventDate"
                  value={form.eventDate}
                  onChange={onChange}
                />
              </div>
              {form.eventType === "ברית" ? (
                <div className="us-admin-field">
                  <label className="us-admin-field-label" htmlFor="eventDateHebrew">
                    תאריך עברי (אופציונלי)
                  </label>
                  <input
                    id="eventDateHebrew"
                    className="us-admin-field-input"
                    name="eventDateHebrew"
                    placeholder='למשל: כ״ג באייר תשפ״ו'
                    value={form.eventDateHebrew}
                    onChange={onChange}
                  />
                  <p className="us-admin-field-hint">מוצג בדף ההזמנה לברית ליד יום השבוע. אם ריק — לא יוצג.</p>
                </div>
              ) : null}
              {isCoupleEventType(form.eventType) ? (
                <>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="receptionTime">
                      שעת קבלת פנים
                    </label>
                    <input
                      id="receptionTime"
                      className="us-admin-field-input"
                      type="time"
                      name="receptionTime"
                      value={form.receptionTime}
                      onChange={onChange}
                    />
                  </div>
                  <div className="us-admin-field">
                    <label className="us-admin-field-label" htmlFor="eventTime">
                      {`שעת ${getCeremonyLabel(form.eventType)}`}
                    </label>
                    <input
                      id="eventTime"
                      className="us-admin-field-input"
                      type="time"
                      name="eventTime"
                      value={form.eventTime}
                      onChange={onChange}
                    />
                  </div>
                </>
              ) : (
                <div className="us-admin-field">
                  <label className="us-admin-field-label" htmlFor="eventTime">
                    {isConferenceEventType(form.eventType) ? "שעת התכנסות" : "שעה"}
                  </label>
                  <input
                    id="eventTime"
                    className="us-admin-field-input"
                    type="time"
                    name="eventTime"
                    value={form.eventTime}
                    onChange={onChange}
                  />
                </div>
              )}
              <div className="us-admin-field us-admin-field--full">
                <label className="us-admin-checkbox">
                  <input
                    type="checkbox"
                    name="transportationEnabled"
                    checked={Boolean(form.transportationEnabled)}
                    onChange={onChange}
                  />
                  <span>אפשר תיאום הסעות וטרמפים</span>
                </label>
              </div>
              {form.transportationEnabled ? (
                <div className="us-admin-field us-admin-field--full">
                  <label className="us-admin-field-label" htmlFor="transportationWhatsAppLink">
                    קישור לקבוצת וואטסאפ לטרמפים (אופציונלי)
                  </label>
                  <input
                    id="transportationWhatsAppLink"
                    className="us-admin-field-input"
                    name="transportationWhatsAppLink"
                    value={form.transportationWhatsAppLink}
                    onChange={onChange}
                    dir="ltr"
                    placeholder="https://chat.whatsapp.com/..."
                  />
                </div>
              ) : null}
              <div className="us-admin-field us-admin-field--full">
                <label className="us-admin-checkbox">
                  <input
                    type="checkbox"
                    name="showWazeButton"
                    checked={Boolean(form.showWazeButton)}
                    onChange={onChange}
                  />
                  <span>הצג כפתור ניווט ב-Waze בהזמנה</span>
                </label>
              </div>
              <div className="us-admin-field us-admin-field--full">
                <label className="us-admin-field-label" htmlFor="bitLinkBride">
                  קישור ביט לכלה
                </label>
                <input
                  id="bitLinkBride"
                  className="us-admin-field-input"
                  name="bitLinkBride"
                  value={form.bitLinkBride}
                  onChange={onChange}
                  dir="ltr"
                  placeholder="https://www.bitpay.co.il/..."
                />
                <p className="us-admin-field-hint">
                  נשלח כשלוחצים על כפתור Quick Reply עם מזהה BIT_BRIDE בתבנית הוואטסאפ.
                </p>
              </div>
              <div className="us-admin-field us-admin-field--full">
                <label className="us-admin-field-label" htmlFor="bitLinkGroom">
                  קישור ביט לחתן
                </label>
                <input
                  id="bitLinkGroom"
                  className="us-admin-field-input"
                  name="bitLinkGroom"
                  value={form.bitLinkGroom}
                  onChange={onChange}
                  dir="ltr"
                  placeholder="https://www.bitpay.co.il/..."
                />
                <p className="us-admin-field-hint">
                  נשלח כשלוחצים על כפתור Quick Reply עם מזהה BIT_GROOM בתבנית הוואטסאפ.
                </p>
              </div>
              <div className="us-admin-field us-admin-field--full">
                <label className="us-admin-field-label" htmlFor="bitLinkUnisex">
                  קישור ביט כללי (ללא הפרדה בין חתן לכלה)
                </label>
                <input
                  id="bitLinkUnisex"
                  className="us-admin-field-input"
                  name="bitLinkUnisex"
                  value={form.bitLinkUnisex}
                  onChange={onChange}
                  dir="ltr"
                  placeholder="https://www.bitpay.co.il/..."
                />
                <p className="us-admin-field-hint">
                  לתבנית «תזכורת יום האירוע (ללא מספר שולחן) – Waze + ביט כללי + PayBox»: קישור הביט
                  אחיד (מזהה BIT_UNSEX) — בלי בחירה בין חתן לכלה.
                </p>
              </div>
              <div className="us-admin-field us-admin-field--full">
                <label className="us-admin-field-label" htmlFor="payboxLink">
                  קישור PayBox למתנה
                </label>
                <input
                  id="payboxLink"
                  className="us-admin-field-input"
                  name="payboxLink"
                  value={form.payboxLink}
                  onChange={onChange}
                  dir="ltr"
                  placeholder="https://payboxapp.page.link/..."
                />
                <p className="us-admin-field-hint">
                  נשלח כשלוחצים על כפתור Quick Reply עם מזהה PAYBOX (נתמך בתבנית עם ביט כללי + PayBox).
                </p>
              </div>
              <div className="us-admin-field us-admin-field--full">
                <label className="us-admin-checkbox">
                  <input
                    type="checkbox"
                    name="foodSensitivitiesEnabled"
                    checked={Boolean(form.foodSensitivitiesEnabled)}
                    onChange={onChange}
                  />
                  <span>שאל לגבי רגישויות למזון / אלרגיות</span>
                </label>
              </div>
              <div className="us-admin-field us-admin-field--full">
                <label className="us-admin-checkbox">
                  <input
                    type="checkbox"
                    name="guestFirstNameOnly"
                    checked={Boolean(form.guestFirstNameOnly)}
                    onChange={onChange}
                  />
                  <span>קח את המילה הראשונה בלבד עד הרווח</span>
                </label>
              </div>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="maxPhoneRounds">
                  מכסת סבבי שיחה טלפוניים
                </label>
                <select
                  id="maxPhoneRounds"
                  className="us-admin-field-input"
                  name="maxPhoneRounds"
                  value={form.maxPhoneRounds}
                  onChange={onChange}
                >
                  <option value="0">ללא שירות שיחות טלפוניות</option>
                  <option value="1">סבב אחד</option>
                  <option value="2">2 סבבים</option>
                  <option value="3">3 סבבים</option>
                  <option value="4">4 סבבים</option>
                </select>
                <p className="us-admin-field-hint">
                  המוזמן יוסר אוטומטית מתור הסוכן לאחר מיצוי המכסה.
                </p>
              </div>
              <div className="us-admin-field us-admin-field--full">
                <span className="us-admin-field-label">תבנית וואטסאפ להזמנה</span>
                <div className="us-admin-whatsapp-templates" role="radiogroup" aria-label="תבנית וואטסאפ">
                  {WHATSAPP_INVITE_TEMPLATE_OPTIONS.map((option) => {
                    const checked = form.whatsappInviteTemplate === option.id;
                    return (
                      <label
                        key={option.id}
                        className={`us-admin-whatsapp-template${checked ? " is-selected" : ""}`}
                      >
                        <input
                          type="radio"
                          name="whatsappInviteTemplate"
                          value={option.id}
                          checked={checked}
                          onChange={() => {
                            const flags = deriveWhatsAppFlagsFromTemplate(option.id);
                            setForm((prev) => ({ ...prev, ...flags }));
                          }}
                        />
                        <span className="us-admin-whatsapp-template__body">
                          <span className="us-admin-whatsapp-template__title-row">
                            <strong>{option.label}</strong>
                            {option.badge ? (
                              <span className="us-admin-whatsapp-template__badge">{option.badge}</span>
                            ) : null}
                          </span>
                          <span className="us-admin-field-hint">{option.adminHint}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="us-admin-field">
                <label className="us-admin-field-label" htmlFor="eventImage">
                  תמונת אירוע
                </label>
                <input id="eventImage" className="us-admin-field-input" type="file" accept="image/*" onChange={onImageChange} />
                {form.coverPreviewUrl ? (
                  <>
                    <img className="us-admin-event-image" src={form.coverPreviewUrl} alt="תצוגה מקדימה" />
                    <button
                      type="button"
                      className="us-admin-btn"
                      onClick={() =>
                        setForm((prev) => {
                          if (prev.coverPreviewUrl?.startsWith("blob:")) {
                            URL.revokeObjectURL(prev.coverPreviewUrl);
                          }
                          return {
                            ...prev,
                            pendingCoverFile: null,
                            coverPreviewUrl: "",
                            cover: null,
                            clearCover: true,
                            imageDataUrl: ""
                          };
                        })
                      }
                    >
                      הסרת תמונה
                    </button>
                  </>
                ) : null}
              </div>

              <div className="us-admin-form-actions">
                <button className="us-admin-btn us-admin-btn--primary" disabled={loading} type="submit">
                  {loading ? "שומר…" : wizardMode === "edit" ? "שמירת שינויים" : "שמור לקוח"}
                </button>
                <button className="us-admin-btn" type="button" onClick={closeWizard}>
                  ביטול
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {result ? (
          <div className="us-admin-card us-admin-result-card">
            <h2 className="us-admin-card-title">🎉 יופי, הכול מוכן! 🎉</h2>
            <div className="us-admin-card-body">
              {welcomeNotice ? <p className="us-admin-message">{welcomeNotice}</p> : null}
              <div className="us-admin-detail-grid">
                <div className="us-admin-detail-item">
                  <span className="us-admin-detail-label">שם משתמש</span>
                  <span className="us-admin-detail-value">
                    {result.credentials?.username || result.username || "—"}
                  </span>
                </div>
                <div className="us-admin-detail-item">
                  <span className="us-admin-detail-label">סיסמה</span>
                  <span className="us-admin-detail-value us-admin-detail-value--mono">
                    {result.credentials?.password || result.loginPassword || "—"}
                  </span>
                </div>
                <div className="us-admin-detail-item us-admin-detail-item--wide">
                  <span className="us-admin-detail-label">קישור דשבורד</span>
                  <a href={clientDashboardUrl} target="_blank" rel="noreferrer">
                    {clientDashboardUrl}
                  </a>
                </div>
                <div className="us-admin-detail-item us-admin-detail-item--wide">
                  <span className="us-admin-detail-label">קישור הזמנה</span>
                  <a href={publicEventUrl} target="_blank" rel="noreferrer">
                    {publicEventUrl}
                  </a>
                </div>
              </div>
              <div className="us-admin-share-block" style={{ borderTop: "none", paddingTop: 0, marginTop: 0 }}>
                <p className="us-admin-share-title">הודעה מוכנה ללקוח:</p>
                <textarea className="us-admin-share-textarea" value={finalClientMessage} readOnly />
                <div className="us-admin-form-actions">
                  <button className="us-admin-btn us-admin-btn--primary" type="button" onClick={() => copyClientMessage(finalClientMessage)}>
                    {clientMessageCopied ? "הודעה הועתקה" : "העתק הודעה ללקוח"}
                  </button>
                  <button className="us-admin-btn" type="button" onClick={copyShareMessage}>
                    {copyDone ? "הועתק בהצלחה" : "העתקת הודעה לשליחה"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
        </div>
      </div>
    </div>
  );
}
