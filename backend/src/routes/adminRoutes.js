import express from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Guest from "../models/Guest.js";
import WhatsAppDeliveryLog from "../models/WhatsAppDeliveryLog.js";
import {
  syncWhatsAppBillingFromTwilio,
  syncWhatsAppFailuresFromTwilio
} from "../services/whatsappDeliveryLogService.js";
import ActivationCode from "../models/ActivationCode.js";
import Lead from "../models/Lead.js";
import EventManager from "../models/EventManager.js";
import { normalizePhone } from "../utils/guestPhone.js";
import {
  applyCoverToEventPayload,
  clearEventCover,
  uploadAndAttachCover
} from "../utils/eventCover.js";
import { coverUpload } from "../middleware/coverUpload.js";
import { isCoverStorageConfigured } from "../services/coverStorage.js";
import {
  applyCouplePassword,
  normalizeLoginPassword,
  normalizeLoginUsername
} from "../utils/loginCredentials.js";
import {
  applyPhoneRoundsToDealFeatures,
  maxPhoneRoundsFromDealFeatures
} from "../utils/phoneRounds.js";
import {
  requireAdmin,
  requireAdminOrEventImpersonation,
  signAdminToken,
  signImpersonationToken,
  validateAdminCredentials,
  verifyAdminToken
} from "../middleware/adminAuth.js";
import { serializeEventManagerAccount } from "../middleware/eventManagerAuth.js";
import {
  getAdminWelcomeDisplayName,
  sendEventManagerWelcomeWhatsApp
} from "../services/eventManagerWelcomeWhatsApp.js";
import {
  buildClientLinks,
  createCoupleClient
} from "../services/createCoupleClient.js";
import {
  cancelScheduledBroadcast,
  createScheduledBroadcast,
  listScheduledBroadcastsForEvent
} from "../services/scheduledBroadcastService.js";
import { getAgentDisplayMap, listAgentAccounts } from "../utils/agentAccounts.js";
import {
  DEAL_PAYMENT_METHODS,
  normalizeDealPayload,
  PAYMENT_METHOD_LABELS,
  serializeDeal
} from "../utils/dealPayload.js";
import {
  normalizeEventPayload,
  normalizePaymentPayload,
  validateEvent
} from "../utils/eventPayload.js";
import { deriveLegacyWhatsAppFlags, normalizeWhatsAppInviteTemplate } from "../utils/whatsappInviteTemplates.js";
import { BILLABLE_MESSAGE_STATUSES } from "../utils/twilioMessageBilling.js";
import { getDolarRate, usdToIls } from "../utils/dolarRate.js";
import { searchVenues, upsertVenueFromEventFields } from "../services/venueService.js";
import {
  listPaymentEntries,
  monthKeyFromDate,
  monthLabelHe,
  normalizePaymentEntryInput,
  resolveClientRevenue,
  serializePaymentEntry,
  sumPaidPaymentEntries,
  syncDealPaymentTotalsFromEntries
} from "../utils/clientPaymentEntries.js";

const router = express.Router();

router.post("/login", (req, res) => {
  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");

  const validation = validateAdminCredentials(username, password);
  if (validation.reason === "not_configured") {
    return res.status(503).json({ message: "התחברות מנהל לא מוגדרת בשרת" });
  }
  if (!validation.ok) {
    return res.status(401).json({ message: "שם משתמש או סיסמה שגויים" });
  }

  try {
    const token = signAdminToken();
    return res.json({ token });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to create admin session" });
  }
});

router.get("/session", (req, res) => {
  const authHeader = String(req.headers.authorization || "");
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!verifyAdminToken(token)) {
    return res.status(401).json({ authenticated: false });
  }
  return res.json({ authenticated: true });
});

/**
 * Scheduled broadcast — admin Bearer OR impersonation Bearer for the event.
 * Registered before requireAdmin so the impersonation client window can call these.
 */
router.post("/broadcasts/schedule", requireAdminOrEventImpersonation, async (req, res) => {
  try {
    const eventId = String(req.body?.eventId || "").trim();
    const scheduled = await createScheduledBroadcast({
      eventId,
      guestIds: req.body?.guestIds,
      paymentCode: req.body?.paymentCode || req.body?.couponCode,
      scheduledAt: req.body?.scheduledAt,
      createdByAdminId: req.createdByAdminId || "admin"
    });
    return res.status(201).json({
      message: "התזמון נשמר בהצלחה",
      schedule: scheduled
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "יצירת תזמון נכשלה"
    });
  }
});

router.get(
  "/broadcasts/scheduled/:eventId",
  requireAdminOrEventImpersonation,
  async (req, res) => {
    try {
      const schedules = await listScheduledBroadcastsForEvent(req.params.eventId, {
        includeTerminal: true
      });
      return res.json({ schedules });
    } catch (error) {
      return res.status(error.status || 500).json({
        message: error.message || "טעינת תזמונים נכשלה"
      });
    }
  }
);

router.post(
  "/broadcasts/schedule/:scheduleId/cancel",
  requireAdminOrEventImpersonation,
  async (req, res) => {
    try {
      const cancelled = await cancelScheduledBroadcast({
        scheduleId: req.params.scheduleId,
        impersonationUserId:
          req.authMode === "impersonation" ? req.impersonation?.userId : null
      });
      return res.json({
        message: "התזמון בוטל",
        schedule: cancelled
      });
    } catch (error) {
      return res.status(error.status || 500).json({
        message: error.message || "ביטול התזמון נכשל"
      });
    }
  }
);

router.use(requireAdmin);

function clientDisplayName(user) {
  const event = user?.event || {};
  const couple = [event.groomName, event.brideName].filter(Boolean).join(" ו");
  return (
    couple ||
    event.eventNames ||
    event.conferenceBrandName ||
    event.organizerName ||
    event.batMitzvahName ||
    event.parentName1 ||
    user?.username ||
    "לקוח"
  );
}

router.post("/impersonate", async (req, res) => {
  try {
    const header = String(req.headers.authorization || "");
    const adminToken = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const adminPayload = verifyAdminToken(adminToken);
    if (!adminPayload || adminPayload.role !== "admin") {
      return res.status(403).json({ message: "רק מנהל מערכת יכול להיכנס כלקוח" });
    }

    const targetUserId = String(req.body?.targetUserId || req.body?.eventId || "").trim();
    if (!/^[a-f\d]{24}$/i.test(targetUserId)) {
      return res.status(400).json({ message: "יש לבחור לקוח" });
    }

    const user = await User.findById(targetUserId).select("username event");
    if (!user) {
      return res.status(404).json({ message: "הלקוח לא נמצא" });
    }

    const clientName = clientDisplayName(user);
    const token = signImpersonationToken({
      targetUserId: user._id,
      originalAdminId: "admin",
      clientName
    });

    return res.json({
      token,
      userId: String(user._id),
      clientName,
      isImpersonated: true,
      redirectUrl: `/client/dashboard/${user._id}`
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "הכניסה כלקוח נכשלה" });
  }
});

