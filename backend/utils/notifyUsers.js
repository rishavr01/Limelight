const Notification = require("../models/Notification");

module.exports = async function notifyUsers(userIds, notification) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean).map(String))];
  if (!uniqueIds.length) return;
  const { io, ...payload } = notification;
  try {
    const records = await Notification.insertMany(uniqueIds.map((user) => ({ user, ...payload })));
    if (io) for (const record of records) io.to(`user:${record.user}`).emit("notification:new", record.toObject());
  } catch (error) {
    console.error("Notification delivery error:", error.message);
  }
};
