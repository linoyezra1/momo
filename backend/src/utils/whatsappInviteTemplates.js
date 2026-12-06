/**
 * WhatsApp invite template registry (Twilio Content SIDs + variable maps).
 * Admin selects one mode per event/package via `whatsappInviteTemplate`.
 */

export const WHATSAPP_INVITE_TEMPLATE_IDS = [
  "standard",
  "buttons_qr",
  "card_direct_rsvp_buttons",
  "card_buttons",
  "card_view_invite_button",
  "card_buttons_special_requests",
  "michl_card_buttons",
  "michl_quick_reply_waze",
  "remmber_day_and_waze",
  "remmber_day_waze_bit_bride_number_table",
  "remmber_day_waze_bit_gift_paybox",
  "2_card_buttons",
  "2_card_no_yes_add_to_calendar",
  "thank_you_after_event"
];

/**
 * @typedef {"standard"|"buttons_qr"|"card_direct_rsvp_buttons"|"card_buttons"|"card_view_invite_button"|"card_buttons_special_requests"|"michl_card_buttons"|"michl_quick_reply_waze"|"remmber_day_and_waze"|"remmber_day_waze_bit_bride_number_table"|"remmber_day_waze_bit_gift_paybox"|"2_card_buttons"|"2_card_no_yes_add_to_calendar"|"thank_you_after_event"} WhatsAppInviteTemplateId
 */

export const WHATSAPP_INVITE_TEMPLATE_OPTIONS = [
  {
    id: "standard",
    label: "מלל + קישור הזמנה",
    badge: "מלל + קישור",
    adminHint: "תבנית טקסט מאושרת עם קישור להזמנה הדיגיטלית."
  },
  {
    id: "buttons_qr",
    label: "מלל + 3 כפתורים",
    badge: "מלל + 3 כפתורים",
    adminHint: "תבנית מלל + כפתורי RSVP (ללא תמונת כיסוי)."
  },
  {
    id: "card_direct_rsvp_buttons",
    label: "תמונה + מלל + קישור + 3 כפתורים",
    badge: "תמונה + קישור + 3 כפתורים",
    adminHint: "תמונה + מלל עם קישור להזמנה דיגיטלית + 3 כפתורי RSVP."
  },
  {
    id: "card_buttons",
    label: "תמונה + מלל + 3 כפתורים",
    badge: "תמונה + 3 כפתורים",
    adminHint: "תמונה + מלל קצר ללא קישור חיצוני + 3 כפתורי RSVP ישירים."
  },
  {
    id: "card_view_invite_button",
    label: "תמונה + מלל + כפתור אישור הזמנה (חבילה בסיסית 1.5 ש״ח)",
    badge: "חבילה בסיסית 1.5₪",
    adminHint: "תמונה + מלל + כפתור URL יחיד לעמוד ההזמנה הדיגיטלית."
  },
  {
    id: "card_buttons_special_requests",
    label: "תמונה + מלל + קישור + 3 כפתורים - הסבר אלרגיות/הסעות",
    badge: "אלרגיות/הסעות",
    adminHint:
      "כרטיס עם תמונה, 3 כפתורי RSVP, וקישור להזמנה הדיגיטלית (אלרגיות/הסעות). בלי Waze. דורשת תמונת כיסוי."
  },
  {
    id: "michl_card_buttons",
    label: "תמונה + מלל + 2 כפתורים",
    badge: "תמונה + 2 כפתורים",
    adminHint:
      "תבנית מותאמת למיכל — כרטיס, כפתורי RSVP (כן/לא) וכפתור ניווט Waze. דורשת תמונת כיסוי וכתובת/מתחם."
  },
  {
    id: "michl_quick_reply_waze",
    label: "תמונה + מלל + 2 כפתורים + כפתור WAZE מנווט",
    badge: "2 כפתורים + WAZE מנווט",
    adminHint:
      "תמונה + מלל + 3 כפתורי מענה (כן אני אגיע / לא אוכל להגיע / ניווט לאירוע ב-Waze). בלי כפתור URL — לחיצה על התמונה לא פותחת Waze. דורשת תמונת כיסוי."
  },
  {
    id: "remmber_day_and_waze",
    label: "תזכורת יום האירוע + Waze",
    badge: "כרטיס + כפתור Waze בלבד",
    adminHint:
      "תמונה + מלל + כפתור מענה יחיד «ניווט לאירוע ב-Waze» (WAZE_REQUEST). בלי כפתורי RSVP ובלי קישור להזמנה. דורשת תמונת כיסוי."
  },
  {
    id: "remmber_day_waze_bit_bride_number_table",
    label: "תזכורת ביום האירוע+ביט לכלה+וויז+מספר שולחן",
    badge: "Waze + ביט כלה + שולחן",
    adminHint:
      "תמונה + מלל + מספר שולחן ({{6}}) + 2 כפתורי מענה: ניווט Waze (WAZE_REQUEST) ומתנה בביט לכלה (BIT_BRIDE). דורשת תמונת כיסוי וקישור ביט לכלה באדמין."
  },
  {
    id: "remmber_day_waze_bit_gift_paybox",
    label: "תזכורת יום האירוע (ללא מספר שולחן) – Waze + ביט כללי + PayBox",
    badge: "Waze + ביט כללי + PayBox",
    adminHint:
      "תזכורת יום האירוע (ללא מספר שולחן) – כוללת כפתור ניווט ב-Waze, מתנה ב-Bit (כללי – ללא הפרדה בין חתן לכלה) ומתנה ב-PayBox."
  },
  {
    id: "2_card_buttons",
    label: "תמונה + מלל + 2 כפתורים + כפתור WAZE הודעה לבוט",
    badge: "2 כפתורים + WAZE לבוט",
    adminHint:
      "תמונה + מלל, קישור Waze בגוף ההודעה (לא ככפתור URL), ו-2 כפתורי RSVP (אגיע / לא אגיע). דורשת תמונת כיסוי וכתובת/מתחם."
  },
  {
    id: "2_card_no_yes_add_to_calendar",
    label: "3 כפתורים כן לא והוספה ליומן",
    badge: "כן / לא / יומן",
    adminHint:
      "תמונה + מלל + 3 כפתורי מענה (כן/לא/הוספה ליומן). לחיצה על יומן → הבוט שולח קישור Google Calendar. בלי כפתור URL ובלי Waze. דורשת תמונת כיסוי."
  },
  {
    id: "thank_you_after_event",
    label: "תודה שהגעתם",
    badge: "הודעת תודה",
    adminHint:
      "תבנית מלל בלבד אחרי האירוע — תודה קבועה + משתנה אחד לחתימה/שמות ({{1}}). בלי תמונה ובלי כפתורים."
  }
];

