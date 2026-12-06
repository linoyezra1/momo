import express from "express";
import User from "../models/User.js";
import Guest from "../models/Guest.js";
import SeatingLayout from "../models/SeatingLayout.js";
import {
  buildSeatingAnalytics,
  buildSeatingWarnings,
  isGuestEligibleForSeating
} from "../utils/seatingAssign.js";
import { isTwilioConfigured } from "../utils/twilioWhatsApp.js";
import {
  findValidActivationCode,
  mapTwilioErrorMessage,
  releaseActivationCredits,
  reserveActivationCredits
} from "../services/bulkWhatsAppService.js";
import {
  canSendTableWhatsApp,
  sendTableNumberWhatsApp
} from "../services/tableNumberWhatsApp.js";
import { coverUpload } from "../middleware/coverUpload.js";
import { isCoverStorageConfigured, uploadCoverBuffer } from "../services/coverStorage.js";

const router = express.Router();

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function defaultLayout() {
  return {
    tables: [
      {
        tableId: makeId("tbl"),
        label: "1",
        name: "",
        shape: "round",
        capacity: 10,
        x: 80,
        y: 80,
        width: 96,
        height: 96
      },
      {
        tableId: makeId("tbl"),
        label: "2",
        name: "",
        shape: "round",
        capacity: 10,
        x: 220,
        y: 80,
        width: 96,
        height: 96
      }
    ],
    venueElements: []
  };
}

function formatDeclineDate(value) {
  if (!value) return "";
  try {
    return new Date(value).toLocaleDateString("he-IL");
  } catch {
    return "";
  }
}

export function guestForSeating(guest) {
  const isSeated = Boolean(guest.seatingTableId);
  const isDeclinedWhileSeated = isSeated && guest.status === "לא מגיע";
  const declinedAt = guest.declinedWhileSeatedAt || (isDeclinedWhileSeated ? guest.updatedAt : null);
  return {
    _id: guest._id,
    fullName: guest.fullName,
    phone: guest.phone,
    attendeesCount: guest.attendeesCount,
    actualArrivedCount:
      guest.actualArrivedCount == null ? null : Number(guest.actualArrivedCount),
    status: guest.status,
    source: guest.source,
    guestSide: guest.guestSide || "",
    guestGroup: guest.guestGroup || "",
    seatingTableId: guest.seatingTableId || "",
    isSeated,
    isEligible: isGuestEligibleForSeating(guest),
    isDeclinedWhileSeated,
    declinedWhileSeatedAt: declinedAt || null,
    declinedWhileSeatedLabel: isDeclinedWhileSeated
      ? `מוזמן זה אושב אך עודכן שלא יגיע בתאריך ${formatDeclineDate(declinedAt) || "לא ידוע"}`
      : "",
    hostessArrivedAt: guest.hostessArrivedAt || null,
    arrivalMarkedBy: guest.arrivalMarkedBy || "",
    updatedAt: guest.updatedAt
  };
}

function serializeTableDispatch(dispatch = {}) {
  return {
    scheduledAt: dispatch.scheduledAt || null,
    status: dispatch.status || "idle",
    lastSentAt: dispatch.lastSentAt || null,
    lastError: dispatch.lastError || "",
    sentCount: Number(dispatch.sentCount || 0)
  };
}

function featureFlagsForUser(user) {
  const enabled = canSendTableWhatsApp(user);
  return {
    canSendTableWhatsApp: enabled,
    eventDayTableNumber: enabled
  };
}

async function dispatchTableMessages({ user, paymentCode }) {
  const layout = await SeatingLayout.findOne({ userId: user._id });
  const tableById = new Map((layout?.tables || []).map((table) => [table.tableId, table]));
  const guests = await Guest.find({
    userId: user._id,
    seatingTableId: { $ne: "" },
    status: { $in: ["מגיע", "אולי", "הגיע לאירוע"] }
  });

  if (!guests.length) {
    return { ok: false, status: 400, message: "אין אורחים משובצים לשולחן עם סטטוס מגיע/אולי" };
  }

  const { codeRecord, error: codeError } = await findValidActivationCode(paymentCode);
  if (codeError === "missing_code") {
    return { ok: false, status: 400, message: "יש להזין קוד קופון לרכישה זו" };
  }
  if (codeError === "invalid_code" || codeError === "expired_code") {
    return { ok: false, status: 400, message: "קוד הקופון אינו תקין או שפג תוקפו" };
  }

  const reserved = await reserveActivationCredits(codeRecord, guests.length);
  if (!reserved.ok) {
    return { ok: false, status: 400, message: reserved.message };
  }

  let sent = 0;
  let lastError = null;

  for (const guest of guests) {
    const table = tableById.get(guest.seatingTableId);
    const result = await sendTableNumberWhatsApp({
      user,
      guest,
      table,
      tableLabel: table?.label || guest.seatingTableId
    });
    if (result.ok) {
      sent += 1;
    } else {
      lastError = result;
    }
  }

  const failed = guests.length - sent;
  if (failed > 0) {
    await releaseActivationCredits(reserved.codeRecord._id, failed);
  }

  if (!reserved.codeRecord.redeemedByUserId) {
    try {
      reserved.codeRecord.redeemedByUserId = user._id;
      await reserved.codeRecord.save();
    } catch {
      /* non-fatal */
    }
  }

  if (sent === 0) {
    return {
      ok: false,
      status: 400,
      message: lastError?.message || mapTwilioErrorMessage(lastError?.error) || "לא נשלחה אף הודעה"
    };
  }

  return {
    ok: true,
    sentCount: sent,
    message: `נשלחו ${sent} הודעות עם מספר שולחן`
  };
}

