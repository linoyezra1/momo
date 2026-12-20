import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Armchair,
  Check,
  CircleCheck,
  LayoutGrid,
  MapPin,
  Plus,
  Search,
  Send,
  Users,
  X
} from "lucide-react";
import api from "../api";
import TableDispatchFeatureLockedNotice from "../components/TableDispatchFeatureLockedNotice.jsx";
import "../us/client-portal.css";
import "../il/il-portal.css";
import "../il/hostess.css";

function statusTagClass(status) {
  if (status === "מגיע") return "il-hostess-tag--status-yes";
  if (status === "אולי") return "il-hostess-tag--status-maybe";
  if (status === "הגיע לאירוע") return "il-hostess-tag--status-arrived";
  return "il-hostess-tag--status-default";
}

function isGuestArrived(guest) {
  return guest.status === "הגיע לאירוע" || Boolean(guest.hostessArrivedAt);
}

function defaultCheckInCount(guest) {
  const actual = Number(guest?.actualArrivedCount);
  if (Number.isFinite(actual) && actual > 0) return Math.max(1, Math.min(50, Math.round(actual)));
  const confirmed = Number(guest?.attendeesCount ?? guest?.guestCount ?? guest?.arrivingCount);
  if (Number.isFinite(confirmed) && confirmed > 0) return Math.max(1, Math.min(50, Math.round(confirmed)));
  return 1;
}

function expectedAttendeesCount(guest) {
  const confirmed = Number(guest?.attendeesCount ?? guest?.guestCount ?? guest?.arrivingCount);
  if (Number.isFinite(confirmed) && confirmed > 0) return Math.max(1, Math.round(confirmed));
  return 1;
}

function actualArrivedDisplayCount(guest) {
  const actual = Number(guest?.actualArrivedCount);
  if (Number.isFinite(actual) && actual >= 0) return Math.round(actual);
  return null;
}

/** Hostess count chip: arrived → "2/4", otherwise expected only. */
function GuestCountTag({ guest }) {
  const expected = expectedAttendeesCount(guest);
  const actual = actualArrivedDisplayCount(guest);
  const arrived = isGuestArrived(guest);

  if (arrived && actual != null) {
    return (
      <span className="il-hostess-tag il-hostess-tag--count" title="הגיעו בפועל / היו אמורים להגיע">
        <Users size={12} aria-hidden="true" />
        <span className="il-hostess-count-ratio">
          <strong className="il-hostess-count-ratio__actual">{actual}</strong>
          <span className="il-hostess-count-ratio__sep">/</span>
          <span className="il-hostess-count-ratio__expected">{expected}</span>
        </span>
      </span>
    );
  }

  return (
    <span className="il-hostess-tag il-hostess-tag--count" title="כמות מאושרת מראש">
      <Users size={12} aria-hidden="true" />
      <span className="il-hostess-count-ratio__expected">{expected}</span>
      <span className="il-hostess-count-ratio__label">מאושר</span>
    </span>
  );
}

function guestHasPhone(guest) {
  return Boolean(String(guest?.phone || "").trim());
}

const emptyAddGuestForm = {
  fullName: "",
  phone: "",
  attendeesCount: 1
};

