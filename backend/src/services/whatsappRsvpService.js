import Guest from "../models/Guest.js";
import SeatingLayout from "../models/SeatingLayout.js";
import User from "../models/User.js";
import { publishDashboardEvent } from "./dashboardEvents.js";
import { recordGuestSelfUpdate } from "./guestAuditService.js";
import { normalizePhone, resolveSourceAfterSelfRsvp } from "../utils/guestPhone.js";
import {
  buildConferenceContentVariables,
  buildTwilioContentVariables,
  CONFERENCE_RSVP_CONTENT_SID_DEFAULT,
  resolveConferenceContentSid,
  resolveEventCoverMediaPath,
  toWhatsAppCoverMediaVariable,
  sendConferenceInviteWhatsApp,
  sendTwilioWhatsAppMessage,
  toTwilioWhatsAppAddress
} from "../utils/twilioWhatsApp.js";
import {
  buildInviteUrlButtonVariable,
  buildWazeInviteBodyLine,
  buildWazeNavigationLink,
  buildWazeQueryVariable,
  getTemplateFieldKeyMap,
  resolveInviteTemplateRouting,
  resolveWhatsAppInviteTemplateId
} from "../utils/whatsappInviteTemplates.js";
import { buildGoogleCalendarUrl } from "../utils/eventCalendar.js";
import {
  buildPublicEventLink,
  buildWhatsAppTemplateDefaults
} from "../utils/whatsappMessage.js";
import { getClientBaseUrl } from "../utils/clientUrl.js";
import {
  resolveWhatsAppInviteParagraphs,
  toTemplateEventDetailsVariable
} from "../utils/whatsappInviteCopy.js";
import { isConferenceEventType } from "../utils/eventTypeWording.js";
import { guestMessageName } from "../utils/guestMessageName.js";
import {
  STATUS_HISTORY_LABELS,
  STATUS_HISTORY_SOURCES,
  pushStatusHistoryOnGuest
} from "../utils/guestStatusHistory.js";

const RSVP_YES_TEXT = "כן אני אגיע";
/** Conference template barak_finance_conference_qr button text */
const RSVP_YES_CONFERENCE_TEXT = "כן, אני אגיע!";
const RSVP_NO_TEXT = "לצערי לא אוכל";
const RSVP_NO_CONFERENCE_TEXT = "לא אוכל להגיע";
const RSVP_MAYBE_TEXT = "עדיין לא יודע";
const CONTENT_SID_DEFAULTS = {
  TWILIO_CONFERENCE_RSVP_CONTENT_SID: CONFERENCE_RSVP_CONTENT_SID_DEFAULT,
  TWILIO_RSVP_YES_FOLLOWUP_CONTENT_SID: "HX206e8cf197078c26f5258f7799471d9a",
  TWILIO_RSVP_DECLINED_FOLLOWUP_CONTENT_SID: "HX3da07cfd53de307aac93c12cd440e61a",
  TWILIO_RSVP_MAYBE_FOLLOWUP_CONTENT_SID: "HXc9ad6f35c5a025091c86fb9c699aa2a4"
};
const ASK_GUEST_COUNT_TEXT =
  "איזה כיף! כמה תהיו בבקשה? (נא להשיב במספר בלבד, לדוגמה: 2)";

function requireContentSid(envName) {
  if (envName === "TWILIO_CONFERENCE_RSVP_CONTENT_SID") {
    return resolveConferenceContentSid();
  }
  const sid = String(process.env[envName] || CONTENT_SID_DEFAULTS[envName] || "").trim();
  if (!sid.startsWith("HX")) {
    throw new Error(`${envName} must be configured with a Twilio Content SID starting with HX`);
  }
  return sid;
}

function normalizedInteractionValue(value) {
  return String(value || "").trim();
}

function interactionMatches({ payload, text, expectedPayload, expectedTexts }) {
  const texts = Array.isArray(expectedTexts) ? expectedTexts : [expectedTexts];
  if (payload === expectedPayload || text === expectedPayload) return true;
  return texts.some((expected) => text === expected);
}

function isYesRsvp({ payload, text }) {
  return interactionMatches({
    payload,
    text,
    expectedPayload: "rsvp_yes",
    expectedTexts: [
      RSVP_YES_TEXT,
      RSVP_YES_CONFERENCE_TEXT,
      "כן, אני אגיע",
      "כן אני אגיע!",
      "מאשר הגעה",
      "מאשרת הגעה",
      "מאשר/ת הגעה",
      "מגיעים 🎉",
      "מגיעים"
    ]
  });
}