const STANDARD_INVITE_CONTENT_SID_DEFAULT = "HXbdfde344006c1b595fe91e738f9972c5";
const BUTTONS_QR_CONTENT_SID_DEFAULT = "HX0ed4e1d2438f2e69bfd54610a127984d";

/** Full card with link + 3 QR: card_direct_rsvp_buttons */
export const CARD_DIRECT_RSVP_BUTTONS_CONTENT_SID_DEFAULT =
  "HX1805fa82d187715cf26afe9e6f18c9e9";
/** Card image + 3 QR only (no external link): card_buttons */
export const CARD_BUTTONS_CONTENT_SID_DEFAULT = "HX2bc50f016c421b1ad7f331307cf19c5d";
/** Card image + single URL CTA: card_view_invite_button */
export const CARD_VIEW_INVITE_BUTTON_CONTENT_SID_DEFAULT =
  "HX7b6233fe6eeb1da0abb624d7a7a6d05c";
/** Card + RSVP QR + invite link (allergies/rides) — no Waze: card_buttons_special_requests */
export const CARD_BUTTONS_SPECIAL_REQUESTS_CONTENT_SID_DEFAULT =
  "HX7e74b8c361f4ada06b3211ab5868b2db";
/** Michl card + RSVP QR + Waze URL button: michl_card_buttons */
export const MICHL_CARD_BUTTONS_CONTENT_SID_DEFAULT = "HX045cca6026c633c1127a8cda0c9d55f8";
/** Michl 3 QR (arrive / decline / Waze request) — Twilio michl_quick_reply_waze */
export const MICHL_QUICK_REPLY_WAZE_CONTENT_SID_DEFAULT = "HX812785436da607224fe90185f7bcf144";
/** Reminder card + single WAZE_REQUEST QR — Twilio remmber_day_and_waze */
export const REMMBER_DAY_AND_WAZE_CONTENT_SID_DEFAULT = "HX32b5b53bf81d0fa8fef1c0f1bc1a8a0d";
/** Reminder card + WAZE_REQUEST + BIT_BRIDE + table number {{6}} */
export const REMMBER_DAY_WAZE_BIT_BRIDE_NUMBER_TABLE_CONTENT_SID_DEFAULT =
  "HX1d35775a8cafc8bb77e9a30b1dbad8f8";