function applyDealToUser(user, rawDeal) {
  const deal = normalizeDealPayload(rawDeal, user.deal || {}, { allowCouponCode: true });
  const maxFromDeal = maxPhoneRoundsFromDealFeatures(deal.includedFeatures);
  deal.includedFeatures = applyPhoneRoundsToDealFeatures(maxFromDeal, deal.includedFeatures);

  const inviteTemplate = normalizeWhatsAppInviteTemplate(
    deal.includedFeatures.whatsappInviteTemplate,
    {
      cardEnabled: deal.includedFeatures.isPremiumWhatsappCardEnabled === true,
      buttonsEnabled: deal.includedFeatures.isPremiumWhatsappButtonsEnabled === true
    }
  );
  const legacyFlags = deriveLegacyWhatsAppFlags(inviteTemplate);
  deal.includedFeatures = {
    ...deal.includedFeatures,
    ...legacyFlags
  };

  // Replace nested deal/event wholesale + markModified so mongoose persists template enum.
  user.set("deal", deal);
  user.markModified("deal");
  user.markModified("deal.includedFeatures");

  const previousEvent = user.event?.toObject ? user.event.toObject() : { ...(user.event || {}) };
  user.set("event", {
    ...previousEvent,
    ...legacyFlags,
    maxPhoneRounds: maxFromDeal
  });
  user.markModified("event");

  user.payment = {
    amountPaid:
      deal.packagePrice != null && deal.packagePrice !== ""
        ? Number(deal.packagePrice) || deal.paymentAmount
        : deal.paymentAmount,
    paymentMethod: PAYMENT_METHOD_LABELS[deal.paymentMethod] || deal.paymentMethod
  };
  return deal;
}

router.get("/clients", async (req, res) => {
  try {
    const agentNames = getAgentDisplayMap();
    const users = await User.find(
      {},
      "username event createdAt payment deal loginPassword contactPhone createdByAgentId managedBy notRelevant notRelevantAt"
    ).sort({
      createdAt: -1
    });
    // Sum Twilio actualCost (USD) for messages marked isBilled.
    // Legacy rows without isBilled/actualCost are excluded from cost (avoid inventing prices).
    const messageAgg = await WhatsAppDeliveryLog.aggregate([
      {
        $addFields: {
          effectiveBilled: {
            $cond: [
              { $eq: [{ $type: "$isBilled" }, "missing"] },
              { $in: ["$status", BILLABLE_MESSAGE_STATUSES] },
              "$isBilled"
            ]
          },
          effectiveCost: {
            $ifNull: ["$actualCost", { $ifNull: ["$costUsd", { $ifNull: ["$cost", 0] }] }]
          }
        }
      },
      { $match: { effectiveBilled: true } },
      {
        $group: {
          _id: "$userId",
          successfulMessages: { $sum: 1 },
          messageSupplierCost: { $sum: "$effectiveCost" }
        }
      }
    ]);
    const messageByUser = new Map(
      messageAgg.map((row) => [
        String(row._id),
        {
          successfulMessages: Number(row.successfulMessages) || 0,
          messageSupplierCost: Math.round((Number(row.messageSupplierCost) || 0) * 10000) / 10000
        }
      ])
    );
    const clients = users.map((user) => {
      const links = buildClientLinks(user._id, req);
      const payment = normalizePaymentPayload(user.payment || {});
      const deal = serializeDeal(user.deal || {}, payment);
      const agentId = String(user.createdByAgentId || "").trim();
      const messageStats = messageByUser.get(String(user._id)) || {
        successfulMessages: 0,
        messageSupplierCost: 0
      };
      return {
        userId: user._id,
        username: user.username,
        loginPassword: user.loginPassword || "",
        contactPhone: user.contactPhone || "",
        event: user.event,
        payment,
        deal,
        managedBy: user.managedBy || "admin",
        createdByAgentId: agentId,
        createdByAgentName: agentId ? agentNames[agentId] || agentId : "",
        createdAt: user.createdAt,
        notRelevant: user.notRelevant === true,
        notRelevantAt: user.notRelevantAt || null,
        successfulMessages: messageStats.successfulMessages,
        messageSupplierCost: messageStats.messageSupplierCost,
        messageSupplierCostUnit: "USD",
        messageSupplierCostIls: null,
        dolarRate: null,
        ...links
      };
    });
    const dolarRate = await getDolarRate();
    for (const client of clients) {
      client.dolarRate = dolarRate;
      client.messageSupplierCostIls = usdToIls(client.messageSupplierCost, dolarRate);
    }
    const totalRevenue = clients.reduce(
      (sum, client) => sum + resolveClientRevenue(client.deal, client.payment),
      0
    );

    const byAgentMap = {};
    for (const client of clients) {
      const key = client.createdByAgentId || "_none";
      if (!byAgentMap[key]) {
        byAgentMap[key] = {
          agentId: client.createdByAgentId || "",
          agentName: client.createdByAgentName || (key === "_none" ? "ללא סוכן" : key),
          clientCount: 0
        };
      }
      byAgentMap[key].clientCount += 1;
    }

    const messageSupplierCostTotal =
      Math.round(
        clients.reduce((sum, client) => sum + (Number(client.messageSupplierCost) || 0), 0) * 10000
      ) / 10000;
    const messageSupplierCostIlsTotal = usdToIls(messageSupplierCostTotal, dolarRate);

    return res.json({
      clients,
      totalRevenue,
      messageSupplierCostTotal,
      messageSupplierCostUnit: "USD",
      messageSupplierCostIlsTotal,
      dolarRate,
      agentsSummary: Object.values(byAgentMap),
      agentDirectory: agentNames
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load clients", error: error.message });
  }
});

router.post("/create-client", async (req, res) => {
  try {
    const result = await createCoupleClient({
      body: req.body,
      req,
      managedBy: "admin",
      createdByAgentId: "",
      featuresMode: "admin",
      allowCouponCode: true,
      welcomeManagerName: getAdminWelcomeDisplayName()
    });

    return res.status(201).json({
      userId: result.user._id,
      ...result.links,
      credentials: { username: result.user.username, password: result.plainPassword },
      welcomeWhatsApp: {
        sent: Boolean(result.welcomeWhatsApp?.sent),
        reason: result.welcomeWhatsApp?.reason || null
      }
    });
  } catch (error) {
    const status = Number(error?.status) || 500;
    return res.status(status).json({
      message: error.message || "Failed to create client",
      ...(status === 500 ? { error: error.message } : {})
    });
  }
});

router.patch("/clients/:userId/relevance", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }

    const notRelevant = req.body?.notRelevant === true;
    user.notRelevant = notRelevant;
    user.notRelevantAt = notRelevant ? new Date() : null;
    await user.save();

    return res.json({
      message: notRelevant ? "הלקוח סומן כלא רלוונטי" : "הלקוח הוחזר לרשימה הפעילה",
      userId: user._id,
      notRelevant: user.notRelevant === true,
      notRelevantAt: user.notRelevantAt || null
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Failed to update client relevance"
    });
  }
});

