import json
import re
import frappe
from frappe import _
from frappe.model.naming import make_autoname
from frappe.utils import flt, nowdate, add_days, getdate
from erpnext.selling.doctype.sales_order.sales_order import make_delivery_note
from erpnext.stock.doctype.pick_list.pick_list import create_delivery_note
from erpnext.selling.doctype.sales_order.sales_order import make_sales_invoice
from erpnext.stock.doctype.delivery_note.delivery_note import make_sales_invoice as dn_make_sales_invoice


@frappe.whitelist()
def generate_daily_tracking_id():
	prefix = frappe.utils.formatdate(nowdate(), "yy-MM-dd")
	return make_autoname(f"TRK-{prefix}-.###")


@frappe.whitelist()
def toggle_ready_for_delivery(sales_order):
	doc = frappe.get_doc("Sales Order", sales_order)
	if doc.docstatus != 1:
		frappe.throw(_("Sales Order {0} must be submitted first.").format(sales_order))
	current = doc.custom_fulfillment_status or "Pending"
	if current in ("Picking", "Packed", "Dispatched"):
		frappe.throw(_("Cannot toggle Ready for Delivery while order is in {0} status.").format(current))
	new_status = "Pending" if current == "Ready to Deliver" else "Ready to Deliver"
	frappe.db.set_value("Sales Order", sales_order, "custom_fulfillment_status", new_status)
	return {"sales_order": sales_order, "custom_fulfillment_status": new_status}


@frappe.whitelist()
def mark_ready_to_deliver(sales_order):
	doc = frappe.get_doc("Sales Order", sales_order)
	if doc.docstatus != 1:
		frappe.throw(_("Sales Order {0} must be submitted first.").format(sales_order))
	current = doc.custom_fulfillment_status or "Pending"
	if current in ("Picking", "Packed", "Dispatched"):
		frappe.throw(_("Order {0} is already in {1} status.").format(sales_order, current))
	frappe.db.set_value("Sales Order", sales_order, "custom_fulfillment_status", "Ready to Deliver")
	return {"sales_order": sales_order, "custom_fulfillment_status": "Ready to Deliver"}

@frappe.whitelist()
def set_fulfillment_status(sales_order, status):
	allowed = ("Pending", "Ready to Deliver", "Picking", "Packed", "Dispatched", "Delivered")
	if status not in allowed:
		frappe.throw(_("Invalid fulfillment status: {0}").format(status))
	doc = frappe.get_doc("Sales Order", sales_order)
	if doc.docstatus != 1:
		frappe.throw(_("Sales Order {0} must be submitted first.").format(sales_order))
	frappe.db.set_value("Sales Order", sales_order, "custom_fulfillment_status", status)
	return {"sales_order": sales_order, "custom_fulfillment_status": status}


@frappe.whitelist()
def mark_as_delivered(sales_order=None, delivery_note=None):
	updated_orders = []
	if sales_order:
		doc = frappe.get_doc("Sales Order", sales_order)
		if doc.docstatus != 1:
			frappe.throw(_("Sales Order {0} must be submitted first.").format(sales_order))
		frappe.db.set_value("Sales Order", sales_order, "custom_fulfillment_status", "Delivered")
		updated_orders.append(sales_order)
	if delivery_note:
		dn = frappe.get_doc("Delivery Note", delivery_note)
		for item in dn.items:
			if item.against_sales_order and item.against_sales_order not in updated_orders:
				frappe.db.set_value("Sales Order", item.against_sales_order, "custom_fulfillment_status", "Delivered")
				updated_orders.append(item.against_sales_order)
	return {"updated_orders": updated_orders, "custom_fulfillment_status": "Delivered"}
	

@frappe.whitelist()
def get_ready_orders():
	return frappe.get_all(
		"Sales Order",
		filters={
			"docstatus": 1,
			"custom_fulfillment_status": "Ready to Deliver",
			"status": ["not in", ["Completed", "Closed", "Cancelled"]],
		},
		fields=["name", "customer", "customer_name", "transaction_date", "delivery_date", "grand_total", "total_qty"],
		order_by="transaction_date asc, creation asc",
	)


