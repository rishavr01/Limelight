const Project = require("../models/Project"),
  Outlet = require("../models/Outlet"),
  Client = require("../models/Client"),
  Location = require("../models/Location"),
  User = require("../models/User"),
  Work = require("../models/WorkOrder");
function check(ok, message = "Client, project, location and outlet must match") {
  if (!ok) throw Object.assign(Error(message), { status: 400 });
}
async function validate(resource, input, old, user) {
  if (!["outlets", "work-orders", "projects", "invoices"].includes(resource)) return;
  const record = { ...old?.toObject(), ...input };
  const { client, project, location, assignedEmployee, workOrder, outlet } = record;
  const id = (v) => check(/^[a-f\d]{24}$/i.test(String(v)) && !Array.isArray(v));
  for (const v of [client, project, location, assignedEmployee, workOrder, outlet]) if (v != null) id(v);
  check(await Client.exists({ _id: client }), "Select a client");
  if (resource === "projects") {
    const ids = record.locations || [];
    check(Array.isArray(ids));
    ids.forEach(id);
    check((await Location.countDocuments({ _id: { $in: ids } })) === ids.length);
    if (old) {
      check(String(client) === String(old.client), "Project client cannot change");
      check(
        !(await Outlet.exists({ project: old._id, location: { $ne: null, $nin: ids } })) &&
          !(await Work.exists({ project: old._id, location: { $ne: null, $nin: ids } })),
        "Location is still in use",
      );
    }
    return;
  }
  if (location) check(await Location.exists({ _id: location }));
  if (project) {
    const p = await Project.findOne({ _id: project, client });
    check(p && (!location || p.locations.some((l) => String(l) === String(location))));
    if (resource === "work-orders") input.projectName = p.name;
  }
  if (resource === "outlets") {
    if (assignedEmployee)
      check(
        await User.exists({
          _id: assignedEmployee,
          role: "employee",
          ...(user.role === "office_admin" ? { assignedAdmin: user._id } : {}),
        }),
        "Invalid employee",
      );
    if (old)
      check(
        !(await Work.exists({
          outlet: old._id,
          $or: [
            { client: { $ne: client } },
            { project: { $ne: project || null } },
            { location: { $ne: location || null } },
          ],
        })),
        "Detach conflicting work orders first",
      );
  }
  if (workOrder) {
    const w = await Work.findOne({
      _id: workOrder,
      client,
      ...(user.role === "office_admin" ? { createdBy: user._id } : {}),
    });
    check(w);
    if (resource === "outlets")
      check(
        (!w.outlet || w.outlet.equals(old?._id)) &&
          (!w.project || w.project.equals(project)) &&
          (!w.location || w.location.equals(location)),
      );
    if (resource === "invoices" && outlet)
      check(w.outlet?.equals(outlet) || (await Outlet.exists({ _id: outlet, workOrder })));
  }
  if (resource === "work-orders") {
    if (outlet)
      check(
        await Outlet.exists({ _id: outlet, client, project: project || null, location: location || null }),
      );
    if (old)
      check(
        !(await Outlet.exists({
          workOrder: old._id,
          $or: [
            { client: { $ne: client } },
            ...(project ? [{ project: { $ne: project } }] : []),
            ...(location ? [{ location: { $ne: location } }] : []),
            ...(outlet ? [{ _id: { $ne: outlet } }] : []),
          ],
        })),
      );
  }
  if (resource === "invoices" && outlet) {
    const site = await Outlet.findOne({ _id: outlet, client });
    check(site && site.measurements.length, "Select a measured outlet");
    const { area } = await import("./area.mjs");
    input.snapshot = {
      name: site.name,
      code: site.outletId,
      rows: site.measurements.toObject(),
      area: area(site.measurements),
    };
    input.quantity = Number(input.snapshot.area);
  }
}
module.exports = { validate, check };