router.patch("/clients/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const { username, password, event, contactPhone, deal } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }

    if (username) {
      const nextUsername = normalizeLoginUsername(username);
      if (nextUsername && nextUsername !== user.username) {
        const existing = await User.findOne({ username: nextUsername }).select("_id");
        if (existing) {
          return res.status(409).json({ message: "Username already exists" });
        }
        user.username = nextUsername;
      }
    }

    if (password) {
      try {
        await applyCouplePassword(user, password, bcrypt);
      } catch {
        return res.status(400).json({ message: "סיסמה אינה תקינה" });
      }
    }

    if (contactPhone != null || req.body?.bridePhone != null) {
      const rawPhone = String(contactPhone || req.body?.bridePhone || "").trim();
      user.contactPhone = normalizePhone(rawPhone) || rawPhone;
    }

    if (typeof req.body?.guestFirstNameOnly === "boolean" && !event) {
      user.set("event.guestFirstNameOnly", req.body.guestFirstNameOnly);
    }

    if (event) {
      const previousEvent = user.event?.toObject
        ? user.event.toObject()
        : { ...(user.event || {}) };
      const normalizedEvent = await applyCoverToEventPayload(
        normalizeEventPayload(event),
        previousEvent,
        { clearCover: event?.clearCover === true }
      );
      const eventValidationError = validateEvent(normalizedEvent);
      if (eventValidationError) {
        return res.status(400).json({ message: eventValidationError });
      }
      user.event = {
        ...normalizedEvent,
        welcomeParagraph: previousEvent.welcomeParagraph || "",
        eventDetailsParagraph: previousEvent.eventDetailsParagraph || "",
        closingParagraph: previousEvent.closingParagraph || "",
        bitLinkBride: String(
          normalizedEvent.bitLinkBride ?? previousEvent.bitLinkBride ?? ""
        ).trim(),
        bitLinkGroom: String(
          normalizedEvent.bitLinkGroom ?? previousEvent.bitLinkGroom ?? ""
        ).trim(),
        bitLinkUnisex: String(
          normalizedEvent.bitLinkUnisex ?? previousEvent.bitLinkUnisex ?? ""
        ).trim(),
        payboxLink: String(
          normalizedEvent.payboxLink ?? previousEvent.payboxLink ?? ""
        ).trim()
      };
      const synchronizedDeal = normalizeDealPayload({}, user.deal || {});
      synchronizedDeal.includedFeatures.whatsappInviteTemplate =
        normalizedEvent.whatsappInviteTemplate || "standard";
      synchronizedDeal.includedFeatures.isPremiumWhatsappButtonsEnabled =
        normalizedEvent.isPremiumWhatsappButtonsEnabled === true;
      synchronizedDeal.includedFeatures.isPremiumWhatsappCardEnabled =
        normalizedEvent.isPremiumWhatsappCardEnabled === true;
      synchronizedDeal.includedFeatures = applyPhoneRoundsToDealFeatures(
        normalizedEvent.maxPhoneRounds,
        synchronizedDeal.includedFeatures
      );
      user.deal = synchronizedDeal;
    }

    if (deal && typeof deal === "object") {
      applyDealToUser(user, deal);
    }

    await user.save();

    if (event) {
      await upsertVenueFromEventFields({
        venueName: user.event?.venueName,
        city: user.event?.city,
        streetAndNumber: user.event?.streetAndNumber
      }).catch(() => {});
    }

    const links = buildClientLinks(user._id, req);
    const payment = normalizePaymentPayload(user.payment || {});
    return res.json({
      message: "Client updated",
      userId: user._id,
      username: user.username,
      loginPassword: user.loginPassword || "",
      contactPhone: user.contactPhone || "",
      payment,
      deal: serializeDeal(user.deal || {}, payment),
      ...links
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to update client", error: error.message });
  }
});

router.patch("/clients/:userId/payment", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }

    user.payment = normalizePaymentPayload(req.body);
    // Mirror into deal for the unified deal section
    const paymentMethodRaw = String(req.body?.paymentMethod || "").trim().toLowerCase();
    const mappedMethod = DEAL_PAYMENT_METHODS.has(paymentMethodRaw)
      ? paymentMethodRaw
      : user.deal?.paymentMethod || "other";
    applyDealToUser(user, {
      ...(user.deal?.toObject?.() || user.deal || {}),
      paymentAmount: user.payment.amountPaid,
      paymentMethod: mappedMethod
    });
    await user.save();

    return res.json({
      message: "Payment updated",
      userId: user._id,
      payment: user.payment,
      deal: serializeDeal(user.deal || {}, user.payment)
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to update payment" });
  }
});

router.patch("/clients/:userId/deal", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }

    const existingEntries = Array.isArray(user.deal?.paymentEntries)
      ? user.deal.paymentEntries
      : [];
    const deal = applyDealToUser(user, req.body?.deal || req.body || {});
    // Keep installment rows unless the request explicitly replaces them.
    if (!Array.isArray(req.body?.deal?.paymentEntries) && !Array.isArray(req.body?.paymentEntries)) {
      user.deal.paymentEntries = existingEntries;
      user.markModified("deal");
    }
    if (Array.isArray(user.deal?.paymentEntries) && user.deal.paymentEntries.length) {
      syncDealPaymentTotalsFromEntries(user);
    }
    await user.save();

    // Re-read so response matches what mongoose actually persisted.
    const fresh = await User.findById(userId).select("event deal payment");
    const payment = normalizePaymentPayload(fresh?.payment || user.payment || {});
    const savedDeal = serializeDeal(fresh?.deal || deal, payment, { allowCouponCode: true });

    console.log(
      `[Admin][deal-save] userId=${userId} ` +
        `savedDealTemplate=${savedDeal?.includedFeatures?.whatsappInviteTemplate} ` +
        `savedEventTemplate=${fresh?.event?.whatsappInviteTemplate}`
    );

    return res.json({
      message: "פרטי העסקה נשמרו",
      userId: user._id,
      deal: savedDeal,
      payment,
      event: fresh?.event || user.event
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to update deal" });
  }
});