export default function HostessPage() {
  const { eventId } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [eventLabel, setEventLabel] = useState("");
  const [eventInfo, setEventInfo] = useState(null);
  const [guests, setGuests] = useState([]);
  const [tables, setTables] = useState([]);
  const [query, setQuery] = useState("");
  const searchInputRef = useRef(null);
  const [canSendTableWhatsApp, setCanSendTableWhatsApp] = useState(false);
  const [arriveModal, setArriveModal] = useState(null);
  const [checkInGuest, setCheckInGuest] = useState(null);
  const [checkInCount, setCheckInCount] = useState(1);
  const [toast, setToast] = useState(null);
  const [busyGuestId, setBusyGuestId] = useState("");
  const [seatGuest, setSeatGuest] = useState(null);
  const [selectedTableId, setSelectedTableId] = useState("");
  const [seatSuccess, setSeatSuccess] = useState(null);
  const [addGuestOpen, setAddGuestOpen] = useState(false);
  const [addGuestForm, setAddGuestForm] = useState(emptyAddGuestForm);
  const [addGuestError, setAddGuestError] = useState("");
  const [addingGuest, setAddingGuest] = useState(false);

  const loadHostess = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get(`/hostess/${eventId}`);
      setEventLabel(data.eventLabel || "");
      setEventInfo(data.event || null);
      setGuests(data.guests || []);
      setTables(data.tables || []);
      setCanSendTableWhatsApp(Boolean(data.features?.canSendTableWhatsApp));
    } catch (loadError) {
      setError(loadError.response?.data?.message || "טעינת מסך דיילת נכשלה");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadHostess();
  }, [loadHostess]);

  useEffect(() => {
    if (!toast?.autoDismiss) return undefined;
    const timer = window.setTimeout(() => setToast(null), toast.durationMs || 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message, { tone = "success", autoDismiss = true, durationMs = 3200 } = {}) => {
    setToast({ message, tone, autoDismiss, durationMs });
  };

  const clearSearchAndFocus = () => {
    setQuery("");
    window.requestAnimationFrame(() => {
      searchInputRef.current?.focus?.();
      searchInputRef.current?.select?.();
    });
  };

  const closeArriveModal = () => {
    setArriveModal(null);
    clearSearchAndFocus();
  };

  const filteredGuests = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return guests;
    return guests.filter((guest) => {
      return (
        String(guest.fullName || "").toLowerCase().includes(q) ||
        String(guest.phone || "").includes(q) ||
        String(guest.tableLabel || "").toLowerCase().includes(q)
      );
    });
  }, [guests, query]);

  const arrivedCount = useMemo(
    () =>
      guests.reduce((sum, guest) => {
        if (!isGuestArrived(guest)) return sum;
        const count = Number(
          guest.actualArrivedCount ??
            guest.arrivedCount ??
            guest.attendeesCount ??
            guest.guestCount ??
            guest.arrivingCount ??
            1
        );
        return sum + (Number.isFinite(count) && count > 0 ? count : 1);
      }, 0),
    [guests]
  );

  const arrivedRecordsCount = useMemo(
    () => guests.filter((guest) => isGuestArrived(guest)).length,
    [guests]
  );

  const seatNeeded = Math.max(1, Number(seatGuest?.attendeesCount) || 1);

  const openCheckInModal = (guest) => {
    setCheckInGuest(guest);
    setCheckInCount(defaultCheckInCount(guest));
  };

  const closeCheckInModal = () => {
    if (busyGuestId) return;
    setCheckInGuest(null);
  };

  const adjustCheckInCount = (delta) => {
    setCheckInCount((prev) => Math.max(1, Math.min(50, Number(prev || 1) + delta)));
  };

  const markArrived = async (guest, actualArrivedCount) => {
    const count = Math.max(1, Math.min(50, Number(actualArrivedCount) || defaultCheckInCount(guest)));
    setBusyGuestId(guest._id);
    const previous = { ...guest };
    setGuests((prev) =>
      prev.map((item) =>
        item._id === guest._id
          ? {
              ...item,
              status: "הגיע לאירוע",
              hostessArrivedAt: new Date().toISOString(),
              arrivalMarkedBy: "HOSTESS",
              actualArrivedCount: count
            }
          : item
      )
    );
    try {
      const { data } = await api.post(`/hostess/${eventId}/guests/${guest._id}/arrive`, {
        actualArrivedCount: count
      });
      setGuests((prev) =>
        prev.map((item) =>
          item._id === guest._id
            ? {
                ...item,
                ...(data.guest || {}),
                tableLabel: data.tableLabel || item.tableLabel,
                status: data.status || data.guest?.status || "הגיע לאירוע",
                arrivalMarkedBy: data.markedBy || "HOSTESS",
                actualArrivedCount: data.actualArrivedCount ?? data.guest?.actualArrivedCount ?? count,
                attendeesCount:
                  data.guest?.attendeesCount ?? item.attendeesCount ?? expectedAttendeesCount(guest)
              }
            : item
        )
      );
      setCheckInGuest(null);
      setQuery("");
      setArriveModal({
        fullName: guest.fullName,
        tableLabel: data.tableLabel || guest.tableLabel || "",
        message: data.message,
        guestId: guest._id,
        phone: guest.phone || data.guest?.phone || "",
        seatingTableId: data.guest?.seatingTableId || guest.seatingTableId || "",
        actualArrivedCount: data.actualArrivedCount ?? count
      });
    } catch (arriveError) {
      setGuests((prev) => prev.map((item) => (item._id === guest._id ? previous : item)));
      showToast(arriveError.response?.data?.message || "סימון הגעה נכשל", { tone: "error" });
    } finally {
      setBusyGuestId("");
    }
  };

  const confirmCheckIn = () => {
    if (!checkInGuest) return;
    markArrived(checkInGuest, checkInCount);
  };

  const openWhatsAppFlow = (guest) => {
    if (!canSendTableWhatsApp) return;
    if (!guestHasPhone(guest)) {
      showToast("למוזמן אין מספר טלפון — לא ניתן לשלוח WhatsApp", { tone: "error" });
      return;
    }
    if (!guest.seatingTableId && !guest.tableLabel) {
      showToast("יש לשבץ את המוזמן לשולחן לפני שליחת מספר שולחן", { tone: "error" });
      return;
    }
    sendTableWhatsApp(guest);
  };

  const openAddGuestModal = () => {
    setAddGuestForm(emptyAddGuestForm);
    setAddGuestError("");
    setAddGuestOpen(true);
  };

  const closeAddGuestModal = () => {
    if (addingGuest) return;
    setAddGuestOpen(false);
    setAddGuestError("");
  };

  const submitAddGuest = async (submitEvent) => {
    submitEvent.preventDefault();
    const fullName = String(addGuestForm.fullName || "").trim();
    if (!fullName) {
      setAddGuestError("יש להזין שם מלא");
      return;
    }
    setAddingGuest(true);
    setAddGuestError("");
    try {
      const { data } = await api.post(`/hostess/${eventId}/guests`, {
        fullName,
        phone: String(addGuestForm.phone || "").trim(),
        attendeesCount: Math.max(1, Number(addGuestForm.attendeesCount) || 1)
      });
      const created = data.guest;
      if (created) {
        setGuests((prev) =>
          [...prev, created].sort((a, b) =>
            String(a.fullName || "").localeCompare(String(b.fullName || ""), "he")
          )
        );
      }
      if (Array.isArray(data.tables)) setTables(data.tables);
      setAddGuestOpen(false);
      setAddGuestForm(emptyAddGuestForm);
      showToast(data.message || "המוזמן נוסף בהצלחה", { tone: "success" });
      if (created && !created.seatingTableId) {
        setSelectedTableId("");
        setSeatGuest(created);
      }
    } catch (addError) {
      setAddGuestError(addError.response?.data?.message || "הוספת מוזמן נכשלה");
    } finally {
      setAddingGuest(false);
    }
  };

  const sendTableWhatsApp = async (guest) => {
    setBusyGuestId(guest._id);
    try {
      const { data } = await api.post(`/hostess/${eventId}/guests/${guest._id}/send-table-whatsapp`);
      showToast(data.message || "בוצעה שליחה", { tone: "success", durationMs: 4000 });
    } catch (sendError) {
      if (sendError.response?.data?.code === "feature_disabled") {
        setCanSendTableWhatsApp(false);
      }
      showToast(sendError.response?.data?.message || "שליחת WhatsApp נכשלה", { tone: "error" });
    } finally {
      setBusyGuestId("");
    }
  };

  const openSeatModal = (guest) => {
    setSelectedTableId("");
    setSeatGuest(guest);
  };

  const closeSeatModal = () => {
    setSeatGuest(null);
    setSelectedTableId("");
  };

  const selectedSeatTable = useMemo(
    () => tables.find((table) => table.tableId === selectedTableId) || null,
    [selectedTableId, tables]
  );
  const selectedSeatIsFull =
    Boolean(selectedSeatTable) && Number(selectedSeatTable.remaining) < seatNeeded;

  const confirmSeatAtTable = async () => {
    if (!seatGuest || !selectedTableId) return;
    setBusyGuestId(seatGuest._id);
    try {
      const { data } = await api.post(`/hostess/${eventId}/guests/${seatGuest._id}/assign-table`, {
        tableId: selectedTableId
      });
      setGuests((prev) =>
        prev.map((item) =>
          item._id === seatGuest._id
            ? {
                ...item,
                ...(data.guest || {}),
                seatingTableId: selectedTableId,
                tableLabel: data.tableLabel || selectedTableId
              }
            : item
        )
      );
      if (Array.isArray(data.tables)) setTables(data.tables);
      setSeatGuest(null);
      setSelectedTableId("");
      setSeatSuccess({
        guestId: seatGuest._id,
        fullName: seatGuest.fullName,
        tableLabel: data.tableLabel || selectedTableId,
        phone: seatGuest.phone || "",
        overCapacity: Boolean(data.overCapacity),
        overfillWarning: data.overfillWarning || ""
      });
      if (data.overCapacity) {
        showToast(data.overfillWarning || "השולחן מלא — השיבוץ בוצע בכל זאת", {
          tone: "error",
          durationMs: 4500
        });
      }
    } catch (assignError) {
      showToast(assignError.response?.data?.message || "שיבוץ לשולחן נכשל", { tone: "error" });
    } finally {
      setBusyGuestId("");
    }
  };

  return (
    <div className="il-hostess-page" dir="rtl" lang="he">
      <div className="il-hostess-shell">
        <header className="il-hostess-header">
          <div className="il-hostess-header__inner">
            <div className="il-hostess-header__top">
              <div>
                <p className="il-hostess-eyebrow">שלום, דיילת</p>
                <h1>קבלת פנים · {eventLabel || "דיילת דיגיטלית"}</h1>
              </div>
              <div className="il-hostess-header__aside">
                <Link
                  className="il-hostess-seating-link"
                  to={`/hostess/${eventId}/seating`}
                  title="מפת הושבה"
                >
                  <LayoutGrid size={15} aria-hidden="true" />
                  מפת הושבה
                </Link>
                <div
                  className="il-hostess-arrived-count"
                  aria-label={`${arrivedCount} הגיעו מתוך ${arrivedRecordsCount} הזמנות`}
                >
                  <span className="il-hostess-arrived-count__num">{arrivedCount}</span>
                  <span className="il-hostess-arrived-count__label">הגיעו</span>
                  <span className="il-hostess-arrived-count__sub">
                    מתוך {arrivedRecordsCount} הזמנות
                  </span>
                </div>
              </div>
            </div>

            <label className="il-hostess-search">
              <Search size={16} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="חיפוש לפי שם או טלפון..."
                autoFocus
                aria-label="חיפוש מוזמנים"
              />
              {query ? (
                <button
                  type="button"
                  className="il-hostess-search__clear"
                  aria-label="נקה חיפוש"
                  onClick={clearSearchAndFocus}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              ) : null}
            </label>
          </div>
        </header>

        <div className="il-hostess-body">
          {error ? <p className="il-hostess-status-line il-hostess-status-line--error">{error}</p> : null}
          {loading ? <p className="il-hostess-status-line">טוען…</p> : null}
          {!loading && !canSendTableWhatsApp ? (
            <TableDispatchFeatureLockedNotice
              event={eventInfo}
              eventLabel={eventLabel}
              eventId={eventId}
              className="il-hostess-wa-locked"
            />
          ) : null}

          <div className="il-hostess-toolbar">
            <button type="button" className="il-hostess-btn il-hostess-btn--secondary" onClick={openAddGuestModal}>
              <Plus size={14} aria-hidden="true" />
              הוסף מוזמן שלא אישר הגעה
            </button>
          </div>

          <ul className="il-hostess-list">
            {!loading && !filteredGuests.length ? (
              <li className="il-hostess-empty">לא נמצאו מוזמנים</li>
            ) : null}
            {filteredGuests.map((guest) => {
              const arrived = isGuestArrived(guest);
              const isSeated = Boolean(guest.seatingTableId || guest.tableLabel);
              return (
                <li key={guest._id} className={`il-hostess-card${arrived ? " is-arrived" : ""}`}>
                  <div className="il-hostess-card__info">
                    <div className="il-hostess-card__name-row">
                      <h2 className="il-hostess-card__name">{guest.fullName}</h2>
                      {arrived ? (
                        <span className="il-hostess-arrived-badge">
                          <CircleCheck size={12} aria-hidden="true" />
                          הגיע
                        </span>
                      ) : null}
                    </div>
                    <span className="il-hostess-card__phone" dir="ltr">
                      {guest.phone || "—"}
                    </span>
                    <div className="il-hostess-card__tags">
                      <span className={`il-hostess-tag ${isSeated ? "il-hostess-tag--table" : "il-hostess-tag--no-table"}`}>
                        <Armchair size={12} aria-hidden="true" />
                        {guest.tableLabel ? `שולחן ${guest.tableLabel}` : "ללא שולחן"}
                      </span>
                      <span className={`il-hostess-tag ${statusTagClass(guest.status)}`}>
                        {guest.status || "לא ידוע"}
                      </span>
                      <GuestCountTag guest={guest} />
                    </div>
                  </div>
                  <div className="il-hostess-card__actions">
                    <button
                      type="button"
                      className={`il-hostess-btn ${arrived ? "il-hostess-btn--outline" : "il-hostess-btn--primary"}`}
                      disabled={busyGuestId === guest._id}
                      onClick={() => openCheckInModal(guest)}
                    >
                      <Check size={14} aria-hidden="true" />
                      {arrived ? "עדכון הגעה" : "המוזמן הגיע"}
                    </button>
                    {!isSeated ? (
                      <button
                        type="button"
                        className="il-hostess-btn il-hostess-btn--secondary"
                        disabled={busyGuestId === guest._id}
                        onClick={() => openSeatModal(guest)}
                      >
                        <Armchair size={14} aria-hidden="true" />
                        הושבה בשולחן ריק
                      </button>
                    ) : null}
                    {canSendTableWhatsApp && guestHasPhone(guest) ? (
                      <button
                        type="button"
                        className="il-hostess-btn il-hostess-btn--ghost"
                        disabled={busyGuestId === guest._id}
                        onClick={() => openWhatsAppFlow(guest)}
                      >
                        <Send size={14} aria-hidden="true" />
                        שלח מס׳ שולחן ב-WhatsApp
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {toast ? (
        <div
          className={`il-hostess-toast-popup il-hostess-toast-popup--${toast.tone}`}
          role="status"
          aria-live="polite"
        >
          {toast.tone === "success" ? <Check size={18} aria-hidden="true" /> : null}
          <span>{toast.message}</span>
          <button
            type="button"
            className="il-hostess-toast-popup__close"
            aria-label="סגירה"
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>
        </div>
      ) : null}

      {checkInGuest ? (
        <div className="us-modal-backdrop" role="presentation" onClick={closeCheckInModal}>
          <form
            className="us-modal-card il-hostess-modal il-hostess-modal--checkin"
            role="dialog"
            aria-modal="true"
            aria-label="אישור כניסה"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              confirmCheckIn();
            }}
          >
            <div className="il-hostess-modal__head">
              <div>
                <h2>אישור כניסה - כמה הגיעו בפועל?</h2>
                <p>
                  מוזמן: <strong>{checkInGuest.fullName}</strong>
                  {" "}
                  · מאושר מראש:{" "}
                  <span className="il-hostess-count-ratio__expected">
                    {expectedAttendeesCount(checkInGuest)}
                  </span>
                  {isGuestArrived(checkInGuest) && actualArrivedDisplayCount(checkInGuest) != null ? (
                    <>
                      {" "}
                      · בפועל קודם: <strong>{actualArrivedDisplayCount(checkInGuest)}</strong>
                    </>
                  ) : null}
                </p>
              </div>
              <button
                type="button"
                className="il-hostess-modal__close"
                aria-label="סגירה"
                onClick={closeCheckInModal}
                disabled={busyGuestId === checkInGuest._id}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="il-hostess-count-stepper" role="group" aria-label="כמות שהגיעה בפועל">
              <button
                type="button"
                className="il-hostess-count-stepper__btn"
                aria-label="הקטנה"
                onClick={() => adjustCheckInCount(-1)}
                disabled={checkInCount <= 1 || busyGuestId === checkInGuest._id}
              >
                −
              </button>
              <input
                className="il-hostess-count-stepper__value"
                type="number"
                min="1"
                max="50"
                value={checkInCount}
                onChange={(event) =>
                  setCheckInCount(Math.max(1, Math.min(50, Number(event.target.value) || 1)))
                }
                disabled={busyGuestId === checkInGuest._id}
                aria-label="כמות שהגיעה בפועל"
                required
              />
              <button
                type="button"
                className="il-hostess-count-stepper__btn"
                aria-label="הגדלה"
                onClick={() => adjustCheckInCount(1)}
                disabled={checkInCount >= 50 || busyGuestId === checkInGuest._id}
              >
                +
              </button>
            </div>

            <div className="us-modal-actions">
              <button
                className="il-hostess-btn il-hostess-btn--primary"
                type="submit"
                disabled={busyGuestId === checkInGuest._id}
              >
                {busyGuestId === checkInGuest._id ? "שומר…" : "אישור כניסה"}
              </button>
              <button
                className="il-hostess-btn il-hostess-btn--outline"
                type="button"
                disabled={busyGuestId === checkInGuest._id}
                onClick={closeCheckInModal}
              >
                ביטול
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {arriveModal ? (
        <div className="us-modal-backdrop" role="presentation" onClick={closeArriveModal}>
          <div
            className="us-modal-card il-hostess-modal il-hostess-modal--arrive"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>המוזמן הגיע</h2>
            <p className="il-hostess-modal__lead">
              {arriveModal.tableLabel
                ? `${arriveModal.fullName} יושב/ת בשולחן ${arriveModal.tableLabel}`
                : arriveModal.message || `${arriveModal.fullName} עדיין לא משובץ/ת לשולחן`}
            </p>
            {arriveModal.actualArrivedCount ? (
              <p className="il-hostess-modal__meta">הגיעו בפועל: {arriveModal.actualArrivedCount}</p>
            ) : null}
            <div className="us-modal-actions il-hostess-modal__arrive-actions">
              {arriveModal.tableLabel || arriveModal.seatingTableId ? (
                <>
                  {canSendTableWhatsApp && guestHasPhone(arriveModal) ? (
                    <button
                      className="il-hostess-btn il-hostess-btn--primary"
                      type="button"
                      onClick={() => {
                        const guest = guests.find((item) => item._id === arriveModal.guestId) || {
                          _id: arriveModal.guestId,
                          fullName: arriveModal.fullName,
                          tableLabel: arriveModal.tableLabel,
                          seatingTableId: arriveModal.seatingTableId || "assigned",
                          phone: arriveModal.phone || ""
                        };
                        setArriveModal(null);
                        setQuery("");
                        openWhatsAppFlow(guest);
                      }}
                    >
                      שלח לו מס׳ שולחן בוואטסאפ
                    </button>
                  ) : !canSendTableWhatsApp ? (
                    <TableDispatchFeatureLockedNotice
                      event={eventInfo}
                      eventLabel={eventLabel}
                      eventId={eventId}
                      className="il-hostess-wa-locked"
                    />
                  ) : null}
                </>
              ) : (
                <button
                  className="il-hostess-btn il-hostess-btn--primary"
                  type="button"
                  onClick={() => {
                    const guest = guests.find((item) => item._id === arriveModal.guestId) || {
                      _id: arriveModal.guestId,
                      fullName: arriveModal.fullName,
                      phone: arriveModal.phone || "",
                      attendeesCount: 1
                    };
                    setArriveModal(null);
                    setQuery("");
                    openSeatModal(guest);
                  }}
                >
                  <Armchair size={16} aria-hidden="true" />
                  הושבה בשולחן
                </button>
              )}
              <button
                className="il-hostess-btn il-hostess-btn--outline"
                type="button"
                onClick={closeArriveModal}
              >
                סגירה
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {seatGuest ? (
        <div className="us-modal-backdrop" role="presentation" onClick={closeSeatModal}>
          <div
            className="us-modal-card il-hostess-modal il-hostess-modal--seat"
            role="dialog"
            aria-modal="true"
            aria-label={`בחירת שולחן עבור ${seatGuest.fullName}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="il-hostess-modal__head">
              <div>
                <h2>בחירת שולחן</h2>
                <p>
                  הושבת <strong>{seatGuest.fullName}</strong>
                  {seatNeeded > 1 ? ` (${seatNeeded} מקומות)` : ""} בשולחן
                </p>
              </div>
              <button
                type="button"
                className="il-hostess-modal__close"
                aria-label="סגירה"
                onClick={closeSeatModal}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            {!tables.length ? (
              <p className="il-hostess-status-line il-hostess-status-line--error" style={{ marginTop: "1rem" }}>
                אין שולחנות במערך ההושבה
              </p>
            ) : (
              <div className="il-hostess-table-grid">
                {tables.map((table) => {
                  const full = Number(table.remaining) < seatNeeded;
                  const selected = selectedTableId === table.tableId;
                  return (
                    <button
                      key={table.tableId}
                      type="button"
                      className={`il-hostess-table-cell${selected ? " is-selected" : ""}${
                        full ? " is-full" : ""
                      }`}
                      disabled={busyGuestId === seatGuest._id}
                      aria-pressed={selected}
                      onClick={() => setSelectedTableId(table.tableId)}
                    >
                      <span className="il-hostess-table-cell__num">{table.displayLabel || table.label}</span>
                      <span className="il-hostess-table-cell__meta">
                        <Users size={12} aria-hidden="true" />
                        {full ? "מלא" : `${table.remaining} פנויים`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedSeatIsFull ? (
              <p className="il-hostess-table-overfill-warn" role="alert">
                השולחן מלא — אפשר לשבץ בכל זאת, אך ייווצר עומס מעבר לקיבולת
              </p>
            ) : (
              <p className="il-hostess-table-hint">
                <MapPin size={14} aria-hidden="true" />
                בחרו שולחן ואז לחצו אישור לשיבוץ
              </p>
            )}

            <div className="us-modal-actions">
              <button
                className={`il-hostess-btn ${
                  selectedSeatIsFull ? "il-hostess-btn--warn" : "il-hostess-btn--primary"
                }`}
                type="button"
                disabled={!selectedTableId || busyGuestId === seatGuest._id}
                onClick={confirmSeatAtTable}
              >
                {selectedSeatIsFull ? "שיבוץ לשולחן מלא" : "אישור שיבוץ"}
              </button>
              <button className="il-hostess-btn il-hostess-btn--outline" type="button" onClick={closeSeatModal}>
                ביטול
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {seatSuccess ? (
        <div className="us-modal-backdrop" role="presentation" onClick={() => setSeatSuccess(null)}>
          <div
            className="us-modal-card il-hostess-modal"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>שובץ בהצלחה</h2>
            <p>
              {seatSuccess.fullName} שובץ/ה לשולחן <strong>{seatSuccess.tableLabel}</strong>
            </p>
            {seatSuccess.overCapacity ? (
              <p className="il-hostess-table-overfill-warn" role="status">
                {seatSuccess.overfillWarning || "שים לב: השולחן מלא / מעל הקיבולת"}
              </p>
            ) : null}
            <div className="us-modal-actions">
              {canSendTableWhatsApp && guestHasPhone(guests.find((item) => item._id === seatSuccess.guestId) || seatSuccess) ? (
                <button
                  className="il-hostess-btn il-hostess-btn--primary"
                  type="button"
                  onClick={() => {
                    const guest = guests.find((item) => item._id === seatSuccess.guestId) || {
                      _id: seatSuccess.guestId,
                      fullName: seatSuccess.fullName,
                      tableLabel: seatSuccess.tableLabel,
                      seatingTableId: "assigned",
                      phone: seatSuccess.phone || ""
                    };
                    setSeatSuccess(null);
                    openWhatsAppFlow(guest);
                  }}
                >
                  שלח לו בוואטסאפ
                </button>
              ) : !canSendTableWhatsApp ? (
                <TableDispatchFeatureLockedNotice
                  event={eventInfo}
                  eventLabel={eventLabel}
                  eventId={eventId}
                  className="il-hostess-wa-locked"
                />
              ) : null}
              <button
                className="il-hostess-btn il-hostess-btn--outline"
                type="button"
                onClick={() => setSeatSuccess(null)}
              >
                סגירה
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {addGuestOpen ? (
        <div className="us-modal-backdrop" role="presentation" onClick={closeAddGuestModal}>
          <form
            className="us-modal-card il-hostess-modal"
            role="dialog"
            aria-modal="true"
            aria-label="הוספת מוזמן שלא אישר הגעה"
            onClick={(event) => event.stopPropagation()}
            onSubmit={submitAddGuest}
          >
            <div className="il-hostess-modal__head">
              <div>
                <h2>הוסף מוזמן שלא אישר הגעה</h2>
                <p>טלפון אופציונלי. הסטטוס יישמר כהגיע · לא היה ברשימת המוזמנים. אחרי ההוספה תוכלו לשבץ לשולחן פנוי.</p>
              </div>
              <button
                type="button"
                className="il-hostess-modal__close"
                aria-label="סגירה"
                onClick={closeAddGuestModal}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <label className="il-hostess-field">
              שם מלא
              <input
                value={addGuestForm.fullName}
                onChange={(event) =>
                  setAddGuestForm((prev) => ({ ...prev, fullName: event.target.value }))
                }
                placeholder="שם המוזמן"
                autoComplete="name"
                required
                autoFocus
              />
            </label>

            <label className="il-hostess-field">
              טלפון (אופציונלי)
              <input
                value={addGuestForm.phone}
                onChange={(event) =>
                  setAddGuestForm((prev) => ({ ...prev, phone: event.target.value }))
                }
                placeholder="050-0000000"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
              />
            </label>

            <div className="il-hostess-field">
              <span id="add-guest-attendees-label">כמה מגיעים</span>
              <div
                className="il-hostess-count-stepper"
                role="group"
                aria-labelledby="add-guest-attendees-label"
              >
                <button
                  type="button"
                  className="il-hostess-count-stepper__btn"
                  aria-label="הקטנת כמות מגיעים"
                  onClick={() =>
                    setAddGuestForm((prev) => ({
                      ...prev,
                      attendeesCount: Math.max(1, Number(prev.attendeesCount) - 1)
                    }))
                  }
                  disabled={addingGuest || Number(addGuestForm.attendeesCount) <= 1}
                >
                  −
                </button>
                <span className="il-hostess-count-stepper__value" aria-live="polite">
                  {Math.max(1, Number(addGuestForm.attendeesCount) || 1)}
                </span>
                <button
                  type="button"
                  className="il-hostess-count-stepper__btn"
                  aria-label="הגדלת כמות מגיעים"
                  onClick={() =>
                    setAddGuestForm((prev) => ({
                      ...prev,
                      attendeesCount: Math.min(20, Math.max(1, Number(prev.attendeesCount) || 1) + 1)
                    }))
                  }
                  disabled={addingGuest || Number(addGuestForm.attendeesCount) >= 20}
                >
                  +
                </button>
              </div>
            </div>

            {addGuestError ? (
              <p className="il-hostess-status-line il-hostess-status-line--error" style={{ marginTop: "0.75rem" }}>
                {addGuestError}
              </p>
            ) : null}

            <div className="us-modal-actions">
              <button className="il-hostess-btn il-hostess-btn--primary" type="submit" disabled={addingGuest}>
                {addingGuest ? "מוסיף…" : "הוספה"}
              </button>
              <button
                className="il-hostess-btn il-hostess-btn--outline"
                type="button"
                disabled={addingGuest}
                onClick={closeAddGuestModal}
              >
                ביטול
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