async function processDueTableDispatch(user) {
  const job = user.tableDispatch || {};
  if (job.status !== "scheduled" || !job.scheduledAt) return null;
  if (new Date(job.scheduledAt).getTime() > Date.now()) return null;
  if (!canSendTableWhatsApp(user)) {
    user.tableDispatch = {
      ...job,
      status: "failed",
      lastError: "הפיצ׳ר אינו פעיל לאירוע זה"
    };
    await user.save();
    return { processed: true, ok: false, message: user.tableDispatch.lastError };
  }

  const result = await dispatchTableMessages({ user, paymentCode: job.paymentCode });
  user.tableDispatch = {
    scheduledAt: job.scheduledAt,
    paymentCode: "",
    status: result.ok ? "sent" : "failed",
    lastSentAt: result.ok ? new Date() : job.lastSentAt || null,
    lastError: result.ok ? "" : result.message || "",
    sentCount: result.sentCount || 0
  };
  await user.save();
  return { processed: true, ...result };
}

/** Sweep due scheduled table WhatsApp jobs (used by GET seating + background worker). */
export async function processAllDueTableDispatches() {
  const dueUsers = await User.find({
    "tableDispatch.status": "scheduled",
    "tableDispatch.scheduledAt": { $lte: new Date() }
  });

  const results = [];
  for (const user of dueUsers) {
    try {
      const result = await processDueTableDispatch(user);
      if (result) {
        results.push({ userId: String(user._id), ...result });
        console.log(
          `[tableDispatch] user=${user._id} processed ok=${Boolean(result.ok)} sent=${result.sentCount || 0}`
        );
      }
    } catch (error) {
      console.error(`[tableDispatch] user=${user._id} failed:`, error?.message || error);
    }
  }
  return results;
}

export function startTableDispatchScheduler(intervalMs = 30000) {
  const tick = () => {
    processAllDueTableDispatches().catch((error) => {
      console.error("[tableDispatch] sweep failed:", error?.message || error);
    });
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
  console.log(`[tableDispatch] scheduler started (every ${intervalMs}ms)`);
  return timer;
}

router.get("/:userId/seating", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "Client not found" });

    await processDueTableDispatch(user);

    let layout = await SeatingLayout.findOne({ userId });
    if (!layout) {
      const seed = defaultLayout();
      layout = await SeatingLayout.create({ userId, ...seed });
    }

    const guests = await Guest.find({ userId }).sort({ fullName: 1 });
    const seatingGuests = guests.map(guestForSeating);
    const analytics = buildSeatingAnalytics(guests, layout.tables);
    const warnings = buildSeatingWarnings(guests, layout.tables);

    return res.json({
      layout: {
        tables: layout.tables,
        venueElements: layout.venueElements || [],
        backgroundImageUrl: layout.backgroundImageUrl || "",
        canvasWidth: layout.canvasWidth || 0,
        canvasHeight: layout.canvasHeight || 0,
        hallPresetId: layout.hallPresetId || ""
      },
      tables: layout.tables,
      venueElements: layout.venueElements || [],
      backgroundImageUrl: layout.backgroundImageUrl || "",
      canvasWidth: layout.canvasWidth || 0,
      canvasHeight: layout.canvasHeight || 0,
      hallPresetId: layout.hallPresetId || "",
      guests: seatingGuests,
      eligibleGuests: seatingGuests.filter((guest) => guest.isEligible),
      analytics,
      warnings,
      event: user.event,
      features: featureFlagsForUser(user),
      tableDispatch: serializeTableDispatch(user.tableDispatch),
      hostessPath: `/hostess/${userId}`
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to load seating" });
  }
});