router.post("/clients/:userId/payment-entries", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: "Client not found" });

    const entry = normalizePaymentEntryInput(req.body || {});
    if (!entry.quoteText && !(entry.amount > 0)) {
      return res.status(400).json({ message: "יש למלא הצעת מחיר או סכום" });
    }

    if (!user.deal) user.deal = {};
    if (!Array.isArray(user.deal.paymentEntries)) user.deal.paymentEntries = [];
    user.deal.paymentEntries.push(entry);
    user.markModified("deal");
    syncDealPaymentTotalsFromEntries(user);
    await user.save();

    const payment = normalizePaymentPayload(user.payment || {});
    return res.status(201).json({
      message: "התשלום נוסף",
      paymentEntry: serializePaymentEntry(
        user.deal.paymentEntries[user.deal.paymentEntries.length - 1]
      ),
      paymentEntries: listPaymentEntries(user.deal),
      paidTotal: sumPaidPaymentEntries(user.deal),
      deal: serializeDeal(user.deal, payment, { allowCouponCode: true }),
      payment
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "הוספת תשלום נכשלה" });
  }
});

router.patch("/clients/:userId/payment-entries/:entryId", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: "Client not found" });

    const entryId = String(req.params.entryId || "").trim();
    const entries = Array.isArray(user.deal?.paymentEntries) ? user.deal.paymentEntries : [];
    const entry = entries.find((row) => String(row._id) === entryId);
    if (!entry) return res.status(404).json({ message: "התשלום לא נמצא" });

    const next = normalizePaymentEntryInput(req.body || {}, entry);
    entry.quoteText = next.quoteText;
    entry.amount = next.amount;
    entry.isPaid = next.isPaid;
    entry.paymentMethod = next.paymentMethod;
    entry.paidAt = next.paidAt;
    user.markModified("deal");
    syncDealPaymentTotalsFromEntries(user);
    await user.save();

    const payment = normalizePaymentPayload(user.payment || {});
    return res.json({
      message: "התשלום עודכן",
      paymentEntry: serializePaymentEntry(entry),
      paymentEntries: listPaymentEntries(user.deal),
      paidTotal: sumPaidPaymentEntries(user.deal),
      deal: serializeDeal(user.deal, payment, { allowCouponCode: true }),
      payment
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "עדכון תשלום נכשל" });
  }
});

router.delete("/clients/:userId/payment-entries/:entryId", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: "Client not found" });

    const entryId = String(req.params.entryId || "").trim();
    const entries = Array.isArray(user.deal?.paymentEntries) ? user.deal.paymentEntries : [];
    const nextEntries = entries.filter((row) => String(row._id) !== entryId);
    if (nextEntries.length === entries.length) {
      return res.status(404).json({ message: "התשלום לא נמצא" });
    }
    user.deal.paymentEntries = nextEntries;
    user.markModified("deal");
    syncDealPaymentTotalsFromEntries(user);
    await user.save();

    const payment = normalizePaymentPayload(user.payment || {});
    return res.json({
      message: "התשלום נמחק",
      paymentEntries: listPaymentEntries(user.deal),
      paidTotal: sumPaidPaymentEntries(user.deal),
      deal: serializeDeal(user.deal, payment, { allowCouponCode: true }),
      payment
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "מחיקת תשלום נכשלה" });
  }
});

/** Manual resend: rich welcome template ({{1}} name · {{2}} dashboard) + scheduled credentials QR. */
router.post("/clients/:userId/send-credentials", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select(
      "username contactPhone event.brideName event.groomName event.eventNames event.eventType"
    );
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }

    const phone = String(user.contactPhone || "").trim();
    if (!phone) {
      return res.status(400).json({
        message: "ללקוח אין מספר טלפון שמור — עדכנו טלפון איש קשר לפני שליחה"
      });
    }

    const links = buildClientLinks(user._id, req);
    const brideName =
      String(user.event?.brideName || "").trim() ||
      String(user.event?.eventNames || "").trim() ||
      String(user.username || "").trim() ||
      "שלום";

    const result = await sendEventManagerWelcomeWhatsApp({
      contactPhone: phone,
      brideName,
      username: user.username,
      dashboardUrl: links.clientDashboardLink,
      invitationUrl: links.publicEventLink,
      userId: user._id,
      senderLabel: `admin:${user.username}`
    });

    if (!result.sent) {
      const reasonMessages = {
        twilio_not_configured: "Twilio לא מוגדר בשרת",
        invalid_phone: "מספר הטלפון אינו תקין לשליחת וואטסאפ",
        template_not_configured: "חסר SID לתבנית ה-Welcome (TWILIO_COUPLE_ACCESS_CONTENT_SID)",
        credentials_qr_template_missing: "חסר SID לתבנית get_login_credentials",
        template_missing: "חסר SID לתבנית Welcome",
        send_failed: result.error || "שליחת ההודעה נכשלה"
      };
      return res.status(400).json({
        message: reasonMessages[result.reason] || "שליחת הרשאות נכשלה",
        reason: result.reason || "send_failed"
      });
    }

    return res.json({
      message: "הודעת Welcome עם פרטי הגישה נשלחה בוואטסאפ",
      sent: true,
      sid: result.sid || "",
      contentSid: result.contentSid || "",
      mode: result.mode || "",
      credentialsQuickReply: result.credentialsQuickReply || null,
      phone
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Failed to send welcome WhatsApp"
    });
  }
});