/** Reminder card + WAZE_REQUEST + BIT_UNSEX + PAYBOX (no table): remmber_day_waze_bit_gift_paybox */
export const REMMBER_DAY_WAZE_BIT_GIFT_PAYBOX_CONTENT_SID_DEFAULT =
  "HX79173b41ac9a30ac6a59fb41f7268651";
/** 2 QR + Waze URL in body (no URL button): Twilio copy_2_card_buttons */
export const TWO_CARD_BUTTONS_CONTENT_SID_DEFAULT = "HXe6e42257c3fba04996d47e9bf0c77d91";
/** 3 QR (yes/no/calendar): Twilio 2_card_no_yes_add_to_calendar (approved) */
export const TWO_CARD_NO_YES_ADD_TO_CALENDAR_CONTENT_SID_DEFAULT =
  "HX494bc41155824a3334dae28321574f3e";
/** After-event thank-you text (single {{1}}): thank_you_after_event */
export const THANK_YOU_AFTER_EVENT_CONTENT_SID_DEFAULT = "HX711e9a970945f3123aca80e1bd73046f";

/**
 * Semantic fields → Twilio Content variable keys per template.
 * mediaPath is always the Cloudinary path after the cloud name (for Media headers).
 */
const TEMPLATE_FIELD_KEYS = {
  standard: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    rsvpLink: "4",
    closingSignOff: "5"
  },
  buttons_qr: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    rsvpLink: "4",
    closingSignOff: "5"
  },
  /** Same shape as approved full card: body {{1}}–{{5}}, media {{6}} */
  card_direct_rsvp_buttons: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    rsvpLink: "4",
    closingSignOff: "5",
    mediaPath: "6"
  },
  /**
   * No external link in body — do not send rsvpLink.
   * Keys: {{1}} name · {{2}} opening · {{3}} details · {{4}} closing · {{5}} media
   */
  card_buttons: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  /**
   * Approved card_view_invite_button (HX7b6233fe6eeb1da0abb624d7a7a6d05c).
   * Body: שלום {{1}} · {{2}} · האירוע יתקיים ב{{3}} · {{4}}
   * Media: https://res.cloudinary.com/uixpvcen/{{5}}  (path only)
   * Button "לאישור הגעה": https://momoevent.up.railway.app/event/{{6}}
   * {{6}} is only the event id. A full URL is rejected (63013).
   */
  card_view_invite_button: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5",
    inviteButtonPath: "6"
  },
  /**
   * card_buttons_special_requests (approved) — NO Waze button.
   * Body: name {{1}} · opening {{2}} · details {{3}} · invite link {{4}} · closing {{5}}
   * Media {{6}} · QR: yes / maybe / no
   * Body copy points {{4}} at allergies/rides + digital invite.
   */
  card_buttons_special_requests: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    rsvpLink: "4",
    closingSignOff: "5",
    mediaPath: "6"
  },
  /**
   * michl_card_buttons (approved) — HAS Waze Visit Website button.
   * Body {{1}}–{{4}} · Media {{5}} · Waze URL https://waze.com/ul?q={{6}}
   * QR: rsvp_yes / rsvp_no
   */
  michl_card_buttons: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5",
    wazeQuery: "6"
  },
  /**
   * michl_quick_reply_waze — Body {{1}}–{{4}} · Media {{5}} · NO Waze URL button.
   * QR: rsvp_yes "כן, אני אגיע!" · rsvp_no "לא אוכל להגיע" · WAZE_REQUEST "ניווט לאירוע ב-Waze"
   * Inbound WAZE_REQUEST replies with a free-text Waze link (does not change RSVP status).
   */
  michl_quick_reply_waze: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  /**
   * remmber_day_and_waze — Body {{1}}–{{4}} · Media {{5}} · single QR WAZE_REQUEST only.
   * No RSVP buttons, no invite URL in body.
   */
  remmber_day_and_waze: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  /**
   * remmber_day_waze_bit_bride_number_table (approved HX1d35775a8cafc8bb77e9a30b1dbad8f8)
   * Body: {{1}} name · {{2}} opening · {{3}} venue ·
   * static «מס' השולחן שלכם הוא:» + {{6}} table number · {{4}} closing
   * Media {{5}} · QR: WAZE_REQUEST · BIT_BRIDE
   */
  remmber_day_waze_bit_bride_number_table: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5",
    tableNumber: "6"
  },
  /**
   * remmber_day_waze_bit_gift_paybox (approved HX79173b41ac9a30ac6a59fb41f7268651)
   * Body: {{1}} name · {{2}} opening · {{3}} venue · {{4}} closing
   * Media {{5}} · no table number
   * QR: WAZE_REQUEST · BIT_UNSEX · PAYBOX
   */
  remmber_day_waze_bit_gift_paybox: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  /**
   * 2_card_buttons → Twilio Content "copy_2_card_buttons"
   * (SID HXe6e42257c3fba04996d47e9bf0c77d91). 2 QR only; Waze URL in body text.
   * Body: {{1}} name · {{2}} opening · {{3}} details ·
   * static "לנוחיותכם, מצורף קישור ניווט ישיר ב-Waze לאולם:" + {{4}} Waze URL only ·
   * {{5}} closing · Media header {{6}} · QR: arrive / not arrive
   */
  "2_card_buttons": {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    wazeInviteLine: "4",
    closingSignOff: "5",
    mediaPath: "6"
  },
  /**
   * 2_card_no_yes_add_to_calendar (approved HX494bc41155824a3334dae28321574f3e)
   * Body: {{1}} name · {{2}} opening · {{3}} details · {{4}} closing
   * Media {{5}} · QR: rsvp_yes / rsvp_no / CALENDAR_REQUEST «הוספה ליומן»
   * (no URL button — bot replies with /cal/:eventId link, same pattern as WAZE_REQUEST)
   */
  "2_card_no_yes_add_to_calendar": {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  /**
   * thank_you_after_event — Text body, single {{1}} (signature / names; may be blank in Twilio sample).
   */
  thank_you_after_event: {
    closingSignOff: "1"
  }
};

