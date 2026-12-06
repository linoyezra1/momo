import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      enum: ["חתונה", "חינה", "אירוסין", "ברית", "בר מצווה", "בת מצווה", "כנס", "אחר"],
      required: true
    },
    groomName: { type: String, trim: true, default: "" },
    brideName: { type: String, trim: true, default: "" },
    batMitzvahName: { type: String, trim: true, default: "" },
    parentName1: { type: String, trim: true, default: "" },
    parentName2: { type: String, trim: true, default: "" },
    eventNames: { type: String, trim: true, default: "" },
    /** Conference (כנס) fields */
    organizerName: { type: String, trim: true, default: "" },
    conferenceBrandName: { type: String, trim: true, default: "" },
    socialHandle: { type: String, trim: true, default: "" },
    locationAddress: { type: String, trim: true, default: "" },
    parkingDetails: { type: String, trim: true, default: "" },
    websiteUrl: { type: String, trim: true, default: "" },
    venueName: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    streetAndNumber: { type: String, trim: true, default: "" },
    eventDate: { type: String, trim: true, default: "" },
    eventDateHebrew: { type: String, trim: true, default: "" },
    eventTime: { type: String, trim: true, default: "" },
    receptionTime: { type: String, trim: true, default: "" },
    maxPhoneRounds: { type: Number, min: 0, max: 4, default: 0 },
    isPremiumWhatsappButtonsEnabled: { type: Boolean, default: false },
    /** @deprecated Prefer `whatsappInviteTemplate` — kept for migration */
    isPremiumWhatsappCardEnabled: { type: Boolean, default: false },
    /**
     * Active WhatsApp invite Content template for this event.
     * standard | buttons_qr | card_* | michl_card_buttons
     */
    whatsappInviteTemplate: {
      type: String,
      enum: [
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
      ],
      default: "standard"
    },
    welcomeText: { type: String, trim: true, default: "" },
    /** @deprecated Prefer structured `cover` metadata (Cloudinary). Kept for migration. */
    imageDataUrl: { type: String, default: "" },
    cover: {
      provider: { type: String, trim: true, default: "" },
      publicId: { type: String, trim: true, default: "" },
      version: { type: Number, default: null },
      width: { type: Number, default: 0 },
      height: { type: Number, default: 0 },
      url: { type: String, trim: true, default: "" },
      variants: { type: mongoose.Schema.Types.Mixed, default: () => ({}) }
    },
    /** WhatsApp approved-template editable segments ({{2}}, {{3}}, {{5}}) */
    welcomeParagraph: { type: String, trim: true, default: "" },
    eventDetailsParagraph: { type: String, trim: true, default: "" },
    closingParagraph: { type: String, trim: true, default: "" },
    /** Dynamic guest category labels for this event (e.g. צד חתן, חברים) */
    guestCategories: { type: [String], default: [] },
    /** RSVP: offer ride-sharing / transportation coordination */
    transportationEnabled: { type: Boolean, default: false },
    transportationWhatsAppLink: { type: String, trim: true, default: "" },
    /** Digital invite: show Waze navigation button under RSVP actions */
    showWazeButton: { type: Boolean, default: false },
    /** Bit payment deep links for wedding gift Quick Reply buttons (BIT_BRIDE / BIT_GROOM) */
    bitLinkBride: { type: String, trim: true, default: "" },
    bitLinkGroom: { type: String, trim: true, default: "" },
    /** Unisex Bit gift link for BIT_UNSEX Quick Reply (no bride/groom split) */
    bitLinkUnisex: { type: String, trim: true, default: "" },
    /** PayBox gift link for PAYBOX Quick Reply */
    payboxLink: { type: String, trim: true, default: "" },
    /** RSVP: ask guests about food allergies / sensitivities */
    foodSensitivitiesEnabled: { type: Boolean, default: false },
    /** Outgoing messages greet the guest by the first word of their name only. */
    guestFirstNameOnly: { type: Boolean, default: false }
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    amountPaid: { type: Number, default: 0, min: 0 },
    paymentMethod: { type: String, trim: true, default: "" }
  },
  { _id: false }
);