router.post("/whatsapp-billing-sync", async (req, res) => {
  try {
    const force = req.body?.force === true || String(req.query.force || "") === "1";
    const days = Number(req.body?.days || req.query.days || 120);
    const limit = Number(req.body?.limit || req.query.limit || 3000);
    const userId = String(req.body?.userId || req.query.userId || "").trim() || null;

    if (userId) {
      const user = await User.findById(userId).select("_id");
      if (!user) return res.status(404).json({ message: "Client not found" });
    }

    const sync = await syncWhatsAppBillingFromTwilio({ userId, force, days, limit });
    return res.json({
      message: sync.skipped
        ? "סנכרון עלויות דולג (cooldown או Twilio לא מוגדר)"
        : "סנכרון עלויות Twilio הושלם",
      sync
    });
  } catch (error) {
    console.error("[Twilio billing] sync failed:", error?.message || error);
    return res.status(500).json({
      message: error.message || "סנכרון עלויות Twilio נכשל"
    });
  }
});

/** Full per-message Twilio cost log for one client (admin costs tab). */
router.get("/clients/:userId/whatsapp-billing-logs", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select("_id");
    if (!user) return res.status(404).json({ message: "Client not found" });

    const forceSync = String(req.query.sync || "") === "force";
    let sync = null;
    let syncError = "";
    if (forceSync) {
      try {
        sync = await syncWhatsAppBillingFromTwilio({ userId, force: true, days: 120 });
      } catch (error) {
        syncError = error.message || "סנכרון עלויות Twilio נכשל";
        console.error("[Twilio billing] client sync failed:", syncError);
      }
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 2000, 50), 5000);
    const logs = await WhatsAppDeliveryLog.find({ userId })
      .sort({ sentAt: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    let billedCount = 0;
    let billedWithPriceCount = 0;
    let failedCount = 0;
    let inboundCount = 0;
    let outboundCount = 0;
    let totalTwilioUsd = 0;

    const mapped = logs.map((log) => {
      const status = String(log.status || "");
      const direction = String(log.direction || "outbound");
      const actualCost = Number(log.actualCost ?? log.costUsd ?? log.cost) || 0;
      const isBilled = Boolean(log.isBilled);
      if (direction === "inbound") inboundCount += 1;
      else outboundCount += 1;
      if (status === "failed" || status === "undelivered") failedCount += 1;
      if (isBilled) {
        billedCount += 1;
        totalTwilioUsd += actualCost;
        if (actualCost > 0) billedWithPriceCount += 1;
      }
      return {
        id: String(log._id),
        messageSid: log.messageSid || "",
        guestId: log.guestId ? String(log.guestId) : "",
        guestName: log.guestName || "",
        guestPhone: log.guestPhone || "",
        direction,
        status,
        isBilled,
        actualCost,
        priceUnit: log.priceUnit || "USD",
        errorCode: log.errorCode || "",
        errorMessageHe: log.errorMessageHe || log.errorMessage || "",
        sentAt: log.sentAt || log.createdAt || null,
        failedAt: log.failedAt || null
      };
    });

    totalTwilioUsd = Math.round(totalTwilioUsd * 10000) / 10000;
    const avgTwilioUsd =
      billedCount > 0 ? Math.round((totalTwilioUsd / billedCount) * 10000) / 10000 : 0;
    const dolarRate = await getDolarRate();
    const totalTwilioIls = usdToIls(totalTwilioUsd, dolarRate);
    const avgTwilioIls = usdToIls(avgTwilioUsd, dolarRate);

    return res.json({
      sync,
      syncError,
      summary: {
        totalLogs: mapped.length,
        billedCount,
        billedWithPriceCount,
        billedWithoutPriceCount: Math.max(0, billedCount - billedWithPriceCount),
        failedCount,
        inboundCount,
        outboundCount,
        totalTwilioUsd,
        avgTwilioUsd,
        totalTwilioIls,
        avgTwilioIls,
        dolarRate,
        noteHe:
          "עלות Twilio בדולר = סכום Price מכל הודעה שחויבה (כולל Meta+Twilio). " +
          "המרה לשקלים: סה״כ $ × DOLAR (מספר או URL של שער דולר, למשל Frankfurter)."
      },
      logs: mapped
    });
  } catch (error) {
    return res.status(500).json({ message: "טעינת לוגי עלויות נכשלה", error: error.message });
  }
});

router.get("/clients/:userId/whatsapp-delivery-failures", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select("_id");
    if (!user) return res.status(404).json({ message: "Client not found" });

    const force = String(req.query.sync || "") === "force";
    const shouldSync = req.query.sync !== "0";
    let sync = { imported: 0, scanned: 0, skipped: true };
    let syncError = "";
    if (shouldSync) {
      try {
        sync = await syncWhatsAppFailuresFromTwilio({ userId, force });
      } catch (error) {
        syncError = error.message || "סנכרון היסטוריית Twilio נכשל";
        console.error("[Twilio status] history sync failed:", syncError);
      }
    }

    const logs = await WhatsAppDeliveryLog.find({
      userId,
      status: { $in: ["failed", "undelivered"] }
    })
      .sort({ failedAt: -1, createdAt: -1 })
      .lean();

    return res.json({
      sync: {
        imported: sync.imported || 0,
        scanned: sync.scanned || 0,
        matched: sync.matched || 0,
        skipped: Boolean(sync.skipped),
        reason: sync.reason || "",
        error: syncError
      },
      logs: logs.map((log) => ({
        id: String(log._id),
        guestId: log.guestId ? String(log.guestId) : "",
        guestName: log.guestName || "",
        guestPhone: log.guestPhone || "",
        status: log.status,
        errorCode: log.errorCode || "",
        errorMessage: log.errorMessage || "",
        errorMessageHe: log.errorMessageHe || "",
        sentAt: log.sentAt || null,
        failedAt: log.failedAt || null
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "טעינת דוח כשלים נכשלה", error: error.message });
  }
});

router.get("/activation-codes", async (req, res) => {
  try {
    const codes = await ActivationCode.find().sort({ createdAt: -1 });
    return res.json({ codes });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load activation codes", error: error.message });
  }
});

router.post("/activation-codes", async (req, res) => {
  try {
    const code = String(req.body?.code || "").trim().toUpperCase();
    const totalCredits = Math.max(1, Number(req.body?.total_credits || req.body?.totalCredits || 0));
    const note = String(req.body?.note || "").trim();
    const userId = req.body?.userId || req.body?.redeemedByUserId || null;

    if (!code) {
      return res.status(400).json({ message: "יש להזין קוד רכישה" });
    }

    const existing = await ActivationCode.findOne({ code });
    if (existing) {
      return res.status(409).json({ message: "קוד זה כבר קיים במערכת" });
    }

    const activationCode = await ActivationCode.create({
      code,
      total_credits: totalCredits,
      remaining_credits: totalCredits,
      note,
      redeemedByUserId: userId || null
    });

    return res.status(201).json({ message: "קוד רכישה נוצר בהצלחה", code: activationCode });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to create activation code" });
  }
});

router.get("/clients/:userId/whatsapp-quota", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select("_id username");
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }

    const allCoupons = await ActivationCode.find({ redeemedByUserId: userId })
      .sort({ createdAt: -1 })
      .select("code total_credits remaining_credits isActive note createdAt updatedAt");

    const mapCoupon = (item) => ({
      codeId: item._id,
      code: item.code,
      total_credits: item.total_credits,
      remaining_credits: item.remaining_credits,
      isActive: item.isActive,
      note: item.note || "",
      createdAt: item.createdAt
    });

    const quotas = allCoupons.filter((item) => item.isActive).map(mapCoupon);
    const usable = quotas.filter((item) => item.remaining_credits > 0);
    // Backward-compatible single "quota" = newest usable (or newest active)
    const codeRecord = usable[0] || quotas[0] || null;

    return res.json({
      quota: codeRecord,
      quotas,
      history: allCoupons.map(mapCoupon)
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to load client quota" });
  }
});