function readEnvSid(...names) {
  for (const name of names) {
    const raw = String(process.env[name] || "").trim();
    if (raw.startsWith("HX")) return { contentSid: raw, sidSource: `env:${name}` };
  }
  return null;
}

export function isWhatsAppInviteTemplateId(value) {
  return WHATSAPP_INVITE_TEMPLATE_IDS.includes(String(value || "").trim());
}

/**
 * Resolve template id from event (+ deal features + legacy booleans).
 *
 * Important: mongoose/default `"standard"` must NOT block a non-standard template
 * saved on the deal, or legacy premium booleans still set on the event.
 */
export function resolveWhatsAppInviteTemplateId(event = {}, dealFeatures = null) {
  const features = dealFeatures || event?.includedFeatures || event?.deal?.includedFeatures || {};

  const candidates = [
    String(event?.whatsappInviteTemplate || "").trim(),
    String(features?.whatsappInviteTemplate || "").trim()
  ];

  for (const candidate of candidates) {
    if (isWhatsAppInviteTemplateId(candidate) && candidate !== "standard") {
      return /** @type {WhatsAppInviteTemplateId} */ (candidate);
    }
  }

  const cardEnabled =
    event?.isPremiumWhatsappCardEnabled === true || features?.isPremiumWhatsappCardEnabled === true;
  const buttonsEnabled =
    event?.isPremiumWhatsappButtonsEnabled === true ||
    features?.isPremiumWhatsappButtonsEnabled === true;

  if (cardEnabled) return "card_direct_rsvp_buttons";
  if (buttonsEnabled) return "buttons_qr";
  return "standard";
}

/**
 * Merge event + deal WhatsApp invite settings into a plain event object for send/UI.
 */