@frappe.whitelist()
def create_wave_pick_list(sales_orders_json):
	sales_orders = json.loads(sales_orders_json) if isinstance(sales_orders_json, str) else sales_orders_json
	if not sales_orders:
		frappe.throw(_("Select at least one Sales Order."))

	from erpnext.selling.doctype.sales_order.sales_order import create_pick_list

	master_pl = frappe.new_doc("Pick List")
	master_pl.purpose = "Delivery"
	master_pl.company = frappe.defaults.get_user_default("Company") or frappe.db.get_single_value("Global Defaults", "default_company")

	warehouse_zones = {}
	for so_name in sales_orders:
		so_doc = frappe.get_doc("Sales Order", so_name)
		if so_doc.docstatus != 1:
			frappe.throw(_("Sales Order {0} must be submitted.").format(so_name))
		if (so_doc.custom_fulfillment_status or "Pending") != "Ready to Deliver":
			frappe.throw(_("Sales Order {0} must have Ready for Delivery turned ON before picking.").format(so_name))

		pl = create_pick_list(so_name)
		if not master_pl.company and pl.company:
			master_pl.company = pl.company
		for loc in pl.locations:
			wh = loc.warehouse
			if wh and wh not in warehouse_zones:
				warehouse_zones[wh] = frappe.db.get_value("Warehouse", wh, "custom_zone") or "ZZZ"
			loc.custom_zone = warehouse_zones.get(wh, "ZZZ")
			master_pl.append("locations", loc.as_dict())

	if not master_pl.locations:
		frappe.throw(_("No pickable items found for the selected Sales Orders."))

	master_pl.locations.sort(key=lambda x: (x.custom_zone or "ZZZ", x.warehouse or "", x.item_code or ""))
	for idx, loc in enumerate(master_pl.locations, start=1):
		loc.idx = idx

	master_pl.insert(ignore_permissions=True)

	for so_name in sales_orders:
		frappe.db.set_value("Sales Order", so_name, "custom_fulfillment_status", "Picking")

	return master_pl.name


@frappe.whitelist()
def get_pick_lists_by_status(status="active", search=""):
	docstatus = 0 if status == "active" else 1
	filters = {"docstatus": docstatus}
	or_filters = None
	if search:
		search = search.strip()
		matching_pl_names = frappe.db.sql_list(
			"""
			SELECT DISTINCT pli.parent
			FROM `tabPick List Item` pli
			LEFT JOIN `tabSales Order` so ON so.name = pli.sales_order
			WHERE pli.parent LIKE %(q)s
			   OR pli.sales_order LIKE %(q)s
			   OR so.customer_name LIKE %(q)s
			""",
			{"q": f"%{search}%"},
		)
		if matching_pl_names:
			filters["name"] = ["in", matching_pl_names]
		else:
			filters["name"] = ["like", f"%{search}%"]

	pls = frappe.get_all(
		"Pick List",
		filters=filters,
		fields=["name", "creation", "modified", "owner", "docstatus", "company"],
		order_by="creation desc",
		limit_page_length=50,
	)

	result = []
	for pl in pls:
		items = frappe.get_all(
			"Pick List Item",
			filters={"parent": pl.name},
			fields=["item_code", "item_name", "qty", "picked_qty", "warehouse", "sales_order", "custom_zone"],
			order_by="idx asc",
		)
		orders_map = {}
		for it in items:
			so = it.sales_order or "DIRECT"
			if so not in orders_map:
				orders_map[so] = {
					"sales_order": so,
					"customer_name": frappe.db.get_value("Sales Order", so, "customer_name") if so != "DIRECT" else "Direct Pick",
					"items": [],
					"packed": False,
					"delivery_note": None,
				}
			it["zone"] = it.get("custom_zone") or "ZZZ"
			orders_map[so]["items"].append(it)

		for so, odata in orders_map.items():
			if so != "DIRECT":
				dn_list = frappe.get_all(
					"Delivery Note Item",
					filters={"against_sales_order": so, "docstatus": 1},
					pluck="parent",
				)
				if dn_list:
					dn_name = frappe.db.get_value(
						"Delivery Note",
						{"name": ["in", dn_list], "custom_pick_list": pl.name, "docstatus": 1},
						"name",
					)
					if dn_name:
						odata["packed"] = True
						odata["delivery_note"] = dn_name

		result.append({
			"name": pl.name,
			"creation": str(pl.creation),
			"docstatus": pl.docstatus,
			"orders": list(orders_map.values()),
			"total_items": sum(flt(i.qty) for i in items),
			"orders_count": len(orders_map),
			"total_qty": sum(flt(i.qty) for i in items),
			"packed_count": sum(1 for o in orders_map.values() if o["packed"]),
			"created_by": pl.owner,
			"completed_on": str(pl.modified) if pl.docstatus == 1 else "",
		})

	return result