function buildUniqueCouponCode(username, totalCredits) {
  const base = String(username || "CLIENT")
    .replace(/[^A-Z0-9]/gi, "")
    .slice(0, 8)
    .toUpperCase() || "CLIENT";
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `MOMO-${base}-${totalCredits}-${stamp}${rand}`;
}

router.post("/clients/:userId/whatsapp-quota", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select("_id username");
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }

    const totalCredits = Math.max(1, Number(req.body?.total_credits || req.body?.totalCredits || 0));
    if (!totalCredits || Number.isNaN(totalCredits)) {
      return res.status(400).json({ message: "יש להזין כמות הודעות תקינה" });
    }

    const requestedCode = String(req.body?.code || "").trim().toUpperCase();
    const note = String(req.body?.note || "").trim() || `לקוח: ${user.username}`;

    let code = requestedCode || buildUniqueCouponCode(user.username, totalCredits);

    // Never update an existing coupon — only create a brand-new document.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const duplicate = await ActivationCode.findOne({ code }).select("_id code");
      if (!duplicate) break;
      if (requestedCode) {
        return res.status(409).json({
          message: `הקוד ${requestedCode} כבר קיים במערכת. בחרו שם קוד אחר ליצירת קופון חדש.`
        });
      }
      code = buildUniqueCouponCode(user.username, totalCredits);
    }

    const stillDuplicate = await ActivationCode.findOne({ code }).select("_id");
    if (stillDuplicate) {
      return res.status(409).json({ message: "לא ניתן ליצור קוד ייחודי. נסו שוב." });
    }

    // IMPORTANT: do NOT deactivate / overwrite previous coupons.
    // A client may hold multiple independent active coupons (e.g. code X and code Y).
    const codeRecord = await ActivationCode.create({
      code,
      total_credits: totalCredits,
      remaining_credits: totalCredits,
      isActive: true,
      note,
      redeemedByUserId: userId
    });

    const allCoupons = await ActivationCode.find({ redeemedByUserId: userId })
      .sort({ createdAt: -1 })
      .select("code total_credits remaining_credits isActive note createdAt");

    const mapCoupon = (item) => ({
      codeId: item._id,
      code: item.code,
      total_credits: item.total_credits,
      remaining_credits: item.remaining_credits,
      isActive: item.isActive,
      note: item.note || "",
      createdAt: item.createdAt
    });

    return res.status(201).json({
      message: `נוצר קופון חדש ${code} עם ${totalCredits} הודעות (בנוסף לקופונים הקיימים של הלקוח)`,
      quota: mapCoupon(codeRecord),
      quotas: allCoupons.filter((item) => item.isActive).map(mapCoupon),
      history: allCoupons.map(mapCoupon)
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        message: "קוד זה כבר קיים במערכת. בחרו שם קוד אחר ליצירת קופון חדש."
      });
    }
    return res.status(500).json({ message: error.message || "Failed to assign client quota" });
  }
});

router.patch("/activation-codes/:codeId", async (req, res) => {
  try {
    const { codeId } = req.params;
    const codeRecord = await ActivationCode.findById(codeId);
    if (!codeRecord) {
      return res.status(404).json({ message: "קוד לא נמצא" });
    }

    if (typeof req.body?.isActive === "boolean") {
      codeRecord.isActive = req.body.isActive;
    }

    const hasTotal =
      req.body?.total_credits != null && !Number.isNaN(Number(req.body.total_credits));
    const hasRemaining =
      req.body?.remaining_credits != null && !Number.isNaN(Number(req.body.remaining_credits));

    if (hasTotal) {
      const nextTotal = Math.max(1, Number(req.body.total_credits));
      const delta = nextTotal - Number(codeRecord.total_credits || 0);
      codeRecord.total_credits = nextTotal;
      if (!hasRemaining) {
        // Growing/shrinking the quota adjusts remaining by the same delta (clamped).
        codeRecord.remaining_credits = Math.max(
          0,
          Math.min(nextTotal, Number(codeRecord.remaining_credits || 0) + delta)
        );
      }
    }

    if (hasRemaining) {
      const nextRemaining = Math.max(0, Number(req.body.remaining_credits));
      codeRecord.remaining_credits = nextRemaining;
      if (nextRemaining > codeRecord.total_credits) {
        codeRecord.total_credits = nextRemaining;
      }
    }

    if (req.body?.note != null) {
      codeRecord.note = String(req.body.note).trim();
    }

    await codeRecord.save();
    return res.json({
      message: "מכסת הקופון עודכנה",
      code: {
        codeId: codeRecord._id,
        code: codeRecord.code,
        total_credits: codeRecord.total_credits,
        remaining_credits: codeRecord.remaining_credits,
        isActive: codeRecord.isActive,
        note: codeRecord.note || "",
        createdAt: codeRecord.createdAt
      }
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to update activation code" });
  }
});

router.delete("/clients/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findByIdAndDelete(userId);
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }
    await Guest.deleteMany({ userId });
    return res.json({ message: "Client deleted" });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to delete client" });
  }
});