router.put("/:userId/seating/layout", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select("_id");
    if (!user) return res.status(404).json({ message: "Client not found" });

    const tables = Array.isArray(req.body?.tables) ? req.body.tables : [];
    const venueElements = Array.isArray(req.body?.venueElements) ? req.body.venueElements : [];
    const backgroundImageUrl =
      req.body?.backgroundImageUrl == null
        ? undefined
        : String(req.body.backgroundImageUrl || "").trim();
    const canvasWidth =
      req.body?.canvasWidth == null ? undefined : Math.max(0, Number(req.body.canvasWidth) || 0);
    const canvasHeight =
      req.body?.canvasHeight == null ? undefined : Math.max(0, Number(req.body.canvasHeight) || 0);
    const hallPresetId =
      req.body?.hallPresetId == null ? undefined : String(req.body.hallPresetId || "").trim();

    const update = { tables, venueElements };
    if (backgroundImageUrl !== undefined) update.backgroundImageUrl = backgroundImageUrl;
    if (canvasWidth !== undefined) update.canvasWidth = canvasWidth;
    if (canvasHeight !== undefined) update.canvasHeight = canvasHeight;
    if (hallPresetId !== undefined) update.hallPresetId = hallPresetId;

    const layout = await SeatingLayout.findOneAndUpdate({ userId }, update, {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true
    });

    const guests = await Guest.find({ userId });
    return res.json({
      message: "פריסת האולם נשמרה",
      layout: {
        tables: layout.tables,
        venueElements: layout.venueElements,
        backgroundImageUrl: layout.backgroundImageUrl || "",
        canvasWidth: layout.canvasWidth || 0,
        canvasHeight: layout.canvasHeight || 0,
        hallPresetId: layout.hallPresetId || ""
      },
      tables: layout.tables,
      venueElements: layout.venueElements || [],
      backgroundImageUrl: layout.backgroundImageUrl || "",
      canvasWidth: layout.canvasWidth || 0,
      canvasHeight: layout.canvasHeight || 0,
      hallPresetId: layout.hallPresetId || "",
      warnings: buildSeatingWarnings(guests, layout.tables),
      analytics: buildSeatingAnalytics(guests, layout.tables)
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to save layout" });
  }
});

/** Admin/impersonation: upload an updated hall sketch image; keep tables & seating assignments. */
router.post(
  "/:userId/seating/hall-sketch",
  coverUpload.single("sketch"),
  async (req, res) => {
    try {
      if (!isCoverStorageConfigured()) {
        return res.status(503).json({
          message:
            "אחסון תמונות לא מוגדר. יש להגדיר CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY ו-CLOUDINARY_API_SECRET"
        });
      }
      const { userId } = req.params;
      const user = await User.findById(userId).select("_id");
      if (!user) return res.status(404).json({ message: "Client not found" });
      if (!req.file?.buffer) {
        return res.status(400).json({ message: "יש לבחור קובץ תמונה לסקיצה" });
      }

      const uploaded = await uploadCoverBuffer(req.file.buffer, {
        mimeType: req.file.mimetype,
        folder: "momo/hall-sketches",
        publicId: `hall_${userId}`,
        maxWidth: 2400
      });

      let layout = await SeatingLayout.findOne({ userId });
      if (!layout) {
        layout = await SeatingLayout.create({ userId, ...defaultLayout() });
      }

      const prevWidth = Math.max(1, Number(layout.canvasWidth) || Number(uploaded.width) || 1);
      const prevHeight = Math.max(1, Number(layout.canvasHeight) || Number(uploaded.height) || 1);
      const nextWidth = Math.max(1, Number(uploaded.width) || prevWidth);
      const nextHeight = Math.max(1, Number(uploaded.height) || prevHeight);
      const scaleX = nextWidth / prevWidth;
      const scaleY = nextHeight / prevHeight;
      const shouldScale =
        Number(layout.canvasWidth) > 0 &&
        Number(layout.canvasHeight) > 0 &&
        (Math.abs(scaleX - 1) > 0.01 || Math.abs(scaleY - 1) > 0.01);

      const nextTables = shouldScale
        ? (layout.tables || []).map((table) => ({
            ...(typeof table?.toObject === "function" ? table.toObject() : table),
            x: Math.round(Number(table.x || 0) * scaleX),
            y: Math.round(Number(table.y || 0) * scaleY),
            width: Math.max(40, Math.round(Number(table.width || 96) * scaleX)),
            height: Math.max(40, Math.round(Number(table.height || 96) * scaleY))
          }))
        : layout.tables || [];

      layout.backgroundImageUrl = uploaded.url;
      layout.canvasWidth = nextWidth;
      layout.canvasHeight = nextHeight;
      layout.tables = nextTables;
      if (!layout.hallPresetId) {
        layout.hallPresetId = "custom";
      }
      await layout.save();

      const guests = await Guest.find({ userId });
      return res.json({
        message: "סקיצת האולם עודכנה",
        layout: {
          tables: layout.tables,
          venueElements: layout.venueElements || [],
          backgroundImageUrl: layout.backgroundImageUrl || "",
          canvasWidth: layout.canvasWidth || 0,
          canvasHeight: layout.canvasHeight || 0,
          hallPresetId: layout.hallPresetId || ""
        },
        tables: layout.tables,
        venueElements: layout.venueElements || [],
        backgroundImageUrl: layout.backgroundImageUrl || "",
        canvasWidth: layout.canvasWidth || 0,
        canvasHeight: layout.canvasHeight || 0,
        hallPresetId: layout.hallPresetId || "",
        warnings: buildSeatingWarnings(guests, layout.tables),
        analytics: buildSeatingAnalytics(guests, layout.tables),
        sketch: {
          url: uploaded.url,
          width: uploaded.width,
          height: uploaded.height
        }
      });
    } catch (error) {
      return res.status(error.status || 400).json({
        message: error.message || "העלאת סקיצת האולם נכשלה"
      });
    }
  }
);