function isNoRsvp({ payload, text }) {
  return interactionMatches({
    payload,
    text,
    expectedPayload: "rsvp_no",
    expectedTexts: [
      RSVP_NO_TEXT,
      RSVP_NO_CONFERENCE_TEXT,
      "לצערי לא אוכל להגיע",
      "לא נוכל להגיע",
      "לא אוכל להגיע"
    ]
  });
}

function isWazeRequest({ payload, text }) {
  return interactionMatches({
    payload,
    text,
    expectedPayload: "WAZE_REQUEST",
    expectedTexts: [
      "ניווט לאירוע ב-Waze",
      "ניווט ב-Waze 🚗",
      "ניווט ב-Waze",
      "ניווט לאירוע בWaze"
    ]
  });
}

function isCalendarRequest({ payload, text }) {
  return interactionMatches({
    payload,
    text,
    expectedPayload: "CALENDAR_REQUEST",
    expectedTexts: ["הוספה ליומן", "הוסף ליומן", "הוספה ליומן 📅"]
  });
}

function isBitBrideRequest({ payload, text }) {
  return interactionMatches({
    payload,
    text,
    expectedPayload: "BIT_BRIDE",
    expectedTexts: [
      "מתנה בביט לכלה",
      "ביט לכלה",
      "מתנה לכלה בביט",
      "Bit לכלה"
    ]
  });
}

function isBitGroomRequest({ payload, text }) {
  return interactionMatches({
    payload,
    text,
    expectedPayload: "BIT_GROOM",
    expectedTexts: [
      "מתנה בביט לחתן",
      "ביט לחתן",
      "מתנה לחתן בביט",
      "Bit לחתן"
    ]
  });
}

function isBitUnisexRequest({ payload, text }) {
  return interactionMatches({
    payload,
    text,
    expectedPayload: "BIT_UNSEX",
    expectedTexts: ["מתנה בביט", "מתנה בביט 💳"]
  });
}

function isPayboxRequest({ payload, text }) {
  return interactionMatches({
    payload,
    text,
    expectedPayload: "PAYBOX",
    expectedTexts: ["מתנה ב-PayBox", "מתנה בPayBox", "PayBox", "פייבוקס"]
  });
}

function buildWazeReplyBody(event) {
  const link = buildWazeNavigationLink(event);
  if (!link) {
    return "לא הצלחנו לבנות קישור ניווט כרגע — חסרה כתובת לאולם בפרטי האירוע.";
  }
  return `לנוחיותכם, מצורף קישור ניווט ישיר ב-Waze לאולם:\n${link}`;
}

function buildCalendarReplyBody(event, eventId, origin) {
  const googleUrl = buildGoogleCalendarUrl(event);
  if (!googleUrl) {
    return "לא הצלחנו לבנות קישור ליומן כרגע — חסר תאריך אירוע בפרטי האירוע.";
  }
  const base = String(origin || getClientBaseUrl() || "https://momoevent.up.railway.app").replace(
    /\/+$/,
    ""
  );
  const shortLink = eventId ? `${base}/cal/${eventId}` : googleUrl;
  return `לנוחיותכם, לחצו להוספת האירוע ליומן:\n${shortLink}`;
}

function buildBitReplyBody(event, role) {
  const isBride = role === "bride";
  const link = String(
    isBride ? event?.bitLinkBride || "" : event?.bitLinkGroom || ""
  ).trim();
  const who = isBride ? "הכלה" : "החתן";
  if (!link) {
    return `עדיין לא הוגדר קישור ביט עבור ${who}. נסו שוב מאוחר יותר או פנו לזוג.`;
  }
  return `לנוחיותכם, קישור לתשלום בביט עבור ${who}:\n${link}`;
}

function buildBitUnisexReplyBody(event) {
  const link = String(event?.bitLinkUnisex || "").trim();
  if (!link) {
    return "עדיין לא הוגדר קישור ביט למתנה. נסו שוב מאוחר יותר או פנו לזוג.";
  }
  return `לנוחיותכם, קישור לתשלום מתנה בביט:\n${link}`;
}

function buildPayboxReplyBody(event) {
  const link = String(event?.payboxLink || "").trim();
  if (!link) {
    return "עדיין לא הוגדר קישור PayBox למתנה. נסו שוב מאוחר יותר או פנו לזוג.";
  }
  return `לנוחיותכם, קישור לתשלום מתנה ב-PayBox:\n${link}`;
}