router.get("/leads", async (_req, res) => {
  try {
    const leads = await Lead.find().sort({ createdAt: -1 }).limit(200).lean();
    return res.json({
      leads: leads.map((lead) => ({
        id: lead._id,
        fullName: lead.fullName,
        phone: lead.phone,
        eventDate: lead.eventDate || "",
        message: lead.message || "",
        status: lead.status || "new",
        source: lead.source || "landing",
        createdAt: lead.createdAt
      })),
      newCount: leads.filter((lead) => lead.status === "new").length
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to load leads" });
  }
});

router.patch("/leads/:leadId", async (req, res) => {
  try {
    const { leadId } = req.params;
    const status = String(req.body?.status || "").trim();
    if (!["new", "contacted", "closed"].includes(status)) {
      return res.status(400).json({ message: "סטטוס לא תקין" });
    }

    const lead = await Lead.findByIdAndUpdate(
      leadId,
      { status },
      { new: true, runValidators: true }
    );
    if (!lead) {
      return res.status(404).json({ message: "הפנייה לא נמצאה" });
    }

    return res.json({
      message: "סטטוס עודכן",
      lead: {
        id: lead._id,
        fullName: lead.fullName,
        phone: lead.phone,
        eventDate: lead.eventDate || "",
        message: lead.message || "",
        status: lead.status,
        source: lead.source || "landing",
        createdAt: lead.createdAt
      }
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to update lead" });
  }
});

router.post("/clients/:userId/event/cover", coverUpload.single("cover"), async (req, res) => {
  try {
    if (!isCoverStorageConfigured()) {
      return res.status(503).json({
        message:
          "אחסון תמונות לא מוגדר. יש להגדיר CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY ו-CLOUDINARY_API_SECRET"
      });
    }
    const user = await User.findById(req.params.userId);
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }
    const cover = await uploadAndAttachCover(user, req.file);
    return res.json({ message: "תמונת הקאבר הועלתה בהצלחה", cover, event: user.event });
  } catch (error) {
    return res.status(error.status || 400).json({ message: error.message || "העלאת התמונה נכשלה" });
  }
});

router.delete("/clients/:userId/event/cover", async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) {
      return res.status(404).json({ message: "Client not found" });
    }
    await clearEventCover(user);
    return res.json({ message: "תמונת הקאבר הוסרה", event: user.event });
  } catch (error) {
    return res.status(error.status || 400).json({ message: error.message || "מחיקת התמונה נכשלה" });
  }
});

router.get("/event-managers", async (_req, res) => {
  try {
    const accounts = await EventManager.find().sort({ createdAt: -1 }).exec();
    const envUsername = String(process.env.EVENT_MANAGER_USERNAME || "").trim();
    return res.json({
      eventManagers: accounts.map((doc) =>
        serializeEventManagerAccount(doc, { includePassword: true })
      ),
      envBootstrap: envUsername
        ? {
            configured: true,
            username: envUsername,
            displayName: String(
              process.env.EVENT_MANAGER_DISPLAY_NAME || envUsername
            ).trim()
          }
        : { configured: false }
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to load event managers",
      error: error.message
    });
  }
});