function labelFromSeatingTableId(tableId) {
  const value = String(tableId || "").trim();
  if (!value) return "";
  const tagged = value.match(/(?:^|[_\-])(\d+)$/);
  if (tagged) return tagged[1];
  const any = value.match(/(\d+)/);
  return any ? any[1] : "";
}

/**
 * Repair orphaned seating assignments after a hall sketch swap.
 * Keeps seatingTableId values that already match; remaps others by table number/label.
 */
router.post("/:userId/seating/repair-assignments", async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select("_id");
    if (!user) return res.status(404).json({ message: "Client not found" });

    const layout = await SeatingLayout.findOne({ userId });
    const tables = layout?.tables || [];
    const tableIds = new Set(tables.map((table) => String(table.tableId || "")));
    const byLabel = new Map(
      tables
        .map((table) => [String(table.label || "").trim(), table])
        .filter(([label]) => Boolean(label))
    );

    const guests = await Guest.find({ userId });
    const seated = guests.filter((guest) => String(guest.seatingTableId || "").trim());
    const orphans = seated.filter((guest) => !tableIds.has(String(guest.seatingTableId || "").trim()));

    const assignments = [];
    const unresolved = [];
    for (const guest of orphans) {
      const oldId = String(guest.seatingTableId || "").trim();
      const label = labelFromSeatingTableId(oldId);
      const nextTable = label ? byLabel.get(label) : null;
      if (nextTable?.tableId) {
        assignments.push({ guestId: guest._id, tableId: nextTable.tableId, from: oldId, label });
      } else {
        unresolved.push({
          guestId: guest._id,
          fullName: guest.fullName || "",
          seatingTableId: oldId,
          label
        });
      }
    }

    for (const item of assignments) {
      await Guest.findOneAndUpdate(
        { _id: item.guestId, userId },
        {
          $set: { seatingTableId: String(item.tableId || "").trim() },
          $unset: { declinedWhileSeatedAt: 1 }
        }
      );
    }

    const refreshed = await Guest.find({ userId });
    return res.json({
      message: assignments.length
        ? `שוחזרו ${assignments.length} שיבוצים לפי מספר שולחן`
        : seated.length
          ? "לא נמצאו שיבוצים יתומים לשחזור"
          : "לא נמצאו שיבוצים שמורים במסד הנתונים",
      repaired: assignments.length,
      seatedTotal: seated.length,
      orphanedBefore: orphans.length,
      unresolved,
      guests: refreshed.map(guestForSeating),
      warnings: buildSeatingWarnings(refreshed, tables),
      analytics: buildSeatingAnalytics(refreshed, tables)
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to repair seating" });
  }
});