async function findConversationGuest(from) {
  const phone = normalizePhone(String(from || "").replace(/^whatsapp:/i, ""));
  if (!phone) return null;

  return Guest.findOne({ phone })
    .sort({ lastWhatsAppSentAt: -1, updatedAt: -1 })
    .exec();
}

async function loadGuestEvent(guest) {
  if (!guest) return null;
  const user = await User.findById(guest.userId).select("event");
  if (!user) return null;
  return { event: user.event, user };
}

async function resolveGuestTableNumberLabel(guest) {
  const seatingTableId = String(guest?.seatingTableId || "").trim();
  if (!seatingTableId) return "-";
  try {
    const layout = await SeatingLayout.findOne({ userId: guest.userId }).select("tables").lean();
    const table = (layout?.tables || []).find(
      (entry) => String(entry?.tableId || "").trim() === seatingTableId
    );
    const label = String(table?.label || "").trim();
    return label || "?";
  } catch {
    return "?";
  }
}

function buildPremiumInviteVariables({ guest, event, userId, origin, templateId, tableNumber }) {
  if (isConferenceEventType(event?.eventType)) {
    return buildConferenceContentVariables(
      guestMessageName(guest.fullName || guest.name, {
        firstNameOnly: event?.guestFirstNameOnly === true,
        fallback: "משקיע/ה יקר/ה"
      })
    );
  }

  const defaults = buildWhatsAppTemplateDefaults({ event, eventId: userId, origin });
  const paragraphs = resolveWhatsAppInviteParagraphs(event);
  const routing = resolveInviteTemplateRouting({
    ...event,
    whatsappInviteTemplate: templateId || resolveWhatsAppInviteTemplateId(event)
  });
  const fieldKeyMap = getTemplateFieldKeyMap(routing.templateId);
  const templateKeys = routing.templateKeys;
  const mediaVariableMode = "path";
  const needsMedia = Boolean(fieldKeyMap.mediaPath);
  const publicLink = buildPublicEventLink({ eventId: userId, origin }) || defaults.rsvpLink;
  const specialRequestsLink = fieldKeyMap.specialRequestsLink ? publicLink : undefined;
  const wazeLink = fieldKeyMap.wazeLink ? buildWazeNavigationLink(event) : undefined;
  const wazeQuery = fieldKeyMap.wazeQuery ? buildWazeQueryVariable(event) : undefined;
  const wazeInviteLine = fieldKeyMap.wazeInviteLine ? buildWazeInviteBodyLine(event) : undefined;
  const inviteButtonPath = fieldKeyMap.inviteButtonPath
    ? buildInviteUrlButtonVariable(publicLink)
    : undefined;
  return buildTwilioContentVariables(
    {
      guestName: guestMessageName(guest.fullName, {
        firstNameOnly: event?.guestFirstNameOnly === true,
        fallback: "אורח/ת יקר/ה"
      }),
      customOpeningText: paragraphs.welcomeParagraph || defaults.intro,
      eventDateTimeLocation: toTemplateEventDetailsVariable(
        paragraphs.eventDetailsParagraph || defaults.eventDetails
      ),
      rsvpLink: publicLink,
      closingSignOff: paragraphs.closingParagraph || defaults.signature,
      mediaPath: needsMedia
        ? toWhatsAppCoverMediaVariable(resolveEventCoverMediaPath(event), mediaVariableMode)
        : undefined,
      specialRequestsLink,
      wazeLink,
      wazeQuery,
      wazeInviteLine,
      inviteButtonPath,
      tableNumber: fieldKeyMap.tableNumber ? tableNumber : undefined
    },
    templateKeys,
    fieldKeyMap
  );
}

async function sendSessionText({ guest, body }) {
  return sendTwilioWhatsAppMessage({
    to: toTwilioWhatsAppAddress(guest.phone),
    body,
    userId: guest.userId,
    recipientPhone: guest.phone,
    guestId: guest._id,
    guestName: guest.fullName
  });
}

async function sendContentTemplate({ guest, contentSid }) {
  return sendTwilioWhatsAppMessage({
    to: toTwilioWhatsAppAddress(guest.phone),
    contentSid,
    userId: guest.userId,
    recipientPhone: guest.phone,
    guestId: guest._id,
    guestName: guest.fullName
  });
}