router.post("/event-managers", async (req, res) => {
  try {
    const username = normalizeLoginUsername(req.body?.username);
    const password = normalizeLoginPassword(req.body?.password);
    const displayName = String(req.body?.displayName || "").trim();

    if (!username || !password) {
      return res.status(400).json({ message: "יש למלא שם משתמש וסיסמה" });
    }

    const existing = await EventManager.findOne({ username }).select("_id").exec();
    if (existing) {
      return res.status(409).json({ message: "שם משתמש כבר קיים" });
    }

    const envUsername = String(process.env.EVENT_MANAGER_USERNAME || "").trim();
    if (envUsername && username === envUsername) {
      return res.status(409).json({
        message: "שם המשתמש תפוס ע״י חשבון ה־env (EVENT_MANAGER_USERNAME)"
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const account = await EventManager.create({
      username,
      passwordHash,
      loginPassword: password,
      displayName: displayName || username,
      active: true
    });

    return res.status(201).json({
      eventManager: serializeEventManagerAccount(account, { includePassword: true })
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "שם משתמש כבר קיים" });
    }
    return res.status(500).json({
      message: "Failed to create event manager",
      error: error.message
    });
  }
});

router.patch("/event-managers/:id", async (req, res) => {
  try {
    const account = await EventManager.findById(req.params.id).exec();
    if (!account) {
      return res.status(404).json({ message: "מנהל אירוע לא נמצא" });
    }

    if (req.body?.displayName != null) {
      const displayName = String(req.body.displayName || "").trim();
      account.displayName = displayName || account.username;
    }

    if (req.body?.active != null) {
      account.active = Boolean(req.body.active);
    }

    if (req.body?.password != null && String(req.body.password).length > 0) {
      const password = normalizeLoginPassword(req.body.password);
      if (!password) {
        return res.status(400).json({ message: "סיסמה אינה תקינה" });
      }
      account.passwordHash = await bcrypt.hash(password, 10);
      account.loginPassword = password;
    }

    if (req.body?.username != null) {
      const nextUsername = normalizeLoginUsername(req.body.username);
      if (nextUsername && nextUsername !== account.username) {
        const existing = await EventManager.findOne({ username: nextUsername })
          .select("_id")
          .exec();
        if (existing) {
          return res.status(409).json({ message: "שם משתמש כבר קיים" });
        }
        const envUsername = String(process.env.EVENT_MANAGER_USERNAME || "").trim();
        if (envUsername && nextUsername === envUsername) {
          return res.status(409).json({
            message: "שם המשתמש תפוס ע״י חשבון ה־env (EVENT_MANAGER_USERNAME)"
          });
        }
        account.username = nextUsername;
      }
    }

    await account.save();
    return res.json({
      eventManager: serializeEventManagerAccount(account, { includePassword: true })
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "שם משתמש כבר קיים" });
    }
    return res.status(500).json({
      message: "Failed to update event manager",
      error: error.message
    });
  }
});

router.get("/venues", async (req, res) => {
  try {
    const venues = await searchVenues(req.query?.q, { limit: req.query?.limit });
    return res.json({ venues });
  } catch (error) {
    return res.status(500).json({ message: "חיפוש אולמות נכשל", error: error.message });
  }
});

router.get("/reports/whatsapp-failures", async (req, res) => {
  try {
    const userId = String(req.query?.userId || "").trim();
    const force = String(req.query.sync || "") === "force";
    const shouldSync = req.query.sync !== "0";

    let sync = { imported: 0, scanned: 0, skipped: true };
    let syncError = "";
    if (shouldSync && userId) {
      try {
        sync = await syncWhatsAppFailuresFromTwilio({ userId, force });
      } catch (error) {
        syncError = error.message || "סנכרון היסטוריית Twilio נכשל";
      }
    }

    const filter = { status: { $in: ["failed", "undelivered"] } };
    if (userId) filter.userId = userId;

    const logs = await WhatsAppDeliveryLog.find(filter)
      .sort({ failedAt: -1, createdAt: -1 })
      .limit(2500)
      .lean();

    const userIds = [...new Set(logs.map((log) => String(log.userId || "")).filter(Boolean))];
    const users = await User.find({ _id: { $in: userIds } })
      .select("username event.groomName event.brideName event.eventNames event.eventDate event.batMitzvahName event.conferenceBrandName event.organizerName event.parentName1")
      .lean();
    const userById = new Map(users.map((u) => [String(u._id), u]));

    return res.json({
      sync: {
        imported: sync.imported || 0,
        scanned: sync.scanned || 0,
        matched: sync.matched || 0,
        skipped: Boolean(sync.skipped),
        reason: sync.reason || "",
        error: syncError
      },
      logs: logs.map((log) => {
        const user = userById.get(String(log.userId || ""));
        return {
          id: String(log._id),
          userId: log.userId ? String(log.userId) : "",
          guestId: log.guestId ? String(log.guestId) : "",
          guestName: log.guestName || "",
          guestPhone: log.guestPhone || "",
          status: log.status,
          errorCode: log.errorCode || "",
          errorMessage: log.errorMessage || "",
          errorMessageHe: log.errorMessageHe || "",
          actualCost: Number(log.actualCost ?? log.costUsd ?? log.cost) || 0,
          costUsd: Number(log.costUsd ?? log.actualCost ?? log.cost) || 0,
          sentAt: log.sentAt || null,
          failedAt: log.failedAt || null,
          createdAt: log.createdAt || null,
          clientLabel: user ? clientDisplayName(user) : "לקוח לא ידוע",
          clientEventDate: user?.event?.eventDate || ""
        };
      })
    });
  } catch (error) {
    return res.status(500).json({ message: "טעינת דוח כשלים נכשלה", error: error.message });
  }
});

router.get("/reports/profit", async (req, res) => {
  try {
    const users = await User.find({}, "username event deal payment createdByAgentId createdAt").lean();
    const messageAgg = await WhatsAppDeliveryLog.aggregate([
      {
        $addFields: {
          effectiveBilled: {
            $cond: [
              { $eq: [{ $type: "$isBilled" }, "missing"] },
              { $in: ["$status", BILLABLE_MESSAGE_STATUSES] },
              "$isBilled"
            ]
          },
          effectiveCost: {
            $ifNull: ["$actualCost", { $ifNull: ["$costUsd", { $ifNull: ["$cost", 0] }] }]
          }
        }
      },
      { $match: { effectiveBilled: true } },
      {
        $group: {
          _id: "$userId",
          messageSupplierCost: { $sum: "$effectiveCost" }
        }
      }
    ]);
    const costByUser = new Map(
      messageAgg.map((row) => [String(row._id), Number(row.messageSupplierCost) || 0])
    );
    const dolarRate = await getDolarRate();

    const bySourceMap = {};
    const byMonthMap = {};
    let revenueTotal = 0;
    let twilioUsdTotal = 0;

    for (const user of users) {
      const deal = user.deal || {};
      const payment = user.payment || {};
      const revenue = resolveClientRevenue(deal, payment);
      const twilioUsd = costByUser.get(String(user._id)) || 0;
      const twilioIls = usdToIls(twilioUsd, dolarRate) || 0;
      const source = String(deal.marketingSource || "").trim() || "לא צוין";

      revenueTotal += revenue;
      twilioUsdTotal += twilioUsd;

      if (!bySourceMap[source]) {
        bySourceMap[source] = {
          source,
          clientCount: 0,
          revenue: 0,
          twilioCostUsd: 0,
          twilioCostIls: 0,
          profit: 0
        };
      }
      const bucket = bySourceMap[source];
      bucket.clientCount += 1;
      bucket.revenue += revenue;
      bucket.twilioCostUsd += twilioUsd;
      bucket.twilioCostIls += twilioIls;
      bucket.profit += revenue - twilioIls;

      const entries = listPaymentEntries(deal).filter((entry) => entry.isPaid && entry.amount > 0);
      if (entries.length) {
        for (const entry of entries) {
          const key = monthKeyFromDate(entry.paidAt || entry.createdAt);
          if (!key) continue;
          if (!byMonthMap[key]) {
            byMonthMap[key] = { monthKey: key, label: monthLabelHe(key), revenue: 0, paymentCount: 0 };
          }
          byMonthMap[key].revenue += Number(entry.amount) || 0;
          byMonthMap[key].paymentCount += 1;
        }
      } else if (revenue > 0) {
        const key = monthKeyFromDate(user.createdAt || user.event?.eventDate);
        if (key) {
          if (!byMonthMap[key]) {
            byMonthMap[key] = { monthKey: key, label: monthLabelHe(key), revenue: 0, paymentCount: 0 };
          }
          byMonthMap[key].revenue += revenue;
          byMonthMap[key].paymentCount += 1;
        }
      }
    }

    const twilioIlsTotal = usdToIls(twilioUsdTotal, dolarRate) || 0;
    const byMarketingSource = Object.values(bySourceMap).map((row) => ({
      ...row,
      revenue: Math.round(row.revenue),
      twilioCostUsd: Math.round(row.twilioCostUsd * 10000) / 10000,
      twilioCostIls: Math.round(row.twilioCostIls),
      profit: Math.round(row.profit)
    }));
    const byMonth = Object.values(byMonthMap)
      .map((row) => ({
        ...row,
        revenue: Math.round(row.revenue)
      }))
      .sort((a, b) => String(a.monthKey).localeCompare(String(b.monthKey)));

    return res.json({
      summary: {
        revenueIls: Math.round(revenueTotal),
        twilioCostUsd: Math.round(twilioUsdTotal * 10000) / 10000,
        twilioCostIls: Math.round(twilioIlsTotal),
        profitIls: Math.round(revenueTotal - twilioIlsTotal),
        clientCount: users.length,
        dolarRate
      },
      byMarketingSource,
      byMonth,
      agents: listAgentAccounts().map((agent) => ({
        id: agent.id,
        username: agent.username,
        displayName: agent.displayName,
        isMainAgent: agent.isMainAgent === true
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "טעינת דוח רווח נכשלה", error: error.message });
  }
});

export default router;