router.patch("/:userId/seating/assign", async (req, res) => {
  try {
    const { userId } = req.params;
    const assignments = Array.isArray(req.body?.assignments) ? req.body.assignments : [];
    const unassignGuestIds = Array.isArray(req.body?.unassignGuestIds) ? req.body.unassignGuestIds : [];

    if (!assignments.length && !unassignGuestIds.length) {
      return res.status(400).json({ message: "No seating changes provided" });
    }

    for (const guestId of unassignGuestIds) {
      await Guest.findOneAndUpdate(
        { _id: guestId, userId },
        { $set: { seatingTableId: "" }, $unset: { declinedWhileSeatedAt: 1 } }
      );
    }

    for (const item of assignments) {
      if (!item?.guestId) continue;
      await Guest.findOneAndUpdate(
        { _id: item.guestId, userId },
        {
          $set: { seatingTableId: String(item.tableId || "").trim() },
          $unset: { declinedWhileSeatedAt: 1 }
        }
      );
    }

    const guests = await Guest.find({ userId });
    const layout = await SeatingLayout.findOne({ userId });
    const tables = layout?.tables || [];

    return res.json({
      message: "שיבוץ עודכן",
      guests: guests.map(guestForSeating),
      warnings: buildSeatingWarnings(guests, tables),
      analytics: buildSeatingAnalytics(guests, tables)
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to update seating" });
  }
});

router.post("/:userId/seating/send-table-messages", async (req, res) => {
  try {
    const { userId } = req.params;
    const paymentCode = String(req.body?.paymentCode || req.body?.couponCode || "").trim();
    const scheduledAtRaw = req.body?.scheduledAt;
    const explicitSendNow = req.body?.sendNow === true;
    const wantsSchedule = !explicitSendNow && Boolean(scheduledAtRaw);

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "Client not found" });

    if (!canSendTableWhatsApp(user)) {
      return res.status(403).json({
        success: false,
        code: "feature_disabled",
        message:
          "שליחת מספר שולחן ב-WhatsApp דורשת הפעלה ע״י מנהל המערכת ורכישת קופון מתאים"
      });
    }

    if (!isTwilioConfigured()) {
      return res.status(503).json({ message: "שירות שליחת הודעות לא מוגדר בשרת" });
    }

    if (!paymentCode) {
      return res.status(400).json({ message: "יש להזין קוד קופון לרכישה זו" });
    }

    const { codeRecord, error: codeError } = await findValidActivationCode(paymentCode);
    if (codeError === "missing_code") {
      return res.status(400).json({ message: "יש להזין קוד קופון לרכישה זו" });
    }
    if (codeError === "invalid_code" || codeError === "expired_code") {
      return res.status(400).json({ message: "קוד הקופון אינו תקין או שפג תוקפו" });
    }

    // Schedule path — never fall through to immediate send.
    if (wantsSchedule) {
      const scheduledAt = new Date(scheduledAtRaw);
      if (Number.isNaN(scheduledAt.getTime())) {
        return res.status(400).json({ message: "שעת השליחה אינה תקינה" });
      }
      if (scheduledAt.getTime() <= Date.now()) {
        return res.status(400).json({
          message: "שעת השליחה חייבת להיות בעתיד"
        });
      }

      const seatedCount = await Guest.countDocuments({
        userId,
        seatingTableId: { $ne: "" },
        status: { $in: ["מגיע", "אולי", "הגיע לאירוע"] }
      });
      if (!seatedCount) {
        return res.status(400).json({
          message: "אין אורחים משובצים לשולחן עם סטטוס מגיע/אולי"
        });
      }
      if (Number(codeRecord.remaining_credits || 0) < seatedCount) {
        return res.status(400).json({
          message: `קנית מכסה בסך של ${codeRecord.total_credits} הודעות. נשארו לך ${codeRecord.remaining_credits} הודעות לניצול.`
        });
      }

      user.tableDispatch = {
        scheduledAt,
        paymentCode: String(codeRecord.code || paymentCode).trim().toUpperCase(),
        status: "scheduled",
        lastSentAt: user.tableDispatch?.lastSentAt || null,
        lastError: "",
        sentCount: 0
      };
      await user.save();
      return res.json({
        success: true,
        scheduled: true,
        message: `השליחה תוזמנה ל-${scheduledAt.toLocaleString("he-IL")}`,
        tableDispatch: serializeTableDispatch(user.tableDispatch)
      });
    }

    const result = await dispatchTableMessages({ user, paymentCode });
    if (!result.ok) {
      return res.status(result.status || 400).json({
        success: false,
        message: result.message
      });
    }

    user.tableDispatch = {
      scheduledAt: null,
      paymentCode: "",
      status: "sent",
      lastSentAt: new Date(),
      lastError: "",
      sentCount: result.sentCount || 0
    };
    await user.save();

    return res.json({
      success: true,
      message: result.message,
      sentCount: result.sentCount,
      tableDispatch: serializeTableDispatch(user.tableDispatch)
    });
  } catch (error) {
    console.error("[Twilio] send-table-messages error:", error?.message || error);
    return res.status(500).json({
      success: false,
      message: mapTwilioErrorMessage(error) || "Failed to send table messages"
    });
  }
});

export default router;