async function sendPremiumMainTemplate({ guest, event, origin }) {
  if (isConferenceEventType(event?.eventType)) {
    console.log(
      `[Twilio][diag-63028][rsvp-reinvite] eventType=${JSON.stringify(event?.eventType)} ` +
        `→ conference Card (invite template ignored)`
    );
    return sendConferenceInviteWhatsApp({
      to: toTwilioWhatsAppAddress(guest.phone),
      guestName: guestMessageName(guest.fullName || guest.name, {
        firstNameOnly: event?.guestFirstNameOnly === true,
        fallback: "משקיע/ה יקר/ה"
      }),
      userId: guest.userId,
      recipientPhone: guest.phone,
      guestId: guest._id
    });
  }

  const routing = resolveInviteTemplateRouting(event);
  console.log(
    `[Twilio][rsvp-reinvite] templateId=${routing.templateId} contentSid=${routing.contentSid}`
  );

  const fieldKeyMap = getTemplateFieldKeyMap(routing.templateId);
  const tableNumber = fieldKeyMap.tableNumber
    ? await resolveGuestTableNumberLabel(guest)
    : undefined;

  return sendTwilioWhatsAppMessage({
    to: toTwilioWhatsAppAddress(guest.phone),
    contentSid: routing.contentSid,
    contentVariables: buildPremiumInviteVariables({
      guest,
      event,
      userId: guest.userId,
      origin,
      templateId: routing.templateId,
      tableNumber
    }),
    userId: guest.userId,
    recipientPhone: guest.phone,
    guestId: guest._id,
    guestName: guest.fullName
  });
}

async function publishRsvpUpdate(guest) {
  publishDashboardEvent(guest.userId, {
    type: "guest-whatsapp-rsvp-updated",
    guestId: String(guest._id)
  });
}

async function saveRsvp(guest, { status, attendeesCount, conversationState = "idle" }) {
  const before = {
    status: guest.status,
    attendeesCount: guest.attendeesCount
  };

  pushStatusHistoryOnGuest(guest, {
    previousStatus: before.status,
    status,
    updatedBy: STATUS_HISTORY_LABELS[STATUS_HISTORY_SOURCES.WHATSAPP],
    source: STATUS_HISTORY_SOURCES.WHATSAPP
  });
  guest.status = status;
  if (attendeesCount !== undefined) {
    guest.attendeesCount = attendeesCount;
  }
  if (status === "לא מגיע" && guest.seatingTableId) {
    guest.declinedWhileSeatedAt = new Date();
  } else if (status !== "לא מגיע") {
    guest.declinedWhileSeatedAt = undefined;
  }
  guest.confirmationMethod = "whatsapp";
  guest.source = resolveSourceAfterSelfRsvp(guest);
  guest.whatsappConversationState = conversationState;
  await guest.save();
  await recordGuestSelfUpdate({ guest, before, channel: "whatsapp" });
  await publishRsvpUpdate(guest);
}

/** Prefer the couple's pre-set headcount when present; otherwise assume solo (1). */
function resolveOptimisticYesAttendeesCount(guest) {
  const existing = Number(guest?.attendeesCount);
  return Number.isFinite(existing) && existing >= 1 ? existing : 1;
}