export function mergeEventWhatsAppInviteSettings(event = {}, deal = {}) {
  const features = deal?.includedFeatures || {};
  const merged = { ...(event || {}) };
  merged.isPremiumWhatsappButtonsEnabled =
    event?.isPremiumWhatsappButtonsEnabled === true ||
    features?.isPremiumWhatsappButtonsEnabled === true;
  merged.isPremiumWhatsappCardEnabled =
    event?.isPremiumWhatsappCardEnabled === true || features?.isPremiumWhatsappCardEnabled === true;
  merged.whatsappInviteTemplate = resolveWhatsAppInviteTemplateId(merged, features);
  const flags = deriveLegacyWhatsAppFlags(merged.whatsappInviteTemplate);
  merged.isPremiumWhatsappButtonsEnabled = flags.isPremiumWhatsappButtonsEnabled;
  merged.isPremiumWhatsappCardEnabled = flags.isPremiumWhatsappCardEnabled;
  return merged;
}

export function isCardInviteTemplate(templateId) {
  return (
    templateId === "card_direct_rsvp_buttons" ||
    templateId === "card_buttons" ||
    templateId === "card_view_invite_button" ||
    templateId === "card_buttons_special_requests" ||
    templateId === "michl_card_buttons" ||
    templateId === "michl_quick_reply_waze" ||
    templateId === "remmber_day_and_waze" ||
    templateId === "remmber_day_waze_bit_bride_number_table" ||
    templateId === "remmber_day_waze_bit_gift_paybox" ||
    templateId === "2_card_buttons" ||
    templateId === "2_card_no_yes_add_to_calendar"
  );
}

export function isInteractiveInviteTemplate(templateId) {
  return templateId === "buttons_qr" || isCardInviteTemplate(templateId);
}

export function getTemplateFieldKeyMap(templateId) {
  return TEMPLATE_FIELD_KEYS[templateId] || TEMPLATE_FIELD_KEYS.standard;
}

export function getTemplateVariableKeys(templateId) {
  const map = getTemplateFieldKeyMap(templateId);
  return [...new Set(Object.values(map))].sort((a, b) => Number(a) - Number(b));
}

export function templateRequiresCoverMedia(templateId) {
  // Only require cover when the Twilio template actually takes a media variable.
  return Boolean(getTemplateFieldKeyMap(templateId)?.mediaPath);
}

/** Templates with BIT_BRIDE Quick Reply — require event.bitLinkBride before send. */
const TEMPLATES_REQUIRING_BIT_BRIDE = new Set([
  "remmber_day_waze_bit_bride_number_table"
]);

/** Templates with BIT_GROOM Quick Reply — require event.bitLinkGroom before send. */
const TEMPLATES_REQUIRING_BIT_GROOM = new Set([]);

/** Templates with BIT_UNSEX Quick Reply — require event.bitLinkUnisex before send. */
const TEMPLATES_REQUIRING_BIT_UNISEX = new Set([
  "remmber_day_waze_bit_gift_paybox"
]);

/** Templates with PAYBOX Quick Reply — require event.payboxLink before send. */
const TEMPLATES_REQUIRING_PAYBOX = new Set([
  "remmber_day_waze_bit_gift_paybox"
]);

export function templateRequiresBitBrideLink(templateId) {
  return TEMPLATES_REQUIRING_BIT_BRIDE.has(String(templateId || "").trim());
}

export function templateRequiresBitGroomLink(templateId) {
  return TEMPLATES_REQUIRING_BIT_GROOM.has(String(templateId || "").trim());
}

export function templateRequiresBitUnisexLink(templateId) {
  return TEMPLATES_REQUIRING_BIT_UNISEX.has(String(templateId || "").trim());
}

export function templateRequiresPayboxLink(templateId) {
  return TEMPLATES_REQUIRING_PAYBOX.has(String(templateId || "").trim());
}

/**
 * Hebrew block message when a Bit/PayBox Quick Reply template is selected but links are missing.
 * Empty string = OK to send.
 */