@frappe.whitelist()
def resolve_barcode(barcode):
	barcode = (barcode or "").strip()
	if not barcode:
		frappe.throw(_("Empty barcode."))

	if frappe.db.exists("Pick List", barcode):
		return {"type": "Pick List", "name": barcode}

	item_code = frappe.db.get_value("Item Barcode", {"barcode": barcode}, "parent")
	if item_code:
		return {"type": "Item", "item": {"name": item_code, "item_code": item_code}}

	if frappe.db.exists("Item", barcode):
		return {"type": "Item", "item": {"name": barcode, "item_code": barcode}}

	batch_item = frappe.db.get_value("Batch", barcode, "item")
	if batch_item:
		return {"type": "Item", "item": {"name": batch_item, "item_code": batch_item}, "batch_no": barcode}

	serial_item = frappe.db.get_value("Serial No", barcode, "item_code")
	if serial_item:
		return {"type": "Item", "item": {"name": serial_item, "item_code": serial_item}, "serial_no": barcode}

	frappe.throw(_("Unrecognized barcode or Pick List ID: {0}").format(barcode))


@frappe.whitelist()
def get_pick_list_pack_state(pick_list_name):
	pl = frappe.get_doc("Pick List", pick_list_name)
	orders_map = {}

	for loc in pl.locations:
		so = loc.sales_order or "DIRECT"
		if so not in orders_map:
			customer_name = frappe.db.get_value("Sales Order", so, "customer_name") if so != "DIRECT" else "Direct"
			packed = False
			dn_name = None
			tracking_id = None
			delivery_mode = "In-House Delivery"
			delivery_man = ""

			if so != "DIRECT":
				dn_list = frappe.get_all(
					"Delivery Note Item",
					filters={"against_sales_order": so, "docstatus": 1},
					pluck="parent",
				)
				if dn_list:
					dn = frappe.db.get_value(
						"Delivery Note",
						{"name": ["in", dn_list], "custom_pick_list": pl.name, "docstatus": 1},
						["name", "custom_tracking_id", "custom_delivery_mode", "custom_delivery_man"],
						as_dict=True,
					)
					if dn:
						packed = True
						dn_name = dn.name
						tracking_id = dn.custom_tracking_id
						delivery_mode = dn.custom_delivery_mode or "In-House Delivery"
						delivery_man = dn.custom_delivery_man or ""

			orders_map[so] = {
				"sales_order": so,
				"customer_name": customer_name,
				"packed": packed,
				"delivery_note": dn_name,
				"tracking_id": tracking_id,
				"delivery_mode": delivery_mode,
				"delivery_man": delivery_man,
				"items": [],
			}

		orders_map[so]["items"].append({
			"item_code": loc.item_code,
			"item_name": loc.item_name,
			"warehouse": loc.warehouse,
			"required_qty": flt(loc.qty),
			"scanned_qty": flt(loc.qty) if orders_map[so]["packed"] else 0,
		})

	orders = list(orders_map.values())
	all_packed = bool(orders) and all(o["packed"] for o in orders)
	return {
		"pick_list": pl.name,
		"docstatus": pl.docstatus,
		"orders": orders,
		"all_packed": all_packed,
	}