export async function handleIncomingWhatsAppRsvp({
  from,
  body,
  buttonPayload,
  buttonText,
  origin
}) {
  const guest = await findConversationGuest(from);
  if (!guest) {
    console.warn(`[Twilio RSVP] No guest found for inbound sender ${from || "unknown"}`);
    return { handled: false, reason: "guest_not_found" };
  }

  const context = await loadGuestEvent(guest);
  if (!context) return { handled: false, reason: "event_not_found" };

  const payload = normalizedInteractionValue(buttonPayload);
  const text = normalizedInteractionValue(buttonText || body);

  // Waze QR only — send navigation link, never change RSVP status / conversation state.
  if (isWazeRequest({ payload, text })) {
    await sendSessionText({ guest, body: buildWazeReplyBody(context.event) });
    console.log(
      `[Twilio RSVP] WAZE_REQUEST for guest=${guest._id} user=${guest.userId} (status unchanged)`
    );
    return { handled: true, action: "waze_link_sent" };
  }

  // Calendar QR — send add-to-calendar link, never change RSVP status.
  if (isCalendarRequest({ payload, text })) {
    await sendSessionText({
      guest,
      body: buildCalendarReplyBody(context.event, guest.userId, origin)
    });
    console.log(
      `[Twilio RSVP] CALENDAR_REQUEST for guest=${guest._id} user=${guest.userId} (status unchanged)`
    );
    return { handled: true, action: "calendar_link_sent" };
  }

  // Bit gift QR — send stored Bit link for bride / groom, never change RSVP status.
  if (isBitBrideRequest({ payload, text })) {
    await sendSessionText({ guest, body: buildBitReplyBody(context.event, "bride") });
    console.log(
      `[Twilio RSVP] BIT_BRIDE for guest=${guest._id} user=${guest.userId} (status unchanged)`
    );
    return { handled: true, action: "bit_bride_link_sent" };
  }

  if (isBitGroomRequest({ payload, text })) {
    await sendSessionText({ guest, body: buildBitReplyBody(context.event, "groom") });
    console.log(
      `[Twilio RSVP] BIT_GROOM for guest=${guest._id} user=${guest.userId} (status unchanged)`
    );
    return { handled: true, action: "bit_groom_link_sent" };
  }

  // Unisex Bit gift QR — single Bit link (no bride/groom split), never change RSVP status.
  if (isBitUnisexRequest({ payload, text })) {
    await sendSessionText({ guest, body: buildBitUnisexReplyBody(context.event) });
    console.log(
      `[Twilio RSVP] BIT_UNSEX for guest=${guest._id} user=${guest.userId} (status unchanged)`
    );
    return { handled: true, action: "bit_unisex_link_sent" };
  }

  // PayBox gift QR — send stored PayBox link, never change RSVP status.
  if (isPayboxRequest({ payload, text })) {
    await sendSessionText({ guest, body: buildPayboxReplyBody(context.event) });
    console.log(
      `[Twilio RSVP] PAYBOX for guest=${guest._id} user=${guest.userId} (status unchanged)`
    );
    return { handled: true, action: "paybox_link_sent" };
  }

  const resetRequested =
    payload === "trigger_rsvp_reset" ||
    text === "trigger_rsvp_reset" ||
    text === "עדכון" ||
    text === "עדכון תשובה";
  if (resetRequested) {
    guest.whatsappConversationState = "idle";
    guest.lastWhatsAppSentAt = new Date();
    await guest.save();
    await sendPremiumMainTemplate({ guest, event: context.event, origin });
    return { handled: true, action: "reset" };
  }

  if (isYesRsvp({ payload, text })) {
    // Optimistic two-step: mark מגיע immediately so couples see confirmation even if
    // the guest never replies with a headcount. Count reply only refines attendeesCount.
    guest.lastWhatsAppSentAt = new Date();
    await saveRsvp(guest, {
      status: "מגיע",
      attendeesCount: resolveOptimisticYesAttendeesCount(guest),
      conversationState: "awaiting_guest_count"
    });
    await sendSessionText({ guest, body: ASK_GUEST_COUNT_TEXT });
    return { handled: true, action: "awaiting_guest_count" };
  }

  if (isNoRsvp({ payload, text })) {
    await saveRsvp(guest, { status: "לא מגיע" });
    await sendContentTemplate({
      guest,
      contentSid: requireContentSid("TWILIO_RSVP_DECLINED_FOLLOWUP_CONTENT_SID")
    });
    return { handled: true, action: "declined" };
  }

  if (
    interactionMatches({
      payload,
      text,
      expectedPayload: "rsvp_maybe",
      expectedTexts: [RSVP_MAYBE_TEXT, "עדיין לא יודע/ת"]
    })
  ) {
    await saveRsvp(guest, { status: "אולי" });
    await sendContentTemplate({
      guest,
      contentSid: requireContentSid("TWILIO_RSVP_MAYBE_FOLLOWUP_CONTENT_SID")
    });
    return { handled: true, action: "maybe" };
  }

  if (guest.whatsappConversationState === "awaiting_guest_count") {
    if (!/^\d+$/.test(text) || Number(text) < 1) {
      await sendSessionText({ guest, body: ASK_GUEST_COUNT_TEXT });
      return { handled: true, action: "invalid_guest_count" };
    }

    // Status already מגיע from the yes step — refine headcount only, then close the flow.
    await saveRsvp(guest, {
      status: "מגיע",
      attendeesCount: Number(text),
      conversationState: "idle"
    });
    await sendContentTemplate({
      guest,
      contentSid: requireContentSid("TWILIO_RSVP_YES_FOLLOWUP_CONTENT_SID")
    });
    return { handled: true, action: "confirmed" };
  }

  return { handled: false, reason: "unsupported_interaction" };
}
