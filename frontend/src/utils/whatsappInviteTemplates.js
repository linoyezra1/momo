/** WhatsApp invite template options for Admin / Agent UI (mirrors backend registry). */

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
    adminHint: "תמונה + מלל עם קישור להזמנה דיגיטלית + 3 כפתורי RSVP. דורשת תמונת כיסוי."
  },
  {
    id: "card_buttons",
    label: "תמונה + מלל + 3 כפתורים",
    badge: "תמונה + 3 כפתורים",
    adminHint: "תמונה + מלל קצר ללא קישור חיצוני + 3 כפתורי RSVP. דורשת תמונת כיסוי."
  },
  {
    id: "card_view_invite_button",
    label: "תמונה + מלל + כפתור אישור הזמנה (חבילה בסיסית 1.5 ש״ח)",
    badge: "חבילה בסיסית 1.5₪",
    adminHint: "תמונה + מלל + כפתור URL יחיד לעמוד ההזמנה. דורשת תמונת כיסוי."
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
      "תמונה + מלל + 3 כפתורי מענה (כן אני אגיע / לא אוכל להגיע / ניווט לאירוע ב-Waze). בלי כפתור URL. דורשת תמונת כיסוי."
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
      "תמונה + מלל + מספר שולחן + כפתורי מענה: ניווט Waze ומתנה בביט לכלה. דורשת תמונת כיסוי וקישור ביט לכלה באדמין."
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
      "תמונה + מלל + 3 כפתורי מענה (כן/לא/הוספה ליומן). הבוט שולח קישור ליומן. בלי URL ובלי Waze. דורשת תמונת כיסוי."
  },
  {
    id: "thank_you_after_event",
    label: "תודה שהגעתם",
    badge: "הודעת תודה",
    adminHint:
      "תבנית מלל בלבד אחרי האירוע — תודה קבועה + משתנה אחד לחתימה/שמות ({{1}}). בלי תמונה ובלי כפתורים."
  }
];

const CARD_TEMPLATE_IDS = new Set([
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
  "2_card_no_yes_add_to_calendar"
]);

export function resolveWhatsAppInviteTemplateFromFlags({
  whatsappInviteTemplate,
  dealWhatsappInviteTemplate,
  isPremiumWhatsappCardEnabled,
  isPremiumWhatsappButtonsEnabled
} = {}) {
  const candidates = [
    String(whatsappInviteTemplate || "").trim(),
    String(dealWhatsappInviteTemplate || "").trim()
  ];
  for (const candidate of candidates) {
    if (
      WHATSAPP_INVITE_TEMPLATE_OPTIONS.some((option) => option.id === candidate) &&
      candidate !== "standard"
    ) {
      return candidate;
    }
  }
  if (isPremiumWhatsappCardEnabled) return "card_direct_rsvp_buttons";
  if (isPremiumWhatsappButtonsEnabled) return "buttons_qr";
  return "standard";
}

export function deriveWhatsAppFlagsFromTemplate(templateId) {
  const id = WHATSAPP_INVITE_TEMPLATE_OPTIONS.some((option) => option.id === templateId)
    ? templateId
    : "standard";
  const isCard = CARD_TEMPLATE_IDS.has(id);
  return {
    whatsappInviteTemplate: id,
    isPremiumWhatsappButtonsEnabled: id === "buttons_qr" || isCard,
    isPremiumWhatsappCardEnabled: isCard
  };
}

/** Mirrors backend TEMPLATE_FIELD_KEYS — which body variables each Twilio template uses. */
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
  card_direct_rsvp_buttons: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    rsvpLink: "4",
    closingSignOff: "5",
    mediaPath: "6"
  },
  card_buttons: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  card_view_invite_button: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5",
    inviteButtonPath: "6"
  },
  card_buttons_special_requests: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    rsvpLink: "4",
    closingSignOff: "5",
    mediaPath: "6"
  },
  michl_card_buttons: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5",
    wazeQuery: "6"
  },
  michl_quick_reply_waze: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  remmber_day_and_waze: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  remmber_day_waze_bit_bride_number_table: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5",
    tableNumber: "6"
  },
  remmber_day_waze_bit_gift_paybox: {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  "2_card_buttons": {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    wazeInviteLine: "4",
    closingSignOff: "5",
    mediaPath: "6"
  },
  "2_card_no_yes_add_to_calendar": {
    guestName: "1",
    customOpeningText: "2",
    eventDateTimeLocation: "3",
    closingSignOff: "4",
    mediaPath: "5"
  },
  thank_you_after_event: {
    closingSignOff: "1"
  }
};