def _sync_series_past_existing(doctype, naming_series):
	if not naming_series:
		return
	prefix = make_autoname(naming_series, doc=None, ignore_validate=True)
	match = re.match(r"^(.*?)(\d+)$", prefix or "")
	if not match:
		return
	static_prefix = match.group(1)
	series_key = re.sub(r"\.#+$", "", naming_series)
	existing = frappe.db.sql(
		f"SELECT name FROM `tab{doctype}` WHERE name LIKE %s ORDER BY name DESC LIMIT 1",
		(f"{static_prefix}%",),
	)
	if existing:
		m2 = re.search(r"(\d+)$", existing[0][0])
		if m2:
			max_num = int(m2.group(1))
			current = frappe.db.sql("SELECT current FROM `tabSeries` WHERE name=%s", (series_key,))
			if not current:
				frappe.db.sql("INSERT INTO `tabSeries` (name, current) VALUES (%s, %s)", (series_key, max_num))
			elif int(current[0][0] or 0) < max_num:
				frappe.db.sql("UPDATE `tabSeries` SET current=%s WHERE name=%s", (max_num, series_key))


@frappe.whitelist()
def finalize_packed_order(pick_list_name, sales_order, scanned_items_json):
	scanned_items = json.loads(scanned_items_json) if isinstance(scanned_items_json, str) else scanned_items_json
	pl = frappe.get_doc("Pick List", pick_list_name)

	if sales_order != "DIRECT":
		so_status = frappe.db.get_value("Sales Order", sales_order, "custom_fulfillment_status") or "Pending"
		if so_status == "Pending":
			frappe.throw(_("Sales Order {0} does not have Ready for Delivery turned ON.").format(sales_order))

		existing_dn_list = frappe.get_all(
			"Delivery Note Item",
			filters={"against_sales_order": sales_order, "docstatus": 1},
			pluck="parent",
		)
		if existing_dn_list:
			existing_dn = frappe.db.get_value(
				"Delivery Note",
				{"name": ["in", existing_dn_list], "custom_pick_list": pick_list_name, "docstatus": 1},
				["name", "custom_tracking_id"],
				as_dict=True,
			)
			if existing_dn:
				state = get_pick_list_pack_state(pick_list_name)
				return {
					"delivery_note": existing_dn.name,
					"tracking_id": existing_dn.custom_tracking_id,
					"all_packed": state["all_packed"],
				}

	required_map = {}
	for row in pl.locations:
		if (row.sales_order or "DIRECT") == sales_order:
			required_map[row.item_code] = required_map.get(row.item_code, 0) + flt(row.qty)
			row.picked_qty = flt(row.qty)

	scanned_map = {}
	for si in scanned_items:
		scanned_map[si["item_code"]] = scanned_map.get(si["item_code"], 0) + flt(si.get("scanned_qty", 0))

	for item_code, req_qty in required_map.items():
		if flt(scanned_map.get(item_code, 0)) != flt(req_qty):
			frappe.throw(_("Scan Verification Failed for {0}: Scanned {1} of {2} required.").format(
				item_code, scanned_map.get(item_code, 0), req_qty
			))

	if pl.docstatus == 0:
		pl.save(ignore_permissions=True)

	dn = create_delivery_note(pick_list_name)
	if sales_order != "DIRECT":
		dn.items = [d for d in dn.items if d.against_sales_order == sales_order]
	if not dn.items:
		frappe.throw(_("No deliverable items found for Sales Order {0} in Pick List {1}.").format(sales_order, pick_list_name))

	for idx, d in enumerate(dn.items, start=1):
		d.idx = idx

	tracking_id = generate_daily_tracking_id()
	dn.name = None
	dn.custom_tracking_id = tracking_id
	dn.custom_pick_list = pick_list_name
	dn.custom_packed_by = frappe.utils.get_fullname(frappe.session.user)

	try:
		dn.insert(ignore_permissions=True)
	except frappe.DuplicateEntryError:
		_sync_series_past_existing("Delivery Note", dn.naming_series)
		dn.name = None
		dn.insert(ignore_permissions=True)

	dn.submit()

	if sales_order != "DIRECT":
		frappe.db.set_value("Sales Order", sales_order, "custom_fulfillment_status", "Packed")

	state = get_pick_list_pack_state(pick_list_name)
	if state["all_packed"]:
		pl = frappe.get_doc("Pick List", pick_list_name)
		if pl.docstatus == 0:
			pl.submit()

	return {
		"delivery_note": dn.name,
		"tracking_id": tracking_id,
		"all_packed": state["all_packed"],
	}


