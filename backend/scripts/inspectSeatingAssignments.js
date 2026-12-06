/**
 * Inspect / export guest seating assignments from MongoDB.
 *
 * Usage (from backend/):
 *   node -r dotenv/config scripts/inspectSeatingAssignments.js <userIdOrClientPhoneOrName>
 *
 * Examples:
 *   node -r dotenv/config scripts/inspectSeatingAssignments.js 65f0...
 *   node -r dotenv/config scripts/inspectSeatingAssignments.js 0501234567
 *   node -r dotenv/config scripts/inspectSeatingAssignments.js "דנה"
 *
 * Output CSV: seating-assignments-<userId>.csv in the current directory.
 */

import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import Guest from "../src/models/Guest.js";
import SeatingLayout from "../src/models/SeatingLayout.js";

function labelFromSeatingTableId(tableId) {
  const value = String(tableId || "").trim();
  if (!value) return "";
  const tagged = value.match(/(?:^|[_\-])(\d+)$/);
  if (tagged) return tagged[1];
  const any = value.match(/(\d+)/);
  return any ? any[1] : "";
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

async function resolveUser(query) {
  const raw = String(query || "").trim();
  if (!raw) return null;
  if (mongoose.Types.ObjectId.isValid(raw) && String(new mongoose.Types.ObjectId(raw)) === raw) {
    const byId = await User.findById(raw);
    if (byId) return byId;
  }
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 8) {
    const byPhone = await User.findOne({
      $or: [{ phone: raw }, { phone: digits }, { phone: { $regex: digits.slice(-9) } }]
    });
    if (byPhone) return byPhone;
  }
  return User.findOne({
    $or: [
      { fullName: { $regex: raw, $options: "i" } },
      { "event.brideName": { $regex: raw, $options: "i" } },
      { "event.groomName": { $regex: raw, $options: "i" } },
      { "event.venueName": { $regex: raw, $options: "i" } }
    ]
  });
}

async function main() {
  const query = process.argv[2];
  if (!query) {
    console.error("Usage: node -r dotenv/config scripts/inspectSeatingAssignments.js <userId|phone|name>");
    process.exit(1);
  }

  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI || "";
  if (!mongoUri) {
    console.error("Missing MONGODB_URI / MONGO_URI in environment (.env)");
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  const user = await resolveUser(query);
  if (!user) {
    console.error("Client not found for:", query);
    process.exit(1);
  }

  const userId = user._id;
  const layout = await SeatingLayout.findOne({ userId });
  const guests = await Guest.find({ userId }).sort({ fullName: 1 });
  const tables = layout?.tables || [];
  const tableById = new Map(tables.map((t) => [String(t.tableId || ""), t]));

  const seated = guests.filter((g) => String(g.seatingTableId || "").trim());
  const empty = guests.length - seated.length;
  const orphans = seated.filter((g) => !tableById.has(String(g.seatingTableId || "").trim()));

  console.log("=== Client ===");
  console.log("userId:", String(userId));
  console.log("name:", user.fullName || "");
  console.log("venue:", user.event?.venueName || "");
  console.log("hallPresetId:", layout?.hallPresetId || "(none)");
  console.log("backgroundImageUrl:", layout?.backgroundImageUrl ? "yes" : "no");
  console.log("tables in layout:", tables.length);
  console.log("guests total:", guests.length);
  console.log("guests WITH seatingTableId:", seated.length);
  console.log("guests WITHOUT seatingTableId:", empty);
  console.log("orphaned seatingTableId (not in current layout):", orphans.length);
  console.log("");

  if (!seated.length) {
    console.log("RESULT: No seatingTableId values in Mongo for this client.");
    console.log("If they were cleared, recovery needs Atlas Point-in-Time / backup restore.");
  } else {
    console.log("=== Assignments still in DB ===");
    for (const guest of seated) {
      const tableId = String(guest.seatingTableId || "").trim();
      const table = tableById.get(tableId);
      const label = table?.label || labelFromSeatingTableId(tableId) || "?";
      console.log(
        `- ${guest.fullName || "(no name)"} | ${guest.phone || ""} | tableLabel=${label} | seatingTableId=${tableId}${
          table ? "" : " | ORPHAN"
        }`
      );
    }
  }

  const outPath = path.resolve(`seating-assignments-${String(userId)}.csv`);
  const lines = [
    ["fullName", "phone", "status", "attendeesCount", "tableLabel", "seatingTableId", "orphan"].join(",")
  ];
  for (const guest of guests) {
    const tableId = String(guest.seatingTableId || "").trim();
    const table = tableById.get(tableId);
    const label = tableId ? table?.label || labelFromSeatingTableId(tableId) || "?" : "";
    lines.push(
      [
        csvEscape(guest.fullName || ""),
        csvEscape(guest.phone || ""),
        csvEscape(guest.status || ""),
        csvEscape(guest.attendeesCount ?? ""),
        csvEscape(label),
        csvEscape(tableId),
        csvEscape(tableId && !table ? "yes" : "")
      ].join(",")
    );
  }
  fs.writeFileSync(outPath, "\uFEFF" + lines.join("\n"), "utf8");
  console.log("\nCSV written:", outPath);

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  try {
    await mongoose.disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