export function getMissingBitLinkMessage(event = {}, templateId = "") {
  const id = String(templateId || resolveWhatsAppInviteTemplateId(event) || "").trim();
  const needsBride = templateRequiresBitBrideLink(id);
  const needsGroom = templateRequiresBitGroomLink(id);
  const needsUnisex = templateRequiresBitUnisexLink(id);
  const needsPaybox = templateRequiresPayboxLink(id);
  if (!needsBride && !needsGroom && !needsUnisex && !needsPaybox) return "";

  const hasBride = Boolean(String(event?.bitLinkBride || "").trim());
  const hasGroom = Boolean(String(event?.bitLinkGroom || "").trim());
  const hasUnisex = Boolean(String(event?.bitLinkUnisex || "").trim());
  const hasPaybox = Boolean(String(event?.payboxLink || "").trim());
  const missingBride = needsBride && !hasBride;
  const missingGroom = needsGroom && !hasGroom;
  const missingUnisex = needsUnisex && !hasUnisex;
  const missingPaybox = needsPaybox && !hasPaybox;
  if (!missingBride && !missingGroom && !missingUnisex && !missingPaybox) return "";

  if (missingUnisex && missingPaybox) {
    return "לא נשמרו קישורי מתנה (ביט כללי ו-PayBox). יש לשמור אותם בממשק האדמין לפני השליחה.";
  }
  if (missingUnisex) {
    return "לא נשמר קישור ביט כללי (ללא הפרדה בין חתן לכלה). יש לשמור את הקישור בממשק האדמין לפני השליחה.";
  }
  if (missingPaybox) {
    return "לא נשמר קישור PayBox למתנה. יש לשמור את הקישור בממשק האדמין לפני השליחה.";
  }

  if (missingBride && missingGroom) {
    return "לא נשמר קישור לביט (כלה וחתן). יש לשמור את הקישורים בממשק האדמין לפני השליחה.";
  }
  if (missingBride) {
    return "לא נשמר קישור לביט לכלה. יש לשמור את הקישור בממשק האדמין לפני השליחה.";
  }
  return "לא נשמר קישור לביט לחתן. יש לשמור את הקישור בממשק האדמין לפני השליחה.";
}

export function templateIncludesRsvpLink(templateId) {
  const map = getTemplateFieldKeyMap(templateId);
  return Boolean(map.rsvpLink || map.inviteButtonPath);
}

/**
 * Suffix for a WhatsApp URL button whose template is
 * https://…/event/{{N}}. A full https URL in that variable is rejected (63013).
 */
export function buildInviteUrlButtonVariable(rsvpLink) {
  const raw = String(rsvpLink || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    const parts = url.pathname.split("/").filter(Boolean);
    const eventIndex = parts.lastIndexOf("event");
    const id = eventIndex >= 0 ? parts[eventIndex + 1] : parts[parts.length - 1];
    return String(id || "").trim();
  } catch {
    const parts = raw.split("/").filter(Boolean);
    return parts[parts.length - 1] || "";
  }
}

export function templateIncludesSpecialRequestsLink(templateId) {
  const map = getTemplateFieldKeyMap(templateId);
  return Boolean(map.specialRequestsLink);
}

export function templateIncludesWazeLink(templateId) {
  const map = getTemplateFieldKeyMap(templateId);
  return Boolean(map.wazeLink || map.wazeQuery || map.wazeInviteLine);
}

/**
 * Venue address text for Waze `q=` URL-button variable.
 * Template button URL is fixed as: https://waze.com/ul?q={{N}}
 * WhatsApp rejects URL buttons with whitespace (63013) — always encode the query.
 */
export function buildWazeQueryVariable(event = {}) {
  const locationAddress = String(event?.locationAddress || "").trim();
  const street = String(event?.streetAndNumber || "").trim();
  const city = String(event?.city || "").trim();
  const venue = String(event?.venueName || "").trim();
  const query = locationAddress || [venue, street, city].filter(Boolean).join(" ").trim();
  if (!query) return "";
  // encodeURIComponent → no spaces/Hebrew raw in the URL variable (Twilio 63013).
  return encodeURIComponent(query);
}

/**
 * Full Waze deep-link (legacy / templates that expect a complete URL in a body variable).
 */
export function buildWazeNavigationLink(event = {}) {
  const encodedQuery = buildWazeQueryVariable(event);
  if (!encodedQuery) return "";
  return `https://waze.com/ul?q=${encodedQuery}&navigate=yes`;
}

/**
 * Waze URL only for {{4}} in 2_card_buttons.
 * The Hebrew intro line is static in the approved template body.
 */
export function buildWazeInviteBodyLine(event = {}) {
  return buildWazeNavigationLink(event);
}

/**
 * Resolve Content SID + metadata for bulk/RSVP send (non-conference).
 */