@frappe.whitelist()
def assign_delivery_handover(delivery_note_name, delivery_mode, delivery_man=""):
	dn = frappe.get_doc("Delivery Note", delivery_note_name)
	target_status = "Delivered" if delivery_mode == "Direct Customer Handover" else "Dispatched"
	frappe.db.set_value("Delivery Note", delivery_note_name, {
		"custom_delivery_mode": delivery_mode,
		"custom_delivery_man": delivery_man,
		**({"custom_packed_by": frappe.utils.get_fullname(frappe.session.user)} if not dn.get("custom_packed_by") else {}),
	})
	for item in dn.items:
		if item.against_sales_order:
			frappe.db.set_value("Sales Order", item.against_sales_order, "custom_fulfillment_status", target_status)
	return {"delivery_note": delivery_note_name, "delivery_mode": delivery_mode, "fulfillment_status": target_status}


@frappe.whitelist()
def create_and_get_invoice(delivery_note_name):
	existing = frappe.db.get_value(
		"Sales Invoice Item",
		{"delivery_note": delivery_note_name, "docstatus": 1},
		"parent",
	)
	if existing:
		return existing
	si = dn_make_sales_invoice(delivery_note_name)
	si.insert(ignore_permissions=True)
	si.submit()
	return si.name


@frappe.whitelist()
def get_insights_summary(date_range="today"):
	today = getdate(nowdate())
	if date_range == "today":
		start_date = today
	elif date_range == "week":
		start_date = add_days(today, -7)
	elif date_range == "month":
		start_date = add_days(today, -30)
	else:
		start_date = add_days(today, -365)

	to_pick = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Ready to Deliver"})
	picking = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Picking"})
	packed = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Packed"})
	dispatched = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Dispatched"})
	delivered = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Delivered"})
	completed_picklists = frappe.db.count("Pick List", {"docstatus": 1})

	recent_dispatches = frappe.get_all(
		"Delivery Note",
		filters={
			"docstatus": 1,
			"posting_date": [">=", start_date],
			"custom_pick_list": ["is", "set"],
		},
		fields=["name", "customer_name", "posting_date", "custom_tracking_id", "custom_delivery_mode", "custom_delivery_man", "custom_packed_by", "grand_total", "total_qty"],
		order_by="creation desc",
		limit_page_length=25,
	)

	for dn in recent_dispatches:
		dn_items = frappe.get_all(
			"Delivery Note Item",
			filters={"parent": dn.name},
			fields=["against_sales_order", "qty"],
		)
		dn["sales_order"] = next((i.against_sales_order for i in dn_items if i.against_sales_order), "")
		dn["total_qty"] = sum(flt(i.qty) for i in dn_items) if dn_items else dn.total_qty
		dn["fulfillment_status"] = (frappe.db.get_value("Sales Order", dn["sales_order"], "custom_fulfillment_status") or "Packed") if dn["sales_order"] else "Packed"

	return {
		"to_pick": to_pick,
		"picking": picking,
		"packed": packed,
		"dispatched": dispatched,
		"delivered": delivered,
		"completed_picklists": completed_picklists,
		"recent_dispatches": recent_dispatches,
	}