const TEMPLATE_PREVIEW_BUTTONS = {
  standard: [],
  buttons_qr: ["כן אני אגיע", "לצערי לא אוכל", "עדיין לא יודע"],
  card_direct_rsvp_buttons: ["כן אני אגיע", "לצערי לא אוכל", "עדיין לא יודע"],
  card_buttons: ["כן אני אגיע", "לצערי לא אוכל", "עדיין לא יודע"],
  card_view_invite_button: ["לאישור הגעה"],
  card_buttons_special_requests: ["כן אני אגיע", "לצערי לא אוכל", "עדיין לא יודע"],
  michl_card_buttons: ["כן, אני אגיע!", "לא אוכל להגיע", "ניווט ב-Waze"],
  michl_quick_reply_waze: ["כן, אני אגיע!", "לא אוכל להגיע", "ניווט לאירוע ב-Waze"],
  remmber_day_and_waze: ["ניווט לאירוע ב-Waze"],
  remmber_day_waze_bit_bride_number_table: ["ניווט לאירוע ב-Waze", "מתנה בביט לכלה"],
  remmber_day_waze_bit_gift_paybox: [
    "ניווט לאירוע ב-Waze",
    "מתנה בביט",
    "מתנה ב-PayBox"
  ],
  "2_card_buttons": ["כן, אני אגיע!", "לא אוכל להגיע"],
  "2_card_no_yes_add_to_calendar": ["כן, אני אגיע!", "לא אוכל להגיע", "הוספה ליומן"],
  thank_you_after_event: []
};

export function getTemplateFieldKeyMap(templateId) {
  return TEMPLATE_FIELD_KEYS[templateId] || TEMPLATE_FIELD_KEYS.standard;
}

export function templateIncludesRsvpLink(templateId) {
  const map = getTemplateFieldKeyMap(templateId);
  return Boolean(map.rsvpLink);
}

/** Body-line Waze preview — only templates that actually embed a Waze URL in copy. */
const TEMPLATES_WITH_WAZE_BODY_LINE = new Set(["2_card_buttons"]);

/**
 * Shape used by the WhatsApp bubble preview — mirrors what the recipient sees.
 * Note: 2_card_no_yes_add_to_calendar has NO Waze (calendar URL button only).
 */
export function getWhatsAppInvitePreviewShape(templateId) {
  const id = WHATSAPP_INVITE_TEMPLATE_OPTIONS.some((option) => option.id === templateId)
    ? templateId
    : "standard";
  const map = getTemplateFieldKeyMap(id);
  const showWazeInviteLine =
    TEMPLATES_WITH_WAZE_BODY_LINE.has(id) && Boolean(map.wazeInviteLine);
  return {
    templateId: id,
    showOpening: Boolean(map.customOpeningText),
    showEventDetails: Boolean(map.eventDateTimeLocation),
    showClosing: Boolean(map.closingSignOff),
    showRsvpLink: Boolean(map.rsvpLink),
    showInviteUrlButton: Boolean(map.inviteButtonPath),
    showWazeInviteLine,
    showTableNumber: Boolean(map.tableNumber),
    showMedia: Boolean(map.mediaPath),
    showGuestGreeting: Boolean(map.guestName),
    showThankYouBody: id === "thank_you_after_event",
    /** Match approved WhatsApp Card bodies (🥂), not party emoji. */
    bodyEmoji: id === "thank_you_after_event" ? "✨ ❤️️ ✨" : "✨ 🥂 ✨",
    buttons: TEMPLATE_PREVIEW_BUTTONS[id] || []
  };
}

export function resolveEventWhatsAppInviteTemplateId(event = {}) {
  return resolveWhatsAppInviteTemplateFromFlags({
    whatsappInviteTemplate: event?.whatsappInviteTemplate,
    dealWhatsappInviteTemplate: event?.includedFeatures?.whatsappInviteTemplate,
    isPremiumWhatsappCardEnabled:
      event?.isPremiumWhatsappCardEnabled === true ||
      event?.includedFeatures?.isPremiumWhatsappCardEnabled === true,
    isPremiumWhatsappButtonsEnabled:
      event?.isPremiumWhatsappButtonsEnabled === true ||
      event?.includedFeatures?.isPremiumWhatsappButtonsEnabled === true
  });
}

/** Templates with BIT_BRIDE Quick Reply — need event.bitLinkBride. */
const TEMPLATES_REQUIRING_BIT_BRIDE = new Set([
  "remmber_day_waze_bit_bride_number_table"
]);

/** Templates with BIT_GROOM Quick Reply — need event.bitLinkGroom. */
const TEMPLATES_REQUIRING_BIT_GROOM = new Set([]);

/** Templates with BIT_UNSEX Quick Reply — need event.bitLinkUnisex. */
const TEMPLATES_REQUIRING_BIT_UNISEX = new Set([
  "remmber_day_waze_bit_gift_paybox"
]);

/** Templates with PAYBOX Quick Reply — need event.payboxLink. */
const TEMPLATES_REQUIRING_PAYBOX = new Set([
  "remmber_day_waze_bit_gift_paybox"
]);

/**
 * Empty string when Bit/PayBox links are OK; otherwise a Hebrew warning for the send modal.
 */
export function getMissingBitLinkMessage(event = {}, templateId = "") {
  const id = String(templateId || resolveEventWhatsAppInviteTemplateId(event) || "").trim();
  const needsBride = TEMPLATES_REQUIRING_BIT_BRIDE.has(id);
  const needsGroom = TEMPLATES_REQUIRING_BIT_GROOM.has(id);
  const needsUnisex = TEMPLATES_REQUIRING_BIT_UNISEX.has(id);
  const needsPaybox = TEMPLATES_REQUIRING_PAYBOX.has(id);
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