const includedFeaturesSchema = new mongoose.Schema(
  {
    whatsappRound1: { type: Boolean, default: true },
    whatsappRound2: { type: Boolean, default: false },
    isPremiumWhatsappButtonsEnabled: { type: Boolean, default: false },
    isPremiumWhatsappCardEnabled: { type: Boolean, default: false },
    whatsappInviteTemplate: {
      type: String,
      enum: [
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
      ],
      default: "standard"
    },
    phoneCallsRound1: { type: Boolean, default: false },
    phoneCallsRound2: { type: Boolean, default: false },
    phoneCallsRound3: { type: Boolean, default: false },
    phoneCallsRound4: { type: Boolean, default: false },
    eventDayReminder: { type: Boolean, default: true },
    /** Day-of table number WhatsApp (hostess + scheduled dispatch) */
    eventDayTableNumber: { type: Boolean, default: false },
    canSendTableWhatsApp: { type: Boolean, default: false },
    thankYouMessage: { type: Boolean, default: true }
  },
  { _id: false }
);

const paymentEntrySchema = new mongoose.Schema(
  {
    quoteText: { type: String, trim: true, default: "" },
    amount: { type: Number, min: 0, default: 0 },
    isPaid: { type: Boolean, default: false },
    paymentMethod: {
      type: String,
      enum: ["bit", "paybox", "bank_transfer", "cash", "other"],
      default: "other"
    },
    paidAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const dealSchema = new mongoose.Schema(
  {
    packageType: {
      type: String,
      enum: ["custom", "digital", "vip_2_rounds", "vip_4_rounds"],
      default: "custom"
    },
    includedFeatures: {
      type: includedFeaturesSchema,
      default: () => ({})
    },
    marketingSource: { type: String, trim: true, default: "" },
    paymentAmount: { type: Number, default: 0, min: 0 },
    paymentMethod: {
      type: String,
      enum: ["bit", "paybox", "bank_transfer", "cash", "other"],
      default: "other"
    },
    /** Partial / installment payments (quote text + paid flag + method + timestamp). */
    paymentEntries: { type: [paymentEntrySchema], default: [] },
    adminNotes: { type: String, trim: true, default: "" },
    packageDescription: { type: String, trim: true, default: "" },
    packagePrice: { type: Number, min: 0, default: null },
    couponCode: { type: String, trim: true, default: "" },
    agentNotes: { type: String, trim: true, default: "" }
  },
  { _id: false }
);

const financeSchema = new mongoose.Schema(
  {
    targetCoupleBudget: { type: Number, min: 0, default: 0 },
    couplePaymentStatus: {
      type: String,
      enum: ["PENDING", "PARTIAL", "PAID"],
      default: "PENDING"
    },
    couplePaymentNotes: { type: String, trim: true, default: "" }
  },
  { _id: false }
);

const tableDispatchSchema = new mongoose.Schema(
  {
    scheduledAt: { type: Date, default: null },
    paymentCode: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["idle", "scheduled", "sent", "failed"],
      default: "idle"
    },
    lastSentAt: { type: Date, default: null },
    lastError: { type: String, trim: true, default: "" },
    sentCount: { type: Number, min: 0, default: 0 }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true },
    loginPassword: { type: String, default: "", trim: true },
    contactPhone: { type: String, trim: true, default: "" },
    event: { type: eventSchema, required: true },
    payment: { type: paymentSchema, default: () => ({ amountPaid: 0, paymentMethod: "" }) },
    deal: { type: dealSchema, default: () => ({}) },
    finance: { type: financeSchema, default: () => ({}) },
    tableDispatch: { type: tableDispatchSchema, default: () => ({}) },
    managedBy: {
      type: String,
      /** admin = unmanaged couple; eventManager = EM assigned; agent = opened by phone agent */
      enum: ["admin", "eventManager", "agent"],
      default: "admin",
      index: true
    },
    /** When managedBy=eventManager: owning EventManager account id (empty = legacy/env manager). */
    managedByEventManagerId: { type: String, default: "", index: true, trim: true },
    /** Env agent id from AGENTS_JSON (or "default" for legacy AGENT_USERNAME) */
    createdByAgentId: { type: String, trim: true, default: "", index: true },
    /**
     * Admin sales funnel: marked as not relevant (לא רלוונטי).
     * Remaining clients are treated as closed deals for success-rate stats.
     */
    notRelevant: { type: Boolean, default: false, index: true },
    notRelevantAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);