export function resolveInviteTemplateRouting(event = {}) {
  const templateId = resolveWhatsAppInviteTemplateId(event);
  const templateKeys = getTemplateVariableKeys(templateId);
  const requiresCoverMedia = templateRequiresCoverMedia(templateId);
  const includesRsvpLink = templateIncludesRsvpLink(templateId);

  if (templateId === "buttons_qr") {
    const fromEnv = readEnvSid(
      "TWILIO_COPY_COPY_WEDDING_RSVP_BUTTONS_CONTENT_SID",
      "TWILIO_COPY_WEDDING_RSVP_BUTTONS_CONTENT_SID"
    );
    return {
      templateId,
      contentSid: fromEnv?.contentSid || BUTTONS_QR_CONTENT_SID_DEFAULT,
      sidSource: fromEnv?.sidSource || "default:BUTTONS_QR_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: false
    };
  }

  if (templateId === "card_direct_rsvp_buttons") {
    const fromEnv = readEnvSid(
      "TWILIO_CARD_DIRECT_RSVP_BUTTONS_CONTENT_SID",
      "TWILIO_COPY_WEDDING_RSVP_CARD_CONTENT_SID"
    );
    return {
      templateId,
      contentSid: fromEnv?.contentSid || CARD_DIRECT_RSVP_BUTTONS_CONTENT_SID_DEFAULT,
      sidSource: fromEnv?.sidSource || "default:CARD_DIRECT_RSVP_BUTTONS_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "card_buttons") {
    const fromEnv = readEnvSid("TWILIO_CARD_BUTTONS_CONTENT_SID");
    return {
      templateId,
      contentSid: fromEnv?.contentSid || CARD_BUTTONS_CONTENT_SID_DEFAULT,
      sidSource: fromEnv?.sidSource || "default:CARD_BUTTONS_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "card_view_invite_button") {
    const fromEnv = readEnvSid("TWILIO_CARD_VIEW_INVITE_BUTTON_CONTENT_SID");
    return {
      templateId,
      contentSid: fromEnv?.contentSid || CARD_VIEW_INVITE_BUTTON_CONTENT_SID_DEFAULT,
      sidSource: fromEnv?.sidSource || "default:CARD_VIEW_INVITE_BUTTON_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: false,
      premiumCardEnabled: true
    };
  }

  if (templateId === "card_buttons_special_requests") {
    const fromEnv = readEnvSid("TWILIO_CARD_BUTTONS_SPECIAL_REQUESTS_CONTENT_SID");
    return {
      templateId,
      contentSid: fromEnv?.contentSid || CARD_BUTTONS_SPECIAL_REQUESTS_CONTENT_SID_DEFAULT,
      sidSource: fromEnv?.sidSource || "default:CARD_BUTTONS_SPECIAL_REQUESTS_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "michl_card_buttons") {
    const fromEnv = readEnvSid("TWILIO_MICHL_CARD_BUTTONS_CONTENT_SID");
    return {
      templateId,
      contentSid: fromEnv?.contentSid || MICHL_CARD_BUTTONS_CONTENT_SID_DEFAULT,
      sidSource: fromEnv?.sidSource || "default:MICHL_CARD_BUTTONS_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "michl_quick_reply_waze" || templateId === "michal_3_buttons") {
    const fromEnv = readEnvSid(
      "TWILIO_MICHL_QUICK_REPLY_WAZE_CONTENT_SID",
      "TWILIO_MICHAL_3_BUTTONS_CONTENT_SID"
    );
    const contentSid = fromEnv?.contentSid || MICHL_QUICK_REPLY_WAZE_CONTENT_SID_DEFAULT;
    return {
      templateId: "michl_quick_reply_waze",
      contentSid,
      sidSource: fromEnv?.sidSource || "default:MICHL_QUICK_REPLY_WAZE_CONTENT_SID_DEFAULT",
      templateKeys: getTemplateVariableKeys("michl_quick_reply_waze"),
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "remmber_day_and_waze") {
    const fromEnv = readEnvSid("TWILIO_REMMBER_DAY_AND_WAZE_CONTENT_SID");
    const contentSid = fromEnv?.contentSid || REMMBER_DAY_AND_WAZE_CONTENT_SID_DEFAULT;
    return {
      templateId,
      contentSid,
      sidSource: fromEnv?.sidSource || "default:REMMBER_DAY_AND_WAZE_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "remmber_day_waze_bit_bride_number_table") {
    const fromEnv = readEnvSid("TWILIO_REMMBER_DAY_WAZE_BIT_BRIDE_NUMBER_TABLE_CONTENT_SID");
    const contentSid =
      fromEnv?.contentSid || REMMBER_DAY_WAZE_BIT_BRIDE_NUMBER_TABLE_CONTENT_SID_DEFAULT;
    return {
      templateId,
      contentSid,
      sidSource:
        fromEnv?.sidSource || "default:REMMBER_DAY_WAZE_BIT_BRIDE_NUMBER_TABLE_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "remmber_day_waze_bit_gift_paybox") {
    const fromEnv = readEnvSid("TWILIO_REMMBER_DAY_WAZE_BIT_GIFT_PAYBOX_CONTENT_SID");
    const contentSid =
      fromEnv?.contentSid || REMMBER_DAY_WAZE_BIT_GIFT_PAYBOX_CONTENT_SID_DEFAULT;
    return {
      templateId,
      contentSid,
      sidSource:
        fromEnv?.sidSource || "default:REMMBER_DAY_WAZE_BIT_GIFT_PAYBOX_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "2_card_buttons") {
    const fromEnv = readEnvSid(
      "TWILIO_2_CARD_BUTTONS_CONTENT_SID",
      "TWILIO_COPY_2_CARD_BUTTONS_CONTENT_SID"
    );
    const contentSid = fromEnv?.contentSid || TWO_CARD_BUTTONS_CONTENT_SID_DEFAULT;
    return {
      templateId,
      contentSid,
      sidSource: fromEnv?.sidSource || "default:TWO_CARD_BUTTONS_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "2_card_no_yes_add_to_calendar") {
    const fromEnv = readEnvSid("TWILIO_2_CARD_NO_YES_ADD_TO_CALENDAR_CONTENT_SID");
    const contentSid =
      fromEnv?.contentSid || TWO_CARD_NO_YES_ADD_TO_CALENDAR_CONTENT_SID_DEFAULT;
    return {
      templateId,
      contentSid,
      sidSource:
        fromEnv?.sidSource || "default:TWO_CARD_NO_YES_ADD_TO_CALENDAR_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia,
      includesRsvpLink,
      premiumButtonsEnabled: true,
      premiumCardEnabled: true
    };
  }

  if (templateId === "thank_you_after_event") {
    const fromEnv = readEnvSid("TWILIO_THANK_YOU_AFTER_EVENT_CONTENT_SID");
    const contentSid = fromEnv?.contentSid || THANK_YOU_AFTER_EVENT_CONTENT_SID_DEFAULT;
    return {
      templateId,
      contentSid,
      sidSource: fromEnv?.sidSource || "default:THANK_YOU_AFTER_EVENT_CONTENT_SID_DEFAULT",
      templateKeys,
      requiresCoverMedia: false,
      includesRsvpLink: false,
      premiumButtonsEnabled: false,
      premiumCardEnabled: false
    };
  }

  const fromEnv = readEnvSid("TWILIO_STANDARD_INVITE_CONTENT_SID", "TWILIO_CONTENT_SID");
  return {
    templateId: "standard",
    contentSid: fromEnv?.contentSid || STANDARD_INVITE_CONTENT_SID_DEFAULT,
    sidSource: fromEnv?.sidSource || "default:STANDARD_INVITE_CONTENT_SID_DEFAULT",
    templateKeys,
    requiresCoverMedia: false,
    includesRsvpLink: true,
    premiumButtonsEnabled: false,
    premiumCardEnabled: false
  };
}

/**
 * Keep legacy booleans in sync with the selected template (for older UI/API consumers).
 */
export function deriveLegacyWhatsAppFlags(templateId) {
  const id = isWhatsAppInviteTemplateId(templateId) ? templateId : "standard";
  return {
    whatsappInviteTemplate: id,
    isPremiumWhatsappButtonsEnabled: id === "buttons_qr" || isCardInviteTemplate(id),
    isPremiumWhatsappCardEnabled: isCardInviteTemplate(id)
  };
}

export function normalizeWhatsAppInviteTemplate(raw, { cardEnabled, buttonsEnabled } = {}) {
  const explicit = String(raw || "").trim();
  // Non-standard explicit wins; "standard"/empty may still be overridden by legacy flags.
  if (isWhatsAppInviteTemplateId(explicit) && explicit !== "standard") return explicit;
  if (cardEnabled === true) return "card_direct_rsvp_buttons";
  if (buttonsEnabled === true) return "buttons_qr";
  return "standard";
}
